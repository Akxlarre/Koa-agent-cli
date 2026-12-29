#!/usr/bin/env node
/**
 * review-diff.test.js — Contract tests del diff que reciben los jueces
 */

const { test, describe, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCRIPTS = path.resolve(__dirname, '..', 'scripts');
const creados = [];

/** Un proyecto con un archivo cambiado, uno nuevo sin agregar, uno en stage y uno ignorado. */
function proyecto() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-review-'));
  creados.push(raiz);
  const escribir = (f, t) => {
    fs.mkdirSync(path.dirname(path.join(raiz, f)), { recursive: true });
    fs.writeFileSync(path.join(raiz, f), t);
  };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', ...args], { cwd: raiz, encoding: 'utf8' });

  fs.cpSync(SCRIPTS, path.join(raiz, '.claude', 'scripts'), { recursive: true });
  escribir('.gitignore', '/tmp\n.env\n');
  escribir('src/viejo.ts', 'uno\n');
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'base');

  escribir('src/viejo.ts', 'uno\ndos\n');
  escribir('src/nuevo.ts', 'recien escrito\n');
  escribir('src/en-stage.ts', 'listo\n');
  escribir('.env', 'CLAVE=1\n');
  git('add', 'src/en-stage.ts');
  return { raiz, git };
}

function correr(raiz, ...args) {
  const r = spawnSync('node', [path.join('.claude', 'scripts', 'review-diff.js'), ...args], { cwd: raiz, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { lista: r.stdout, diff: fs.readFileSync(path.join(raiz, 'tmp', 'review-diff.patch'), 'utf8') };
}

afterEach(() => {
  while (creados.length) fs.rmSync(creados.pop(), { recursive: true, force: true });
});

describe('REVIEW DIFF — lo que ven los jueces', () => {
  test('incluye lo cambiado, lo que está en stage y los archivos nuevos', () => {
    const { lista, diff } = correr(proyecto().raiz);
    for (const f of ['src/viejo.ts', 'src/en-stage.ts', 'src/nuevo.ts']) {
      assert.ok(lista.includes(f), `falta ${f} en la lista`);
      assert.ok(diff.includes(`+++ b/${f}`), `falta ${f} en el diff`);
    }
  });

  test('no toca el stage', () => {
    const { raiz, git } = proyecto();
    const antes = git('status', '--porcelain');
    correr(raiz);
    assert.equal(git('status', '--porcelain'), antes);
  });

  test('deja afuera lo ignorado, y tmp/ aunque el proyecto no lo ignore', () => {
    const { raiz } = proyecto();
    fs.writeFileSync(path.join(raiz, '.gitignore'), '.env\n');
    for (const { diff } of [correr(proyecto().raiz), correr(raiz)]) {
      assert.doesNotMatch(diff, /CLAVE/);
      assert.doesNotMatch(diff, /review\.index/);
    }
  });

  test('con --staged, solo lo que está en stage', () => {
    const { diff } = correr(proyecto().raiz, '--staged');
    assert.match(diff, /en-stage\.ts/);
    assert.doesNotMatch(diff, /viejo\.ts|nuevo\.ts/);
  });

  test('sin cambios, lo dice', () => {
    const { raiz, git } = proyecto();
    git('add', '-A');
    git('commit', '-qm', 'todo');
    const { lista, diff } = correr(raiz);
    assert.match(lista, /Sin cambios/);
    assert.equal(diff, '');
  });
});
