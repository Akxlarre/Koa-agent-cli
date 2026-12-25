/**
 * Pruebas de ARCH-35 (.agents/ desfasado respecto de .claude/).
 *
 *   node --test scripts/lib/agents-mirror.test.mjs
 *
 * Cubre las dos direcciones: que detecte cada forma de desfase, y que NO marque como
 * desfasado un espejo correcto (incluido el caso CRLF/LF, que en Windows es lo normal).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ALWAYS_ON, MIRRORS, diffMirror, expectedMirror, readTree, sameContent, toAntigravityRule,
} from './agents-mirror.js';

const b = (s) => Buffer.from(s, 'utf8');
const files = (obj) => new Map(Object.entries(obj).map(([k, v]) => [k, b(v)]));

test('espejo idéntico → sin diferencias', () => {
  const src = files({ 'facades.md': 'a\nb\n', 'sdd/SKILL.md': 'x' });
  assert.deepEqual(diffMirror(src, files({ 'facades.md': 'a\nb\n', 'sdd/SKILL.md': 'x' })), {
    missing: [], stale: [], orphan: [],
  });
});

test('texto con CRLF vs LF no es un desfase; en un binario sí', () => {
  assert.equal(sameContent('facades.md', b('a\r\nb\r\n'), b('a\nb\n')), true);
  assert.equal(sameContent('assets/hero.png', b('a\r\nb'), b('a\nb')), false);
});

test('regla cambiada en .claude → stale', () => {
  const r = diffMirror(files({ 'facades.md': 'nueva' }), files({ 'facades.md': 'vieja' }));
  assert.deepEqual(r.stale, ['facades.md']);
});

test('regla nueva sin copiar → missing', () => {
  const r = diffMirror(files({ 'a.md': '1', 'b.md': '2' }), files({ 'a.md': '1' }));
  assert.deepEqual(r.missing, ['b.md']);
});

test('regla borrada en .claude → orphan', () => {
  const r = diffMirror(files({ 'a.md': '1' }), files({ 'a.md': '1', 'vieja.md': '0' }));
  assert.deepEqual(r.orphan, ['vieja.md']);
});

test('los espejos cubren reglas y skills, y solo las reglas se traducen', () => {
  assert.deepEqual(MIRRORS.map((m) => m.mirror), ['.agents/rules', '.agents/skills']);
  assert.deepEqual(MIRRORS.map((m) => Boolean(m.transform)), [true, false]);
});

test('readTree: rutas con "/" y un directorio inexistente es un árbol vacío', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-mirror-'));
  try {
    fs.mkdirSync(path.join(dir, 'sdd'));
    fs.writeFileSync(path.join(dir, 'sdd', 'SKILL.md'), 'x');
    assert.deepEqual([...readTree(dir).keys()], ['sdd/SKILL.md']);
    assert.equal(readTree(path.join(dir, 'no-existe')).size, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ── La traducción de reglas ─────────────────────────────────────────────────
//
// Antigravity descarta en silencio la regla que no trae un `trigger:` válido: con la copia
// byte a byte no cargaba ninguna, y ARCH-35 daba el espejo por bueno.

const REGLA = `---
enforcement: mecanizada  # ARCH-13
paths:
  - "supabase/**"
  - "src/app/core/services/supabase*"
---

# Reglas de Base de Datos (Supabase)

Cuerpo.
`;

test('con `paths:` → model_decision, y la descripción dice qué es y cuándo abrirla', () => {
  assert.equal(toAntigravityRule(REGLA, 'database.md'), `---
trigger: model_decision
description: "Reglas de Base de Datos (Supabase). Léela antes de leer o editar: supabase/**, src/app/core/services/supabase*"
---

# Reglas de Base de Datos (Supabase)

Cuerpo.
`);
});

test('una regla de ALWAYS_ON va entera aunque tenga `paths:`', () => {
  for (const nombre of ALWAYS_ON) {
    assert.match(toAntigravityRule(REGLA, nombre), /^---\ntrigger: always_on\n---\n\n# Reglas/);
  }
});

test('sin `paths:` → always_on: en Claude Code esa regla también se carga siempre', () => {
  assert.equal(toAntigravityRule('# Mi regla\n\nCuerpo.\n', 'mia.md'),
    '---\ntrigger: always_on\n---\n\n# Mi regla\n\nCuerpo.\n');
  assert.equal(toAntigravityRule('---\nenforcement: social\n---\n\n# Mi regla\n', 'mia.md'),
    '---\ntrigger: always_on\n---\n\n# Mi regla\n');
});

test('una regla que ya trae `trigger:` decide por sí misma', () => {
  const propia = '---\ntrigger: manual\npaths:\n  - "a/**"\n---\n\n# Propia\n';
  assert.equal(toAntigravityRule(propia, 'architecture.md'), propia);
});

test('las claves propias de una regla se conservan, y su descripción gana', () => {
  const t = toAntigravityRule(
    '---\ndescription: La mía\npaths:\n  - "a/**"\nautor: ana\n---\n\n# Propia\n', 'propia.md');
  assert.equal(t, '---\ntrigger: model_decision\ndescription: La mía\nautor: ana\n---\n\n# Propia\n');
});

test('comillas y barras del título no rompen el YAML de la descripción', () => {
  const t = toAntigravityRule('---\npaths:\n  - "a/**"\n---\n\n# Usa "x" y C:\\y\n', 'x.md');
  assert.match(t, /^description: "Usa \\"x\\" y C:\\\\y\. Léela/m);
});

test('CRLF y LF dan la misma traducción', () => {
  assert.equal(toAntigravityRule(REGLA.replace(/\n/g, '\r\n'), 'database.md'),
    toAntigravityRule(REGLA, 'database.md'));
});

test('el espejo traducido está al día; la copia byte a byte, desfasada', () => {
  const src = files({ 'database.md': REGLA });
  const traducido = new Map([['database.md', expectedMirror('database.md', b(REGLA), toAntigravityRule)]]);
  assert.deepEqual(diffMirror(src, traducido, toAntigravityRule).stale, []);
  assert.deepEqual(diffMirror(src, src, toAntigravityRule).stale, ['database.md']);
});

test('un archivo que no es texto no pasa por la traducción', () => {
  const png = Buffer.from([0x89, 0x50, 0xff, 0x00]);
  assert.equal(expectedMirror('hero.png', png, toAntigravityRule), png);
});
