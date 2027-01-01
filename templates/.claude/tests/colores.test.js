#!/usr/bin/env node
/**
 * colores.test.js — ARCH-08 dice lo mismo en el guard y en el linter (HUE-064)
 *
 * La lista de colores prohibidos estaba escrita en cuatro lugares, con dos versiones, y en las dos
 * faltaban los grises: las guías ponen `text-gray-500` como ejemplo de lo prohibido y no lo frenaba
 * nadie. Quedó en dos archivos, uno por árbol. Esto impide que se vuelvan a separar.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const colores = require('../hooks/lib/colores.js');

const TEMPLATES = path.resolve(__dirname, '..', '..');

/** La definición del linter: bajo `boilerplate/` en el repo, en `scripts/` en el proyecto. */
function delLinter() {
  for (const base of [path.join(TEMPLATES, 'boilerplate'), TEMPLATES]) {
    const p = path.join(base, 'scripts', 'lib', 'hardcoded-colors.js');
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf-8');
  }
  return null;
}

/** El valor de `export const NOMBRE = 'a|b' + '|c';`, sin ejecutar el módulo (es ESM). */
function lista(fuente, nombre) {
  const m = fuente.match(new RegExp(`export const ${nombre} =([\\s\\S]*?);`));
  assert.ok(m, `el linter ya no declara ${nombre}`);
  return [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]).join('');
}

describe('HUE-064 — una sola definición, en dos archivos', () => {
  for (const [nombre, valor] of [
    ['COLOR_UTILITIES', colores.UTILIDADES],
    ['COLOR_SIDES', colores.LADOS],
    ['PALETTE_FAMILIES', colores.FAMILIAS],
  ]) {
    test(`${nombre} coincide con la del linter`, () => {
      const fuente = delLinter();
      assert.ok(fuente, 'no se encontró scripts/lib/hardcoded-colors.js');
      assert.equal(valor, lista(fuente, nombre));
    });
  }
});

describe('coloresDePaleta', () => {
  test('los grises también', () => {
    assert.deepEqual(colores.coloresDePaleta('<p class="text-xs text-gray-500 uppercase">'), ['text-gray-500']);
    assert.deepEqual(colores.coloresDePaleta('@apply border-t-zinc-200 bg-slate-50;'), ['border-t-zinc-200', 'bg-slate-50']);
  });

  test('un token del proyecto o una variable de otra librería, no', () => {
    assert.deepEqual(colores.coloresDePaleta('<p class="text-text-muted bg-surface">'), []);
    assert.deepEqual(colores.coloresDePaleta('--x-surface-500: var(--x-zinc-500);'), []);
    assert.deepEqual(colores.coloresDePaleta(undefined), []);
  });
});
