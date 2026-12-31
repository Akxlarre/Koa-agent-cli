/**
 * inject-only.test.mjs — Koa llega a un proyecto que ya existía, y vuelve a actualizarlo (HUE-069)
 *
 * El README prometía `scripts/` y no llegaba: sin linter, sin auto-indexer y con 38 tests de hooks en rojo. Nadie
 * corría el CLI en ese modo, así que acá se corre entero, sobre proyectos con lo suyo.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
// Un `node --test` que hereda NODE_TEST_CONTEXT se saltea todo y sale en 0.
const { NODE_TEST_CONTEXT, ...ENV } = process.env;
const creados = [];
after(() => creados.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const carpeta = (nombre) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `koa-${nombre}-`));
    creados.push(dir);
    return dir;
};
const correr = (dir, cmd, args, env = {}) => new Promise((listo) => {
    execFile(cmd, args, { cwd: dir, encoding: 'utf8', env: { ...ENV, ...env }, maxBuffer: 1 << 26 }, (error, out, err) =>
        listo({ exit: error?.code ?? 0, salida: `${out}${err}`.replace(/\x1b\[[0-9;]*m/g, '') }));
});
const node = (dir, ...args) => correr(dir, process.execPath, args);
const git = (dir, ...args) => correr(dir, 'git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args]);
const commit = async (dir) => { await git(dir, 'add', '-A'); await git(dir, 'commit', '-qm', 'x'); };

const lee = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');
const existe = (dir, f) => fs.existsSync(path.join(dir, f));
const escribe = (dir, f, texto) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), texto);
};
const cambia = (dir, f, de, a) => {
    assert.ok(lee(dir, f).includes(de), `${f} ya no dice: ${de}`);
    escribe(dir, f, lee(dir, f).replace(de, a));
};
const comandos = (dir) => JSON.parse(lee(dir, 'package.json')).scripts;
const conDependencias = (dir) => fs.symlinkSync(path.join(RAIZ, 'node_modules'), path.join(dir, 'node_modules'), 'junction');

/** Un proyecto con git, y con las dependencias de este repo: el linter necesita `typescript`. */
async function proyecto(archivos) {
    const dir = carpeta('inject');
    for (const [f, texto] of Object.entries({ '.gitignore': 'node_modules\n', ...archivos })) escribe(dir, f, texto);
    conDependencias(dir);
    await git(dir, 'init', '-q');
    await commit(dir);
    return dir;
}

/** Una copia de Koa con historial, como la clona quien lo usa, o sin él, como llega desde npm. */
async function koa({ conHistorial }) {
    const dir = carpeta('cli');
    for (const f of ['bin', 'lib', 'templates', 'package.json']) fs.cpSync(path.join(RAIZ, f), path.join(dir, f), { recursive: true });
    if (conHistorial) { await git(dir, 'init', '-q'); await commit(dir); }
    conDependencias(dir);
    return dir;
}

async function inyectar(dir, cli = RAIZ) {
    const { exit, salida } = await correr(dir, process.execPath, [path.join(cli, 'bin', 'index.js')], { TEST_MODE: 'inject' });
    assert.equal(exit, 0, salida);
    return salida;
}

const VACIO = '{ "name": "p", "version": "0.0.0", "scripts": {} }\n';
const COMPONENTE = 'src/app/shared/components/precio/precio.component.ts';
/** Lo que un proyecto cualquiera ya tiene: su formato, sus scripts CommonJS, y uno que se llama igual que uno de Koa. */
const SUYO = {
    'package.json': '{\r\n    "name": "tienda",\r\n    "scripts": {\r\n        "lint:arch": "echo el mío"\r\n    }\r\n}\r\n',
    'scripts/version.js': "console.log('versión', require('./numero.js'));\n",
    'scripts/numero.js': "module.exports = '1.0';\n",
    'scripts/set-env.js': "console.log('el mío');\n",
    'supabase/config.toml': 'project_id = "tienda"\n', // su propia base: la migración que cita Koa no le llega
    [COMPONENTE]: `import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-precio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>{{ valor() }}</p>',
})
export class PrecioComponent {
  readonly valor = input.required<number>();
}
`,
};

describe('Inject Only en un proyecto que ya existía', { concurrency: true }, () => {
    describe('con código, scripts y formato propios', { concurrency: false }, () => {
        let dir, dicho;
        before(async () => { dir = await proyecto(SUYO); dicho = await inyectar(dir); });

        test('lo del proyecto queda como estaba, y sus scripts siguen corriendo', async () => {
            for (const f of Object.keys(SUYO).filter((x) => x !== 'package.json')) assert.equal(lee(dir, f), SUYO[f], f);
            // `scripts/package.json` haría ESM a la carpeta, y `require` dejaría de existir.
            assert.equal((await node(dir, 'scripts/version.js')).salida, 'versión 1.0\n');
            assert.match(dicho, /set-env\.js ya estaba: queda el tuyo/);
            assert.match(dicho, /sin su package\.json/);
        });

        test('package.json solo suma los comandos que faltan, con su sangría y sus renglones', () => {
            const antes = SUYO['package.json'].split('\r\n').slice(0, 3).join('\r\n');
            assert.ok(lee(dir, 'package.json').startsWith(antes), lee(dir, 'package.json').slice(0, 200));
            assert.ok(lee(dir, 'package.json').endsWith('}\r\n'));
            assert.equal(comandos(dir)['lint:arch'], 'echo el mío');
            assert.match(dicho, /también nombran test:ci, typecheck, supabase:test, supabase:types/);
            const rutas = Object.values(comandos(dir)).flatMap((c) => c.match(/(?:\.claude|scripts)\/\S+/g) ?? []);
            assert.ok(rutas.length >= 10, `solo ${rutas.length}`);
            assert.deepEqual(rutas.filter((r) => !existe(dir, r.includes('*') ? path.dirname(r) : r)), []);
        });

        test('el linter corre, y lo que trajo Koa no le suma errores', async () => {
            const { exit, salida } = await node(dir, 'scripts/lint-arch-wrapper.js');
            assert.equal(exit, 0, salida);
            assert.match(salida, /0 errores, 0 advertencias/);
        });

        test('los índices ya nombran el código que había', () => assert.match(lee(dir, 'indices/COMPONENTS.md'), /app-precio/));

        test('los demás comandos salen bien, y sin recomendar algo que rompa sus scripts', async () => {
            for (const c of ['indices:sync', 'check:bento', 'lint:specs', 'assignments:audit', 'assignments:sync', 'agents:sync']) {
                const { exit, salida } = await node(dir, ...comandos(dir)[c].split(' ').slice(1));
                assert.equal(exit, 0, `${c}: ${salida}`);
                assert.doesNotMatch(salida, /"type": "module"/, c); // lo que recomienda Node en una carpeta sin `type`
            }
            const { exit, salida } = await node(dir, '--test', 'scripts/lib/theme-tokens.test.mjs', 'scripts/lib/tailwind-bare-utilities.test.mjs');
            assert.equal(exit, 0, salida);
        });

        test('los tests de los hooks que leen scripts/ pasan', async () => {
            const suites = ['blueprint', 'colores', 'contracts', 'doc-links', 'indices-authority', 'rules-enforcement', 'sync-check'];
            const { exit, salida } = await node(dir, '--test', ...suites.map((s) => `.claude/tests/${s}.test.js`));
            assert.equal(exit, 0, salida.slice(-3000));
            assert.ok(Number(/^\S+ pass (\d+)$/m.exec(salida)?.[1]) > 100, salida.slice(-300));
        });

        for (const conHistorial of [true, false]) {
            test(`actualizar no toca nada de eso, ${conHistorial ? 'con' : 'sin'} el historial de Koa`, async () => {
                const excepciones = 'scripts/lib/date-discipline.allowlist.json';
                const lista = { ...JSON.parse(lee(dir, excepciones)), entries: [{ file: 'src/app/x.ts', kind: 'k', reason: 'la mía' }] };
                escribe(dir, excepciones, `${JSON.stringify(lista, null, 2)}\n`);
                await commit(dir);
                assert.doesNotMatch(await inyectar(dir, await koa({ conHistorial })), /agregad|chocan|se reemplazaron/);
                // blueprint.json lleva la fecha de la corrida.
                assert.equal((await git(dir, 'status', '--porcelain')).salida, ' M blueprint.json\n');
            });
        }
    });

    describe('sin scripts/ ni nada de Koa', { concurrency: false }, () => {
        const SIN_REFERENCIA = 'Sin referencia todavía: pon acá la primera del proyecto';
        const fila = (nombre) => lee(dir, 'docs/PATTERNS.md').split('\n').find((l) => l.startsWith(`| ${nombre} |`));
        let dir, cli;
        before(async () => {
            [cli, dir] = await Promise.all([koa({ conHistorial: true }), proyecto({ 'package.json': VACIO, [COMPONENTE]: SUYO[COMPONENTE] })]);
            await inyectar(dir, cli);
        });

        test('llega cada carpeta que promete el README', () => {
            const [, promesa] = /Drops the harness \(([^)]+)\)/.exec(lee(RAIZ, 'README.md').replace(/\s+/g, ' ')) ?? [];
            const carpetas = [...(promesa ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1]);
            assert.ok(carpetas.includes('scripts/'), 'el README ya no promete scripts/: cambia esto con él');
            assert.deepEqual(carpetas.filter((c) => !existe(dir, c)), []);
        });

        test('el catálogo de patrones no cita el boilerplate que no llegó, y el resto de la fila sigue', () => {
            assert.ok(lee(dir, 'docs/PATTERNS.md').split(SIN_REFERENCIA).length > 10);
            assert.match(fila('Facade SWR'), new RegExp(`${SIN_REFERENCIA} \\| \`swr-pattern\\.md\`.*ARCH-43`));
            assert.match(fila('Formulario en drawer'), /todavía.*generate feature <dominio> --type form/);
            assert.match(fila('Tabla con RLS'), /20240101000001_auth_rls_role_protection\.sql/, 'la migración sí llegó');
            assert.match(fila('Drawer o modal de dominio (organismo)'), /shared-organisms\.allowlist\.json/, 'los scripts también');
        });

        test('Koa cambia y suma patrones: llegan sin la cita, y sin chocar con los del proyecto', async () => {
            const mia = `\`${COMPONENTE}\``;
            cambia(dir, 'docs/PATTERNS.md', fila('Estado de carga'), fila('Estado de carga').replace(SIN_REFERENCIA, mia));
            await commit(dir);
            cambia(cli, 'templates/docs/PATTERNS.md', 'skeleton la primera vez', 'skeleton solo la primera vez');
            const nuevas = ['| Del boilerplate | Siempre | `src/app/core/utils/app-time.utils.ts` | `dates.md` | Ninguno |', '| De un índice nuevo | Siempre | `indices/NUEVO.md` | `dates.md` | Ninguno |'];
            cambia(cli, 'templates/docs/PATTERNS.md', '\n## Backend', `${nuevas.join('\n')}\n\n## Backend`);
            escribe(cli, 'templates/indices/NUEVO.md', '# Nuevo\n');
            await commit(cli);

            assert.doesNotMatch(await inyectar(dir, cli), /chocan/);
            assert.match(fila('Facade SWR'), new RegExp(`skeleton solo la primera vez.*${SIN_REFERENCIA}`));
            assert.match(fila('Del boilerplate'), new RegExp(SIN_REFERENCIA));
            assert.equal(fila('De un índice nuevo'), nuevas[1], 'llegó en la misma corrida');
            assert.ok(fila('Estado de carga').includes(mia));
            const { exit, salida } = await node(dir, 'scripts/architect.js');
            assert.equal(exit, 0, salida);
        });
    });

    test('un proyecto que movió un archivo de Koa y corrigió la cita: actualizar no choca', async () => {
        const [base, mia] = ['src/app/core/facades/base.facade.ts', `\`${COMPONENTE}\``];
        const catalogo = lee(RAIZ, 'templates/docs/PATTERNS.md').replace(/`src[^`]*kpi-card\.component\.ts`/, mia);
        const [cli, dir] = await Promise.all([koa({ conHistorial: true }),
            proyecto({ 'package.json': VACIO, 'docs/PATTERNS.md': catalogo, [COMPONENTE]: SUYO[COMPONENTE], [base]: 'export {};\n' })]);
        cambia(cli, 'templates/docs/PATTERNS.md', 'skeleton la primera vez', 'skeleton solo la primera vez');
        await commit(cli);
        assert.doesNotMatch(await inyectar(dir, cli), /chocan/);
        assert.ok(lee(dir, 'docs/PATTERNS.md').includes(mia));
        assert.match(lee(dir, 'docs/PATTERNS.md'), new RegExp(`skeleton solo la primera vez.*${base}`));
    });

    test('lo que el proyecto sacó no vuelve: un comando, o el linter entero', async () => {
        const dir = await proyecto({ 'package.json': VACIO });
        await inyectar(dir);
        await commit(dir);
        const { 'check:bento': _, ...scripts } = comandos(dir);
        escribe(dir, 'package.json', `${JSON.stringify({ name: 'p', scripts }, null, 2)}\n`);
        await commit(dir);
        await inyectar(dir);
        assert.deepEqual(comandos(dir), scripts);

        fs.rmSync(path.join(dir, 'scripts'), { recursive: true });
        escribe(dir, 'package.json', VACIO);
        await commit(dir);
        assert.match(await inyectar(dir), /sacaste del proyecto[\s\S]*scripts\/architect\.js/);
        assert.ok(!existe(dir, 'scripts'));
        assert.deepEqual(comandos(dir), {});
    });

    test('con el harness de antes, que no traía scripts/: llegan al actualizar', async () => {
        const mia = '| La mía | Siempre | `src/app/falta.ts` | Ninguna | Ninguno |';
        const dir = await proyecto({ 'package.json': VACIO, 'docs/PATTERNS.md': `${lee(RAIZ, 'templates/docs/PATTERNS.md')}${mia}\n` });
        fs.cpSync(path.join(RAIZ, 'templates', '.claude'), path.join(dir, '.claude'), { recursive: true });
        await commit(dir);

        await inyectar(dir);
        assert.ok('lint:arch' in comandos(dir));
        assert.ok(lee(dir, 'docs/PATTERNS.md').includes(mia));
        assert.match((await node(dir, 'scripts/architect.js')).salida, /falló: 1 error/, 'el único es de la fila del proyecto');
    });

    test('sin package.json: no lo inventa, y lo dice', async () => {
        const dir = await proyecto({});
        assert.match(await inyectar(dir), /package\.json no está/);
        assert.ok(existe(dir, 'scripts/architect.js') && !existe(dir, 'package.json'));
    });

    test('"type": "commonjs" y scripts propios: dice qué línea quitar', async () => {
        const dir = await proyecto({ 'package.json': '{ "type": "commonjs" }', 'scripts/x.js': 'require("fs");' });
        assert.match(await inyectar(dir), /package\.json dice "type": "commonjs"/);
        assert.notEqual((await node(dir, 'scripts/architect.js')).exit, 0);
        escribe(dir, 'package.json', JSON.stringify({ scripts: comandos(dir) }));
        assert.equal((await node(dir, 'scripts/x.js')).exit, 0);
        assert.equal((await node(dir, 'scripts/architect.js')).exit, 0);
    });

    test('"type": "commonjs" sin scripts propios: la carpeta se declara ESM, y no hay nada que decir', async () => {
        const dir = await proyecto({ 'package.json': '{ "type": "commonjs" }' });
        assert.doesNotMatch(await inyectar(dir), /commonjs/);
        assert.equal((await node(dir, 'scripts/architect.js')).exit, 0);
    });
});
