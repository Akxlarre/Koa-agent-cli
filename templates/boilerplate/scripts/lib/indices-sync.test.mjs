/**
 * indices-sync.test.mjs — el auto-indexer, corrido de verdad sobre un proyecto mínimo.
 *
 * HUE-036: STORES.md figuraba entre los auto-generados y el script no lo escribía.
 */

import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const SCRIPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULOS = path.resolve(
  path.dirname(createRequire(import.meta.url).resolve('typescript/package.json')), '..');

const creados = [];
afterEach(() => { while (creados.length) fs.rmSync(creados.pop(), { recursive: true, force: true }); });

function proyecto(archivos) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-idx-'));
  creados.push(raiz);
  fs.writeFileSync(path.join(raiz, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(MODULOS, path.join(raiz, 'node_modules'), 'junction');
  fs.cpSync(SCRIPTS, path.join(raiz, 'scripts'), { recursive: true });
  escribir(raiz, archivos);
  return raiz;
}

function escribir(raiz, archivos) {
  for (const [rel, contenido] of Object.entries(archivos)) {
    const full = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, contenido);
  }
}

function indexar(raiz) {
  const r = spawnSync(process.execPath, ['scripts/indices-sync.js'], { cwd: raiz, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
}

const leer = (raiz, rel) => fs.readFileSync(path.join(raiz, rel), 'utf-8');
const VACIO = '# Stores\n<!-- AUTO-GENERATED:BEGIN -->\n<!-- AUTO-GENERATED:END -->\n\n## Escrito a mano\n';

const STORE = `
interface PedidosState { items: Pedido[]; isLoading: boolean }
const initialState: PedidosState = { items: [], isLoading: false };

export const PedidosStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => ({
    total: computed(() => store.items().length),
  })),
  withMethods((store, repo = inject(PedidosRepository)) => ({
    async cargar(): Promise<void> { patchState(store, { isLoading: true }); },
    limpiar: () => patchState(store, initialState),
  })),
);
`;

describe('STORES.md sale de core/state/', () => {
  test('lista el store con su estado, sus computed y sus métodos', () => {
    const raiz = proyecto({
      'indices/STORES.md': VACIO,
      'src/app/core/state/pedidos.store.ts': STORE,
    });
    indexar(raiz);

    const md = leer(raiz, 'indices/STORES.md');
    assert.ok(md.includes(
      '| `PedidosStore` | `items`, `isLoading` | `total` | `cargar`, `limpiar` '
      + '| `src/app/core/state/pedidos.store.ts` |'), md);
    assert.match(md, /## Escrito a mano/, 'lo de afuera de los marcadores no se toca');
  });

  test('entiende el estado en línea y las funciones con return', () => {
    const raiz = proyecto({
      'indices/STORES.md': VACIO,
      'src/app/core/state/filtro.store.ts': `
        export const FiltroStore = signalStore(
          withState<Filtro>({ texto: '' }),
          withMethods((store) => {
            const limpio = (t: string) => t.trim();
            return { buscar(t: string) { patchState(store, { texto: limpio(t) }); } };
          }),
        );`,
    });
    indexar(raiz);
    assert.match(leer(raiz, 'indices/STORES.md'), /\| `FiltroStore` \| `texto` \| — \| `buscar` \|/);
  });

  test('la segunda corrida usa la caché y da lo mismo; un store borrado se va', () => {
    const raiz = proyecto({
      'indices/STORES.md': VACIO,
      'src/app/core/state/pedidos.store.ts': STORE,
    });
    indexar(raiz);
    const primera = leer(raiz, 'indices/STORES.md');
    indexar(raiz);
    assert.equal(leer(raiz, 'indices/STORES.md'), primera);

    fs.rmSync(path.join(raiz, 'src/app/core/state/pedidos.store.ts'));
    indexar(raiz);
    assert.doesNotMatch(leer(raiz, 'indices/STORES.md'), /PedidosStore/);
  });
});
