import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { archivosDe, zonaDe, zonasRepetidas } from './zonas-repetidas.js';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'zonas-repetidas.mjs');
const track = (id, rutas, status = 'done') => ({
  id,
  contenido: `# Fix: x\n> id: ${id}\n> status: ${status}\n\n## Cambio\n${rutas.map((r) => `- **Archivo:** \`${r}\` — algo`).join('\n')}\n`,
});

describe('zonaDe', () => {
  for (const [ruta, zona] of [
    ['src/app/features/ventas/caja/caja.component.ts', 'src/app/features/ventas'],
    ['src/app/core/facades/ventas.facade.ts', 'src/app/core/facades/ventas.facade.ts'],
    ['src/app/core/facades/ventas.facade.spec.ts', 'src/app/core/facades/ventas.facade.ts'],
    ['src/app/core/facades/ventas.facade.ts:42', 'src/app/core/facades/ventas.facade.ts'],
    ['./src/app/shared/x/x.component.scss', 'src/app/shared/x/x.component.ts'],
    ['src\\app\\features\\ventas\\a.ts', 'src/app/features/ventas'],
  ]) test(ruta, () => assert.equal(zonaDe(ruta), zona));
});

describe('zonasRepetidas', () => {
  test('tres tracks cerrados en la misma feature, en archivos distintos', () => {
    const r = zonasRepetidas(['a', 'b', 'c'].map((x, i) => track(`fix-00${i + 1}`, [`src/app/features/ventas/${x}.ts`])));
    assert.deepEqual(r.zonas, [{ zona: 'src/app/features/ventas', tracks: ['fix-001', 'fix-002', 'fix-003'] }]);
  });

  test('un track que toca tres archivos de la zona cuenta una vez', () => {
    const r = zonasRepetidas([track('fix-001', ['a', 'b', 'c'].map((x) => `src/app/features/ventas/${x}.ts`))]);
    assert.deepEqual(r.zonas, []);
  });

  test('el que sigue abierto no cuenta', () => {
    const uno = (id, s) => track(id, ['src/app/features/ventas/a.ts'], s);
    const r = zonasRepetidas([uno('fix-001'), uno('fix-002'), uno('fix-003', 'in_progress')]);
    assert.equal(r.cerrados, 2);
    assert.deepEqual(r.zonas, []);
  });

  test('la ruta de la plantilla no es una zona, y ese track se nombra', () => {
    const r = zonasRepetidas([1, 2, 3].map((n) => track(`fix-00${n}`, ['ruta/al/archivo.ts'])));
    assert.deepEqual(r.zonas, []);
    assert.deepEqual(r.sinArchivo, ['fix-001', 'fix-002', 'fix-003']);
  });

  test('no toma por archivo el código que nombra la descripción', () => {
    assert.deepEqual(archivosDe('- **Archivo:** `src/a.ts` — cambia `signal()` por `src/b.ts`'), ['src/a.ts']);
  });
});

/** Si los comandos cambian su plantilla, este script dejaría de contar sin decir nada. */
test('lee las plantillas que escriben /fix-new y /hotfix', (t) => {
  const aqui = path.dirname(SCRIPT);
  const comandos = [path.resolve(aqui, '..', '.claude', 'commands'), path.resolve(aqui, '..', '..', '.claude', 'commands')]
    .find((d) => fs.existsSync(path.join(d, 'fix-new.md')));
  if (!comandos) return t.skip('este proyecto sacó los comandos del SDD');
  for (const c of ['fix-new.md', 'hotfix.md']) {
    const plantilla = /```markdown\n([\s\S]+?)```/.exec(fs.readFileSync(path.join(comandos, c), 'utf8'))[1]
      .replace('in_progress', 'done').replaceAll('ruta/al/', 'src/app/features/ventas/');
    const r = zonasRepetidas([1, 2, 3].map((n) => ({ id: `t-${n}`, contenido: plantilla })));
    assert.equal(r.zonas[0]?.zona, 'src/app/features/ventas', c);
  }
});

describe('el comando', () => {
  const creados = [];
  after(() => creados.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const correr = (archivos) => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-zonas-'));
    creados.push(raiz);
    for (const [rel, txt] of Object.entries(archivos)) {
      fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
      fs.writeFileSync(path.join(raiz, rel), txt);
    }
    const r = spawnSync(process.execPath, [SCRIPT], { cwd: raiz, encoding: 'utf8' });
    return { exit: r.status, salida: r.stdout + r.stderr };
  };

  test('sin specs/ no hace nada', () => assert.deepEqual(correr({}), { exit: 0, salida: 'Sin specs/: no hay fixes que contar.\n' }));

  test('junta fixes y hotfixes, también los de las rutas viejas', () => {
    const txt = (id) => track(id, ['src/app/features/ventas/a.ts']).contenido;
    const { exit, salida } = correr({
      'specs/fixes/fix-001-a/fix.md': txt('fix-001-a'),
      'specs/hotfixes/hotfix-001-b/hotfix.md': txt('hotfix-001-b'),
      'specs/fix-002-c/fix.md': txt('fix-002-c'),
      'specs/fixes/hotfixes/hotfix-002-d/hotfix.md': txt('hotfix-002-d'),
    });
    assert.equal(exit, 0);
    assert.match(salida, /src\/app\/features\/ventas — 4 arreglos/);
  });
});
