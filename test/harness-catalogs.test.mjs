/**
 * El payload nace en verde para ARCH-36, ARCH-45 y ARCH-46.
 *
 * Esas tres reglas miran archivos que escribe Koa, no el proyecto: las guías y skills
 * (credenciales), `docs/PATTERNS.md` (rutas citadas) y `docs/HARNESS-SCOPE.md` (una fila por
 * regla, antipatrón y skill). Si Koa agrega un skill sin su fila, TODO proyecto generado falla
 * `lint:arch` el primer día, por algo que su autor no hizo. Este test lo atrapa acá, donde se
 * hizo.
 *
 * Usa los mismos detectores que el linter (`scripts/lib/*`), sin cargar `typescript`: corre en
 * la suite del CLI y no depende de HUE-018.
 *
 * `node --test test/harness-catalogs.test.mjs`
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = path.join(RAIZ, 'templates');
const LIB = path.join(T, 'boilerplate', 'scripts', 'lib');

const { findMissingReferences, parseScopeTable, findScopeGaps } = await import(path.join(LIB, 'harness-scope.js'));
const { findCredentialLiterals } = await import(path.join(LIB, 'versioned-credentials.js'));

/** Dónde queda cada ruta citada en un proyecto generado: harness en la raíz, src/ del boilerplate. */
function existeEnProyecto(rel) {
  return fs.existsSync(path.join(T, rel)) || fs.existsSync(path.join(T, 'boilerplate', rel));
}

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      if (name !== 'node_modules') walk(full, out);
    } else out.push(full);
  }
  return out;
}

test('ARCH-45: docs/PATTERNS.md cita solo archivos que el proyecto generado tiene', () => {
  const md = fs.readFileSync(path.join(T, 'docs', 'PATTERNS.md'), 'utf8');
  assert.deepEqual(findMissingReferences(md, existeEnProyecto), []);
});

test('ARCH-46: cada regla, antipatrón y skill del payload tiene su fila de alcance', () => {
  const piezas = [
    ...fs.readdirSync(path.join(T, '.claude', 'rules')).filter((f) => f.endsWith('.md')).map((f) => `rules/${f}`),
    ...[...fs.readFileSync(path.join(T, 'indices', 'ANTI-PATTERNS.md'), 'utf8').matchAll(/^##+ (AP-\d+)\b/gm)].map((m) => m[1]),
    ...fs.readdirSync(path.join(T, '.claude', 'skills'))
      .filter((n) => fs.statSync(path.join(T, '.claude', 'skills', n)).isDirectory())
      .map((n) => `skills/${n}`),
  ];
  const tabla = parseScopeTable(fs.readFileSync(path.join(T, 'docs', 'HARNESS-SCOPE.md'), 'utf8'));
  assert.deepEqual(findScopeGaps([...new Set(piezas)], tabla), { missing: [], stale: [], invalid: [] });
});

test('DUP-003: ningún índice que regenera el script le pide al agente que lo llene a mano', () => {
  const dir = path.join(T, 'indices');
  const contradicen = fs.readdirSync(dir)
    .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')])
    .filter(([, md]) => md.includes('<!-- AUTO-GENERATED:BEGIN -->'))
    // Solo el encabezado: es lo que Session Start inyecta en cada sesión.
    .filter(([, md]) => /DEBE (usar sus herramientas|registrar|agregar)|<memory_update>/.test(md.split('AUTO-GENERATED:BEGIN')[0]))
    .map(([f]) => f);
  assert.deepEqual(contradicen, []);
});

test('ARCH-36: ninguna guía, skill o doc del payload trae una credencial escrita', () => {
  const TEXTO = /\.(?:md|mdc|ts|js|cjs|json|html|sql|toml)$/;
  const hallazgos = [];
  for (const file of walk(T)) {
    const rel = path.relative(T, file).split(path.sep).join('/');
    // Los detectores y sus casos de ejemplo, y los specs unitarios, quedan fuera igual que en el linter.
    if (!TEXTO.test(rel) || rel.startsWith('boilerplate/scripts/') || rel.endsWith('.spec.ts')) continue;
    if (findCredentialLiterals(fs.readFileSync(file, 'utf8')).length > 0) hallazgos.push(rel);
  }
  assert.deepEqual(hallazgos, []);
});
