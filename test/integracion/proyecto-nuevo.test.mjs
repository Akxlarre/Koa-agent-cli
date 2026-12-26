/**
 * Integración: un proyecto recién creado pasa sus propios chequeos (HUE-040).
 *
 * `ng-new.test.mjs` mira la FORMA de lo generado y se saltea el `npm install`. Por ese hueco
 * pasaron cinco cosas a la vez: `npm ci` no resolvía, `typecheck` y `test:coverage` fallaban de
 * fábrica, `lint:arch` se ponía rojo apenas existía la caché de los índices, y los índices nacían
 * vacíos.
 *
 * Corre el CLI de verdad con las opciones que suman dependencias y le pasa `smoke:scripts`: cada script tiene que
 * salir en verde sobre el proyecto sano y ponerse rojo con un defecto adentro. Tarda unos dos
 * minutos y necesita red: `npm run test:integracion`.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NOMBRE = 'proyecto-nuevo';

// Sin NODE_TEST_CONTEXT: un `node --test` que la hereda de otro se saltea sus archivos y sale en 0.
const { NODE_TEST_CONTEXT, ...entorno } = process.env;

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

    test('los índices nacen con lo que el boilerplate ya trae', () => {
        const indice = (n) => fs.readFileSync(path.join(proyecto, 'indices', `${n}.md`), 'utf8');
        assert.match(indice('UTILS'), /matchesSearch/, 'el agente leería que no hay utilidades y las duplicaría');
        assert.match(indice('DATABASE'), /`profiles`/);
        for (const n of ['COMPONENTS', 'SERVICES', 'FACADES', 'DIRECTIVES', 'PIPES', 'GUARDS', 'ROUTES', 'UTILS']) {
            assert.doesNotMatch(indice(n), /auto-detectad[ao]s aún/, `${n}.md salió sin poblar`);
        }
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
});
