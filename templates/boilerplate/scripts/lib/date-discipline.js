/**
 * date-discipline.js — Cálculos de fecha que no pasan por la zona del negocio.
 *
 *   ARCH-32  findCodeDateViolations / findTemplateDateViolations
 *            Código o template que convierte un instante en día (o formatea una
 *            fecha) con la zona del proceso o con UTC, en vez de `app-time.utils`.
 *   ARCH-33  findSqlDateViolations
 *            Migración que deriva un día con la zona de la sesión (CURRENT_DATE y
 *            similares) o crea columnas de fecha y hora sin zona.
 *
 * Por qué es un linter y no una regla escrita: el error no se ve en desarrollo. Con
 * la zona del equipo igual a la del negocio, `new Date().toISOString().slice(0, 10)`
 * da el día correcto hasta las 19:00–21:00 en América, y en CI corre en UTC. El bug
 * aparece de noche, en producción, como un registro guardado "mañana".
 *
 * Las excepciones legítimas (una DURACIÓN entre dos instantes no es una fecha) se
 * declaran en `date-discipline.allowlist.json`, con su justificación.
 *
 * Data in → data out: recibe el fuente como string, sin `fs` ni `console`.
 * Micro-suite: `node --test scripts/lib/date-discipline.test.mjs`
 */

export const CODE_RULE = 'ARCH-32';
export const SQL_RULE = 'ARCH-33';

const APP_UTIL = 'src/app/core/utils/app-time.utils.ts';

/** Archivos donde estos patrones son legítimos: la util misma y los tests. */
export function isDateDisciplineExempt(relPath) {
  const p = relPath.replace(/\\/g, '/');
  if (/\.(spec|test)\.ts$/.test(p)) return true;
  return p.endsWith(APP_UTIL);
}

/** Qué usar en lugar de cada patrón. La clave es el tipo de violación. */
export const DATE_KINDS = {
  'utc-slice': 'todayIso() para hoy, toAppDate(instante) para el día de un instante',
  'date-only-parse':
    "una fecha pura se queda como string 'YYYY-MM-DD'; para mostrarla, formatAppDate()/appDate; para un selector, isoToCalendarDate()",
  'naive-time-suffix':
    'appDayRange()/appDayRangeBetween() para filtrar un día, wallTimeToInstant() para una hora del negocio',
  'format-no-zone': 'formatAppDate()/formatAppTime()/formatAppPattern()',
  'local-date-parts':
    'wallParts(instante) para leer, appTimeOfDay() para HH:MM:SS, addDaysIso()/addMonthsIso()/mondayOfIso() para calcular, calendarDateToIso() para un selector de fechas',
  'ms-day-diff':
    'diffDaysIso(desde, hasta) sobre días de negocio; si de verdad es una duración entre dos instantes, decláralo en el allowlist',
  'angular-date-pipe': 'el pipe appDate',
  'slice-pipe': "el pipe appDate: 'yyyy-MM-dd' (cortar el ISO da el día en UTC)",
};

// ── Limpieza de comentarios ──────────────────────────────────────────────────
// Un patrón nombrado en un comentario no es una violación. Los bloques se reemplazan
// por espacios conservando los saltos de línea, para que los números de línea no se
// muevan.
export function stripComments(content) {
  const blank = (text) => text.replace(/[^\n]/g, ' ');
  return content
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (m, pre) => pre + blank(m.slice(pre.length)));
}

/** Texto entre el paréntesis que abre en `openIndex` y su cierre balanceado. */
function argsAt(content, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < content.length; i++) {
    const ch = content[i];
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return content.slice(openIndex + 1, i);
    }
  }
  return content.slice(openIndex + 1);
}

function lineOf(content, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (content.charCodeAt(i) === 10) line++;
  return line;
}

function collector(src) {
  const hits = [];
  const push = (kind, index, length) =>
    hits.push({
      kind,
      line: lineOf(src, index),
      sample: src.slice(index, index + Math.max(length, 40)).split('\n')[0].trim(),
    });
  return { hits, push };
}

const DATE_OPTION_KEYS =
  /\b(day|month|year|hour|minute|second|weekday|dateStyle|timeStyle|hour12|hourCycle)\s*:/;

const CODE_PATTERNS = [
  ['utc-slice', /\.toISOString\(\)\s*\.\s*(?:slice|split|substring|substr)\(/g],
  // `new Date('2026-10-06')` es la medianoche UTC: en América se muestra el día anterior.
  ['date-only-parse', /\bnew Date\(\s*(['"`])\d{4}-\d{2}-\d{2}\1\s*\)/g],
  // Hora sin zona que cierra un literal: '...T00:00:00', `${d}T23:59:59`, + 'T12:00:00'.
  ['naive-time-suffix', /T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?=['"`])/g],
  [
    'local-date-parts',
    /\.(?:getFullYear|getMonth|getDate|getDay|getHours|getMinutes|setFullYear|setMonth|setDate|setHours|setMinutes|toTimeString|toDateString)\(/g,
  ],
  // Milisegundos divididos por un día: contar días restando instantes da el desfase con UTC.
  [
    'ms-day-diff',
    /\/\s*\(?\s*(?:86_?400_?000|1000\s*\*\s*60\s*\*\s*60\s*\*\s*24|MS_PER_DAY|DAY_MS)\b/g,
  ],
];

const FORMAT_CALL =
  /(\.toLocaleDateString|\.toLocaleTimeString|\.toLocaleString|Intl\.DateTimeFormat)\(/g;

/**
 * Violaciones ARCH-32 en código TypeScript. `relPath` relativo a la raíz del proyecto.
 * Devuelve `[{ kind, line, sample }]`.
 */
export function findCodeDateViolations(content, relPath) {
  if (isDateDisciplineExempt(relPath)) return [];
  const src = stripComments(content);
  const { hits, push } = collector(src);

  for (const [kind, pattern] of CODE_PATTERNS) {
    pattern.lastIndex = 0;
    let m;
    while ((m = pattern.exec(src)) !== null) push(kind, m.index, m[0].length);
  }

  FORMAT_CALL.lastIndex = 0;
  let m;
  while ((m = FORMAT_CALL.exec(src)) !== null) {
    const args = argsAt(src, m.index + m[0].length - 1);
    if (/\btimeZone\s*:/.test(args)) continue;
    if (m[1] === '.toLocaleString') {
      // toLocaleString también formatea números: solo cuenta si las opciones son de
      // fecha o si se encadena directo sobre un `new Date(...)`.
      const before = src.slice(Math.max(0, m.index - 80), m.index);
      const onDate = /new Date\([^()]*(?:\([^()]*\)[^()]*)*\)\s*$/.test(before);
      if (!onDate && !DATE_OPTION_KEYS.test(args)) continue;
    }
    push('format-no-zone', m.index, m[0].length);
  }

  return hits.sort((a, b) => a.line - b.line);
}

const DATE_PIPE = /\|\s*date\b(?!\s*=)/g;
// `{{ instante | slice: 0 : 10 }}` es el `.slice(0, 10)` de un ISO escrito como pipe.
const SLICE_DATE_PIPE = /\|\s*slice\s*:\s*0\s*:\s*10\b/g;

/** Violaciones ARCH-32 en un template (`.html` o el `template:` inline de un componente). */
export function findTemplateDateViolations(content) {
  const src = stripComments(content);
  const { hits, push } = collector(src);
  for (const [kind, pattern] of [
    ['angular-date-pipe', DATE_PIPE],
    ['slice-pipe', SLICE_DATE_PIPE],
  ]) {
    pattern.lastIndex = 0;
    let m;
    while ((m = pattern.exec(src)) !== null) push(kind, m.index, m[0].length);
  }
  return hits.sort((a, b) => a.line - b.line);
}

/** Mensaje de corrección para un tipo de violación. */
export function fixHint(kind) {
  return `Usa ${DATE_KINDS[kind]} (${APP_UTIL}).`;
}

// ── ARCH-33: migraciones ─────────────────────────────────────────────────────

export const SQL_KINDS = {
  'current-date':
    "(now() AT TIME ZONE 'Zona/IANA')::date — CURRENT_DATE usa la zona de la sesión, que en Supabase es UTC",
  'now-cast-date': "(now() AT TIME ZONE 'Zona/IANA')::date o (instante AT TIME ZONE 'Zona/IANA')::date",
  'local-timestamp': "now(), y la conversión explícita con AT TIME ZONE 'Zona/IANA' donde haga falta un día",
  'timestamp-without-zone': 'timestamptz para un instante, date para un día',
};

const SQL_PATTERNS = [
  ['current-date', /\bCURRENT_DATE\b/gi],
  ['now-cast-date', /\b(?:now\(\)|CURRENT_TIMESTAMP)\s*\)?\s*::\s*date\b/gi],
  ['local-timestamp', /\bLOCALTIME(?:STAMP)?\b/gi],
  ['timestamp-without-zone', /\btimestamp\b(?!\s+with\s+time\s+zone)/gi],
];

export function stripSqlComments(content) {
  const blank = (text) => text.replace(/[^\n]/g, ' ');
  return content.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/--[^\n]*/g, blank);
}

/** Violaciones ARCH-33 de una migración. Devuelve `[{ kind, line, sample }]`. */
export function findSqlDateViolations(content) {
  const src = stripSqlComments(content);
  const { hits, push } = collector(src);
  for (const [kind, pattern] of SQL_PATTERNS) {
    pattern.lastIndex = 0;
    let m;
    while ((m = pattern.exec(src)) !== null) push(kind, m.index, 50);
  }
  return hits.sort((a, b) => a.line - b.line);
}

// ── Excepciones declaradas ───────────────────────────────────────────────────

/**
 * Valida el allowlist: cada entrada necesita archivo, tipo conocido y justificación.
 * Devuelve la lista de problemas (vacía si está bien).
 */
export function validateAllowlist(entries) {
  const problems = [];
  if (!Array.isArray(entries)) return ['el allowlist debe ser un arreglo'];
  entries.forEach((entry, i) => {
    const where = `entrada ${i + 1}`;
    if (!entry?.file) problems.push(`${where}: falta "file"`);
    if (!entry?.kind || !(entry.kind in DATE_KINDS || entry.kind in SQL_KINDS)) {
      problems.push(`${where}: "kind" desconocido`);
    }
    if (!entry?.reason || String(entry.reason).trim().length < 20) {
      problems.push(`${where}: falta "reason" (mínimo 20 caracteres)`);
    }
  });
  return problems;
}

export function isAllowed(entries, relPath, kind) {
  const p = relPath.replace(/\\/g, '/');
  return (entries || []).some((e) => e.file === p && e.kind === kind);
}
