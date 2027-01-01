/**
 * Contrato de precedencia del scaffolder.
 *
 * Estas pruebas existen por un modo de fallo concreto: `copyRecursiveSync` hacía un
 * `fs.copyFileSync` pelado y `writeBlueprintJson` reescribía el archivo entero, así
 * que correr el CLI dentro de una carpeta exportada por Wikiflow —el paso 5 del
 * flujo que documenta el propio contrato— borraba `context/domain.md`,
 * `indices/DATABASE.md` y el `tier` del blueprint. Sin aviso.
 *
 * Una regresión acá no rompe un build: destruye trabajo del usuario en silencio.
 *
 * `node --test test/*.test.mjs`
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { copyTemplates, injectBoilerplate, writeBlueprintJson } from '../lib/scaffolder.js';
import { validateBlueprintJson } from '../lib/config.js';

const FULL_STACK = {
    primeng: true, supabase: true,
    ngrxSignals: false, e2e: false, cursor: false, windsurf: false,
};

function mkdtemp() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'koa-prec-'));
}

function write(root, rel, content) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    return full;
}

/** Lo que distingue una actualización de la primera vez: con él, lo que hay puede ser de Koa (HUE-070). */
const conKoa = (root) => write(root, 'blueprint.json', '{}');

const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (root, rel) => fs.existsSync(path.join(root, rel));

/** templates/ mínimo: una ruta del harness y varias de contenido del proyecto. */
function makeTemplates() {
    const dir = mkdtemp();
    write(dir, '.claude/CLAUDE.md', 'HARNESS v7');
    write(dir, 'docs/GUIDE.md', 'GUIA v7');
    write(dir, 'CLAUDE.md', 'RAIZ v7');
    write(dir, 'context/domain.md', 'SKELETON dominio (PENDING)');
    write(dir, 'context/brief.md', 'SKELETON brief (PENDING)');
    write(dir, 'indices/DATABASE.md', 'SKELETON database');
    write(dir, 'supabase/migrations/20240101000000_auth.sql', '-- seed auth');
    write(dir, 'gitignore.template', 'node_modules/');
    return dir;
}

// ─── copyTemplates: precedencia ──────────────────────────────────────────────

test('docs/PATTERNS.md y docs/HARNESS-SCOPE.md: el CLI los siembra y después son del proyecto', () => {
    const tmpl = makeTemplates();
    write(tmpl, 'docs/PATTERNS.md', 'CATALOGO v7');
    write(tmpl, 'docs/HARNESS-SCOPE.md', 'ALCANCE v7');
    const nuevo = mkdtemp();
    copyTemplates(tmpl, nuevo, 'proyecto');
    assert.equal(read(nuevo, 'docs/PATTERNS.md'), 'CATALOGO v7');

    const existente = mkdtemp();
    conKoa(existente);
    write(existente, 'docs/PATTERNS.md', 'con las referencias del proyecto');
    write(existente, 'docs/HARNESS-SCOPE.md', 'con las reglas del proyecto');
    write(existente, 'docs/GUIDE.md', 'GUIA vieja');
    copyTemplates(tmpl, existente, 'proyecto');
    assert.equal(read(existente, 'docs/PATTERNS.md'), 'con las referencias del proyecto');
    assert.equal(read(existente, 'docs/HARNESS-SCOPE.md'), 'con las reglas del proyecto');
    assert.equal(read(existente, 'docs/GUIDE.md'), 'GUIA v7', 'el resto de docs/ sigue siendo del CLI');
});

test('settings.local.json: el CLI lo siembra y después es de la persona (HUE-045)', () => {
    const tmpl = makeTemplates();
    write(tmpl, '.claude/settings.json', 'CABLEADO v7');
    write(tmpl, '.claude/settings.local.json', 'permisos sugeridos');
    const nuevo = mkdtemp();
    copyTemplates(tmpl, nuevo, 'proyecto');
    assert.equal(read(nuevo, '.claude/settings.local.json'), 'permisos sugeridos');

    const existente = mkdtemp();
    conKoa(existente);
    write(existente, '.claude/settings.json', 'CABLEADO v6');
    write(existente, '.claude/settings.local.json', 'permisos que aprobó la persona');
    copyTemplates(tmpl, existente, 'proyecto');
    assert.equal(read(existente, '.claude/settings.local.json'), 'permisos que aprobó la persona');
    assert.equal(read(existente, '.claude/settings.json'), 'CABLEADO v7', 'el cableado de hooks sigue siendo del CLI');
});

test('preserva el contexto capturado en vez de pisarlo con skeletons', () => {
    const tmpl = makeTemplates();
    const target = mkdtemp();
    write(target, 'context/domain.md', 'DOMINIO REAL — 8 contextos');
    write(target, 'indices/DATABASE.md', 'DATABASE REAL — 41 tablas');

    copyTemplates(tmpl, target, 'proyecto');

    assert.equal(read(target, 'context/domain.md'), 'DOMINIO REAL — 8 contextos');
    assert.equal(read(target, 'indices/DATABASE.md'), 'DATABASE REAL — 41 tablas');
});

test('sí escribe el skeleton cuando el archivo no existe', () => {
    const tmpl = makeTemplates();
    const target = mkdtemp();
    write(target, 'context/domain.md', 'DOMINIO REAL');

    copyTemplates(tmpl, target, 'proyecto');

    // domain.md existía y se preserva; brief.md no, así que llega el skeleton.
    assert.equal(read(target, 'context/domain.md'), 'DOMINIO REAL');
    assert.equal(read(target, 'context/brief.md'), 'SKELETON brief (PENDING)');
});

test('el harness SÍ se sobrescribe — es lo que el CLI mantiene', () => {
    const tmpl = makeTemplates();
    const target = mkdtemp();
    conKoa(target);
    write(target, '.claude/CLAUDE.md', 'HARNESS v6 viejo');
    write(target, 'docs/GUIDE.md', 'GUIA v6 vieja');
    write(target, 'CLAUDE.md', 'RAIZ v6 vieja');

    copyTemplates(tmpl, target, 'proyecto');

    assert.equal(read(target, '.claude/CLAUDE.md'), 'HARNESS v7');
    assert.equal(read(target, 'docs/GUIDE.md'), 'GUIA v7');
    assert.equal(read(target, 'CLAUDE.md'), 'RAIZ v7');
});

test('no pisa una migración propia y convive con los seeds', () => {
    const tmpl = makeTemplates();
    const target = mkdtemp();
    write(target, 'supabase/migrations/20260811000000_initial_schema.sql', '-- schema v2');

    copyTemplates(tmpl, target, 'proyecto');

    assert.equal(read(target, 'supabase/migrations/20260811000000_initial_schema.sql'), '-- schema v2');
    assert.ok(exists(target, 'supabase/migrations/20240101000000_auth.sql'));
});

// ─── copyTemplates: un proyecto que ya tiene su base (HUE-061) ───────────────

for (const [caso, rel, contenido] of [
    ['supabase/config.toml', 'supabase/config.toml', 'major_version = 15'],
    ['supabase/config.jsonc', 'supabase/config.jsonc', '{}'],
    ['supabase-js en su package.json', 'package.json', '{"dependencies":{"@supabase/supabase-js":"^2"}}'],
]) {
    test(`HUE-061 — con ${caso}, la base es del proyecto y no recibe la de Koa`, () => {
        const tmpl = makeTemplates();
        const target = mkdtemp();
        write(target, rel, contenido);

        copyTemplates(tmpl, target, 'proyecto');

        assert.ok(!exists(target, 'supabase/migrations'), 'le sumó migraciones a una base ajena');
        assert.ok(exists(target, '.claude/CLAUDE.md'), 'el resto del harness sí llega');
    });
}

test('HUE-061 — en un proyecto que acaba de crear el CLI, supabase-js lo puso Koa: la base llega', () => {
    const tmpl = makeTemplates();
    const target = mkdtemp();
    write(target, 'package.json', '{"dependencies":{"@supabase/supabase-js":"^2"}}');

    copyTemplates(tmpl, target, 'proyecto', FULL_STACK, { proyectoNuevo: true });

    assert.ok(exists(target, 'supabase/migrations/20240101000000_auth.sql'));
});

test('HUE-061 — un package.json sin Supabase, o que no se puede leer, no es una base propia', () => {
    for (const contenido of ['{"dependencies":{}}', '{ roto']) {
        const tmpl = makeTemplates();
        const target = mkdtemp();
        write(target, 'package.json', contenido);

        copyTemplates(tmpl, target, 'proyecto');

        assert.ok(exists(target, 'supabase/migrations/20240101000000_auth.sql'), contenido);
    }
});

test('respeta un .gitignore existente (gitignore.template no lo pisa)', () => {
    const tmpl = makeTemplates();
    const target = mkdtemp();
    write(target, '.gitignore', 'dist/\n.env.local');

    copyTemplates(tmpl, target, 'proyecto');

    assert.equal(read(target, '.gitignore'), 'dist/\n.env.local');
});

test('en un destino vacío copia todo', () => {
    const tmpl = makeTemplates();
    const target = mkdtemp();

    copyTemplates(tmpl, target, 'proyecto');

    for (const f of ['.claude/CLAUDE.md', 'docs/GUIDE.md', 'context/domain.md',
                     'indices/DATABASE.md', '.gitignore']) {
        assert.ok(exists(target, f), `falta ${f}`);
    }
});

// ─── writeBlueprintJson: merge ───────────────────────────────────────────────

const readBp = (dir) => JSON.parse(read(dir, 'blueprint.json'));

test('preserva los campos que escribe Wikiflow', () => {
    const target = mkdtemp();
    write(target, 'blueprint.json', JSON.stringify({
        name: 'koa-agent-blueprint', version: '6.5.0', generatedAt: '2026-01-01T00:00:00.000Z',
        scaffoldMode: 'inject-only',
        tier: 'agency',
        team: { size: 5, horizon6mo: 'growing' },
        product: { complexity: 'domain-heavy', lifespan: 'long-lived' },
        deployment: null,
        stack: { angular: true, tailwind: true, primeng: true, supabase: true, ngrxSignals: false, e2e: false, cursor: false, windsurf: false },
    }));

    writeBlueprintJson(target, false, FULL_STACK);
    const bp = readBp(target);

    assert.equal(bp.tier, 'agency');
    assert.deepEqual(bp.team, { size: 5, horizon6mo: 'growing' });
    assert.deepEqual(bp.product, { complexity: 'domain-heavy', lifespan: 'long-lived' });
    assert.equal(bp.deployment, null);
});

test('en inject-only NO reescribe el stack — no instaló nada', () => {
    const target = mkdtemp();
    write(target, 'blueprint.json', JSON.stringify({
        name: 'koa-agent-blueprint', version: '6.5.0', generatedAt: '2026-01-01T00:00:00.000Z',
        scaffoldMode: 'inject-only',
        stack: { angular: true, tailwind: true, primeng: false, gsap: true, supabase: false, ngrxSignals: true, e2e: false, cursor: false, windsurf: false },
    }));

    writeBlueprintJson(target, false, FULL_STACK);
    const bp = readBp(target);

    assert.equal(bp.stack.primeng, false);
    assert.equal(bp.stack.supabase, false);
    assert.equal(bp.stack.ngrxSignals, true);
    // De un proyecto creado hasta la 7.2: sigue siendo un blueprint válido.
    assert.equal(bp.stack.gsap, true);
    assert.deepEqual(validateBlueprintJson(bp).errors, []);
});

test('en full-scaffold el stack SÍ lo escribe el CLI — refleja lo instalado', () => {
    const target = mkdtemp();
    write(target, 'blueprint.json', JSON.stringify({
        name: 'koa-agent-blueprint', version: '6.5.0', generatedAt: '2026-01-01T00:00:00.000Z',
        scaffoldMode: 'full-scaffold',
        stack: { angular: true, tailwind: true, primeng: false, supabase: false, ngrxSignals: false, e2e: false, cursor: false, windsurf: false },
    }));

    writeBlueprintJson(target, true, FULL_STACK);
    const bp = readBp(target);

    assert.equal(bp.stack.primeng, true);
    assert.equal(bp.stack.supabase, true);
});

test('escribe scaffoldMode y elimina el mode legacy', () => {
    const target = mkdtemp();
    write(target, 'blueprint.json', JSON.stringify({
        name: 'koa-agent-blueprint', version: '6.4.0', generatedAt: '2026-01-01T00:00:00.000Z',
        mode: 'full-scaffold',
        stack: { angular: true },
    }));

    writeBlueprintJson(target, true, FULL_STACK);
    const bp = readBp(target);

    assert.equal(bp.scaffoldMode, 'full-scaffold');
    assert.ok(!('mode' in bp), 'el alias legacy no debe quedar duplicado');
});

test('managedPaths no declara indices/** — ahí escribe Wikiflow', () => {
    const target = mkdtemp();
    writeBlueprintJson(target, true, FULL_STACK);
    const bp = readBp(target);

    assert.ok(!bp.managedPaths.includes('indices/**'));
    assert.ok(bp.managedPaths.includes('.claude/**'));
    assert.ok(bp.managedPaths.includes('docs/**'));
});

test('un blueprint corrupto no aborta el scaffold', () => {
    const target = mkdtemp();
    write(target, 'blueprint.json', '{ esto no es json');

    writeBlueprintJson(target, true, FULL_STACK);
    const bp = readBp(target);

    // Ilegible ⇒ no hay nada que preservar: se reescribe entero y sigue siendo válido.
    assert.equal(bp.scaffoldMode, 'full-scaffold');
    assert.equal(bp.name, 'koa-agent-blueprint');
    assert.deepEqual(validateBlueprintJson(bp).errors, []);
});

// ─── validateBlueprintJson ───────────────────────────────────────────────────

const baseBp = {
    name: 'koa-agent-blueprint', version: '7.0.0', generatedAt: '2026-08-11T00:00:00.000Z',
    stack: { angular: true },
};

test('acepta scaffoldMode y también el mode legacy', () => {
    assert.ok(validateBlueprintJson({ ...baseBp, scaffoldMode: 'inject-only' }).ok);
    assert.ok(validateBlueprintJson({ ...baseBp, mode: 'inject-only' }).ok);
});

test('exige alguno de los dos', () => {
    const res = validateBlueprintJson(baseBp);
    assert.equal(res.ok, false);
    assert.match(res.errors.join(' '), /scaffoldMode/);
});

test('los campos de Wikiflow son opcionales', () => {
    // Un proyecto arrancado directo con el CLI nunca pasó por las fases.
    assert.ok(validateBlueprintJson({ ...baseBp, scaffoldMode: 'full-scaffold' }).ok);
});

test('valida tier, team y product cuando sí están', () => {
    const bad = validateBlueprintJson({
        ...baseBp, scaffoldMode: 'full-scaffold',
        tier: 'enterprise',
        team: { size: 'dos', horizon6mo: 'exploding' },
        product: { complexity: 'muy-compleja', lifespan: 'eterna' },
    });
    assert.equal(bad.ok, false);
    const msg = bad.errors.join(' | ');
    for (const campo of ['tier', 'team.size', 'team.horizon6mo', 'product.complexity', 'product.lifespan']) {
        assert.match(msg, new RegExp(campo.replace('.', '\\.')), `no reportó ${campo}`);
    }
});

test('acepta el blueprint real de Wikiflow para familiar v2', () => {
    const res = validateBlueprintJson({
        ...baseBp,
        scaffoldMode: 'inject-only',
        tier: 'starter',
        team: { size: 2, horizon6mo: 'stable' },
        product: { complexity: 'domain-heavy', lifespan: 'long-lived' },
        deployment: null,
    });
    assert.deepEqual(res.errors, []);
});

test('--with-e2e: llega la revisión visual con sus comandos, y las pruebas de siempre no la corren', () => {
    const nuevo = mkdtemp();
    write(nuevo, 'package.json', '{"scripts":{}}');
    write(nuevo, 'tsconfig.json', '{"compilerOptions":{}}');
    write(nuevo, 'angular.json', '{"projects":{"x":{"architect":{"build":{"options":{}}}}}}');
    write(nuevo, 'src/app/app.config.ts', '');
    const templates = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
    injectBoilerplate(templates, nuevo, { ...FULL_STACK, e2e: true });

    const scripts = JSON.parse(read(nuevo, 'package.json')).scripts;
    for (const comando of ['qa:visual', 'qa:visual:aprobar']) {
        const config = scripts[comando].match(/--config (\S+)/)[1];
        assert.ok(exists(nuevo, config), `${comando} usa ${config}, que no llegó`);
    }
    // Si revisar guardara lo que ve, nunca podría fallar.
    assert.doesNotMatch(scripts['qa:visual'], /update/);
    assert.match(read(nuevo, 'playwright.calidad.config.ts'), /updateSnapshots: 'none'/);
    assert.match(read(nuevo, 'playwright.config.ts'), /testIgnore: '\*\*\/calidad\/\*\*'/);
    for (const f of ['pantallas.ts', 'barrido.spec.ts', 'soporte/navegador.ts', 'soporte/accesibilidad.ts']) {
        assert.ok(exists(nuevo, `e2e/calidad/${f}`), f);
    }
});

// ─── La zona horaria ─────────────────────────────────────────────────────────

test('HUE-095: el proyecto nace con la zona de este equipo, no en UTC', () => {
    const plantillas = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
    const destino = mkdtemp();
    write(destino, 'tsconfig.json', '{}');
    write(destino, 'package.json', '{}');
    write(destino, 'angular.json', JSON.stringify({ projects: { p: { architect: { build: { options: { styles: [] }, configurations: {} } } } } }));
    const antes = process.env.TZ;
    process.env.TZ = 'America/Santiago';
    try {
        injectBoilerplate(plantillas, destino, FULL_STACK);
    } finally {
        if (antes === undefined) delete process.env.TZ; else process.env.TZ = antes;
    }
    assert.match(read(destino, 'src/app/core/utils/app-time.utils.ts'), /^export const APP_TIME_ZONE = 'America\/Santiago';$/m);
});
