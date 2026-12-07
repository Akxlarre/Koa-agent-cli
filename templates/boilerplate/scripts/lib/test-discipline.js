/**
 * test-discipline.js — Disciplina de tests y migraciones fuera de src/app (ARCH-37 a ARCH-41).
 *
 * architect.js exige un .spec.ts a los facades y services de core/ (ARCH-03). Nada cubría las
 * otras capas: que no crezcan los tests desactivados ni las esperas fijas, que cada edge
 * function valide a quien la llama, y que un cambio de permisos o un DDL destructivo en la base
 * esté controlado.
 *
 *   ARCH-37  tests desactivados (.skip / .todo / x*), focalizados (.only / f*) y esperas fijas
 *   ARCH-38  edge function que no importa un guard de autorización de _shared/
 *   ARCH-39  migración que cambia permisos sin un test SQL que la nombre
 *   ARCH-40  dos migraciones con la misma versión
 *   ARCH-41  migración con DDL destructivo sin excepción expand/contract
 *
 * Funciones puras. El disco lo lee scripts/architect.js.
 */

// ── ARCH-37: tests desactivados, focalizados y esperas fijas ───────────────────────────────

// El paréntesis va pegado a propósito: así una mención en prosa ("están en describe.skip (ver…)")
// no cuenta como un test desactivado.
const UNIT_SKIP_RE = /\b(?:describe|it|test)\.(?:skip|todo)\(|\bx(?:it|describe)\(/g;
const FOCUSED_RE = /\b(?:describe|it|test)\.only\(|\bf(?:it|describe)\(/g;
const E2E_FIXED_WAIT_RE = /\.waitForTimeout\(/g;
const E2E_SKIP_RE = /\btest\.(?:skip|fixme)\(/g;

const count = (text, re) => (text.match(re) ?? []).length;

/** Tests unitarios desactivados en un spec: describe.skip, it.skip, test.todo, xit, xdescribe. */
export const countUnitSkips = (text) => count(text, UNIT_SKIP_RE);

/**
 * Tests focalizados: .only, fit, fdescribe. No tienen línea base: un `.only` commiteado apaga
 * en silencio TODO el resto del archivo, y el runner sigue diciendo verde.
 */
export const countFocused = (text) => count(text, FOCUSED_RE);

/** Esperas por reloj en un e2e. */
export const countFixedWaits = (text) => count(text, E2E_FIXED_WAIT_RE);

/** Saltos en un e2e: el test deja de correr según una condición y nadie se entera. */
export const countE2eSkips = (text) => count(text, E2E_SKIP_RE);

/**
 * Specs concretos que la config de Vitest deja fuera de la corrida.
 *
 * Solo cuentan rutas sin comodín y fuera de `coverage:`: `coverage.exclude: ['**\/*.spec.ts']`
 * saca los specs del REPORTE de cobertura, que es lo correcto, y no deja de correr ninguno.
 * Lo que se esconde es `exclude: ['src/app/x/roto.spec.ts']`: un test puntual que dejó de correr.
 */
export function countVitestExcludedSpecs(configText) {
  const sinCoverage = configText.replace(/coverage\s*:\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '');
  let total = 0;
  for (const block of sinCoverage.matchAll(/exclude\s*:\s*\[([\s\S]*?)\]/g)) {
    total += (block[1].match(/['"][^'"*]+\.spec\.ts['"]/g) ?? []).length;
  }
  return total;
}

/**
 * Trinquete por medida: solo puede bajar.
 *
 * @param {Record<string, number>} current  medida → valor de hoy
 * @param {Record<string, number>} baseline medida → valor registrado (sin baseline = 0)
 */
export function compareHygiene(current, baseline = {}) {
  const regressions = [];
  const improvements = [];
  for (const [metric, now] of Object.entries(current)) {
    const before = baseline[metric] ?? 0;
    if (now > before) regressions.push({ metric, now, before });
    else if (now < before) improvements.push({ metric, now, before });
  }
  return { regressions, improvements };
}

// ── ARCH-38: edge function que no valida a quien la llama ──────────────────────────────────

// Un guard compartido es un módulo de _shared/ cuyo nombre dice lo que hace: auth, authz o guard
// (`_shared/auth.ts`, `_shared/staff-authz.ts`, `_shared/request-guard.ts`). La convención por
// nombre evita que el chequeo tenga que conocer los guards de cada proyecto.
const GUARD_IMPORT_RE = /from\s+['"]\.\.\/_shared\/[\w-]*(?:auth|authz|guard)[\w-]*(?:\.ts)?['"]/i;

/**
 * Importar el guard no prueba que se lo llame, pero una función que ni lo importa seguro no lo
 * usa: es la mitad barata del chequeo.
 */
export const importsSharedGuard = (source) => GUARD_IMPORT_RE.test(source);

/**
 * @param {{ name: string, source: string }[]} functions index.ts de cada edge function
 * @param {Record<string, string>} exempt función → por qué valida de otra forma o no lo necesita
 */
export function findUnguardedFunctions(functions, exempt = {}) {
  return functions
    .filter((fn) => !importsSharedGuard(fn.source) && !(fn.name in exempt))
    .map((fn) => fn.name);
}

/** Excepciones que ya no aplican: la función pasó a usar un guard compartido, o se borró. */
export function findStaleGuardExemptions(functions, exempt = {}) {
  const byName = new Map(functions.map((fn) => [fn.name, fn]));
  return Object.keys(exempt)
    .filter((name) => !byName.has(name) || importsSharedGuard(byName.get(name).source))
    .map((name) => ({
      name,
      reason: byName.has(name) ? 'ya usa un guard compartido' : 'ya no existe',
    }));
}

// ── ARCH-39: migración que cambia permisos sin test SQL ────────────────────────────────────

const PERMISSION_CHANGE_RE = /\b(?:CREATE|ALTER|DROP)\s+POLICY\b|\bSECURITY\s+DEFINER\b/i;

/** Quita los comentarios de línea: una política comentada no cambia permisos. */
const stripSqlLineComments = (sql) => sql.replace(/--[^\n]*/g, '');

/** Crea, cambia o borra una política de RLS, o define una función que se salta la RLS. */
export const changesPermissions = (sql) => PERMISSION_CHANGE_RE.test(stripSqlLineComments(sql));

/** Los 14 dígitos con que empieza el nombre de una migración. */
export function migrationTimestamp(fileName) {
  return fileName.match(/^(\d{14})/)?.[1] ?? null;
}

/**
 * Migraciones posteriores al corte que cambian permisos y que ningún test de supabase/tests
 * nombra. El vínculo es explícito: el test menciona el timestamp de la migración.
 *
 * @param {{ name: string, sql: string }[]} migrations
 * @param {string} testsText contenido concatenado de supabase/tests
 * @param {{ after: string, exempt?: Record<string, string> }} options `after`: timestamp desde
 *        el que rige la regla; las anteriores quedan fuera. `exempt`: migración → por qué no
 *        necesita test.
 */
export function findUntestedPermissionMigrations(migrations, testsText, { after, exempt = {} }) {
  return migrations
    .filter((m) => {
      const ts = migrationTimestamp(m.name);
      if (!ts || ts <= after) return false;
      if (m.name in exempt) return false;
      return changesPermissions(m.sql) && !testsText.includes(ts);
    })
    .map((m) => m.name);
}

// ── ARCH-40: dos migraciones con la misma versión ──────────────────────────────────────────

/**
 * Versiones de migración que usan dos o más archivos. La CLI de Supabase identifica una migración
 * solo por su versión (los 14 dígitos): al aplicar una, registra esa versión y salta la otra
 * creyéndola aplicada, sin avisar.
 *
 * @param {string[]} fileNames nombres de archivo de supabase/migrations
 * @returns {{ version: string, files: string[] }[]}
 */
export function findDuplicateMigrationVersions(fileNames) {
  const byVersion = new Map();
  for (const name of fileNames) {
    const version = migrationTimestamp(name);
    if (!version) continue;
    byVersion.set(version, [...(byVersion.get(version) ?? []), name]);
  }
  return [...byVersion]
    .filter(([, files]) => files.length > 1)
    .map(([version, files]) => ({ version, files: files.sort() }));
}

// ── ARCH-41: migración destructiva incompatible con rollback (expand/contract) ──────────────

/** Quita comentarios de línea, de bloque y literales de texto para evitar falsos positivos. */
const stripSqlNonCode = (sql) =>
  sql
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'(?:''|[^'])*'/g, "''");

const DESTRUCTIVE_DDL_RULES = [
  { label: 'DROP COLUMN', re: /\bDROP\s+COLUMN\b/i },
  { label: 'DROP TABLE', re: /\bDROP\s+TABLE\b(?!\s+(?:IF\s+EXISTS\s+)?pg_temp\.)/i },
  { label: 'RENAME COLUMN', re: /\bRENAME\s+COLUMN\b/i },
  { label: 'RENAME TO', re: /\bALTER\s+TABLE\b[^;]*\bRENAME\s+TO\b/i },
  { label: 'ALTER COLUMN TYPE', re: /\bALTER\s+COLUMN\b[^;]*\bTYPE\b/i },
];

/**
 * Operaciones DDL destructivas de una migración. Volver atrás un deploy revierte el front, no la
 * base: borrar o renombrar una columna en el mismo release deja a la versión anterior leyendo
 * algo que ya no existe.
 *
 * @param {string} sql
 * @returns {string[]}
 */
export function findDestructiveDdl(sql) {
  const code = stripSqlNonCode(sql);
  return DESTRUCTIVE_DDL_RULES.filter(({ re }) => re.test(code)).map(({ label }) => label);
}

/**
 * Migraciones posteriores al corte con DDL destructivo y sin excepción declarada.
 *
 * @param {{ name: string, sql: string }[]} migrations
 * @param {{ after: string, exempt?: Record<string, string> }} options
 * @returns {{ name: string, operations: string[] }[]}
 */
export function findDestructiveMigrations(migrations, { after, exempt = {} }) {
  const results = [];
  for (const m of migrations) {
    const ts = migrationTimestamp(m.name);
    if (!ts || ts <= after) continue;
    if (m.name in exempt) continue;
    const operations = findDestructiveDdl(m.sql);
    if (operations.length > 0) results.push({ name: m.name, operations });
  }
  return results;
}
