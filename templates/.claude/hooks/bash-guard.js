#!/usr/bin/env node
/**
 * bash-guard.js — PreToolUse Hook (Bash, y las herramientas MCP de Supabase y del navegador)
 *
 * Protege contra:
 *   1. Creación de archivos .ts/.html/.scss via Bash (debe usar Edit/Write)
 *   2. Operaciones destructivas sobre directorios críticos del proyecto
 *   3. Operaciones irreversibles sobre la base de datos (lib/approval-gate.js)
 *
 * Las dos primeras deciden sobre la ruta completa de cada archivo, no sobre lo que dice el comando:
 * `cd src/app && cat > core/x.ts` crea `src/app/core/x.ts` sin nombrarlo (HUE-043).
 *
 * El navegador también escribe: con `filename`, sus herramientas guardan lo que devuelven en cualquier archivo del
 * proyecto. Ahí no puede dejar código ni tocar lo que vigila al agente (HUE-077).
 *
 * Exit codes:
 *   0 = permitir el comando, o preguntarle a la persona
 *   1 = el hook falló: Claude Code frena el comando por `onFailure`
 *   2 = bloquear el comando
 */

require('./lib/raiz.js').entrar();

const fs = require('fs');
const path = require('path');
const { motivoDeBloqueo, motivoDeMcp } = require('./lib/approval-gate.js');
const payload = require('./lib/payload.js');
const { leer, resolver } = require('./lib/shell.js');
const { ES_SPEC } = require('./lib/sdd-forma.js');

/** Los scripts de package.json: `npm run x` se juzga por lo que corre. Sin archivo, ninguno. */
function leerScripts() {
  try { return JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts || {}; } catch { return {}; }
}

/**
 * Los archivos que un comando toca, con la ruta vista desde la raíz del proyecto.
 *
 *   escribe  lo que crea o pisa
 *   borra    lo que elimina; `arrasa`, la parte que elimina con `-r`
 *   textos   lo que este hook no sabe leer (`bash -c "…"`, `xargs`, el cuerpo de un heredoc). Ahí solo
 *            queda buscar la ruta escrita.
 */
function efectos({ command, carpeta, cwd: raiz }) {
  const e = { escribe: [], borra: [], arrasa: [], textos: [] };

  for (const cmd of leer(command, carpeta)) {
    const anotar = (lista, rutas) => lista.push(...rutas.map(
      (r) => path.relative(raiz, resolver(r, cmd.carpeta)).replace(/\\/g, '/')));
    // `git mv` y `git rm` hacen lo mismo que `mv` y `rm`.
    const [programa, ...args] = cmd.palabras[0] === 'git' ? cmd.palabras.slice(1) : cmd.palabras;
    const operandos = args.filter((a) => !a.startsWith('-'));

    anotar(e.escribe, cmd.escribe);
    switch (path.basename(programa ?? '')) {
      case 'tee':
      case 'touch':
        anotar(e.escribe, operandos);
        break;
      case 'cp':
      case 'mv':
      case 'install': {
        const destino = operandos.pop() ?? '';
        // Sin extensión es una carpeta: `cp /tmp/x.ts .` escribe `./x.ts`.
        const esArchivo = path.extname(destino) && !destino.endsWith('/');
        anotar(e.escribe, esArchivo ? [destino] : operandos.map((o) => path.join(destino, path.basename(o))));
        break;
      }
      case 'rm':
        anotar(e.borra, operandos);
        if (args.some((a) => /^-\w*[rR]|^--recursive$/.test(a))) anotar(e.arrasa, operandos);
        break;
      default:
        e.textos.push(cmd.texto);
    }
  }
  return e;
}

payload.read().then((input) => {
  try {
    const esMcp = input.toolName.startsWith('mcp__');
    const command = esMcp ? `${input.toolName} ${input.raw.tool_input?.query ?? ''}` : input.command;
    const { escribe, borra, arrasa, textos } = efectos(esMcp ? { ...input, command: '' } : input);
    const guardaEn = esMcp && input.raw.tool_input?.filename;
    if (typeof guardaEn === 'string') escribe.push(path.relative(input.cwd, path.resolve(input.cwd, guardaEn)).replace(/\\/g, '/'));
    const enTexto = (re) => textos.some((t) => re.test(t));

    // ═══════════════════════════════════════════════════════════════════════
    // 1. Bloquear creación de archivos fuente via Bash
    // ═══════════════════════════════════════════════════════════════════════
    const fuente = escribe.find((r) =>
      /(?<![\w-])(?:src\/app\/.+\.(?:ts|html|scss)|supabase\/migrations\/.+\.sql)(?![\w.-])/.test(r));

    // Lo que sigue es para `textos`.
    // El destino de una redireccion es UN token: `[^\s|;&<>]*` no cruza `;`, `|`,
    // `&` ni espacios. Antes era `.*`, y `npm run test 2>&1 && vitest src/app/x.spec.ts`
    // quedaba bloqueado: el `>` de `2>&1` "alcanzaba" una ruta de otro comando.
    // `2>&1` (duplicar fd) no es escritura a archivo: tras `>` viene `&`, que el
    // token no acepta.
    const fileCreationPatterns = [
      />\s*["']?[^\s|;&<>"']*src\/app\/[^\s|;&<>"']*\.(?:ts|html|scss)\b/,
      />\s*["']?[^\s|;&<>"']*supabase\/migrations\/[^\s|;&<>"']*\.sql\b/,
      // `tee` escribe sin `>`: `echo x | tee src/app/foo.ts`. Se acota igual que
      // la redireccion — solo los argumentos de ESTE tee, no el resto de la linea.
      /\btee\b[^|;&]*?\s["']?[^\s|;&<>"']*src\/app\/[^\s|;&<>"']*\.(?:ts|html|scss)\b/,
      /\btee\b[^|;&]*?\s["']?[^\s|;&<>"']*supabase\/migrations\/[^\s|;&<>"']*\.sql\b/,
      // Creacion sin redireccion: `touch`, `cp` y `mv` producen archivos fuente
      // sin pasar por Edit/Write, asi que el Architect Guard nunca ve el contenido.
      /\b(?:touch|cp|mv|install)\b[^|;&]*\bsrc\/app\/[^\s]*\.(?:ts|html|scss)/,
      /\b(?:touch|cp|mv|install)\b[^|;&]*\bsupabase\/migrations\/[^\s]*\.sql/,
      // Generadores de codigo: el schematic escribe el componente directo a disco.
      /\bng\s+(?:g|generate)\b/,
    ];

    if (fuente || fileCreationPatterns.some(enTexto)) {
      process.stderr.write(
        `\u{1F6AB} BASH GUARD: No crear archivos de codigo fuente mediante ${esMcp ? 'el navegador' : 'Bash'}.\n` +
        (fuente ? `Destino: ${fuente}\n` : '') +
        `Usa las herramientas Edit o Write para crear y modificar archivos .ts, .html, .scss y .sql.\n` +
        `Esto permite que los guardrails arquitectonicos validen tu codigo.`
      );
      process.exit(2);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 2. Bloquear operaciones destructivas en directorios críticos
    // ═══════════════════════════════════════════════════════════════════════
    // SEC-07: Patterns now match -rf, -fr, -r -f (any order) and double-dash
    // separator (rm -rf -- src/app) to prevent flag-reordering bypasses.
    //
    // Un worktree vive en `.claude/worktrees/`: lo de adentro es otro checkout, no el harness.
    const destructivePatterns = [
      {
        ruta: arrasa.find((r) =>
          /(?<![\w@-])(?:src\/app|\.claude(?!\/worktrees\/[^/]+\/)|indices|supabase)(?![\w.-])/.test(r)),
        re: /\brm\b.*-[a-zA-Z]*r[a-zA-Z]*\b.*(?:src\/app|\.claude|indices|supabase)/,
        msg: 'Eliminacion recursiva de directorio critico',
      },
      {
        ruta: borra.find((r) => /(?<![\w-])(?:\.claude\/(?:hooks|settings)|architect\.js)/.test(r)),
        re: /\brm\b.*(?:\.claude\/hooks|\.claude\/settings|architect\.js)/,
        msg: 'Eliminacion de archivos del sistema de guardrails',
      },
    ];

    for (const { ruta, re, msg } of destructivePatterns) {
      if (ruta || enTexto(re)) {
        process.stderr.write(
          `\u{1F6E1}\u{FE0F} BASH GUARD: Operacion destructiva bloqueada.\n` +
          `Razon: ${msg}${ruta ? ` (${ruta})` : ''}\n` +
          `Si realmente necesitas hacer esto, pide al humano que lo ejecute manualmente.`
        );
        process.exit(2);
      }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 3. APPROVAL GATE — Operaciones irreversibles sobre la base de datos
    // ═══════════════════════════════════════════════════════════════════════
    // Las capas 1 y 2 protegen el filesystem, que es recuperable con git.
    // Una migracion aplicada contra una base remota no lo es: no hay undo,
    // y `db reset` borra los datos. Estas operaciones las autoriza un humano,
    // no el agente — aunque el propio humano se lo haya pedido en el prompt.
    const bloqueo = esMcp ? motivoDeMcp(input.toolName, input.raw.tool_input) : motivoDeBloqueo(command, leerScripts(), input.carpeta);
    const preguntas = [];
    if (bloqueo?.pregunta) preguntas.push(bloqueo.why + (bloqueo.script ? ` Corre: ${bloqueo.script.slice(0, 120)}` : ''));
    if (bloqueo && !bloqueo.pregunta) {
      process.stderr.write(
        `\u{1F9EF} APPROVAL GATE: Esta operacion la tiene que ejecutar un humano.\n\n` +
        `Comando: ${command.trim().slice(0, 200)}\n` +
        (bloqueo.script ? `Corre: ${bloqueo.script.slice(0, 200)}\n` : '') +
        `Operacion: ${bloqueo.msg}\n` +
        `Por que: ${bloqueo.why}\n\n` +
        `Que hacer:\n` +
        `  1. Deja la migracion escrita en supabase/migrations/ (eso si es tu trabajo).\n` +
        `  2. Pruebala en la base local, que no necesita permiso: \`npx supabase migration up\` aplica\n` +
        `     las pendientes sin borrar datos y \`npm run supabase:test\` corre los tests SQL.\n` +
        `  3. Dile al humano el comando exacto que tiene que correr y contra que entorno.\n` +
        `  4. Espera confirmacion antes de dar la tarea por terminada.\n\n` +
        `No busques una via alterna: ni MCP con escritura, ni psql directo, ni scripts npm que\n` +
        `envuelvan el mismo comando. El gate existe justamente para que esto lo mire una persona.`
      );
      process.exit(2);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 4. LO QUE VIGILA AL AGENTE — Los hooks y settings.json se cambian con el sí de la persona
    // ═══════════════════════════════════════════════════════════════════════
    // `permissions.ask` de settings.json ya pregunta por Edit, Write, `>`, `tee`, `cp` y `sed -i`; acá
    // quedan un `cd` antes y un `bash -c`, que esa regla no ve. En dos modos la pregunta por un comando que
    // escribe estos archivos no siempre llega a la persona (con `tee` no, medido en 2.1.358): con
    // bypassPermissions corre igual y con auto lo decide el clasificador. Ahí se frena. Y el navegador, siempre: no
    // tiene por qué escribir acá.
    const VIGILA = /\.claude\/(?:settings(?:\.local)?\.json|hooks\/)/;
    const vigila = escribe.find((r) => /^\.claude\/(?:settings(?:\.local)?\.json$|hooks\/)/.test(r));
    // Aprobar una spec o apagar el Spec Gate también es de la persona. Acá no se sabe cómo queda el archivo: se
    // mira si el comando escribe ahí y nombra el estado (HUE-098).
    const deSpecs = (escribe.some((r) => ES_SPEC.test(r)) || enTexto(/\bsed\b[^|;&]*\s-i[^|;&]*\bspecs\/[^\s]*spec\.md/))
      && /\b(?:approved|in_progress)\b/.test(command) ? 'Aprueba una spec'
      : escribe.includes('specs/.active') && command.includes('--bypass') ? 'Apaga el Spec Gate' : null;
    if (deSpecs || vigila || enTexto(new RegExp(`>\\s*${VIGILA.source}|\\bsed\\b[^|;&]*\\s-i[^|;&]*${VIGILA.source}`))) {
      const que = deSpecs ? `${deSpecs}, y eso lo decide la persona.`
        : `Cambia ${vigila ?? 'un hook o settings.json'}, que revisa lo que hace el agente.`;
      if (esMcp || ['auto', 'bypassPermissions'].includes(input.raw?.permission_mode)) {
        process.stderr.write(`\u{1F6E1}\u{FE0F} BASH GUARD: ${que}\n`
          + `Cámbialo con Edit o Write, que le preguntan a la persona.${esMcp ? '' : ' En este modo la terminal no siempre le pregunta.'}`);
        process.exit(2);
      }
      preguntas.push(que);
    }

    if (preguntas.length > 0) {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: `${preguntas.join('\n')} ¿Lo aceptas?`,
      } }));
    }
    process.exit(0);
  } catch (e) {
    // Con 1, el `onFailure` de settings.json frena el comando: acá se cuida lo que git no recupera.
    process.stderr.write(`bash-guard.js falló: ${e.stack}`);
    process.exit(1);
  }
});
