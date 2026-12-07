/**
 * Pruebas de ARCH-34.
 *
 *   node --test scripts/lib/transition-shorthand-tokens.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  findShorthandTransitionTokens,
  findShorthandUtilityUsages,
} from './transition-shorthand-tokens.js';

const css = `
:root {
  /* --transition-comentado: color 150ms ease; */
  --transition-color:
    color var(--duration-fast) var(--ease-standard),
    background-color var(--duration-fast) var(--ease-standard);
  --transition-literal: opacity 0.2s ease;
  --transition-props: color, background-color;
  --duration-fast: 150ms;
  --ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
  --card-hover-lift-y: -2px;
}
`;
const tokens = findShorthandTransitionTokens(css);
const usages = (src) => findShorthandUtilityUsages(src, tokens).map((u) => u.sample);

test('detecta un shorthand con token de duración', () => {
  assert.ok(tokens.has('--transition-color'));
});
test('detecta un shorthand con duración literal', () => {
  assert.ok(tokens.has('--transition-literal'));
});
test('una lista de propiedades no es shorthand', () => {
  assert.ok(!tokens.has('--transition-props'));
});
test('ignora los tokens comentados', () => {
  assert.ok(!tokens.has('--transition-comentado'));
});
test('un valor sin duración no es shorthand', () => {
  assert.ok(!tokens.has('--card-hover-lift-y'));
});

test('marca transition-(--token) en un class', () => {
  assert.deepEqual(usages('<a class="px-4 transition-(--transition-color) hover:bg-x">'), [
    'transition-(--transition-color)',
  ]);
});
test('marca transition-[var(--token)]', () => {
  assert.deepEqual(usages('class="transition-[var(--transition-literal)] p-2"'), [
    'transition-[var(--transition-literal)]',
  ]);
});
test('marca con variante delante', () => {
  assert.equal(usages('class="md:transition-(--transition-color)"').length, 1);
});
test('no marca la propiedad arbitraria', () => {
  assert.equal(usages('class="[transition:var(--transition-color)]"').length, 0);
});
test('no marca transition-(--lista-de-propiedades)', () => {
  assert.equal(usages('class="transition-(--transition-props)"').length, 0);
});
test('no marca transition-colors', () => {
  assert.equal(usages('class="transition-colors duration-150"').length, 0);
});
test('no marca SCSS transition: var(--token)', () => {
  assert.equal(usages('  transition: var(--transition-color);').length, 0);
});
test('reporta la línea', () => {
  assert.equal(
    findShorthandUtilityUsages('a\nb class="transition-(--transition-color)"', tokens)[0]?.line,
    2,
  );
});
