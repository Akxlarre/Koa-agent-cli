/**
 * Pruebas de ARCH-45 y ARCH-46.
 *
 *   node --test scripts/lib/harness-scope.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractRepoPaths, findMissingReferences, parseScopeTable, findScopeGaps } from './harness-scope.js';

test('ARCH-45: rutas citadas entre backticks, sin duplicados', () => {
  const md = '| a | `src/app/x.ts` | `src/app/x.ts` | `npm run lint` | `docs/y.md` |';
  assert.deepEqual(extractRepoPaths(md), ['src/app/x.ts', 'docs/y.md']);
  assert.deepEqual(findMissingReferences(md, (p) => p === 'docs/y.md'), ['src/app/x.ts']);
});

test('ARCH-46: pieza sin fila, fila vencida y alcance inventado', () => {
  const table = parseScopeTable([
    '| Pieza | Alcance | Nota |',
    '|---|---|---|',
    '| `rules/a.md` | blueprint | x |',
    '| `rules/b.md` | genérico | x |',
    '| `skills/vieja` | proyecto | x |',
  ].join('\n'));
  const gaps = findScopeGaps(['rules/a.md', 'rules/b.md', 'AP-001'], table);
  assert.deepEqual(gaps.missing, ['AP-001']);
  assert.deepEqual(gaps.stale, ['skills/vieja']);
  assert.deepEqual(gaps.invalid, [{ id: 'rules/b.md', scope: 'genérico' }]);
});
