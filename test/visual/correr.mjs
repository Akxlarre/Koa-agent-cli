/**
 * Pruebas de calidad de las piezas de Koa: cómo se ven, accesibilidad, teclado y movimiento.
 *
 *   npm run test:visual                       crea un proyecto, le suma la galería y la revisa
 *   npm run test:visual -- --proyecto <dir>   usa un proyecto ya creado con --with-e2e
 *   npm run test:visual:aprobar               guarda lo que se ve ahora como referencia
 *
 * Lo demás que se escriba va a Playwright (`-- -g drawer`). Con `--proyecto`, primero copia encima el
 * `src/` de `templates/`: sirve para probar un cambio sin crear el proyecto de nuevo.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');

/** Lo que hay hoy en `templates/`, salvo lo que el CLI le cambia a un proyecto al crearlo. */
function actualizar(proyecto) {
    const src = path.join(RAIZ, 'templates', 'boilerplate', 'src');
    fs.cpSync(src, path.join(proyecto, 'src'), {
        recursive: true,
        filter: (origen) => !/app\.config\.ts$|[\\/]environments$/.test(origen),
    });
}

/** Suma la galería y sus rutas. Lanza si `app.routes.ts` ya no tiene dónde ponerlas. */
function sumarGaleria(proyecto) {
    const app = path.join(proyecto, 'src', 'app');
    fs.cpSync(path.join(AQUI, 'galeria'), path.join(app, 'features', 'galeria'), { recursive: true });

    const rutas = path.join(app, 'app.routes.ts');
    const ruta = (camino, archivo, clase) =>
        `{ path: '${camino}', loadComponent: () => import('./features/galeria/${archivo}.component').then((m) => m.${clase}) },`;
    let texto = fs.readFileSync(rutas, 'utf8');
    for (const [marca, nuevas] of [
        ['// TODO: Añade tus feature routes aquí', ruta('galeria', 'abiertas', 'GaleriaAbiertasComponent')],
        [`{ path: '', redirectTo: '/login'`, ruta('galeria/piezas', 'piezas', 'GaleriaPiezasComponent')
            + ruta('galeria/movimiento', 'movimiento', 'GaleriaMovimientoComponent')],
    ]) {
        if (!texto.includes(marca)) throw new Error(`app.routes.ts ya no tiene «${marca}»`);
        texto = texto.replace(marca, `${nuevas}\n${marca}`);
    }
    fs.writeFileSync(rutas, texto);
}

const args = process.argv.slice(2);
const i = args.indexOf('--proyecto');
const dado = i === -1 ? null : path.resolve(args.splice(i, 2)[1]);

const correr = (cmd, a, opciones) => spawnSync(cmd, a, { stdio: 'inherit', ...opciones }).status ?? 1;
let temporal = null;
let estado = 1;
try {
    let proyecto = dado;
    if (!proyecto) {
        temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-visual-'));
        proyecto = path.join(temporal, 'demo');
        const creado = correr('node', [path.join(RAIZ, 'bin', 'index.js')], {
            cwd: temporal,
            env: { ...process.env, TEST_MODE: 'full', TEST_PROJECT_NAME: 'demo', NG_CLI_ANALYTICS: 'false' },
        });
        if (creado !== 0) throw new Error('no se pudo crear el proyecto');
    }
    if (dado) actualizar(proyecto);
    sumarGaleria(proyecto);
    // Con un error, `ng serve` no contesta; y uno que ya estaba abierto sigue mostrando lo de antes.
    if (correr('npx', ['ngc', '-p', 'tsconfig.app.json', '--noEmit'], { cwd: proyecto }) !== 0) {
        throw new Error('la app con la galería no compila');
    }
    estado = correr('npx', ['playwright', 'test', '--config', path.join(AQUI, 'playwright.config.ts'), ...args], {
        cwd: RAIZ, env: { ...process.env, KOA_PROYECTO: proyecto },
    });
} finally {
    if (temporal) fs.rmSync(temporal, { recursive: true, force: true });
}
process.exit(estado);
