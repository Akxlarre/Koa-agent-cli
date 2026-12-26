/**
 * Pruebas de ARCH-36.
 *
 *   node --test scripts/lib/versioned-credentials.test.mjs
 *
 * Los valores de ejemplo se arman por concatenación: este archivo no debe disparar la regla que
 * prueba, ni la de nadie que lo lea buscando credenciales.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findCredentialLiterals, isServerKey, isUnitTestFixture, isLocalState, compareCredentialCounts } from './versioned-credentials.js';

const valor = ['Prueba', '2024', 'x'].join('');

test('una contraseña en prosa con un valor mixto se detecta, sin copiar el valor', () => {
  const hits = findCredentialLiterals(`Usuario demo\nContraseña: \`${valor}\`\n`);
  assert.deepEqual(hits, [{ line: 2 }]);
});

test('rutas, variables de entorno y palabras sueltas no son credenciales', () => {
  const texto = [
    'password: `src/app/auth/login.ts`',
    'password se lee de `E2E_USER_PASSWORD`',
    "password: 'placeholder'",
    "password = process.env.X // 'fix-123abc'",
  ].join('\n');
  assert.deepEqual(findCredentialLiterals(texto), []);
});

test('sin la palabra contraseña en la línea no hay hallazgo', () => {
  assert.deepEqual(findCredentialLiterals(`token: '${valor}'`), []);
});

const jwt = (datos) => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify(datos)).toString('base64url'), 'x'.repeat(43)].join('.');
const secreta = ['sb', 'secret', 'a1B2c3D4e5F6g7H8i9J0k1_m2n3o4p5'].join('_');

test('la clave de servidor de Supabase se detecta sin que la línea diga «contraseña»', () => {
  assert.deepEqual(findCredentialLiterals(`const c = createClient(url, '${secreta}');`), [{ line: 1 }]);
  assert.deepEqual(findCredentialLiterals(`KEY=${jwt({ iss: 'supabase', ref: 'abc', role: 'service_role' })}`), [{ line: 1 }]);
});

test('la pública y la de la base local no son un secreto', () => {
  const publica = ['sb', 'publishable', 'a1B2c3D4e5F6g7H8i9J0k1_m2n3o4p5'].join('_');
  assert.deepEqual(findCredentialLiterals([
    `const c = createClient(url, '${publica}');`,
    `KEY=${jwt({ iss: 'supabase', ref: 'abc', role: 'anon' })}`,
    `KEY=${jwt({ iss: 'supabase-demo', role: 'service_role' })}`,
    'La clave empieza con `sb_secret_` y no se escribe en el repo.',
  ].join('\n')), []);
  assert.equal(isServerKey('your-anon-key-here'), false);
});

test('los specs unitarios son fixtures; los e2e no', () => {
  assert.equal(isUnitTestFixture('src/app/core/x.spec.ts'), true);
  assert.equal(isUnitTestFixture('supabase/functions/x/index.test.ts'), true);
  assert.equal(isUnitTestFixture('e2e/login.spec.ts'), false);
});

test('el estado local del harness no es un archivo versionado (HUE-040)', () => {
  assert.equal(isLocalState('.claude/temp/indices-cache.json'), true);
  assert.equal(isLocalState('.claude\\temp\\indices-cache.json'), true);
  assert.equal(isLocalState('.claude/skills/verify/SKILL.md'), false);
});

test('trinquete: archivo nuevo o una más es regresión; menos es limpieza', () => {
  const r = compareCredentialCounts({ 'a.md': 1, 'b.md': 3 }, { 'b.md': 2, 'c.md': 1 });
  assert.deepEqual(r.regressions.map((x) => x.file), ['a.md', 'b.md']);
  assert.deepEqual(r.cleaned.map((x) => x.file), ['c.md']);
});
