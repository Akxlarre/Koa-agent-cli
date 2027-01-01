/**
 * Lo que se escribe después de `create-koa-agent`. El CLI salteaba lo que no entendía: con
 * `--sin-supabase` o `my-app` seguía como si nada, y `generate feature productos clientes` generaba
 * solo `clientes`. Y con `--no-supabase` creaba un proyecto que no compila (HUE-053).
 *
 * `node --test test/argumentos.test.mjs`
 */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerArgumentos, stackSinBoilerplate, BLUEPRINT_VERSION } from '../lib/config.js';
import { askWhatToBuild } from '../lib/prompts.js';
import { faltaEnRepositorio } from '../lib/generator.js';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'index.js');
const creados = [];
afterEach(() => { for (const d of creados.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

function carpeta(archivos = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-args-'));
  creados.push(dir);
  for (const [rel, texto] of Object.entries(archivos)) {
    fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), texto);
  }
  return dir;
}

function correr(cwd, args, env = {}) {
  const { TEST_MODE, ...entorno } = process.env;
  const r = spawnSync('node', [CLI, ...args], { cwd, encoding: 'utf8', env: { ...entorno, ...env }, input: '', timeout: 60_000 });
  return { status: r.status, texto: `${r.stdout}${r.stderr}`.replace(/\x1b\[[0-9;]*m/g, '') };
}

describe('leerArgumentos', () => {
  test('sin nada, con opciones conocidas y con el nombre', () => {
    assert.deepEqual(leerArgumentos([]), { pide: null, nombre: null, error: null });
    assert.deepEqual(leerArgumentos(['mi-app', '--with-e2e', '--no-supabase', '--preset', 'b2b-app', '--preset=b2b-app']),
      { pide: null, nombre: 'mi-app', error: null });
  });

  test('lo que no entiende es un error que lo nombra', () => {
    assert.match(leerArgumentos(['--sin-supabase']).error, /--sin-supabase/);
    assert.match(leerArgumentos(['--with-gsap']).error, /ya no usa GSAP.*--with-gsap/);
    assert.match(leerArgumentos(['--no-primeng']).error, /ya no usa PrimeNG.*--no-primeng/);
    assert.match(leerArgumentos(['uno', 'dos']).error, /"uno" y "dos"/);
    assert.match(leerArgumentos(['Mi App']).error, /Mi App/);
    assert.match(leerArgumentos(['--preset']).error, /--preset/);
  });
});

describe('el comando', () => {
  test('--help y --version contestan y no crean nada', () => {
    const dir = carpeta();
    const ayuda = correr(dir, ['--help']);
    assert.equal(ayuda.status, 0);
    for (const o of ['--no-supabase', '--with-e2e', '--preset', 'generate feature']) assert.ok(ayuda.texto.includes(o), o);
    assert.equal(correr(dir, ['-v']).texto.trim(), BLUEPRINT_VERSION);
    assert.deepEqual(fs.readdirSync(dir), []);
  });

  test('el nombre escrito en el comando es el del proyecto', async () => {
    const antes = process.env.TEST_MODE;
    process.env.TEST_MODE = 'full';
    try {
      assert.equal((await askWhatToBuild('mi-app')).projectName, 'mi-app');
    } finally {
      if (antes === undefined) delete process.env.TEST_MODE; else process.env.TEST_MODE = antes;
    }
  });

  test('sin terminal donde contestar sale con error, sin traza', () => {
    const r = correr(carpeta(), []);
    assert.notEqual(r.status, 0);
    assert.doesNotMatch(r.texto, /\n\s+at /);
  });
});

describe('un proyecto nuevo sin Supabase no compila: no se crea (HUE-053)', () => {
  test('dice qué falta y qué quitar', () => {
    assert.equal(stackSinBoilerplate({ supabase: true }), null);
    assert.match(stackSinBoilerplate({ supabase: false }), /Supabase[\s\S]+--no-supabase/);
  });

  for (const [caso, args, archivos] of [
    ['por la opción', ['--no-supabase'], {}],
    ['por koa-config.json', [], { 'koa-config.json': '{"stack":{"supabase":false}}' }],
  ]) {
    test(`${caso}, para antes de crear nada`, () => {
      const dir = carpeta(archivos);
      const r = correr(dir, args, { TEST_MODE: 'full', TEST_PROJECT_NAME: 'nuevo' });
      assert.equal(r.status, 1, r.texto);
      assert.match(r.texto, /modo inyectar/);
      assert.deepEqual(fs.readdirSync(dir), Object.keys(archivos));
    });
  }

  test('en un proyecto que ya existe sigue valiendo', () => {
    const dir = carpeta({ 'package.json': '{"name":"x"}' });
    const r = correr(dir, ['--no-supabase'], { TEST_MODE: 'inject' });
    assert.equal(r.status, 0, r.texto);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'blueprint.json'), 'utf8')).stack.supabase, false);
  });

  test('koa-config.json: lo que no se entiende se dice, y no vale como sí', () => {
    const dir = carpeta({ 'package.json': '{"name":"x"}', 'koa-config.json': '{"stack":{"e2e":"false","supabas":false}}' });
    const r = correr(dir, [], { TEST_MODE: 'inject' });
    assert.match(r.texto, /stack\.e2e tiene que ser true o false/);
    assert.match(r.texto, /no conozco stack\.supabas/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'blueprint.json'), 'utf8')).stack.e2e, false);
  });
});

describe('generate feature', () => {
  const koa = () => carpeta({ 'blueprint.json': '{}', 'src/app/app.routes.ts': '' });
  const archivos = (dir) => fs.readdirSync(path.join(dir, 'src', 'app'), { recursive: true }).filter((f) => f.endsWith('.ts')).length;

  for (const [args, dice] of [
    [['productos', 'clientes'], /"productos" y "clientes"/],
    [['productos', '--typo', 'detail'], /--typo/],
    [['productos', '--type'], /--type le falta el valor/],
    [['productos-'], /inválido/],
    [['a--b'], /inválido/],
  ]) {
    test(`«${args.join(' ')}» para sin escribir nada`, () => {
      const dir = koa();
      const r = correr(dir, ['generate', 'feature', ...args]);
      assert.equal(r.status, 1, r.texto);
      assert.match(r.texto, dice);
      assert.equal(archivos(dir), 1);
    });
  }

  for (const orden of [['list', 'detail'], ['detail', 'list']]) {
    test(`${orden.join(' y después ')} del mismo dominio conviven, y el Repository no se toca`, () => {
      const dir = koa();
      const generar = (type) => correr(dir, ['generate', 'feature', 'productos', '--type', type]);
      assert.equal(generar(orden[0]).status, 0);
      const repo = path.join(dir, 'src', 'app', 'core', 'repositories', 'productos.repository.ts');
      fs.appendFileSync(repo, '// mío\n');
      const r = generar(orden[1]);
      assert.equal(r.status, 0, r.texto);
      assert.match(r.texto, /ya existe: lo usa también/);
      assert.match(fs.readFileSync(repo, 'utf8'), /\/\/ mío\n$/);
      assert.equal(archivos(dir), 1 + 2 + 4 + 4); // app.routes, el Repository y cuatro de cada pantalla
    });
  }

  test('con un Repository propio que no alcanza dice qué le falta, y no escribe', () => {
    assert.deepEqual(faltaEnRepositorio('export class ProductosRepository { traer() {} }', 'detail', { Domain: 'Producto', Domains: 'Productos' }),
      ['ProductoRow', 'ProductoInput', 'findById()', 'update()']);
    const dir = koa();
    fs.mkdirSync(path.join(dir, 'src/app/core/repositories'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src/app/core/repositories/productos.repository.ts'), 'export class ProductosRepository {}');
    const r = correr(dir, ['generate', 'feature', 'productos']);
    assert.equal(r.status, 1);
    assert.match(r.texto, /findAll\(\)/);
    assert.equal(archivos(dir), 2);
  });
});
