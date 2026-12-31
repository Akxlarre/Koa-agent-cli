/**
 * lib/approval-gate.js — Qué comandos de base de datos los corre una persona, y cuáles se le preguntan.
 *
 * El filesystem se recupera con git; una base, no. Lo que cambia la base remota o el proyecto alojado lo
 * corre una persona. Lo que borra en la base local se le pregunta: se rehace con las migraciones y el
 * seed, pero puede tener datos cargados a mano. Lo que solo toca la local y no borra nada (`migration up`,
 * `test db`, `db diff`, `gen types`) lo corre el agente.
 *
 * `db push` se bloquea siempre: hasta la CLI 2 iba a la base remota, desde la 3 va a la local salvo
 * `--remote`, y desde el comando no se sabe qué versión tiene el proyecto.
 *
 * Leer comandos no alcanza para proteger una base: siempre hay otra forma de escribirlo. Lo que la protege es
 * que la terminal del agente no tenga su contraseña ni un token que pueda escribir. Esto cubre lo de todos los días.
 *
 * Micro-suite: `node --test .claude/tests/approval-gate.test.js`
 */

const fs = require('fs');
const { leer, resolver } = require('./shell.js');

/** Un subcomando de la CLI, con las opciones que vengan en el medio. */
const cli = (sub) => new RegExp(`\\bsupabase\\b[^|;&]*\\s${sub}`, 'i');
const REMOTA = /\s--(?:remote|linked|db-url)\b/i;
const BORRA = /\b(?:DROP|TRUNCATE|DELETE\s+FROM|ALTER\s+TABLE)\b|\bdropdb\b|\bpg_restore\b[^|;&]*\s(?:-c|--clean)\b/i;
/** Los programas de Postgres que escriben en una base. Sin `-d`, `pg_restore` solo imprime el SQL. */
const POSTGRES = /\b(?:psql|dropdb)\b|\bpg_restore\b[^|;&]*\s(?:-d|--dbname)/;
/** Uno que se ve que va a la base local. Con `"$DB_URL"` no se sabe: cuenta como remota. */
const LOCAL = /\bdocker\s+(?:compose\s+)?exec\b|\b(?:localhost|127\.0\.0\.1)\b/i;

/** Los `supabase db query` de un comando, cada uno con sus opciones. Sin lo que va entre comillas: ahí hay `;`. */
const consultas = (comando) => comando.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, "''")
  .match(/\bsupabase\b[^|;&]*\bdb\s+(?:query|execute)\b[^|;&]*/gi) ?? [];

const ALOJADO = {
  msg: 'Cambio en el proyecto alojado de Supabase',
  why: 'No toca tu copia local: lo que se borra o se pisa ahi es lo que usan las personas.',
};

const REGLAS = [
  {
    prueba: (c) => cli('db\\s+push\\b').test(c),
    msg: 'Aplicar migraciones a la base de datos',
    why: 'Ejecuta DDL sin rollback automatico. Si la migracion esta mal, el esquema queda roto.',
  },
  {
    // Es la única forma de probar un seed.
    prueba: (c) => (cli('db\\s+reset\\b').test(c) || cli('migration\\s+down\\b').test(c)) && !REMOTA.test(c),
    pregunta: true,
    msg: 'Reset de la base de datos local',
    why: 'Borra los datos de la base local y la rehace con las migraciones.',
  },
  {
    prueba: (c) => cli('db\\s+reset\\b').test(c) || cli('migration\\s+down\\b').test(c),
    msg: 'Reset de la base de datos',
    why: 'BORRA TODOS LOS DATOS y reaplica las migraciones desde cero.',
  },
  {
    prueba: (c) => cli('migration\\s+repair\\b').test(c),
    msg: 'Reparacion del historial de migraciones',
    why: 'Reescribe el registro de migraciones aplicadas. Deja el esquema y el historial desalineados si se usa mal.',
  },
  {
    prueba: (c) => (c.match(/\bsupabase\b[^|;&]*\bmigration\s+(?:up|squash)\b[^|;&]*/gi) ?? []).some((s) => REMOTA.test(s)),
    msg: 'Migraciones contra la base remota',
    why: 'Ejecuta DDL sin rollback automatico. Contra la base local, sin --remote ni --linked, si puedes.',
  },
  {
    prueba: (c) => cli('link\\b').test(c),
    msg: 'Vincular el proyecto local a un proyecto remoto',
    why: 'Define contra que base apuntan los comandos siguientes. Apuntar a produccion por error es como se rompe produccion.',
  },
  {
    prueba: (c) => BORRA.test(c) && !REMOTA.test(c)
      && (cli('db\\s+(?:query|execute)\\b').test(c) || (POSTGRES.test(c) && LOCAL.test(c))),
    pregunta: true,
    msg: 'SQL destructivo en la base de datos local',
    why: 'Borra datos o cambia el esquema de la base local con SQL suelto, fuera de las migraciones.',
  },
  {
    prueba: (c) => (POSTGRES.test(c) || cli('db\\s+(?:query|execute)\\b').test(c)) && BORRA.test(c),
    msg: 'SQL destructivo ejecutado directamente',
    why: 'Los cambios de esquema van en migraciones versionadas en supabase/migrations/, no en SQL suelto.',
  },
  {
    prueba: (c) => /\bpg_restore\b/.test(c) && POSTGRES.test(c) && !LOCAL.test(c),
    msg: 'Restaurar una copia en una base que no se ve que sea la local',
    why: 'Escribe tablas y datos sobre lo que haya.',
  },
  {
    prueba: (c) => consultas(c).some((s) => REMOTA.test(s) && !/\s--read-only\b/i.test(s)),
    msg: 'SQL contra la base remota',
    why: 'Puede escribir en datos reales. Para leer, agrega --read-only.',
  },
  {
    prueba: (c) => [
      'config\\s+push\\b', 'secrets\\s+(?:set|unset)\\b', 'backups\\s+restore\\b',
      '(?:projects|branches|functions|postgres-config)\\s+delete\\b',
      'postgres-config\\s+update\\b', 'encryption\\s+update-root-key\\b',
    ].some((sub) => cli(sub).test(c)) || (cli('storage\\s+(?:rm|mv)\\b').test(c) && !/\s--local\b/i.test(c)),
    ...ALOJADO,
  },
  {
    // La API de administración corre SQL y borra proyectos con el mismo token que usa la CLI.
    prueba: (c) => /\bapi\.supabase\.com\b/i.test(c)
      && /\s(?:-X|--request)[ =]?["']?(?:POST|PUT|PATCH|DELETE)\b|\s(?:-d|--data[\w-]*|--json|-F|--form)\b/i.test(c),
    ...ALOJADO,
  },
];

/** Las herramientas de un servidor MCP de Supabase. El nombre del servidor lo elige cada quien. */
const MCP = /^mcp__.*supabase.*__(\w+)$/i;
const MCP_CAMBIA = /^(?:apply_migration|(?:delete|merge|rebase|reset)_branch|(?:pause|restore)_project|update_storage_config)$/;
const ESCRIBE = /\b(?:INSERT|UPDATE|DELETE|MERGE|CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|COPY|DO|CALL)\b/i;
/** El SQL sin sus textos ni sus comentarios: `where cmd = 'DELETE'` no borra nada. */
const soloSql = (sql) => sql.replace(/'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, ' ');

const SCRIPT_RE = /\b(?:npm|pnpm|yarn|bun|node)\s+(?:--?[\w-]+(?:=\S+)?\s+)*(?:run(?:-script)?\s+(?:--?[\w-]+(?:=\S+)?\s+)*)?([\w:.@/-]+)([^|;&\n]*)/g;

/** El comando y los scripts de package.json que corre, con los argumentos que les pasa. */
function expandir(comando, scripts, vistos = new Set()) {
  const partes = [comando];
  for (const [, nombre, args] of comando.matchAll(SCRIPT_RE)) {
    for (const n of [`pre${nombre}`, nombre, `post${nombre}`]) {
      if (typeof scripts[n] !== 'string' || vistos.has(n)) continue;
      vistos.add(n);
      partes.push(...expandir(n === nombre ? scripts[n] + args.replace(/^\s+--(?=\s)/, '') : scripts[n], scripts, vistos));
    }
  }
  return partes;
}

/** Muestran, buscan o mueven texto: lo que nombran no se ejecuta. */
const SOLO_TEXTO = /^(?:echo|printf|cat|tee|grep|egrep|rg|sed|ls|head|tail|less|git|gh|jq|wc|sort|uniq|cut|tr|diff|cd|test|\[|true|touch|mkdir|cp|mv|rm|chmod)$/;
/** Un lenguaje: solo cuenta si su script llama a otro programa. */
const LENGUAJE = /^(?:python[\d.]*|node|bun|deno|perl|ruby|php|awk)$/;
const LLAMA = /\b(?:system|popen|subprocess|exec\w*|spawn\w*|child_process|zx)\b/i;
const ARCHIVO = /[\w-]+\.(?:sql|(?:ba|z)?sh|[cm]?[jt]s|py|rb|pl|php)\b/g;
const programa = ({ palabras }) => (palabras[0] ?? '').split('/').pop();

/** El principio de un archivo, donde una copia de la base trae su DDL. Vacío si no está. */
function principio(ruta) {
  try {
    const fd = fs.openSync(ruta, 'r');
    try { const b = Buffer.alloc(1024 * 1024); return b.toString('utf8', 0, fs.readSync(fd, b)); } finally { fs.closeSync(fd); }
  } catch { return ''; }
}

/** Lo que borran los `.sql` que lee un comando. Solo eso: lo demás que diga el archivo no se ejecuta en la terminal. */
const borraDesdeArchivo = ({ texto, carpeta }) => (texto.match(/[^\s"'=]+\.sql\b/g) ?? [])
  .map((f) => soloSql(principio(resolver(f, carpeta))).match(BORRA)?.[0] ?? '').join(' ');

/** El script de terminal que corre un comando: `bash x.sh`, `source x.sh`, `./x.sh`. */
const guion = ({ palabras: [p = '', ...args] }) => (/^(?:(?:ba|z|da)?sh|source|\.)$/.test(p.split('/').pop())
  ? args.find((a) => !a.startsWith('-')) : p.endsWith('.sh') ? p : undefined);
const pideAyuda = ({ palabras, texto }) => /\bsupabase\b/.test(texto) && palabras.some((p) => p === '--help' || p === '-h');

/**
 * De una línea, lo que se ejecuta. Nombrar un comando no es correrlo: quedan afuera el texto que va a un
 * archivo (`cat > x <<EOF`), lo que se busca o se imprime, el mensaje de un commit y lo que pide ayuda.
 *
 * Cada tubería es una sola cosa, con sus heredocs, porque en `echo "delete…" | psql` lo que borra llega
 * desde otro comando. Y lleva lo que la línea escribió antes y ella usa: `cat > a.sql <<EOF` seguido de
 * `psql -f a.sql`, o `Q="drop…"` seguido de `psql -c "$Q"`. Los `.sql` y `.sh` que ya existen se abren.
 */
function ejecuta(linea, carpeta, vistos = new Set()) {
  const tuberias = [];
  for (const cmd of leer(linea, carpeta)) {
    if (cmd.para) tuberias.find((t) => t.includes(cmd.para))?.push(cmd);
    else if (cmd.tubo && tuberias.length > 0) tuberias.at(-1).push(cmd);
    else tuberias.push([cmd]);
  }
  const textoDe = (t) => t.filter((cmd) => !pideAyuda(cmd)).map((cmd) => cmd.texto).join(' ');

  return tuberias.flatMap((t, i) => {
    const propio = textoDe(t);
    const usa = [
      ...(propio.match(ARCHIVO) ?? []).map((a) => a.replace(/\W/g, '\\$&')),
      ...[...propio.matchAll(/\$\{?(\w+)/g)].map(([, v]) => `\\b${v}(?:=| in )`),
    ].map((r) => new RegExp(r));
    const antes = tuberias.slice(0, i)
      .filter((u) => u.some((cmd) => usa.some((r) => r.test(cmd.texto) || cmd.escribe.some((e) => r.test(e)))));
    const texto = [propio, ...antes.map(textoDe), ...t.map(borraDesdeArchivo)].join(' ');
    const guiones = t.map((cmd) => [guion(cmd), cmd]).filter(([g]) => g).map(([g, cmd]) => resolver(g, cmd.carpeta))
      .filter((g) => !vistos.has(g) && vistos.add(g));
    const corre = t.some((cmd) => {
      const quien = programa(cmd);
      if (cmd.para || pideAyuda(cmd) || SOLO_TEXTO.test(quien)) return false;
      return !LENGUAJE.test(quien) || LLAMA.test(texto) || /\s--run\b/.test(cmd.texto);
    });
    return corre ? [texto, ...guiones.flatMap((g) => ejecuta(principio(g), carpeta, vistos))] : [];
  });
}

/**
 * @param {string} comando
 * @param {Record<string, string>} [scripts] los de package.json
 * @param {string} [carpeta] dónde corre, para abrir los `.sql` y `.sh` que nombra
 * @returns {{ msg: string, why: string, script: string | null, pregunta: boolean } | null} por qué lo corre
 *          una persona, o por qué hay que preguntarle (`pregunta`), y el script de npm que lo envuelve si es
 *          el caso; o null si lo puede correr el agente
 */
function motivoDeBloqueo(comando, scripts = {}, carpeta = process.cwd()) {
  const limpio = comando.replace(/\\\n/g, ' ').replace(/[ \t]+/g, ' ');
  let pregunta = null;
  for (const [i, parte] of expandir(limpio, scripts).entries()) {
    for (const orden of ejecuta(parte, carpeta)) {
      const regla = REGLAS.find(({ prueba }) => prueba(orden));
      if (!regla) continue;
      const motivo = { msg: regla.msg, why: regla.why, script: i > 0 ? parte.trim() : null, pregunta: Boolean(regla.pregunta) };
      if (!motivo.pregunta) return motivo; // lo que se prohíbe gana, esté antes o después
      pregunta ??= motivo;
    }
  }
  return pregunta;
}

/**
 * Lo mismo para una herramienta MCP de Supabase. El servidor de `.mcp.json` corre con `--read-only`; sin eso,
 * o con el conector de Claude, `execute_sql` sirve para leer y para borrar, y quien la aprueba una vez para
 * leer la deja aprobada para todo. Por eso se mira el SQL. El de un cuaderno guardado no viene en el pedido.
 */
function motivoDeMcp(herramienta, entrada) {
  const [, accion = ''] = herramienta.match(MCP) ?? [];
  if (accion === 'run_notebook') {
    return { msg: 'Correr un cuaderno guardado en Supabase', why: 'Corre SQL en el proyecto alojado, y desde aca no se ve cual. Si solo lee, corre esa consulta con execute_sql.', script: null, pregunta: false };
  }
  const cambia = MCP_CAMBIA.test(accion) || (accion === 'execute_sql' && ESCRIBE.test(soloSql(String(entrada?.query ?? ''))));
  return cambia ? { ...ALOJADO, script: null, pregunta: false } : null;
}

module.exports = { motivoDeBloqueo, motivoDeMcp };
