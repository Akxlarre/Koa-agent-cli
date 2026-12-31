#!/usr/bin/env node
/**
 * raiz.test.js — El harness sigue encendido aunque el agente cambie de carpeta (HUE-042)
 *
 * Los demás tests corren cada hook desde la raíz del proyecto, que es donde siempre funcionó. En una
 * sesión real el agente hace `cd src/app` y esa pasa a ser la carpeta de todos los hooks: ninguno
 * encontraba su archivo, salían en 1 —que no bloquea— y nadie se enteraba.
 *
 * Acá se corre lo que dice settings.json de los hooks de Koa, tal cual, desde una subcarpeta y en un
 * proyecto con un espacio en la ruta. Los del proyecto no se corren: `settings.test.js` mira su ruta.
 */

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const { buscarRaiz, raizDelProyecto } = require('../hooks/lib/raiz.js');
const { conectados, deKoa } = require('./conectados.js');
const { enKoa } = require('./en-koa.js');

const CLAUDE = path.resolve(__dirname, '..');

let padre;
let proyecto;
let subcarpeta;

/** Un proyecto con el harness adentro, y nada más. */
function sembrar(dir) {
  fs.mkdirSync(path.join(dir, 'src', 'app', 'core'), { recursive: true });
  for (const r of ['hooks', 'scripts', 'settings.json']) {
    fs.cpSync(path.join(CLAUDE, r), path.join(dir, '.claude', r), { recursive: true });
  }
  fs.cpSync(path.join(CLAUDE, '..', 'indices'), path.join(dir, 'indices'), { recursive: true });
}

before(() => {
  padre = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'koa-raiz-')));
  proyecto = path.join(padre, 'mi proyecto');
  subcarpeta = path.join(proyecto, 'src', 'app');
  sembrar(proyecto);
});
after(() => fs.rmSync(padre, { recursive: true, force: true }));

/** Corre un hook como lo hace Claude Code: por el shell o con sus `args`, con la variable y en la carpeta actual. */
function correr({ command, args }, payload, cwd = subcarpeta, sesion = proyecto) {
  return spawnSync(command, (args ?? []).map((a) => a.replaceAll('${CLAUDE_PROJECT_DIR}', sesion)), {
    shell: !args, cwd, encoding: 'utf8', timeout: 60_000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: sesion },
    input: JSON.stringify({ session_id: 'sesion-raiz', cwd, ...payload }),
  });
}

const DE_KOA = conectados.filter((h) => h.deKoa);
const hookDe = (nombre) => DE_KOA.find((h) => h.deKoa.endsWith(`/${nombre}`)).hook;

const escribir = (rel, content) => ({
  hook_event_name: 'PreToolUse', tool_name: 'Write',
  tool_input: { file_path: path.join(proyecto, rel), content },
});

describe('DÓNDE ESTÁ LA RAÍZ', () => {
  test('sube desde una subcarpeta hasta el proyecto', () => {
    assert.equal(buscarRaiz(path.join(subcarpeta, 'core')), proyecto);
    assert.equal(buscarRaiz(proyecto), proyecto);
  });

  test('en un worktree es el worktree, no el checkout que lo contiene', () => {
    const worktree = path.join(proyecto, '.claude', 'worktrees', 'rama');
    sembrar(worktree);
    assert.equal(buscarRaiz(path.join(worktree, 'src', 'app')), worktree);
    fs.rmSync(path.join(proyecto, '.claude', 'worktrees'), { recursive: true });
  });

  test('fuera de todo proyecto: el de la sesión, y sin sesión la carpeta misma', () => {
    const antes = process.env.CLAUDE_PROJECT_DIR;
    try {
      assert.equal(buscarRaiz(padre), null);
      process.env.CLAUDE_PROJECT_DIR = proyecto;
      assert.equal(raizDelProyecto(padre), proyecto);
      delete process.env.CLAUDE_PROJECT_DIR;
      assert.equal(raizDelProyecto(padre), padre);
    } finally {
      if (antes === undefined) delete process.env.CLAUDE_PROJECT_DIR;
      else process.env.CLAUDE_PROJECT_DIR = antes;
    }
  });
});

describe('CADA HOOK CABLEADO ARRANCA DESDE UNA SUBCARPETA', () => {
  const vistos = new Set();
  for (const { evento, hook, deKoa: rel } of DE_KOA) {
    if (vistos.has(rel)) continue;
    vistos.add(rel);

    test(`${evento} → ${path.basename(rel)}`, () => {
      const r = correr(hook, {
        hook_event_name: evento, source: 'startup', tool_name: 'Read',
        tool_input: { file_path: path.join(proyecto, 'indices', 'COMPONENTS.md') },
      });
      assert.equal(r.status, 0, `salió en ${r.status}: ${r.stderr}`);
      assert.equal(fs.existsSync(path.join(subcarpeta, '.claude')), false, 'dejó su estado en la subcarpeta');
    });
  }

  test('y todos entran a la raíz antes que nada', () => {
    assert.ok(vistos.size >= 15, `solo ${vistos.size} hooks cableados?`);
    for (const rel of vistos) {
      const fuente = fs.readFileSync(path.join(proyecto, '.claude', rel), 'utf8');
      assert.match(fuente, /\bentrar\(\);/, `${rel} no llama a entrar()`);
    }
  });
});

describe('CORREN LOS DE KOA Y LOS DEL PROYECTO, DIGA LO QUE DIGA SU package.json (HUE-074)', { skip: !enKoa }, () => {
  // El `type` de una carpeta es para todo lo que tenga. Koa declaraba el suyo en `hooks/` y en `scripts/`, y dejaba sin
  // correr un hook propio escrito de la otra forma: salía en 1, que no bloquea.
  const PROPIOS = { esm: "import fs from 'node:fs';\nfs.statSync('.');\n", cjs: "const fs = require('fs');\nfs.statSync('.');\n" };

  for (const type of [undefined, 'commonjs', 'module']) {
    test(type ? `"type": "${type}"` : 'sin "type"', () => {
      const raiz = fs.mkdtempSync(path.join(padre, 'tipo-'));
      fs.cpSync(CLAUDE, path.join(raiz, '.claude'), { recursive: true });
      fs.writeFileSync(path.join(raiz, 'package.json'), JSON.stringify({ type }));

      for (const nombre of ['sync-check.js', 'spec-gate.js', 'post-edit.js']) {
        const r = correr(hookDe(nombre), { hook_event_name: 'Stop' }, raiz, raiz);
        // Y en silencio: post-edit corre en cada edición, y Node avisaba en todas que adivinó el tipo (DEC-003).
        assert.deepEqual([r.status, r.stderr], [0, ''], nombre);
      }
      for (const carpeta of ['hooks', 'hooks/validators', 'scripts', 'tests']) {
        for (const [forma, texto] of Object.entries(PROPIOS)) {
          const archivo = path.join(raiz, '.claude', carpeta, `${forma}.js`);
          fs.writeFileSync(archivo, texto);
          const r = correr({ command: 'node', args: [archivo] }, {}, raiz, raiz);
          assert.equal(r.status, 0, `${carpeta}/${forma}.js: ${r.stderr}`);
        }
      }
    });
  }
});

describe('LOS HOOKS DECLARADOS EN UN FRONTMATTER TAMBIÉN', () => {
  const declarados = ['skills', 'commands'].flatMap((d) => fs.readdirSync(path.join(CLAUDE, d), { recursive: true })
    .filter((f) => f.endsWith('.md'))
    .map((f) => [f, fs.readFileSync(path.join(CLAUDE, d, f), 'utf8').split('\n---')[0]]))
    // YAML `>-`: las líneas con más sangría que la clave son una sola.
    .flatMap(([f, fm]) => [...fm.matchAll(/^( *)command: >-\n((?:\1 +\S.*(?:\n|$))+)/gm)]
      .map((m) => [f, m[2].trim().split(/\n\s*/).join(' ')]))
    .filter(([, comando]) => deKoa({ command: comando }));

  test('los encuentra', () => assert.ok(declarados.length >= 5, `solo ${declarados.length}`));

  for (const [archivo, comando] of declarados) {
    test(archivo, () => {
      const r = correr({ command: comando }, { hook_event_name: 'Stop' });
      assert.doesNotMatch(r.stderr, /Cannot find module/);
      assert.notEqual(r.status, 1, r.stderr);
    });
  }
});

describe('DESDE UNA SUBCARPETA LOS GUARDIAS SIGUEN DECIDIENDO', () => {
  test('Architect Guard bloquea lo mismo que desde la raíz', () => {
    const mala = escribir('src/app/core/x.component.ts', "import { Input } from '@angular/core';\nexport class X { @Input() a = 1; }\n");
    for (const cwd of [proyecto, subcarpeta]) {
      const r = correr(hookDe('pre-write-guard.js'), mala, cwd);
      assert.equal(r.status, 2, `desde ${path.relative(padre, cwd)}: ${r.stderr}`);
    }
  });

  test('leer un índice levanta el Discovery Gate, esté donde esté cada hook', () => {
    const codigo = { session_id: 'otra', ...escribir('src/app/core/y.utils.ts', 'export const y = 1;\n') };
    assert.match(correr(hookDe('pre-write-guard.js'), codigo).stderr, /DISCOVERY GATE/);
    correr(hookDe('discovery-tracker.js'), {
      session_id: 'otra', hook_event_name: 'PostToolUse', tool_name: 'Read',
      tool_input: { file_path: path.join(proyecto, 'indices', 'UTILS.md') },
    }, path.join(proyecto, 'indices'));
    assert.equal(correr(hookDe('pre-write-guard.js'), codigo).status, 0);
  });

  test('lo escrito queda anotado en el proyecto: de eso depende que los índices se sincronicen', () => {
    correr(hookDe('write-tracker.js'), { ...escribir('src/app/core/z.service.ts', ''), hook_event_name: 'PostToolUse' });
    const anotado = JSON.parse(fs.readFileSync(path.join(proyecto, '.claude', 'temp', 'session-writes.json'), 'utf8'));
    assert.deepEqual(anotado, ['src/app/core/z.service.ts']);
  });

  test('Spec Gate frena código sin spec activa', () => {
    const specs = path.join(proyecto, 'specs');
    fs.mkdirSync(specs);
    try {
      const r = correr(hookDe('spec-gate.js'), escribir('src/app/core/z.service.ts', 'export class Z {}\n'));
      assert.equal(r.status, 2, r.stderr);
    } finally {
      fs.rmSync(specs, { recursive: true });
    }
  });

  test('Commit Guard mide el repo donde corre el commit', () => {
    const git = (cwd, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' });
    git(proyecto, 'init', '-q');
    git(proyecto, 'commit', '-q', '--allow-empty', '-m', 'inicio');
    const { LIMITE_LINEAS } = require('../hooks/commit-guard.js');
    const grande = Array.from({ length: LIMITE_LINEAS + 50 }, (_, i) => `export const n${i} = ${i};`).join('\n');
    fs.writeFileSync(path.join(proyecto, 'src', 'app', 'core', 'grande.ts'), grande);
    git(proyecto, 'add', 'src');
    const commit = { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m "x"' } };

    assert.match(correr(hookDe('commit-guard.js'), commit).stderr, /COMMIT-02/);

    // `cd ../otro-repo && git commit`: lo que hay preparado en este proyecto no es asunto de ese commit.
    const otro = path.join(padre, 'otro-repo');
    fs.mkdirSync(otro);
    git(otro, 'init', '-q');
    git(otro, 'commit', '-q', '--allow-empty', '-m', 'inicio');
    assert.equal(correr(hookDe('commit-guard.js'), commit, otro).status, 0);
  });
});
