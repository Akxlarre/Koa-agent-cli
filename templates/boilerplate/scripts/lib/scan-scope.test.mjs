/**
 * HUE-080 — el linter no puede aprobar código que no abrió.
 *
 * `node --test scripts/lib/scan-scope.test.mjs`
 */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { medirAlcance } from './scan-scope.js';

const CAPAS = ['core', 'features', 'shared', 'layout'];
const creados = [];
afterEach(() => { for (const d of creados.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

function proyecto(...archivos) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-alcance-'));
  creados.push(dir);
  for (const rel of archivos) {
    fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), 'export {};\n');
  }
  return dir;
}

describe('qué queda fuera de lo que recorre el linter', () => {
  test('con las capas de Koa, nada: los specs y los archivos sueltos de src/app no cuentan', () => {
    const r = medirAlcance(proyecto('src/app/app.routes.ts', 'src/app/core/a.service.ts', 'src/app/core/a.service.spec.ts'), CAPAS);
    assert.deepEqual(r, { revisados: 1, afuera: [], hayAfuera: false });
  });

  test('una app anterior a Koa, con sus propias carpetas', () => {
    const r = medirAlcance(proyecto('src/app/clientes/lista/lista.component.ts', 'src/app/clientes/x.ts', 'src/app/shared/b.ts'), CAPAS);
    assert.deepEqual(r, { revisados: 1, afuera: [{ carpeta: 'src/app/clientes', archivos: 2 }], hayAfuera: true });
  });

  test('un workspace: cada app y cada librería por su nombre, sin dependencias ni compilados', () => {
    const r = medirAlcance(proyecto('projects/admin/src/app/a.ts', 'libs/ui/b.ts', 'libs/ui/node_modules/x/c.ts', 'apps/web/dist/d.ts'), CAPAS);
    assert.deepEqual(r.afuera, [{ carpeta: 'projects/admin', archivos: 1 }, { carpeta: 'libs/ui', archivos: 1 }]);
    assert.equal(r.revisados, 0);
  });

  test('una carpeta vacía o con solo specs no se nombra', () => {
    assert.equal(medirAlcance(proyecto('src/app/viejo/a.spec.ts', 'src/app/otra/leeme.md'), CAPAS).hayAfuera, false);
  });
});
