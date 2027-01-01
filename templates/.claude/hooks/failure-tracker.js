#!/usr/bin/env node
/**
 * failure-tracker.js — PostToolUseFailure Hook
 *
 * Captures tool execution failures and records them in LESSONS_LEARNED.md
 * with guardrails: max 20 entries, deduplication, automatic rotation.
 *
 * Input (stdin): JSON with tool_name, tool_input, error details
 * Output (stdout): nada, salvo cuando el mismo fallo se repite (`hayQueAvisar`). Ahí
 *   va `hookSpecificOutput.additionalContext`, el único campo que Claude lee. Antes
 *   salía `{ message }`, que Claude Code ignora: el contador subía y nadie lo veía
 *   (HUE-087, probado en vivo con los dos formatos).
 *
 * El FORMATO del archivo vive en lib/lessons.js, no acá. Dos motivos, los dos
 * medidos:
 *
 *   HUE-016  un error con `|` partia la fila, y la firma —que es la clave del
 *            dedup— volvia truncada al re-parsear. Cinco fallas identicas
 *            producian cinco filas en vez de una con contador 5, y con
 *            MAX_ENTRIES = 20 la rotacion desalojaba lecciones buenas.
 *
 *   DUP-002  este hook reescribia el archivo ENTERO desde su modelo de tabla, y
 *            `lint-arch-wrapper` escribe secciones en prosa en el mismo archivo.
 *            Verificado: una seccion del wrapper desaparecia con la primera
 *            falla de cualquier otra tool. La tabla vive ahora entre marcadores
 *            AUTO-GENERATED y lo de afuera se preserva.
 */

require('./lib/raiz.js').entrar();

const fs = require('fs');
const path = require('path');
const lessons = require('./lib/lessons.js');
const { hoy } = require('./lib/fecha.js');

const MAX_ENTRIES = 20;

/**
 * A la tercera vez, y después cada diez. El primer fallo Claude ya lo vio: repetírselo
 * solo gasta contexto. Lo que no puede saber es que le pasó en otra sesión.
 */
const hayQueAvisar = (veces) => veces === 3 || (veces > 0 && veces % 10 === 0);
const LESSONS_FILE = path.join(process.cwd(), '.claude', 'temp', 'LESSONS_LEARNED.md');
const TEMP_DIR = path.join(process.cwd(), '.claude', 'temp');

// Read stdin — SEC-04: cap at 10 MB to prevent memory exhaustion.
const MAX_STDIN_BYTES = 10 * 1024 * 1024;
let input = '';
let inputSize = 0;
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk) => {
  inputSize += Buffer.byteLength(chunk, 'utf-8');
  if (inputSize > MAX_STDIN_BYTES) { process.exit(0); }
  input += chunk;
});
process.stdin.on('end', () => {
  try {
    const event = JSON.parse(input);
    const toolName = event.tool_name || 'unknown';
    const toolInput = event.tool_input || {};
    const error = event.error || event.stderr || 'Unknown error';

    // Extract a short signature for dedup (tool + first 80 chars of error)
    const errorSnippet = String(error).replace(/\s+/g, ' ').trim().slice(0, 80);
    const signature = `${toolName}:${errorSnippet}`;

    // Ensure temp dir exists
    if (!fs.existsSync(TEMP_DIR)) {
      fs.mkdirSync(TEMP_DIR, { recursive: true });
    }

    // Read existing lessons
    let existingContent = '';
    let entries = [];
    if (fs.existsSync(LESSONS_FILE)) {
      existingContent = fs.readFileSync(LESSONS_FILE, 'utf-8');
      entries = lessons.parse(existingContent);
    }
    // Todo lo que no es la tabla —las secciones de lint-arch-wrapper, notas a
    // mano— vuelve tal cual al reescribir (DUP-002).
    const resto = lessons.fueraDeLaRegion(existingContent);

    // Dedup: el que se repite suma y pasa al final. La rotación descarta desde arriba,
    // así que dejarlo en su lugar desalojaba justo al que más se repite (HUE-087).
    let entrada = entries.find((e) => e.signature === signature);
    if (entrada) {
      entrada.occurrences = (entrada.occurrences || 1) + 1;
      entrada.lastSeen = hoy();
      entries = entries.filter((e) => e !== entrada);
    } else {
      entrada = {
        date: hoy(),
        lastSeen: hoy(),
        tool: toolName,
        error: errorSnippet,
        signature,
        occurrences: 1,
        context: typeof toolInput === 'object'
          ? (toolInput.file_path || toolInput.command || '').slice(0, 100)
          : '',
      };
    }
    entries.push(entrada);

    // Rotation: keep only the most recent MAX_ENTRIES
    if (entries.length > MAX_ENTRIES) {
      entries = entries.slice(entries.length - MAX_ENTRIES);
    }

    // Write back
    fs.writeFileSync(LESSONS_FILE, lessons.render(entries, resto), 'utf-8');

    if (hayQueAvisar(entrada.occurrences)) {
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PostToolUseFailure',
          additionalContext:
            `[FALLO REPETIDO] ${entrada.occurrences} veces, contando otras sesiones: ${toolName} — ${errorSnippet}\n`
            + 'Si es un test que todavía tiene que estar en rojo, seguí. Si no, no reintentes lo mismo: buscá la causa. '
            + 'Y si la causa es una regla, un hook o un dato que falta en el proyecto, decíselo a la persona al terminar '
            + 'y proponele correr /harness-feedback.',
        },
      }));
    }
  } catch {
    // Silent fail — don't block Claude on tracker errors
    process.exit(0);
  }
});
