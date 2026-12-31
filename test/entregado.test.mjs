/**
 * entregado.test.mjs — Actualizar un proyecto sin perder lo que cambió (lib/entregado.js)
 */
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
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

    describe('Koa y el proyecto cambiaron el mismo grupo (HUE-071)', () => {
        const con = (...grupos) => ({ hooks: { PostToolUse: grupos } });
        const RUTA = 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/k.js"', VIEJA = 'node .claude/hooks/k.js';

        test('Koa cambia el matcher: lo del proyecto queda en el grupo de antes, y lo de Koa va al nuevo', () => {
            const hoy = con(g('Edit|Write|MultiEdit', 'koa'));
            assert.deepEqual(unirJson(con(g('Edit|Write', 'koa')), con(g('Edit|Write', 'koa', 'mio')), hoy), con(g('Edit|Write|MultiEdit', 'koa'), g('Edit|Write', 'mio')));
            assert.deepEqual(unirJson(con(g('Edit|Write', 'koa')), { ...con(g('Edit|Write', 'koa')), model: 'x' }, hoy), { ...hoy, model: 'x' });
        });
        test('lo cambia el proyecto: queda el suyo, y le llega lo que Koa cambió o agregó', () => {
            const r = unirJson(con(g('Edit', VIEJA)), con(g('Edit|Read', VIEJA)), con(g('Edit', RUTA, 'nuevo')));
            assert.deepEqual(r, con(g('Edit|Read', RUTA), g('Edit', 'nuevo')));
        });
        test('Koa escribe la ruta de otra forma: sigue siendo el mismo hook', () => {
            const lento = { hooks: [{ type: 'command', command: VIEJA, timeout: 90 }] };
            assert.deepEqual(unirJson(con(g(null, VIEJA)), con(lento), con(g(null, RUTA))), con({ hooks: [{ ...lento.hooks[0], command: RUTA }] }));
            // El proyecto ya la había corregido por su cuenta: no queda dos veces, ni si ya había quedado así.
            const suya = 'node "$CLAUDE_PROJECT_DIR"/.claude/hooks/k.js';
            assert.deepEqual(unirJson(con(g(null, VIEJA)), con(g(null, suya)), con(g(null, RUTA))), con(g(null, suya)));
            assert.deepEqual(unirJson(con(g(null, RUTA)), con(g(null, suya, RUTA)), con(g(null, RUTA, 'nuevo'))), con(g(null, suya, 'nuevo')));
            assert.deepEqual(unirJson({}, con(lento), con(g(null, RUTA))), con({ hooks: [{ ...lento.hooks[0], command: RUTA }] }), 'lo había conectado a mano');
        });
        test('lo que el proyecto sacó no vuelve, sea un hook o el evento entero', () => {
            const base = con(g(null, VIEJA, 'otro')), hoy = con(g(null, RUTA, 'otro', 'nuevo'));
            assert.deepEqual(unirJson(base, con(g(null, 'otro')), hoy), con(g(null, 'otro', 'nuevo')));
            assert.deepEqual(unirJson(base, { hooks: {} }, hoy), con(g(null, 'nuevo')));
            assert.deepEqual(unirJson(con(g(null, VIEJA)), { hooks: {} }, con(g(null, RUTA))), { hooks: {} });
        });
        test('lo que Koa saca se va, también si el proyecto lo había ajustado', () => {
            const ajustado = { matcher: 'Edit|Read', hooks: [{ type: 'command', command: 'koa', timeout: 90 }, { type: 'command', command: 'mio' }] };
            assert.deepEqual(unirJson(con(g('Edit', 'koa')), con(ajustado), { hooks: {} }), con(g('Edit|Read', 'mio')));
        });
        test('el mismo hook en dos grupos son dos', () => {
            const los = (...matchers) => con(...matchers.map((x) => g(x, 'koa')));
            assert.deepEqual(unirJson(los('Bash', 'mcp'), los('mcp'), { ...los('Bash', 'mcp'), model: 'x' }), { ...los('mcp'), model: 'x' });
            assert.deepEqual(unirJson(los('Bash'), { hooks: {} }, los('Bash', 'mcp')), los('mcp'), 'uno nuevo de Koa llega');
        });
        test('uno que el proyecto ya tenía y ahora trae Koa queda una vez', () => {
            assert.deepEqual(unirJson(con(g(null, 'a')), con(g(null, 'a', 'b', 'mio')), con(g(null, 'a', 'b'))), con(g(null, 'a', 'b', 'mio')));
        });
        test('algo que no es un grupo queda como está', () => {
            const suelto = { type: 'command', command: 'mio' };
            assert.deepEqual(unirJson(con(g('Edit', 'koa')), con(suelto, g('Edit', 'koa')), con(g('Edit', 'koa', 'nuevo'))), con(g('Edit', 'koa', 'nuevo'), suelto));
        });

        const hoy = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../templates/.claude/settings.json'), 'utf8'));
        const versiones = historial(path.resolve(import.meta.dirname, '..'))?.('.claude/settings.json').map((v) => JSON.parse(v.texto)) ?? [];
        /** Cada hook con su evento, su `matcher` y su archivo, que es lo que no cambia de una versión a otra. */
        const sueltos = (s) => Object.entries(s.hooks).flatMap(([evento, grupos]) => grupos.flatMap(({ matcher = '', hooks }) =>
            hooks.map((h) => ({ evento, matcher, archivo: h.command?.match(/[\w-]+\.js/)?.[0], ...h }))));

        test('desde cualquier versión que Koa haya entregado', { skip: versiones.length < 2 }, () => {
            for (const v of versiones) for (const [evento, grupos] of Object.entries(v.hooks)) grupos.forEach(({ matcher = '', hooks }, i) => {
                const cambiar = (f) => { const mio = structuredClone(v); f(mio.hooks[evento][i]); return sueltos(unirJson(v, mio, hoy)); };

                const agregado = cambiar((x) => x.hooks.push({ type: 'command', command: 'mio' }));
                assert.deepEqual(agregado.filter((h) => h.command === 'mio').map((h) => [h.evento, h.matcher]), [[evento, matcher]]);
                assert.deepEqual(agregado.filter((h) => h.command !== 'mio'), sueltos(hoy), 'lo de Koa, igual que en un proyecto sin cambios');

                hooks.forEach((h, k) => {
                    const { archivo } = sueltos({ hooks: { x: [{ hooks: [h] }] } })[0];
                    const suyos = (lista) => lista.filter((x) => x.evento === evento && x.archivo === archivo);
                    if (suyos(sueltos(v)).length !== 1 || suyos(sueltos(hoy)).length !== 1) return; // Koa lo sacó, o lo usa en dos grupos
                    assert.deepEqual(suyos(cambiar((x) => { x.hooks[k].timeout = 90; })).map((x) => x.timeout), [90], archivo);
                    assert.deepEqual(suyos(cambiar((x) => { x.hooks.splice(k, 1); })), [], archivo);
                });
            });
        });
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

    describe('de qué versión partió (HUE-071, HUE-072)', () => {
        const ruta = (n) => `node "\${CLAUDE_PROJECT_DIR}/.claude/hooks/${n}.js"`;
        const s = (hooks, resto = {}) => JSON.stringify({ ...resto, hooks: { Stop: [g(null, ...hooks.map(ruta))] } });
        const lista = (...textos) => textos.map((texto, i) => ({ texto, desde: `2026-0${i + 1}-01T10:00:00Z` })).reverse(); // enero, febrero…
        const unir = (mio, versiones, opciones) => {
            const { que, texto } = resolver(mio, versiones[0].texto, versiones, { json: true, ...opciones });
            return [que, comandos(JSON.parse(texto)).map((c) => c.match(/(\w+)\.js/)[1])];
        };

        test('no de una que salió después de la última vez que se actualizó', () => {
            const nueva = v1.replace('uno', 'UNO').replace('dos', 'DOS').replace('cinco', 'CINCO');
            const copiado = v1.replace('uno', 'UNO').replace('dos', 'DOS'); // a mano, y le faltó una parte
            assert.deepEqual(resolver(copiado, nueva, [{ texto: nueva, desde: '2026-06-01' }, V1], { fecha: '2026-03-01' }), { que: 'unir', texto: nueva });
        });
        test('salvo que no haya otra: Koa se commiteó después de inyectarlo', () => {
            const mio = v2.replace('uno', 'UNO');
            assert.deepEqual(resolver(mio, `${v2}seis\n`, [V2], { fecha: '2026-03-01' }), { que: 'unir', texto: `${mio}seis\n` });
        });
        test('ni de una con un hook que nunca tuvo, aunque se le parezca más', () => {
            const permisos = { permissions: { allow: ['a', 'b', 'c', 'd', 'e', 'f'] } };
            const versiones = lista(s(['uno']), s(['uno', 'guardia'], permisos));
            const mio = s(['uno', 'mio'], permisos), generado = { fecha: '2026-05-01' }; // con un paquete de enero
            assert.deepEqual(unir(mio, versiones, { ...generado, tuvo: (f) => !f.endsWith('guardia.js') }), ['unir', ['guardia', 'mio', 'uno']]);
            assert.deepEqual(unir(mio, versiones, generado), ['unir', ['mio', 'uno']], 'si lo tuvo, lo sacó');
        });
        test('lo que sacó no vuelve, aunque sin eso quede igual a una versión anterior', () => {
            const versiones = lista(s(['uno']), s(['uno', 'dos']), s(['uno', 'dos', 'tres']));
            const [, conDos, sinDos] = versiones.map((v) => v.texto), fecha = '2026-02-02';
            assert.deepEqual(unir(sinDos, versiones, { fecha, anteriores: [conDos, '{ roto', sinDos] }), ['unir', ['tres', 'uno']]);
            assert.deepEqual(unir(sinDos, versiones, { fecha, anteriores: [sinDos] }), ['reemplazar', ['dos', 'tres', 'uno']], 'nunca lo tuvo');
        });
        test('lo que sacó Koa y vuelve a traer, llega', () => {
            const versiones = lista(s(['uno', 'dos']), s(['uno']), s(['uno', 'dos'], { model: 'x' }));
            const [, hoy, antes] = versiones.map((v) => v.texto);
            assert.deepEqual(unir(hoy, versiones, { fecha: '2026-02-02', anteriores: [hoy, antes] }), ['reemplazar', ['dos', 'uno']]);
        });
        test('un clon recortado que no la tiene no la inventa', () => {
            const corte = [{ ...V2, corte: true }], mio = v1.replace('uno', 'UNO');
            assert.equal(resolver(mio, v2, corte, { fecha: '2026-03-01' }).que, 'no-se-sabe');
            assert.equal(resolver(mio, v2, corte).que, 'no-se-sabe', 'sin fecha tampoco');
            assert.equal(resolver(mio, v2, [...corte, { ...V1, corte: true }], { fecha: '2026-03-01' }).que, 'no-se-sabe', 'con varios cortes, uno posterior');
            assert.equal(resolver(mio, v2, corte, { fecha: '2026-07-01' }).que, 'unir');
            const intacto = [{ texto: s(['uno']), desde: '2026-06-01', corte: true }];
            assert.equal(resolver(s(['uno']), s(['uno', 'dos']), intacto, { json: true, fecha: '2026-03-01', anteriores: [s(['uno'])] }).que, 'reemplazar');
        });
    });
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

    describe('settings.json', () => {
        const ruta = (n) => `node "\${CLAUDE_PROJECT_DIR}/.claude/hooks/${n}.js"`;
        const hooks = (...n) => ({ '.claude/settings.json': JSON.stringify({ hooks: { Stop: [g(null, ...n.map(ruta))] } }), ...Object.fromEntries(n.map((x) => [`.claude/hooks/${x}.js`, `// ${x}`])) });
        const publicar = (v, fecha) => { escribir(path.join(koa, 'templates'), v); commit(koa, fecha); };
        const alDia = (generatedAt) => { actualizar(); escribir(proyecto, { 'blueprint.json': JSON.stringify({ generatedAt }) }); commit(proyecto); };
        const conectados = () => comandos(JSON.parse(lee('.claude/settings.json'))).map((c) => c.match(/(\w+)\.js/)?.[1] ?? c);

        test('un hook que sacó sigue afuera, también el que trajo la última versión', () => {
            publicar(hooks('uno'), '2026-07-01T00:00:00Z'); alDia('2026-07-02T00:00:00Z');
            publicar(hooks('uno', 'dos'), '2026-08-01T00:00:00Z'); alDia('2026-08-02T00:00:00Z');
            escribir(proyecto, hooks('uno')); fs.rmSync(path.join(proyecto, '.claude/hooks/dos.js')); commit(proyecto);
            publicar(hooks('uno', 'dos', 'tres'), '2026-09-01T00:00:00Z'); actualizar();
            assert.deepEqual(conectados(), ['tres', 'uno']);
            assert.ok(!fs.existsSync(path.join(proyecto, '.claude/hooks/dos.js')), 'su archivo tampoco vuelve');
        });
        test('uno que nunca tuvo llega, aunque lo suyo se parezca a la versión que lo trajo', () => {
            const permissions = { allow: ['a', 'b', 'c', 'd', 'e', 'f'] };
            const con = (v, x) => ({ ...v, '.claude/settings.json': JSON.stringify({ ...JSON.parse(v['.claude/settings.json']), ...x }) });
            publicar(hooks('uno'), '2026-07-01T00:00:00Z'); alDia('2026-10-01T00:00:00Z'); // un paquete viejo, generado en octubre
            publicar(con(hooks('uno', 'guardia'), { permissions }), '2026-08-01T00:00:00Z');
            escribir(proyecto, con(hooks('uno', 'mio'), { permissions })); actualizar();
            assert.deepEqual(conectados(), ['guardia', 'mio', 'uno']);
        });
    });

    test('sin el historial de Koa reemplaza, como siempre, y nombra lo que reemplazó', () => {
        fs.rmSync(path.join(koa, '.git'), { recursive: true });
        actualizar();
        assert.match(lee(`${REGLA}editada.md`), /^Nueva\.(?![\s\S]*Mía)/);
        assert.match(dicho, /se reemplazaron[\s\S]*editada\.md/);
    });

    describe('desde un clon recortado (--depth)', () => {
        // Reglas que no cambian: por ellas el clon parece llegar hasta el proyecto.
        const iguales = Object.fromEntries(['a', 'b', 'c', 'd'].map((x) => [`${REGLA}${x}.md`, x]));
        const recortar = (fecha) => {
            escribir(path.join(koa, 'templates'), { ...iguales, 'docs/HARNESS-SCOPE.md': 'El de Koa.' }); commit(koa, fecha);
            escribir(proyecto, { ...iguales, 'docs/HARNESS-SCOPE.md': 'El del proyecto.' }); commit(proyecto);
            const corto = path.join(dir, 'corto');
            sh(dir, ['clone', '-q', '--depth', '1', pathToFileURL(koa).href, corto]); koa = corto;
        };
        test('si no tiene la versión del proyecto, reemplaza y nombra: no inventa cambios de la persona', () => {
            recortar('2026-06-02T00:00:00Z');
            actualizar();
            assert.match(lee(`${REGLA}intacta.md`), /^Nueva\./);
            assert.match(dicho, /se reemplazaron[\s\S]*intacta\.md/);
            assert.doesNotMatch(dicho, /que cambiaste/);
            assert.equal(lee('docs/HARNESS-SCOPE.md'), 'El del proyecto.');
        });
        test('si la tiene, une como un clon completo', () => {
            recortar('2026-02-20T00:00:00Z');
            escribir(proyecto, { [`${REGLA}intacta.md`]: lee(`${REGLA}intacta.md`).replace('Vieja.', 'Nueva.'), [`${REGLA}a.md`]: 'a, mía' });
            actualizar();
            assert.equal(lee(`${REGLA}a.md`), 'a, mía');
            assert.doesNotMatch(dicho, /se reemplazaron/);
        });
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
