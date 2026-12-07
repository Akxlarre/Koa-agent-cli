/**
 * Pruebas de ARCH-42 y ARCH-43.
 *
 *   node --test scripts/lib/pattern-guards.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scopeSignalsWithoutGuard, swrGaps } from './pattern-guards.js';

test('ARCH-42: lee la señal de alcance y no crea guard', () => {
  const src = 'async load() { const id = this.ctx.activeWorkspaceId(); }';
  assert.deepEqual(scopeSignalsWithoutGuard(src, ['activeWorkspaceId']), ['activeWorkspaceId']);
});

test('ARCH-42: con guard, sin lista o con la señal solo en un comentario, pasa', () => {
  const conGuard = 'private g = createRequestGuard(); load() { this.ctx.activeWorkspaceId(); }';
  assert.deepEqual(scopeSignalsWithoutGuard(conGuard, ['activeWorkspaceId']), []);
  assert.deepEqual(scopeSignalsWithoutGuard('this.ctx.activeWorkspaceId()', []), []);
  assert.deepEqual(scopeSignalsWithoutGuard('// this.ctx.activeWorkspaceId()', ['activeWorkspaceId']), []);
});

test('ARCH-43: initialize() propio sin las piezas de SWR', () => {
  assert.deepEqual(swrGaps('async initialize() { await this.load(); }'), ['_initialized', 'refreshSilently']);
  assert.deepEqual(
    swrGaps('private _initialized = false;\noverride async initialize() {}\nrefreshSilently() {}'),
    [],
  );
});

test('ARCH-43: sin initialize() propio (hereda el de BaseFacade) no hay nada que pedir', () => {
  assert.deepEqual(swrGaps('export class X extends BaseFacade<T> { protected fetchData() {} }'), []);
});
