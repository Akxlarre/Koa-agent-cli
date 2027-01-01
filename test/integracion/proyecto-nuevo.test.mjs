/**
 * Integración: un proyecto recién creado pasa sus propios chequeos (HUE-040).
 *
 * `ng-new.test.mjs` mira la FORMA de lo generado y se saltea el `npm install`. Por ese hueco
 * pasaron cinco cosas a la vez: `npm ci` no resolvía, `typecheck` y `test:coverage` fallaban de
 * fábrica, `lint:arch` se ponía rojo apenas existía la caché de los índices, y los índices nacían
 * vacíos.
 *
 * Corre el CLI de verdad con las opciones que suman dependencias, genera una feature de cada tipo y le
 * pasa `smoke:scripts`: cada script tiene que salir en verde sobre el proyecto sano y ponerse rojo con
 * un defecto adentro. Tarda unos dos minutos y necesita red: `npm run test:integracion`.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { revisarEjemplos } from './ejemplos-docs.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NOMBRE = 'proyecto-nuevo';

// Sin NODE_TEST_CONTEXT: un `node --test` que la hereda de otro se saltea sus archivos y sale en 0.
const { NODE_TEST_CONTEXT, ...entorno } = process.env;

/** Un doble clic en el formulario generado guardaba dos veces. Lo corre el `test:ci` del proyecto. */
const DOBLE_ENVIO = `import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ContactosFormComponent } from './contactos-form.component';
import { ContactosFacade } from '@core/facades/contactos.facade';

it('un doble envío guarda una sola vez', () => {
  const crear = vi.fn(() => new Promise<boolean>(() => {}));
  TestBed.configureTestingModule({ providers: [{ provide: ContactosFacade, useValue: { crear } }] });
  const fixture = TestBed.createComponent(ContactosFormComponent);
  fixture.detectChanges();
  const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
  input.value = 'x';
  input.dispatchEvent(new Event('input'));
  const form: HTMLFormElement = fixture.nativeElement.querySelector('form');
  form.dispatchEvent(new Event('submit'));
  form.dispatchEvent(new Event('submit'));
  expect(crear).toHaveBeenCalledTimes(1);
});
`;

describe('UN PROYECTO RECIÉN CREADO PASA SUS PROPIOS CHEQUEOS (HUE-040)', () => {
    let padre = null;
    let proyecto = null;
    let creado = null;

    before(() => {
        padre = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-nuevo-'));
        proyecto = path.join(padre, NOMBRE);
        creado = spawnSync('node', [path.join(RAIZ, 'bin', 'index.js'), '--with-ngrx-signals', '--with-e2e'], {
            cwd: padre, encoding: 'utf8', timeout: 10 * 60 * 1000,
            env: { ...entorno, TEST_MODE: 'full', TEST_PROJECT_NAME: NOMBRE, NG_CLI_ANALYTICS: 'false' },
        });
    }, { timeout: 10 * 60 * 1000 });

    after(() => {
        if (padre) fs.rmSync(padre, { recursive: true, force: true });
    });

    test('el CLI terminó: sin esto, lo de abajo pasaría por vacío', () => {
        assert.equal(creado.status, 0, `${creado.stdout}${creado.stderr}`.slice(-2000));
        assert.ok(fs.existsSync(path.join(proyecto, 'node_modules', 'typescript')), 'faltan dependencias');
    });

    test('se puede reinstalar y sumar una librería: ningún paquete contradice a otro', () => {
        // El scaffold puede terminar bien con un peer inválido; el que lo paga es el siguiente install.
        for (const args of [['ci', '--dry-run'], ['install', '--dry-run', 'date-fns']]) {
            const r = spawnSync('npm', args, { cwd: proyecto, env: entorno, encoding: 'utf8', timeout: 3 * 60 * 1000 });
            assert.equal(r.status, 0, `npm ${args.join(' ')}\n${r.stderr}`.slice(0, 2000));
        }
    });

    test('HUE-060 — la base arranca con la configuración de Koa, y la CLI instalada la acepta', () => {
        const configs = fs.readdirSync(path.join(proyecto, 'supabase')).filter((f) => f.startsWith('config.'));
        assert.deepEqual(configs, ['config.toml'], 'con dos, la CLI usa config.jsonc y la de Koa no se aplica');

        const r = spawnSync('npx', ['--no-install', 'supabase', '--agent', 'no', 'config', 'validate'], {
            cwd: proyecto, encoding: 'utf8',
            env: { ...entorno, DO_NOT_TRACK: '1', SUPABASE_TELEMETRY_DISABLED: '1' },
        });
        assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
        assert.doesNotMatch(`${r.stdout}${r.stderr}`, /deprecat|warn/i, 'una clave que la próxima versión rechaza');
    });

    test('los índices nacen con lo que el boilerplate ya trae', () => {
        const indice = (n) => fs.readFileSync(path.join(proyecto, 'indices', `${n}.md`), 'utf8');
        assert.match(indice('UTILS'), /matchesSearch/, 'el agente leería que no hay utilidades y las duplicaría');
        assert.match(indice('DATABASE'), /`profiles`/);
        for (const n of ['COMPONENTS', 'SERVICES', 'FACADES', 'DIRECTIVES', 'PIPES', 'GUARDS', 'ROUTES', 'UTILS']) {
            assert.doesNotMatch(indice(n), /auto-detectad[ao]s aún/, `${n}.md salió sin poblar`);
        }
    });

    test('no instala una librería de componentes', () => {
        const { dependencies, devDependencies } = JSON.parse(fs.readFileSync(path.join(proyecto, 'package.json'), 'utf8'));
        assert.deepEqual(Object.keys({ ...dependencies, ...devDependencies }).filter((d) => /prime|@angular\/(cdk|material)/.test(d)), []);
    });

    test('nace con su propio formato, y formateado no se apaga ninguna regla', () => {
        // HUE-041: el hook `post-edit` formatea al editar. Con otro formato de fábrica, el primer
        // cambio reescribía el archivo entero, y al tocar un token ARCH-25 dejaba de correr.
        const correr = (cmd, ...args) => {
            const r = spawnSync(cmd, args, { cwd: proyecto, env: entorno, encoding: 'utf8', timeout: 2 * 60 * 1000 });
            return { status: r.status, texto: `${r.stdout || ''}${r.stderr || ''}`.replace(/\x1b\[[0-9;]*m/g, '') };
        };
        const formato = correr('npx', 'prettier', '--check', '**/*.{ts,html,scss,css}');
        assert.equal(formato.status, 0, formato.texto.slice(-1500));
        assert.match(correr('node', 'scripts/architect.js').texto, /0 errores, 0 advertencias/);
    });

    test('`generate feature` escribe código con el formato del proyecto, y nada le falta', () => {
        for (const [tipo, dominio, modelo] of [['list', 'productos', 'Producto'], ['detail', 'pedidos', 'Pedido'], ['form', 'contactos', 'Contacto']]) {
            const r = spawnSync('node', [path.join(RAIZ, 'bin', 'index.js'), 'generate', 'feature', dominio, '--type', tipo, '--singular', modelo],
                { cwd: proyecto, env: entorno, encoding: 'utf8', timeout: 60 * 1000 });
            assert.equal(r.status, 0, `${r.stdout}${r.stderr}`.slice(-1500));
            assert.doesNotMatch(r.stdout, /tu proyecto no tiene/);
        }
        const formato = spawnSync('npx', ['prettier', '--check', 'src/**/*.ts'], { cwd: proyecto, env: entorno, encoding: 'utf8' });
        assert.equal(formato.status, 0, `${formato.stdout}${formato.stderr}`.slice(-1500));

        // Con esto, `build`, `typecheck` y `test:ci` de abajo también las cubren.
        const rutas = path.join(proyecto, 'src', 'app', 'app.routes.ts');
        const antes = fs.readFileSync(rutas, 'utf8');
        const con = antes.replace(/^(\s*)\/\/ TODO: Añade tus feature routes aquí$/m, (_, sangria) => [
            `{ path: 'productos', loadComponent: () => import('./features/productos/productos.component').then((m) => m.ProductosComponent) },`,
            `{ path: 'pedidos/:id', loadComponent: () => import('./features/pedidos/pedidos-detail.component').then((m) => m.PedidosDetailComponent) },`,
        ].map((l) => sangria + l).join('\n'));
        assert.notEqual(con, antes, 'app.routes.ts ya no tiene la marca donde van las rutas');
        fs.writeFileSync(rutas, con);
        fs.writeFileSync(path.join(proyecto, 'src', 'app', 'features', 'contactos', 'doble-envio.spec.ts'), DOBLE_ENVIO);
    });

    test('los ejemplos de la documentación usan piezas e inputs que existen', () => {
        const { revisados, errores } = revisarEjemplos(proyecto);
        assert.ok(revisados > 50, `solo ${revisados}: no está leyendo la documentación`);
        assert.deepEqual(errores, []);
    });

    test('cada script pasa en el proyecto sano y falla con un defecto adentro', () => {
        const scripts = ['build', 'typecheck', 'lint:arch', 'test:ci', 'test:coverage'];
        const r = spawnSync('npm', ['run', '--silent', 'smoke:scripts', '--', '--solo', scripts.join(',')], {
            cwd: proyecto, encoding: 'utf8', timeout: 10 * 60 * 1000,
            env: { ...entorno, NG_CLI_ANALYTICS: 'false' },
        });
        const salida = `${r.stdout || ''}${r.stderr || ''}`.replace(/\x1b\[[0-9;]*m/g, '');
        for (const s of scripts) assert.match(salida, new RegExp(`✅ ${s} `), salida.slice(-2500));
        assert.equal(r.status, 0, salida.slice(-2500));
    });

    test('`qa:visual` no se aprueba sola, pasa al repetir, y nota cada defecto', () => {
        // Con KOA_CHROMIUM se usa ese navegador, donde no se puede bajar el que pide el proyecto.
        if (process.env.KOA_CHROMIUM) {
            const config = path.join(proyecto, 'playwright.calidad.config.ts');
            const texto = fs.readFileSync(config, 'utf8');
            assert.ok(texto.includes('launchOptions: {'), 'no hay dónde poner el navegador');
            fs.writeFileSync(config, texto.replace('launchOptions: {',
                `launchOptions: { executablePath: '${process.env.KOA_CHROMIUM}',`));
        } else {
            const r = spawnSync('npx', ['playwright', 'install', 'chromium'], { cwd: proyecto, env: entorno, encoding: 'utf8' });
            assert.equal(r.status, 0, `no se pudo bajar el navegador\n${r.stderr}`);
        }
        const qa = (comando) => {
            const r = spawnSync('npm', ['run', '--silent', comando], {
                cwd: proyecto, encoding: 'utf8', timeout: 4 * 60 * 1000, env: { ...entorno, NG_CLI_ANALYTICS: 'false' },
            });
            return { status: r.status, texto: `${r.stdout}${r.stderr}` };
        };

        const sinMirar = qa('qa:visual');
        assert.equal(sinMirar.status, 1);
        assert.match(sinMirar.texto, /A snapshot doesn't exist/);
        // Salvo la captura que falta, el proyecto nace sano.
        assert.doesNotMatch(sinMirar.texto, /Error: (accesibilidad|errores al abrirla|px que se salen|terminó en otra)/);

        const aprobada = qa('qa:visual:aprobar');
        assert.equal(aprobada.status, 0, aprobada.texto.slice(-2500));
        const repetida = qa('qa:visual');
        assert.equal(repetida.status, 0, repetida.texto.slice(-2500));

        const cambiar = (archivo, de, a) => {
            const ruta = path.join(proyecto, archivo);
            const antes = fs.readFileSync(ruta, 'utf8');
            assert.ok(antes.includes(de), `${archivo} ya no tiene «${de}»`);
            fs.writeFileSync(ruta, antes.replace(de, a));
        };
        cambiar('src/app/features/not-found/not-found.component.ts', 'template: `',
            'template: `<div style="width: 3000px"><button type="button"></button></div><img src="https://otro.example/x.png" alt="" />');
        cambiar('src/app/core/services/menu-config.service.ts', '// TODO: Añade tus rutas de feature aquí',
            `{ label: 'Productos', icon: 'tag', routerLink: '/app/productos' },`);
        const rota = qa('qa:visual');
        assert.equal(rota.status, 1);
        for (const defecto of [
            /px que se salen del ancho/, /button-name/, /pedido a otro servicio, cortado/, /pixels .*are different|Expected an image/,
            /\/app\/productos/,
        ]) assert.match(rota.texto, defecto);
    });
});
