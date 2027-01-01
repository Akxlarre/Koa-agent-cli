/**
 * Qué se commitea en un proyecto generado — HUE-039.
 *
 * Le pregunta a git (`check-ignore`), no al texto: `ng new` deja su propio `.gitignore` y el
 * CLI respeta lo que ya existe, así que el de Koa nunca llegaba a un proyecto nuevo.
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

import { copyTemplates, injectBoilerplate } from '../lib/scaffolder.js';

const TEMPLATES = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'templates');
const STACK = {
    primeng: true, gsap: true, supabase: true,
    ngrxSignals: false, e2e: false, cursor: false, windsurf: false,
};

/** Lo que importa del `.gitignore` que escribe `ng new` (Angular 21). */
const GITIGNORE_NG_NEW = [
    '/dist', '/node_modules', '.idea/',
    '.vscode/*', '!.vscode/settings.json', '!.vscode/extensions.json',
    '/.angular/cache', '.DS_Store', '',
].join('\n');

const LOCAL = [
    '.env', '.env.local',
    'context/domain.md', 'context/brief.md', 'context/constraints.md', 'context/lo-que-sea.md',
    '.claude/temp/session-writes.json', '.claude/logs/hooks.log', '.claude/author.local.json',
    'supabase/.temp/cli-latest', 'supabase/.branches/_current_branch', 'supabase/.env.keys', 'supabase/.env.local',
];
const DEL_REPO = [
    'context/learnings.md', 'context/decisions/TEMPLATE.md', 'context/decisions/ADR-001-x.md', 'context/.gitignore',
    '.env.example', '.mcp.json', 'indices/COMPONENTS.md', 'specs/ROADMAP.md',
    '.claude/settings.json', '.claude/author.local.json.example', '.vscode/extensions.json',
    'supabase/config.toml', 'supabase/migrations/20240101000000_auth_create_profiles.sql',
    'supabase/tests/database/profiles.test.sql', 'supabase/.gitignore',
];

const creados = [];

function proyecto(gitignore) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-gitignore-'));
    creados.push(dir);
    spawnSync('git', ['init', '-q'], { cwd: dir });
    if (gitignore !== undefined) fs.writeFileSync(path.join(dir, '.gitignore'), gitignore);
    return dir;
}

function comoNgNew(dir) {
    fs.mkdirSync(path.join(dir, 'src', 'app'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{}');
    fs.writeFileSync(path.join(dir, 'angular.json'), JSON.stringify({
        projects: { demo: { architect: { build: { options: {}, configurations: { production: {} } } } } },
    }));
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'demo', scripts: {} }));
}

const ignorado = (dir, rel) => spawnSync('git', ['check-ignore', '-q', rel], { cwd: dir }).status === 0;

function callado(fn) {
    const { log, warn } = console;
    console.log = console.warn = () => {};
    try { return fn(); } finally { Object.assign(console, { log, warn }); }
}

function exigir(dir, { ignorados, commiteados }) {
    assert.deepEqual(ignorados.filter((f) => !ignorado(dir, f)), [], 'se commitearía y no debe');
    assert.deepEqual(commiteados.filter((f) => ignorado(dir, f)), [], 'quedó ignorado y hace falta en el repo');
}

afterEach(() => {
    for (const dir of creados.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('.gitignore del proyecto generado', () => {
    test('proyecto nuevo: se suma al de `ng new`, sin perder lo que traía', () => {
        const dir = proyecto(GITIGNORE_NG_NEW);
        comoNgNew(dir);
        callado(() => {
            copyTemplates(TEMPLATES, dir, 'demo', STACK, { proyectoNuevo: true });
            injectBoilerplate(TEMPLATES, dir, STACK);
        });

        assert.ok(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8').startsWith(GITIGNORE_NG_NEW.trimEnd()));
        exigir(dir, { ignorados: [...LOCAL, 'dist/x.js'], commiteados: DEL_REPO });
    });

    test('una segunda pasada no duplica el bloque', () => {
        const dir = proyecto(GITIGNORE_NG_NEW);
        comoNgNew(dir);
        callado(() => {
            injectBoilerplate(TEMPLATES, dir, STACK);
            injectBoilerplate(TEMPLATES, dir, STACK);
        });

        assert.equal(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8').split('# >>> koa').length, 2);
    });

    test('Inject Only en una carpeta vacía: recibe la plantilla entera', () => {
        const dir = proyecto();
        callado(() => copyTemplates(TEMPLATES, dir, 'demo', STACK));

        exigir(dir, {
            ignorados: [...LOCAL, 'node_modules/x'],
            commiteados: DEL_REPO.filter((f) => !f.startsWith('.vscode')),
        });
    });

    test('Inject Only sobre un repo ajeno: no toca su .gitignore, y el harness y context/ ignoran lo suyo (HUE-090)', () => {
        const dir = proyecto('dist/\n');
        callado(() => copyTemplates(TEMPLATES, dir, 'demo', STACK));

        assert.equal(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), 'dist/\n');
        exigir(dir, { ignorados: LOCAL.filter((f) => /^(?:\.claude|context)\//.test(f)), commiteados: DEL_REPO });
    });
});
