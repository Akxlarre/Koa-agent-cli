#!/usr/bin/env node
/**
 * frenos.test.js — Lo que frena un hook queda registrado, sin guardar lo que se iba a escribir (HUE-100)
 */

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { reglasDe } = require('../hooks/lib/frenos.js');

const CLAUDE = path.resolve(__dirname, '..');
// Con NODE_TEST_CONTEXT no se anota nada, para que correr los tests no ensucie el registro.
const { NODE_TEST_CONTEXT, CLAUDE_PROJECT_DIR, ...ENV } = process.env;
const CLAVE = `eyJ${'a'.repeat(30)}.${'b'.repeat(30)}`;

let raiz;
beforeEach(() => {
  raiz = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'koa-frenos-')));
  for (const r of ['hooks', 'scripts']) fs.cpSync(path.join(CLAUDE, r), path.join(raiz, '.claude', r), { recursive: true });
});
afterEach(() => fs.rmSync(raiz, { recursive: true, force: true }));

const correr = (hook, payload, env = ENV) => spawnSync('node', [path.join(raiz, '.claude', 'hooks', hook)], {
  cwd: raiz, env, encoding: 'utf8',
  input: JSON.stringify({ session_id: 's1', cwd: raiz, hook_event_name: 'PreToolUse', permission_mode: 'default', ...payload }),
});
const escribir = (rel, content) => ({ tool_name: 'Write', tool_input: { file_path: path.join(raiz, rel), content } });
const registro = path.join('.claude', 'logs', 'frenos.jsonl');
const leer = () => (fs.existsSync(path.join(raiz, registro))
  ? fs.readFileSync(path.join(raiz, registro), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
const informe = () => spawnSync('node', [path.join(raiz, '.claude', 'scripts', 'frenos.js')], { encoding: 'utf8' });

describe('QUÉ SE ANOTA', () => {
  test('un freno: la regla, el hook y el archivo, y nunca lo que se iba a escribir', () => {
    const r = correr('pre-write-guard.js', escribir('src/environments/environment.ts', `export const k = '${CLAVE}';`));
    assert.equal(r.status, 2);
    assert.match(r.stderr, /SEC-ENV-01/, 'el agente sigue leyendo el mensaje');
    const [e, ...mas] = leer();
    assert.equal(mas.length, 0);
    assert.deepEqual([e.tipo, e.hook, e.reglas, e.archivo, e.sesion], ['freno', 'pre-write-guard', ['SEC-ENV-01'], 'src/environments/environment.ts', 's1']);
    assert.ok(!fs.readFileSync(path.join(raiz, registro), 'utf8').includes(CLAVE));
  });

  test('de la terminal, el motivo y no el comando', () => {
    assert.equal(correr('bash-guard.js', { tool_name: 'Bash', tool_input: { command: 'rm -rf src/app # secreto123' } }).status, 2);
    const [e] = leer();
    assert.deepEqual(e.reglas, ['BASH GUARD: Operacion destructiva bloqueada.']);
    assert.ok(!JSON.stringify(e).includes('secreto123'));
  });

  test('una pregunta a la persona', () => {
    const r = correr('harness-gate.js', escribir('specs/.active', '--bypass apuro'));
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'ask');
    assert.deepEqual([leer()[0].tipo, leer()[0].reglas], ['pregunta', ['GATE-E1']]);
  });

  test('después de la herramienta no es un freno: es un aviso', () => {
    fs.writeFileSync(path.join(raiz, '.claude', 'hooks', 'mio.js'),
      "require('./lib/raiz.js').entrar();\nrequire('./lib/payload.js').read().then(() => { console.error('Falta algo'); process.exit(2); });\n");
    correr('mio.js', { hook_event_name: 'Stop' });
    assert.deepEqual([leer()[0].tipo, leer()[0].hook, leer()[0].reglas], ['aviso', 'mio', ['Falta algo']]);
  });

  test('lo que pasa no se anota, y adentro de un test tampoco', () => {
    assert.equal(correr('bash-guard.js', { tool_name: 'Bash', tool_input: { command: 'ls' } }).status, 0);
    assert.equal(correr('bash-guard.js', { tool_name: 'Bash', tool_input: { command: 'rm -rf src/app' } }, { ...ENV, NODE_TEST_CONTEXT: 'child-v8' }).status, 2);
    assert.deepEqual(leer(), []);
  });

  test('si no puede anotar, frena igual', () => {
    fs.writeFileSync(path.join(raiz, '.claude', 'logs'), 'no es una carpeta');
    const r = correr('bash-guard.js', { tool_name: 'Bash', tool_input: { command: 'rm -rf src/app' } });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^.*BASH GUARD/);
  });

  test('el registro no crece sin límite, y queda lo más nuevo', () => {
    fs.mkdirSync(path.join(raiz, '.claude', 'logs'));
    fs.writeFileSync(path.join(raiz, registro), Array.from({ length: 12000 }, (_, i) => `${JSON.stringify({ n: i, x: 'x'.repeat(90) })}\n`).join(''));
    correr('bash-guard.js', { tool_name: 'Bash', tool_input: { command: 'rm -rf src/app' } });
    const t = leer();
    assert.ok(t.length < 6100);
    assert.deepEqual([t.at(-2).n, t.at(-1).tipo], [11999, 'freno']);
  });

  test('en un worktree se anota en el proyecto: el worktree se borra', () => {
    const wt = path.join(raiz, '.claude', 'worktrees', 'rama');
    fs.cpSync(path.join(CLAUDE, 'hooks'), path.join(wt, '.claude', 'hooks'), { recursive: true });
    spawnSync('node', [path.join(raiz, '.claude', 'hooks', 'bash-guard.js')], {
      cwd: wt, env: { ...ENV, CLAUDE_PROJECT_DIR: raiz }, encoding: 'utf8',
      input: JSON.stringify({ cwd: wt, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'rm -rf src/app' } }),
    });
    assert.equal(leer().length, 1);
  });
});

test('reglasDe: los códigos sin repetir; si no hay, la primera línea sin el nombre de la spec', () => {
  assert.deepEqual(reglasDe('x:\n [ARCH-06] a\n [SEC-RLS-02] b\n [ARCH-06] c'), ['ARCH-06', 'SEC-RLS-02']);
  assert.deepEqual(reglasDe('🛡️ SPEC GATE: La spec "0001-x" no tiene plan.md.\nmás'), ['SPEC GATE: La spec "…" no tiene plan.md.']);
});

describe('EL INFORME — npm run frenos', () => {
  test('sin registro lo dice y sale bien', () => {
    const r = informe();
    assert.equal(r.status, 0);
    assert.match(r.stdout, /Todavía no hay/);
  });

  test('cuenta por regla, y separa insistir en un archivo de fallar en varios', () => {
    const html = (n, t) => correr('pre-write-guard.js', escribir(`src/environments/${n}.ts`, t));
    html('a', `'${CLAVE}'`); html('a', `'${CLAVE}'`); html('b', `'${CLAVE}'`);
    fs.appendFileSync(path.join(raiz, registro), 'línea rota\n');
    const r = informe();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /3 registro\(s\) en 1 sesión/);
    assert.match(r.stdout, /\| 3 \| 1 \| freno \| SEC-ENV-01 \| pre-write-guard \|/);
    assert.match(r.stdout, /no frenaron en estas fechas: .*ARCH-06/);
    assert.ok(!/no frenaron.*SEC-ENV-01/.test(r.stdout));
  });
});
