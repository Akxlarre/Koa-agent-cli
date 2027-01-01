/**
 * `scripts/set-env.js` escribe una clave en un archivo que baja cualquier visitante de la app. La
 * pública está hecha para eso; con la del servidor se lee y se borra toda la base sin pasar por la RLS.
 * En el panel de Supabase están una al lado de la otra.
 *
 * `node --test test/*.test.mjs`
 */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'templates', 'boilerplate', 'scripts');
const URL_REAL = 'https://ejemplo.supabase.co';
const PUBLICA = ['sb', 'publishable', 'a1B2c3D4e5F6g7H8i9J0k1'].join('_');
const SECRETA = ['sb', 'secret', 'a1B2c3D4e5F6g7H8i9J0k1'].join('_');
const jwt = (role) => ['eyJhbGciOiJIUzI1NiJ9',
    Buffer.from(JSON.stringify({ iss: 'supabase', role })).toString('base64url'), 'x'.repeat(43)].join('.');

const creados = [];
afterEach(() => { for (const dir of creados.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });

function correr(variables, { args = [], previo } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-set-env-'));
    creados.push(dir);
    fs.mkdirSync(path.join(dir, 'src', 'environments'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'scripts', 'lib'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    for (const f of ['set-env.js', 'lib/versioned-credentials.js']) {
        fs.copyFileSync(path.join(SCRIPTS, f), path.join(dir, 'scripts', f));
    }
    if (previo) fs.writeFileSync(path.join(dir, 'src', 'environments', 'environment.prod.ts'), previo);
    const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_PUBLISHABLE_KEY, ...entorno } = process.env;
    const r = spawnSync('node', ['scripts/set-env.js', ...args], { cwd: dir, encoding: 'utf8', env: { ...entorno, ...variables } });
    const escrito = path.join(dir, 'src', 'environments', 'environment.prod.ts');
    return { ...r, archivo: fs.existsSync(escrito) ? fs.readFileSync(escrito, 'utf8') : null };
}

test('escribe la clave pública, la de hoy o la `anon` de antes', () => {
    for (const [variable, clave] of [['SUPABASE_PUBLISHABLE_KEY', PUBLICA], ['SUPABASE_ANON_KEY', PUBLICA], ['SUPABASE_ANON_KEY', jwt('anon')]]) {
        const r = correr({ SUPABASE_URL: URL_REAL, [variable]: clave });
        assert.equal(r.status, 0, r.stderr);
        assert.ok(r.archivo.includes(clave) && r.archivo.includes(URL_REAL));
    }
});

test('con la clave del servidor no escribe nada y no la muestra', () => {
    for (const clave of [SECRETA, jwt('service_role')]) {
        const r = correr({ SUPABASE_URL: URL_REAL, SUPABASE_ANON_KEY: clave });
        assert.equal(r.status, 1);
        assert.equal(r.archivo, null);
        assert.match(r.stderr, /clave del servidor/);
        assert.ok(!`${r.stdout}${r.stderr}`.includes(clave), 'el log de CI se la llevaría');
    }
});

test('sin una de las dos variables falla y dice cuál', () => {
    const r = correr({ SUPABASE_URL: URL_REAL });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /SUPABASE_PUBLISHABLE_KEY: ✗/);
});

describe('--revisar, antes de cada `npm run build`: sin claves la app publicada no abre', () => {
    const VACIO = 'export const environment = { supabase: { url: "", anonKey: \'\' } };';
    const LLENO = `export const environment = { supabase: { url: '${URL_REAL}', anonKey: "${PUBLICA}" } };`;

    test('en CI lo frena, y en tu equipo solo avisa', () => {
        const enCi = correr({ CI: 'true' }, { args: ['--revisar'], previo: VACIO });
        assert.equal(enCi.status, 1);
        assert.match(enCi.stderr, /sin configurar \(url, anonKey\)[\s\S]+set-env\.js/);
        const local = correr({ CI: '' }, { args: ['--revisar'], previo: VACIO });
        assert.equal(local.status, 0);
        assert.match(local.stderr, /sin configurar/);
    });

    test('con las claves puestas no dice nada ni toca el archivo', () => {
        const r = correr({ CI: 'true' }, { args: ['--revisar'], previo: LLENO });
        assert.deepEqual([r.status, r.stderr, r.archivo], [0, '', LLENO]);
    });

    test('reconoce el que trae el boilerplate', () => {
        const previo = fs.readFileSync(path.join(SCRIPTS, '..', 'src', 'environments', 'environment.prod.ts'), 'utf8');
        assert.equal(correr({ CI: 'true' }, { args: ['--revisar'], previo }).status, 1);
    });
});
