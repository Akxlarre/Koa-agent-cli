/**
 * Pruebas de ARCH-52.
 *
 *   node --test scripts/lib/content-projection.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findRepeatedSlots } from './content-projection.js';

test('uno por rama: el primero queda vacío', () => {
  const template = '@if (compact()) { <div><ng-content /></div> } @else { <section><ng-content></ng-content></section> }';
  assert.deepEqual(findRepeatedSlots(template), [{ slot: '', times: 2 }]);
});

test('el mismo select dos veces, con o sin comillas simples', () => {
  const template = `<ng-content select="[actions]" /><ng-content select='[actions]' /><ng-content />`;
  assert.deepEqual(findRepeatedSlots(template), [{ slot: '[actions]', times: 2 }]);
});

test('select="*" es lo mismo que no ponerlo', () => {
  assert.deepEqual(findRepeatedSlots('<ng-content select="*" /><ng-content />'), [{ slot: '', times: 2 }]);
});

test('destinos distintos, uno solo o en un comentario: no hay nada que decir', () => {
  assert.deepEqual(findRepeatedSlots('<ng-content select="[icon]" /><ng-content select="[actions]" /><ng-content />'), []);
  assert.deepEqual(findRepeatedSlots('<!-- <ng-content /> --><ng-content />'), []);
  // Un solo <ng-content> en un <ng-template>, puesto en las dos ramas: es el arreglo.
  assert.deepEqual(findRepeatedSlots(
    '<ng-template #body><ng-content /></ng-template>@if (a) { <ng-container [ngTemplateOutlet]="body" /> }'
    + ' @else { <ng-container [ngTemplateOutlet]="body" /> }'), []);
});
