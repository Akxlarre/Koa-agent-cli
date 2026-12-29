/**
 * indices-sync.test.mjs — el auto-indexer, corrido de verdad sobre un proyecto mínimo.
 *
 * HUE-036: STORES.md figuraba entre los auto-generados y el script no lo escribía.
 * HUE-051: los nombres salían de buscar en el texto, y los ejemplos de los comentarios contaban.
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

describe('los nombres salen del código, no de sus comentarios', () => {
  const indice = (titulo) => `# ${titulo}\n<!-- AUTO-GENERATED:BEGIN -->\n<!-- AUTO-GENERATED:END -->\n`;

  test('un ejemplo en el comentario de la clase base no figura como un Facade', () => {
    const raiz = proyecto({
      'indices/FACADES.md': indice('Facades'),
      'src/app/core/facades/base.facade.ts': `
        /**
         * Uso:
         * export class ProductosFacade extends BaseFacade<Producto[]> {
         *   private repo = inject(ProductosRepository);
         * }
         */
        export abstract class BaseFacade<T> {
          protected readonly _data = signal<T | null>(null);
          readonly data = this._data.asReadonly();
          readonly hasData = computed(() => this._data() !== null);
          protected abstract fetchData(): Promise<T>;
          async initialize(): Promise<void> {}
        }`,
    });
    indexar(raiz);

    const md = leer(raiz, 'indices/FACADES.md');
    assert.doesNotMatch(md, /ProductosFacade|ProductosRepository/);
    assert.ok(md.includes('| `BaseFacade` | `data`, `hasData` | `initialize` | — '), md);
  });

  test('de un Facade dice qué se puede leer, qué se puede hacer y de quién hereda', () => {
    const raiz = proyecto({
      'indices/FACADES.md': indice('Facades'),
      'src/app/core/facades/pedidos.facade.ts': `
        export class PedidosFacade extends BaseFacade<Pedido[]> {
          private repo = inject(PedidosRepository);
          private readonly aviso = inject<Aviso>(Aviso, { optional: true });
          private readonly _filtro = signal('');
          readonly filtro = this._filtro.asReadonly();
          protected override async fetchData() { return this.repo.findAll(); }
          async anular(id: string): Promise<boolean> { return true; }
        }`,
    });
    indexar(raiz);
    assert.ok(leer(raiz, 'indices/FACADES.md').includes(
      '| `PedidosFacade` | `filtro` + los de `BaseFacade` | `anular` | `PedidosRepository`, `Aviso` |'),
    leer(raiz, 'indices/FACADES.md'));
  });

  test('un componente lleva el nombre que se escribe en la plantilla, con model() y alias', () => {
    const raiz = proyecto({
      'indices/COMPONENTS.md': indice('Componentes'),
      'src/app/shared/components/precio/precio.component.ts': `
        const CONSULTA = { selector: 'otra-cosa' };
        /** <app-precio [viejo]="1" />  viejo = input() */
        @Component({ selector: 'app-precio', template: '<input (focus)="x = input()" />' })
        export class PrecioComponent {
          readonly monto = input.required<number>();
          readonly moneda = input('CLP', { alias: 'en' });
          readonly abierto = model(false);
          readonly guardado = output<void>();
          protected readonly interno = input(0);
        }`,
    });
    indexar(raiz);
    assert.ok(leer(raiz, 'indices/COMPONENTS.md').includes(
      '| `app-precio` | `monto`, `en`, `abierto` | `abiertoChange`, `guardado` |'),
    leer(raiz, 'indices/COMPONENTS.md'));
  });

  test('de un guard, el guard y su tipo; no la función de apoyo que exporta al lado', () => {
    const raiz = proyecto({
      'indices/GUARDS.md': indice('Guards'),
      'src/app/core/guards/sesion.guard.ts': `
        export function volverAlLogin(): UrlTree { return inject(Router).parseUrl('/login'); }
        export const sesionGuard: CanActivateChildFn = () => volverAlLogin();`,
      'src/app/core/guards/rol.guard.ts': `
        export function rolGuard(...roles: string[]): CanMatchFn { return () => true; }`,
    });
    indexar(raiz);
    const md = leer(raiz, 'indices/GUARDS.md');
    assert.ok(md.includes('| `sesionGuard` | `CanActivateChildFn` | `Router` |'), md);
    assert.ok(md.includes('| `rolGuard` | `CanMatchFn` | — |'), md);
  });
});

describe('STYLES.md', () => {
  const raizCon = (scss, plantilla = '') => {
    const raiz = proyecto({
      'indices/STYLES.md': '# Estilos\n<!-- AUTO-GENERATED:BEGIN -->\n<!-- AUTO-GENERATED:END -->\n',
      'src/styles/tokens/_variables.scss': scss,
      'src/app/features/x/x.component.ts': `@Component({ selector: 'app-x', template: \`${plantilla}\` }) export class XComponent {}`,
    });
    indexar(raiz);
    return leer(raiz, 'indices/STYLES.md');
  };

  test('de cada token dice su valor en los dos temas, no el último que encuentra', () => {
    const md = raizCon(
      `:root {\n  --texto: #111111;\n  --radio: 4px;\n  --sombra:\n    0 1px 2px black,\n    0 2px 4px black;\n}\n` +
      `[data-mode="dark"] {\n  --texto: #eeeeee;\n}\n.portada {\n  --texto: white;\n}\n`,
      '<p style="color: var(--texto); border-radius: var(--radio); box-shadow: var(--sombra)"></p>');
    assert.ok(md.includes('| `--texto` | 1 | `#111111` | `#eeeeee` |'), md);
    assert.ok(md.includes('| `--radio` | 1 | `4px` | igual |'), md);
    assert.ok(md.includes('| `--sombra` | 1 | `0 1px 2px black, 0 2px 4px black` | igual |'), md);
  });

  test('lista también las clases que están dentro de un @layer', () => {
    const md = raizCon('.suelta {\n  color: red;\n}\n@layer components {\n  .card {\n    padding: 0;\n    .hija {\n      color: red;\n    }\n  }\n}\n',
      '<div class="card"></div>');
    assert.ok(md.includes('| `.card` | 1 |'), md);
    assert.ok(md.includes('| `.suelta` | — |'), md);
    assert.doesNotMatch(md, /\.hija/);
  });
});
