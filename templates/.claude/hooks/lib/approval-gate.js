/**
 * lib/approval-gate.js — Qué comandos de base de datos los corre una persona.
 *
 * El filesystem se recupera con git; una base, no. Pasan por acá las operaciones que no tienen vuelta
 * atrás o que cambian el proyecto alojado. Lo que solo toca la base local y no borra nada
 * (`migration up`, `test db`, `db diff`, `gen types`) lo corre el agente.
 *
 * `db push` se bloquea siempre: hasta la CLI 2 iba a la base remota, desde la 3 va a la local salvo
 * `--remote`, y desde el comando no se sabe qué versión tiene el proyecto.
 *
 * Micro-suite: `node --test .claude/tests/approval-gate.test.js`
 */

/** Un subcomando de la CLI, con las opciones que vengan en el medio. */
const cli = (sub) => new RegExp(`\\bsupabase\\b[^|;&]*\\s${sub}`, 'i');
const REMOTA = /\s--(?:remote|linked|db-url)\b/i;

/** Los `supabase db query` de un comando, cada uno con sus opciones. Sin lo que va entre comillas: ahí hay `;`. */
const consultas = (comando) => comando.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, "''")
  .match(/\bsupabase\b[^|;&]*\bdb\s+(?:query|execute)\b[^|;&]*/gi) ?? [];

const REGLAS = [
  {
    prueba: (c) => cli('db\\s+push\\b').test(c),
    msg: 'Aplicar migraciones a la base de datos',
    why: 'Ejecuta DDL sin rollback automatico. Si la migracion esta mal, el esquema queda roto.',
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
    prueba: (c) => (/\bpsql\b/.test(c) || cli('db\\s+(?:query|execute)\\b').test(c))
      && /\b(?:DROP|TRUNCATE|DELETE\s+FROM|ALTER\s+TABLE)\b/i.test(c),
    msg: 'SQL destructivo ejecutado directamente',
    why: 'Los cambios de esquema van en migraciones versionadas en supabase/migrations/, no en SQL suelto.',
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
    msg: 'Cambio en el proyecto alojado de Supabase',
    why: 'No toca tu copia local: lo que se borra o se pisa ahi es lo que usan las personas.',
  },
];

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

/**
 * @param {string} comando
 * @param {Record<string, string>} [scripts] los de package.json
 * @returns {{ msg: string, why: string, script: string | null } | null} por qué lo corre una persona, y
 *          el script de npm que lo envuelve si es el caso; o null si lo puede correr el agente
 */
function motivoDeBloqueo(comando, scripts = {}) {
  const limpio = comando.replace(/\\\n/g, ' ').replace(/[ \t]+/g, ' ');
  for (const [i, parte] of expandir(limpio, scripts).entries()) {
    const regla = REGLAS.find(({ prueba }) => prueba(parte));
    if (regla) return { msg: regla.msg, why: regla.why, script: i > 0 ? parte.trim() : null };
  }
  return null;
}

module.exports = { motivoDeBloqueo };
