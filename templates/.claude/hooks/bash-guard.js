#!/usr/bin/env node
/**
 * bash-guard.js — PreToolUse Hook (Bash)
 *
 * Protege contra:
 *   1. Creación de archivos .ts/.html/.scss via Bash (debe usar Edit/Write)
 *   2. Operaciones destructivas sobre directorios críticos del proyecto
 *   3. Instalación/desinstalación de dependencias sin confirmación explícita
 *
 * Las dos primeras deciden sobre la ruta completa de cada archivo, no sobre lo que dice el comando:
 * `cd src/app && cat > core/x.ts` crea `src/app/core/x.ts` sin nombrarlo (HUE-043).
 *
 * Exit codes:
 *   0 = permitir el comando
 *   2 = bloquear el comando
 */

require('./lib/raiz.js').entrar();

const path = require('path');
const payload = require('./lib/payload.js');
const { leer, resolver } = require('./lib/shell.js');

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
    const { command } = input;
    const { escribe, borra, arrasa, textos } = efectos(input);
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
        `\u{1F6AB} BASH GUARD: No crear archivos de codigo fuente mediante Bash.\n` +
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
      {
        ruta: escribe.find((r) => /^\.claude\/(?:settings(?:\.local)?\.json$|hooks\/)/.test(r)),
        re: />\s*(?:\.claude\/settings(?:\.local)?\.json|\.claude\/hooks\/)/,
        msg: 'Sobreescritura de configuracion de guardrails',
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
    //
    // SEC-07: Normalize whitespace (tabs, multiple spaces) before matching
    // to prevent bypass via tab characters or non-standard spacing.
    const normalizedCmd = command.replace(/\t/g, ' ').replace(/  +/g, ' ');
    const dbApprovalPatterns = [
      {
        re: /\bsupabase\b[^|;&]*\bdb\s+push\b/,
        msg: 'Aplicar migraciones a la base de datos',
        why: 'Ejecuta DDL sin rollback automatico. Si la migracion esta mal, el esquema queda roto.',
      },
      {
        re: /\bsupabase\b[^|;&]*\bdb\s+reset\b/,
        msg: 'Reset de la base de datos',
        why: 'BORRA TODOS LOS DATOS y reaplica las migraciones desde cero.',
      },
      {
        re: /\bsupabase\b[^|;&]*\bmigration\s+repair\b/,
        msg: 'Reparacion del historial de migraciones',
        why: 'Reescribe el registro de migraciones aplicadas. Deja el esquema y el historial desalineados si se usa mal.',
      },
      {
        re: /\bsupabase\b[^|;&]*\blink\b/,
        msg: 'Vincular el proyecto local a un proyecto remoto',
        why: 'Define contra que base apuntan los comandos siguientes. Apuntar a produccion por error es como se rompe produccion.',
      },
      {
        re: /\b(?:psql|supabase\s+db\s+execute)\b[\s\S]*\b(?:DROP|TRUNCATE|DELETE\s+FROM|ALTER\s+TABLE)\b/i,
        msg: 'SQL destructivo ejecutado directamente',
        why: 'Los cambios de esquema van en migraciones versionadas en supabase/migrations/, no en SQL suelto.',
      },
    ];

    for (const { re, msg, why } of dbApprovalPatterns) {
      if (re.test(command) || re.test(normalizedCmd)) {
        process.stderr.write(
          `\u{1F9EF} APPROVAL GATE: Esta operacion la tiene que ejecutar un humano.\n\n` +
          `Comando: ${command.trim().slice(0, 200)}\n` +
          `Operacion: ${msg}\n` +
          `Por que: ${why}\n\n` +
          `Que hacer:\n` +
          `  1. Deja la migracion escrita en supabase/migrations/ (eso si es tu trabajo).\n` +
          `  2. Dile al humano el comando exacto que tiene que correr y contra que entorno.\n` +
          `  3. Espera confirmacion antes de dar la tarea por terminada.\n\n` +
          `No busques una via alterna: ni MCP con escritura, ni psql directo, ni scripts npm que\n` +
          `envuelvan el mismo comando. El gate existe justamente para que esto lo mire una persona.`
        );
        process.exit(2);
      }
    }

    process.exit(0);
  } catch {
    // Fail-open: si el hook falla, permitir el comando
    process.exit(0);
  }
});
