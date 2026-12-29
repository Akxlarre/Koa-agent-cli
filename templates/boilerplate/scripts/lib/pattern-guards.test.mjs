/**
 * Pruebas de ARCH-42 y ARCH-43.
 *
 *   node --test scripts/lib/pattern-guards.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scopeSignalsWithoutGuard, swrGaps, hasGridWithoutFillScreen } from './pattern-guards.js';

test('ARCH-42: lee la señal de alcance y no declara de qué consulta son los datos', () => {
  const src = 'async load() { const id = this.ctx.activeWorkspaceId(); }';
  assert.deepEqual(scopeSignalsWithoutGuard(src, ['activeWorkspaceId']), ['activeWorkspaceId']);
});

test('ARCH-42: con queryKey(), pasa', () => {
  const src = 'protected override queryKey() { return this.ctx.activeWorkspaceId(); }';
  assert.deepEqual(scopeSignalsWithoutGuard(src, ['activeWorkspaceId']), []);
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

test('ARCH-43: extender el de BaseFacade con super.initialize() hereda las piezas (swr-pattern.md, Realtime)', () => {
  const realtime = `override async initialize(): Promise<void> {
    this.cerrarCanal ??= this.repo.onChange(() => this.refreshSilently());
    await super.initialize();
  }`;
  assert.deepEqual(swrGaps(realtime), []);
});

test('ARCH-47: grilla bento sin modificador de pantalla completa', () => {
  assert.equal(hasGridWithoutFillScreen('<section class="bento-grid" appBentoReveal>'), true);
  assert.equal(hasGridWithoutFillScreen('<section class="bento-grid bento-grid--fill-screen-kpi">'), false);
  // Una grilla interna sin modificador junto a la raíz app-like: la página cumple.
  assert.equal(hasGridWithoutFillScreen('<section class="bento-grid bento-grid--fill-screen"><div class="bento-grid">'), false);
  assert.equal(hasGridWithoutFillScreen('<!-- <section class="bento-grid"> -->'), false);
  assert.equal(hasGridWithoutFillScreen('<div class="bento-hero">'), false);
});
