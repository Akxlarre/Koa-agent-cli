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

import { diffMirror, sameContent, readTree, MIRRORS } from './agents-mirror.js';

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

test('los espejos cubren reglas y skills', () => {
  assert.deepEqual(MIRRORS.map((m) => m.mirror), ['.agents/rules', '.agents/skills']);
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
