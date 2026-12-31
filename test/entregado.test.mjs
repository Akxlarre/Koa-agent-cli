/**
 * entregado.test.mjs — Actualizar un proyecto sin perder lo que cambió (lib/entregado.js)
 */
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { copyTemplates } from '../lib/scaffolder.js';
import { conSusVariables, historial, resolver, unirJson } from '../lib/entregado.js';

const g = (matcher, ...cmds) => ({ ...(matcher ? { matcher } : {}), hooks: cmds.map((command) => ({ type: 'command', command })) });
const comandos = (s) => Object.values(s.hooks).flat().flatMap((x) => x.hooks.map((h) => h.command)).sort();

describe('unirJson: settings.json', () => {
    const base = { hooks: { Stop: [g(null, 'a', 'b')], PreToolUse: [g('Bash', 'c')] } };
    const nuevo = { permissions: { ask: ['Edit(/x)'] }, hooks: { Stop: [g(null, 'a', 'b', 'nuevo')], PreToolUse: [g('Bash', 'c'), g('Read', 'd')] } };

    test('un hook del proyecto en un grupo de Koa', () => {
        const r = unirJson(base, { hooks: { Stop: [g(null, 'a', 'b', 'mio')], PreToolUse: [g('Bash', 'c')] } }, nuevo);
        assert.deepEqual(comandos(r), ['a', 'b', 'c', 'd', 'mio', 'nuevo']);
        assert.deepEqual(r.permissions, nuevo.permissions);
    });
    test('un grupo propio con el mismo matcher', () => {
        const r = unirJson(base, { hooks: { Stop: [g(null, 'a', 'b'), g(null, 'mio')], PreToolUse: [g('Bash', 'c')] } }, nuevo);
        assert.deepEqual(comandos(r), ['a', 'b', 'c', 'd', 'mio', 'nuevo']);
    });
    test('un hook de Koa que el proyecto sacó sigue afuera, y uno que Koa sacó se va', () => {
        const r = unirJson(base, { hooks: { Stop: [g(null, 'a')], PreToolUse: [g('Bash', 'c')] } }, { hooks: { Stop: [g(null, 'a', 'b', 'nuevo')], PreToolUse: [] } });
        assert.deepEqual(comandos(r), ['a', 'nuevo']);
    });
    test('dos hooks del proyecto con el mismo comando y otros args, u otro if, son dos', () => {
        const hook = (x) => ({ type: 'command', command: 'bash', ...x });
        const mios = [hook({ args: ['a.sh'] }), hook({ args: ['b.sh'] }), hook({ args: ['b.sh'], if: 'Bash(git *)' })];
        const r = unirJson({}, { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: mios }] } }, nuevo);
        assert.deepEqual(r.hooks.PreToolUse.find((x) => x.matcher === 'Bash').hooks, [hook({ command: 'c' }), ...mios]);
    });
    test('permisos de los dos lados, y un valor que cambiaron los dos queda como lo dejó el proyecto', () => {
        const r = unirJson({ permissions: { allow: ['A'] }, model: 'x' }, { permissions: { allow: ['A', 'mio'] }, model: 'mio' }, { permissions: { allow: ['A', 'koa'] }, model: 'koa' });
        assert.deepEqual(r, { permissions: { allow: ['A', 'koa', 'mio'] }, model: 'mio' });
    });
});

describe('resolver', () => {
    const v1 = 'uno\ndos\ntres\ncuatro\ncinco\n', v2 = 'uno\ndos\ntres\ncuatro\ncinco, mejor\n';
    const V1 = { texto: v1, desde: '2026-01-01' }, V2 = { texto: v2, desde: '2026-06-01' };
    test('nadie lo tocó: se reemplaza', () => assert.deepEqual(resolver(v1, v2, [V1]), { que: 'reemplazar', texto: v2 }));
    test('nadie lo tocó, con renglones de Windows', () => assert.equal(resolver(v1.replace(/\n/g, '\r\n'), v2, [V1]).que, 'reemplazar'));
    test('los dos cambiaron partes distintas: se unen', () => assert.deepEqual(resolver(v1.replace('uno', 'UNO'), v2, [V1]), { que: 'unir', texto: v2.replace('uno', 'UNO') }));
    test('cambiaron lo mismo: queda el del proyecto', () => assert.equal(resolver(v1.replace('cinco', 'CINCO'), v2, [V1]).que, 'al-lado'));
    test('dos versiones igual de cerca: cuenta la que el proyecto tenía por fecha', () => {
        const mio = v1.replace('cinco', 'CINCO');
        assert.equal(resolver(mio, v2, [V2, V1], { fecha: '2026-03-01' }).que, 'al-lado', 'partió de la 1 y Koa cambió la misma línea');
        assert.deepEqual(resolver(mio, v2, [V2, V1], { fecha: '2026-07-01' }), { que: 'unir', texto: mio }, 'ya tenía la 2');
    });
    test('Koa nunca lo entregó: es del proyecto', () => assert.equal(resolver('otra cosa', v2, []).que, 'al-lado'));
    test('no es texto UTF-8, y git lo ve binario: queda el del proyecto', () => {
        assert.equal(resolver(Buffer.from('\ufeff# Lo mío', 'utf16le').toString('utf8'), v2, [V2, V1]).que, 'al-lado');
    });

    describe('la primera vez, que un archivo se llame igual no dice que partió de uno de Koa', () => {
        const primera = { primera: true };
        test('un merge que no trae nada no es una unión; uno que trae algo, sí', () => {
            assert.deepEqual(resolver('# Lo mío\n', v2, [V2], primera), { que: 'al-lado', texto: v2 });
            assert.deepEqual(resolver(v1.replace('uno', 'UNO'), v2, [V1], primera), { que: 'unir', texto: v2.replace('uno', 'UNO') });
        });
        test('settings.json suma lo de los dos, aunque se parezca a uno viejo de Koa', () => {
            const s = (matcher, ...cmds) => ({ hooks: { PostToolUse: [g(matcher, ...cmds)] } });
            // Koa tuvo este mismo `matcher` y después lo cambió: tomarlo de base se llevaría el hook del proyecto.
            const vieja = { texto: JSON.stringify(s('Edit|Write', 'koa')), desde: '2026-02-26' };
            const { que, texto } = resolver(JSON.stringify(s('Edit|Write', 'mio')), JSON.stringify(s('Edit|Write|MultiEdit', 'koa')), [vieja], { ...primera, json: true });
            assert.equal(que, 'unir');
            assert.deepEqual(comandos(JSON.parse(texto)), ['koa', 'mio']);
        });
        test('un settings.json que no se puede leer queda como está', () => {
            assert.equal(resolver('{ "a": 1, }', '{ "b": 2 }', [], { ...primera, json: true }).que, 'al-lado');
        });
    });
});

test('el nombre, la versión y la fecha no cuentan como un cambio', () => {
    const deKoa = '# {{PROJECT_NAME}} — v{{BLUEPRINT_VERSION}}\nTexto.\n';
    assert.equal(conSusVariables(deKoa, '# tienda — v7.0.0\nTexto.\n'), '# tienda — v7.0.0\nTexto.\n');
});

test('el historial de este repo tiene la versión de hoy de cada archivo', { skip: !historial(path.resolve(import.meta.dirname, '..')) }, () => {
    const versiones = historial(path.resolve(import.meta.dirname, '..'));
    assert.ok(versiones('.claude/settings.json').length > 0);
    assert.deepEqual(versiones('no/existe.md'), []);
});

describe('actualizar un proyecto (copyTemplates)', () => {
    const LARGA = Array.from({ length: 30 }, (_, i) => `Línea ${i}.`).join('\n');
    const sh = (cwd, a, env = {}) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd, stdio: 'pipe', env: { ...process.env, ...env } });
    const commit = (cwd, fecha = '2026-03-01T00:00:00Z') => { sh(cwd, ['add', '-A']); sh(cwd, ['commit', '-qm', 'x'], { GIT_COMMITTER_DATE: fecha }); };
    const escribir = (dir, archivos) => Object.entries(archivos).forEach(([f, t]) => {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.writeFileSync(path.join(dir, f), t);
    });
    const REGLA = '.claude/rules/';
    const v1 = { [`${REGLA}intacta.md`]: `Vieja.\n${LARGA}\n{{PROJECT_NAME}} es texto.`, [`${REGLA}editada.md`]: `Vieja.\n${LARGA}`, [`${REGLA}choca.md`]: `Vieja.\n${LARGA}`, [`${REGLA}sacada.md`]: 'Sobra.', '.claude/settings.json': '{}', 'CLAUDE.md': `# {{PROJECT_NAME}} v{{BLUEPRINT_VERSION}}\n${LARGA}` };
    const v2 = Object.fromEntries(Object.entries(v1).map(([f, t]) => [f, t.replace('Vieja.', 'Nueva.')]));

    let dir, koa, proyecto, dicho;
    const actualizar = () => {
        const real = console.log; dicho = ''; console.log = (t = '') => { dicho += `${t}\n`; };
        try { copyTemplates(path.join(koa, 'templates'), proyecto, 'demo'); } finally { console.log = real; }
    };
    const lee = (f) => fs.readFileSync(path.join(proyecto, f), 'utf8');

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-act-')); koa = path.join(dir, 'koa'); proyecto = path.join(dir, 'proyecto');
        for (const d of [koa, proyecto]) { fs.mkdirSync(d); sh(d, ['init', '-q']); }
        const enKoa = (v, fecha) => { escribir(path.join(koa, 'templates'), v); commit(koa, fecha); };
        enKoa(v1, '2026-01-01T00:00:00Z'); actualizar(); commit(proyecto);
        enKoa(v2, '2026-06-01T00:00:00Z');
        escribir(proyecto, { 'blueprint.json': '{"generatedAt":"2026-03-01T00:00:00Z"}', [`${REGLA}editada.md`]: `Vieja.\n${LARGA}\nMía.`, [`${REGLA}choca.md`]: `La mía.\n${LARGA}`, [`${REGLA}propia.md`]: 'Propia.', 'CLAUDE.md': `${lee('CLAUDE.md')}\nMía.` });
        fs.rmSync(path.join(proyecto, REGLA, 'sacada.md')); commit(proyecto);
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    test('lo intacto se reemplaza, lo cambiado se une, lo que choca queda y lo sacado no vuelve', () => {
        actualizar();
        assert.match(lee(`${REGLA}intacta.md`), /^Nueva\.[\s\S]*\{\{PROJECT_NAME\}\} es texto\.$/);
        assert.match(lee(`${REGLA}editada.md`), /^Nueva\.[\s\S]*Mía\.$/);
        assert.match(lee(`${REGLA}choca.md`), /^La mía\./);
        const nueva = fs.readdirSync(path.join(proyecto, 'tmp')).find((x) => x.startsWith('koa-'));
        assert.match(lee(`tmp/${nueva}/${REGLA}choca.md`), /^Nueva\./);
        assert.equal(lee(`${REGLA}propia.md`), 'Propia.');
        assert.ok(!fs.existsSync(path.join(proyecto, REGLA, 'sacada.md')));
        assert.match(lee('CLAUDE.md'), /^# demo v[\d.]+\n[\s\S]*Mía\.$/);
        assert.deepEqual([...dicho.matchAll(/· (\S+)/g)].map((m) => m[1]).sort(), [`${REGLA}choca.md`, `${REGLA}editada.md`, `${REGLA}sacada.md`, 'CLAUDE.md']);
    });

    test('sin el historial de Koa reemplaza, como siempre, y nombra lo que reemplazó', () => {
        fs.rmSync(path.join(koa, '.git'), { recursive: true });
        actualizar();
        assert.match(lee(`${REGLA}editada.md`), /^Nueva\.(?![\s\S]*Mía)/);
        assert.match(dicho, /se reemplazaron[\s\S]*editada\.md/);
    });

    describe('con Koa pero sin blueprint.json, que es de la 6.0, se actualiza como los demás', () => {
        const deKoa = (cmd) => ({ hooks: { PreToolUse: [g('Bash', cmd)] } });
        const con = (cmd, extra) => ({ '.claude/hooks/pre-write-guard.js': `// lee indices/, y es el ${cmd}`, '.claude/settings.json': JSON.stringify({ ...deKoa(cmd), ...extra }) });
        beforeEach(() => {
            for (const cmd of ['viejo', 'nuevo']) { escribir(path.join(koa, 'templates'), con(cmd)); commit(koa); }
            fs.rmSync(path.join(proyecto, 'blueprint.json'));
            escribir(proyecto, con('viejo', { permissions: { allow: ['mio'] } }));
        });
        test('une, y ningún hook queda conectado dos veces', () => {
            actualizar();
            assert.deepEqual(JSON.parse(lee('.claude/settings.json')), { ...deKoa('nuevo'), permissions: { allow: ['mio'] } });
            assert.match(dicho, /cambiaste y chocan[\s\S]*choca\.md/);
        });
        test('y sin el historial de Koa reemplaza, y lo nombra', () => {
            fs.rmSync(path.join(koa, '.git'), { recursive: true });
            actualizar();
            assert.deepEqual(JSON.parse(lee('.claude/settings.json')), deKoa('nuevo'));
            assert.match(dicho, /se reemplazaron[\s\S]*settings\.json/);
        });
    });

    test('quien borró .claude/ entero lo recupera', () => {
        fs.rmSync(path.join(proyecto, '.claude'), { recursive: true }); commit(proyecto);
        actualizar();
        assert.ok(fs.existsSync(path.join(proyecto, REGLA, 'sacada.md')));
    });
});
