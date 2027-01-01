/**
 * inject-only.test.mjs — Koa llega a un proyecto que ya existía, y vuelve a actualizarlo (HUE-069)
 *
 * El README prometía `scripts/` y no llegaba: sin linter, sin auto-indexer y con 38 tests de hooks en rojo. Nadie
 * corría el CLI en ese modo, así que acá se corre entero, sobre proyectos con lo suyo.
 *
 * Y sin el historial de Koa, que es como llega desde npm, la primera vez reemplazaba el `CLAUDE.md`, los permisos y los
 * documentos que el proyecto ya tenía (HUE-070).
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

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
    const hijo = execFile(cmd, args, { cwd: dir, encoding: 'utf8', env: { ...ENV, ...env }, maxBuffer: 1 << 26 }, (error, out, err) =>
        listo({ exit: error?.code ?? 0, salida: `${out}${err}`.replace(/\x1b\[[0-9;]*m/g, '') }));
    hijo.stdin.end(); // un hook espera a que se termine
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

/** Una copia de Koa con historial, como la clona quien lo usa; con el historial `recortado`, o sin él, como llega desde npm. */
async function koa({ conHistorial, recortado = false }) {
    const dir = carpeta('cli');
    for (const f of ['bin', 'lib', 'templates', 'package.json']) fs.cpSync(path.join(RAIZ, f), path.join(dir, f), { recursive: true });
    escribe(dir, '.gitignore', 'node_modules\n');
    if (conHistorial) { await git(dir, 'init', '-q'); await commit(dir); }
    if (recortado) {
        await git(dir, 'commit', '-q', '--allow-empty', '-m', 'otro');
        return recortar(dir);
    }
    conDependencias(dir);
    return dir;
}

/** Esa copia de Koa, clonada con `--depth 1`: de lo anterior a su último commit no sabe nada. */
async function recortar(cli) {
    const corto = path.join(carpeta('corto'), 'koa');
    await git(cli, 'clone', '-q', '--depth', '1', pathToFileURL(cli).href, corto);
    conDependencias(corto);
    return corto;
}

async function inyectar(dir, cli = RAIZ, ...opciones) {
    const { exit, salida } = await correr(dir, process.execPath, [path.join(cli, 'bin', 'index.js'), ...opciones], { TEST_MODE: 'inject' });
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
    '.agents/skills/ajena/SKILL.md': 'De otra herramienta.\n', // sin Antigravity, esa carpeta no es de Koa (HUE-075)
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

/** Todos los archivos de una carpeta, sin lo que instala npm ni lo de git. */
const archivos = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .filter((f) => !/^(?:node_modules|\.git)\//.test(f));
/** Cada hook conectado: su evento, su `matcher` y lo que corre. */
const conectados = (texto) => Object.entries(JSON.parse(texto).hooks ?? {})
    .flatMap(([evento, grupos]) => grupos.flatMap((g) => g.hooks.map((h) => JSON.stringify([evento, g.matcher, h]))));
/** Los archivos de una carpeta de Koa que `blueprint.json` declara del proyecto, de los que se nombran. */
const anotados = (dir, ...rutas) => rutas.filter((f) => JSON.parse(lee(dir, 'blueprint.json')).managedPaths.includes(`!${f}`));
const AL_LADO = `tmp/koa-${JSON.parse(lee(RAIZ, 'package.json')).version}`;

describe('Inject Only en un proyecto que ya existía', { concurrency: true }, () => {
    describe('la primera vez, lo que ya tenía es del proyecto (HUE-070)', { concurrency: true }, () => {
        const hook = (command, extra) => ({ type: 'command', command, ...extra });
        /** Lo suyo, con el nombre de cosas de Koa. En los hooks: el mismo comando con otros `args`, y un `matcher` que Koa usó antes. */
        const YA_TENIA = {
            'package.json': VACIO,
            'CLAUDE.md': '# Mis reglas\n',
            'docs/CONTRATOS.md': '# Contratos con proveedores\n',
            '.claude/settings.json': JSON.stringify({
                permissions: { allow: ['Bash(pnpm test)'] },
                hooks: {
                    PreToolUse: [{ matcher: 'Bash', hooks: [hook('bash', { args: ['a.sh'] }), hook('bash', { args: ['b.sh'] })] }],
                    PostToolUse: [{ matcher: 'Edit|Write', hooks: [hook('npx prettier --write')] }],
                },
            }),
        };

        for (const [desde, como] of Object.entries({
            'sin el historial de Koa': { conHistorial: false },
            'desde un clon con --depth 1': { conHistorial: true, recortado: true },
            'desde un clon completo': { conHistorial: true },
        })) {
            test(`queda, y los hooks de Koa se conectan junto a los suyos, ${desde}`, async () => {
                const [cli, dir] = await Promise.all([koa(como), proyecto(YA_TENIA)]);
                const dicho = await inyectar(dir, cli);

                assert.equal((await git(dir, 'status', '--porcelain', '-uno')).salida, ' M .claude/settings.json\n M package.json\n');
                assert.match(lee(dir, `${AL_LADO}/CLAUDE.md`), /Koa Agent Blueprint/);
                assert.equal(lee(dir, `${AL_LADO}/docs/CONTRATOS.md`), lee(cli, 'templates/docs/CONTRATOS.md'));
                assert.match(dicho, /quedaron como estaban[^\n]*\n\s+· CLAUDE\.md\n\s+· docs\/CONTRATOS\.md/);
                assert.doesNotMatch(dicho, /chocan|se reemplazaron|Cambiaste/);

                const settings = lee(dir, '.claude/settings.json');
                assert.deepEqual(JSON.parse(settings).permissions.allow, ['Bash(pnpm test)']);
                const deKoa = conectados(lee(cli, 'templates/.claude/settings.json'));
                assert.ok(deKoa.length > 15, `solo ${deKoa.length}`);
                assert.deepEqual(conectados(settings).sort(), [...deKoa, ...conectados(YA_TENIA['.claude/settings.json'])].sort());
                // Un clon completo los compara cada vez. Anotado, settings.json no recibiría nunca los hooks de una versión nueva.
                const comparables = como.conHistorial && !como.recortado;
                assert.deepEqual(anotados(dir, 'CLAUDE.md', 'docs/CONTRATOS.md', '.claude/settings.json'), comparables ? [] : ['CLAUDE.md', 'docs/CONTRATOS.md']);

                // Volver a correrlo —para sumar Cursor, por ejemplo— tampoco los toca.
                await inyectar(dir, cli, '--with-cursor');
                for (const f of ['CLAUDE.md', 'docs/CONTRATOS.md']) assert.equal(lee(dir, f), YA_TENIA[f], f);
            });
        }

        test('y así con cualquier archivo que traiga Koa', async () => {
            const [cli, vacio] = await Promise.all([koa({ conHistorial: false }), proyecto({ 'package.json': VACIO })]);
            const adaptadores = ['--with-cursor', '--with-windsurf'];
            await inyectar(vacio, cli, ...adaptadores);
            const deKoa = archivos(vacio).filter((f) => !['.gitignore', 'package.json', 'blueprint.json'].includes(f));
            assert.ok(deKoa.length > 200, `solo ${deKoa.length}`);

            const mios = Object.fromEntries(deKoa.map((f) => [f, f.endsWith('.json') ? `{"mio": "${f}"}` : `# Lo mío: ${f}`]));
            const dir = await proyecto({ 'package.json': VACIO, '.cursor/rules/api/mia.mdc': 'en una subcarpeta', ...mios });
            assert.doesNotMatch(await inyectar(dir, cli, ...adaptadores), /copilot-instructions\.md generado/);
            // Los hooks, el navegador de /verify y los comandos se suman a lo que había.
            const sumados = ['.claude/settings.json', '.mcp.json', 'package.json'];
            assert.equal((await git(dir, 'status', '--porcelain', '-uno')).salida, sumados.map((f) => ` M ${f}\n`).join(''));
            for (const f of sumados.slice(0, 2)) assert.equal(JSON.parse(lee(dir, f)).mio, f);
        });

        test('un archivo que no está en UTF-8 queda byte por byte, con el historial de Koa o sin él', async () => {
            const [conBom, latin1] = [Buffer.from('\ufeff# Mis reglas del año\r\n', 'utf16le'), Buffer.from('# Diseño\n', 'latin1')];
            for (const conHistorial of [false, true]) {
                // En UTF-16 escribe `>` en Windows PowerShell.
                const dir = await proyecto({ 'package.json': VACIO, 'CLAUDE.md': conBom, 'context/domain.md': latin1 });
                await inyectar(dir, await koa({ conHistorial }));
                assert.deepEqual([fs.readFileSync(path.join(dir, 'CLAUDE.md')), fs.readFileSync(path.join(dir, 'context/domain.md'))], [conBom, latin1]);
            }
        });

        test('un settings.json que no se puede leer queda, y avisa que los hooks no están conectados', async () => {
            const roto = '{ "permissions": { "allow": ["Bash(pnpm test)"], } }\n';
            const dir = await proyecto({ 'package.json': VACIO, '.claude/settings.json': roto });
            assert.match(await inyectar(dir, await koa({ conHistorial: false })), /settings\.json no es un JSON válido: los hooks de Koa no quedaron conectados/);
            assert.equal(lee(dir, '.claude/settings.json'), roto);
            assert.deepEqual(anotados(dir, '.claude/settings.json'), []);
        });

        test('quien tuvo Koa y lo sacó lo puede volver a poner entero', async () => {
            const dir = await proyecto({ 'package.json': VACIO, '.claude/settings.json': YA_TENIA['.claude/settings.json'] });
            await inyectar(dir);
            await commit(dir);
            await git(dir, 'revert', '--no-edit', 'HEAD');
            assert.ok(!existe(dir, 'blueprint.json') && !existe(dir, 'scripts/architect.js'));

            assert.doesNotMatch(await inyectar(dir), /sacaste/);
            assert.ok('lint:arch' in comandos(dir));
            const hooks = [...lee(dir, '.claude/settings.json').matchAll(/\.claude\/hooks\/[\w/-]+\.js/g)].map(([f]) => f);
            assert.ok(hooks.length > 15, `solo ${hooks.length}`);
            assert.deepEqual(hooks.filter((f) => !existe(dir, f)), []);
        });
    });

    describe('a quien ya tenía un .mcp.json le llega el navegador de /verify (HUE-077)', { concurrency: true }, () => {
        const MCP = '.mcp.json';
        const DE_KOA = lee(RAIZ, `templates/${MCP}`);
        const { playwright, ...otros } = JSON.parse(DE_KOA).mcpServers;
        const servidores = (dir) => JSON.parse(lee(dir, MCP)).mcpServers;
        /** Renglones agregados y quitados desde el último commit. */
        const cambio = async (dir) => (await git(dir, 'diff', '--numstat', '--', MCP)).salida.split('\t').slice(0, 2).join();
        const instalar = async (suyo) => {
            const dir = await proyecto({ 'package.json': VACIO, [MCP]: suyo });
            return { dir, dicho: await inyectar(dir) };
        };

        test('la primera vez: suma sus renglones, con la sangría que ya tenía, y los demás quedan como estaban', async () => {
            const { dir, dicho } = await instalar('{\r\n\t"mcpServers": {\r\n\t\t"mio": { "command": "node", "args": ["a.js"] }\r\n\t}\r\n}\r\n');
            assert.deepEqual(servidores(dir), { playwright, mio: { command: 'node', args: ['a.js'] } });
            assert.match(await cambio(dir), /^\d+,0$/);
            assert.match(lee(dir, MCP), /\{\r\n\t\t"playwright": \{\r\n\t\t\t"command"/);
            assert.doesNotMatch(lee(dir, MCP), /[^\r]\n/);
            assert.match(dicho, /\.mcp\.json: agregado el servidor playwright/);
        });

        for (const vacio of ['{}', '{ "mcpServers": {} }\n', '{ "de": { "otra": { "mcpServers": {} } }, "mcpServers": {} }\n']) {
            test(`y si no había ningún servidor: ${vacio.trim()}`, async () => {
                const { dir } = await instalar(vacio);
                assert.deepEqual(JSON.parse(lee(dir, MCP)), { ...JSON.parse(vacio), mcpServers: { playwright } });
            });
        }

        test('uno propio queda como está, y un archivo que no se puede leer también', async () => {
            for (const [suyo, dice] of [
                ['{ "mcpServers": { "playwright": { "command": "el-mio" } } }\n', /preservado/],
                ['{ "mcpServers": { "mio": {}, } }\n', /No se pudo parchear \.mcp\.json/],
            ]) {
                const { dir, dicho } = await instalar(suyo);
                assert.equal(lee(dir, MCP), suyo);
                assert.match(dicho, dice);
                assert.doesNotMatch(dicho, /agregado el servidor/);
            }
        });

        test('al actualizar, igual; y si después se saca, no vuelve', async () => {
            const deAntes = DE_KOA.replace(/ {4}"playwright": \{[\s\S]*?\n {4}\},\n/, '').replace('YOUR_SUPABASE_PROJECT_REF', 'mi-ref');
            assert.deepEqual(Object.keys(JSON.parse(deAntes).mcpServers), Object.keys(otros));
            const dir = await proyecto({ 'package.json': VACIO });
            await inyectar(dir);
            escribe(dir, MCP, deAntes);
            await commit(dir);

            await inyectar(dir);
            assert.deepEqual(servidores(dir).playwright, playwright);
            assert.ok(servidores(dir).supabase.args.includes('mi-ref'));
            // El major de Angular, que `deAntes` trae sin completar, se escribe en su renglón.
            assert.match(await cambio(dir), /^\d+,1$/);
            await commit(dir);
            await inyectar(dir);
            assert.equal(await cambio(dir), '', 'ya lo tenía');

            escribe(dir, MCP, deAntes.replace('{{ANGULAR_MAJOR}}', '20'));
            await commit(dir);
            await inyectar(dir);
            assert.equal(await cambio(dir), '');
        });

        test('no llega si el proyecto marcó el archivo con «!», ni si sacó /verify', async () => {
            const suyo = '{ "mcpServers": {} }\n';
            const dir = await proyecto({ 'package.json': VACIO });
            await inyectar(dir);
            await commit(dir);
            const blueprint = lee(dir, 'blueprint.json');
            escribe(dir, MCP, suyo);
            escribe(dir, 'blueprint.json', blueprint.replace('".mcp.json"', '"!.mcp.json"'));
            // Sin su historia: si no, lo que lo frena es que ya lo tuvo.
            fs.rmSync(path.join(dir, '.git'), { recursive: true });
            await inyectar(dir);
            assert.equal(lee(dir, MCP), suyo);

            escribe(dir, 'blueprint.json', blueprint);
            await git(dir, 'init', '-q');
            await commit(dir);
            fs.rmSync(path.join(dir, '.claude', 'skills', 'verify'), { recursive: true });
            await commit(dir);
            await inyectar(dir);
            assert.equal(lee(dir, MCP), suyo);
        });
    });

    describe('con hooks propios, los tests del harness miran los de Koa (HUE-073)', { concurrency: true }, () => {
        const hook = (command, extra) => ({ type: 'command', command, ...extra });
        const suites = (dir, ...nombres) => node(dir, '--test', ...nombres.map((s) => `.claude/tests/${s}.test.js`));
        /** Sanos y sin nada de lo que Koa se pide a sí mismo: Node, `entrar()`, `onFailure`, un evento de su lista, un comando. */
        const conPropios = async (corrio = 'corrio') => {
            const dir = await proyecto({
                'package.json': VACIO,
                'scripts/avisa.sh': 'exit 0\n',
                '.claude/hooks/ayuda.js': 'module.exports = {};\n',
                '.claude/hooks/campana.js': "process.stdin.on('data', (d) => JSON.parse(d).message.length);\n",
                '.claude/settings.json': JSON.stringify({
                    hooks: {
                        SessionStart: [{ hooks: [hook('git status --short')] }],
                        PreToolUse: [{ matcher: '*', hooks: [hook(`touch "${corrio}"`)] }, { matcher: 'Bash', hooks: [hook('true')] }],
                        PostToolUse: [{ matcher: 'Edit', hooks: [hook('npx prettier --write .'), hook('bash', { args: ['${CLAUDE_PROJECT_DIR}/scripts/avisa.sh'] })] }],
                        Notification: [{ hooks: [hook('node "$CLAUDE_PROJECT_DIR"/.claude/hooks/campana.js')] }],
                        PermissionRequest: [{ hooks: [{ type: 'http', url: 'http://localhost:1' }] }],
                        Stop: [{ hooks: [{ type: 'prompt', prompt: '¿Terminaste?' }] }],
                    },
                }),
            });
            await inyectar(dir);
            return dir;
        };

        test('pasan, y no corren ninguno del proyecto', async () => {
            const corrio = path.join(carpeta('corrio'), 'si');
            const { exit, salida } = await suites(await conPropios(corrio), 'settings', 'raiz', 'hook-wiring', 'payload', 'contracts',
                'subagent-cleanup', 'hotfix-autoclose', 'compact-recovery', 'context-enrichment-guard');
            assert.equal(exit, 0, salida.slice(-3000));
            assert.ok(!fs.existsSync(corrio), 'corrió un hook del proyecto');
        });

        for (const [rotura, romper, dice] of [
            ['uno propio con la ruta relativa', (dir) => cambia(dir, '.claude/settings.json', '\\"$CLAUDE_PROJECT_DIR\\"/.claude/hooks/campana.js', '.claude/hooks/campana.js'), /src\/app\/\.claude\/hooks\/campana\.js/],
            ['uno de Koa que apunta a un archivo que no está', (dir) => cambia(dir, '.claude/settings.json', 'hooks/session-start.js', 'hooks/no-esta.js'), /no-esta\.js/],
            ['uno de Koa en `Bash` sin `onFailure`', (dir) => cambia(dir, '.claude/settings.json', ',\n            "onFailure": "block"', ''), /not ok \d+ - frena la terminal/],
        ]) {
            test(`y siguen en rojo con ${rotura}`, async () => {
                const dir = await conPropios();
                romper(dir);
                const { exit, salida } = await suites(dir, 'settings', 'hook-wiring');
                assert.equal(exit, 1);
                assert.match(salida, dice);
            });
        }
    });

    describe('lo propio de .claude/ sigue corriendo, esté en ESM o en CommonJS (HUE-074)', { concurrency: true }, () => {
        const PROPIOS = Object.fromEntries(['hooks', 'scripts'].flatMap((d) => [
            [`.claude/${d}/esm.js`, "import fs from 'node:fs';\nfs.statSync('.');\n"],
            [`.claude/${d}/cjs.js`, "const fs = require('fs');\nfs.statSync('.');\n"],
        ]));
        const DE_KOA = ['.claude/hooks/sync-check.js', '.claude/hooks/sdd/spec-gate.js', '.claude/scripts/post-edit.js'];
        const corren = async (dir, archivos) => {
            const exits = await Promise.all(archivos.map(async (f) => (await node(dir, f)).exit));
            return archivos.filter((_, i) => exits[i] === 0);
        };

        for (const type of [undefined, 'commonjs', 'module']) {
            test(`en un proyecto ${type ? `con "type": "${type}"` : 'sin "type"'}, y los de Koa también corren`, async () => {
                const dir = await proyecto({ 'package.json': JSON.stringify({ type }), ...PROPIOS });
                const antes = await corren(dir, Object.keys(PROPIOS));
                assert.ok(antes.length >= 2, antes.join());
                await inyectar(dir);
                assert.deepEqual(await corren(dir, [...antes, ...DE_KOA]), [...antes, ...DE_KOA]);
            });
        }

        test('con un package.json suyo que dice "module", los de Koa no corren: dice qué línea quitar', async () => {
            const suyo = '{ "type": "module", "dependencies": {} }\n';
            const dir = await proyecto({ 'package.json': VACIO, ...PROPIOS, '.claude/hooks/package.json': suyo });
            const dicho = await inyectar(dir);
            assert.equal(lee(dir, '.claude/hooks/package.json'), suyo);
            assert.match(dicho, /\.claude\/hooks\/package\.json dice "type": "module"/);
            assert.doesNotMatch(dicho, /scripts\/package\.json dice/);
            assert.deepEqual(await corren(dir, DE_KOA), [], 'post-edit usa hooks/lib/');

            cambia(dir, '.claude/hooks/package.json', '"type": "module", ', '');
            assert.deepEqual(await corren(dir, [...DE_KOA, '.claude/hooks/esm.js']), [...DE_KOA, '.claude/hooks/esm.js']);
            assert.doesNotMatch(await inyectar(dir), /dice "type"/);
        });
    });

    describe('--with-antigravity no pierde lo que ya había en .agents/ (HUE-075)', { concurrency: true }, () => {
        const regla = (texto) => `---\ntrigger: always_on\n---\n\n# ${texto}\n`;
        const HOOKS = '.agents/hooks.json';
        const deKoa = (cli) => JSON.parse(lee(cli, 'templates/adapters/antigravity/hooks.json'));
        const mios = { 'mis-hooks': { Stop: [{ type: 'command', command: 'node scripts/mio.cjs' }] } };
        const SUYO_AHI = {
            [HOOKS]: JSON.stringify(mios),
            '.agents/rules/architecture.md': regla('Mi arquitectura'), // se llama como una de Koa
            '.agents/rules/propia.md': regla('Mi regla'),
            '.agents/skills/plan/SKILL.md': 'Mi plan.\n', // también
            '.agents/skills/mia/SKILL.md': 'Mi skill.\n',
        };
        const ANOTADO = ['.agents/rules/architecture.md', '.agents/rules/propia.md', '.agents/skills/plan/**', '.agents/skills/mia/**'];
        const cambios = async (dir) => (await git(dir, 'status', '--porcelain', '-uno')).salida.trim().split('\n').map((l) => l.trim());

        for (const conHistorial of [false, true]) {
            for (const yaTeniaKoa of [false, true]) {
                test(`queda, y Koa llega al lado: ${conHistorial ? 'con' : 'sin'} el historial, ${yaTeniaKoa ? 'y con Koa ya puesto' : 'la primera vez'}`, async () => {
                    const [cli, dir] = await Promise.all([koa({ conHistorial }), proyecto({ 'package.json': VACIO, ...SUYO_AHI })]);
                    if (yaTeniaKoa) { await inyectar(dir, cli); await commit(dir); }
                    const dicho = await inyectar(dir, cli, '--with-antigravity');

                    assert.deepEqual(await cambios(dir), [`M ${HOOKS}`, yaTeniaKoa ? 'M blueprint.json' : 'M package.json']);
                    assert.deepEqual(JSON.parse(lee(dir, HOOKS)), { ...deKoa(cli), ...mios });
                    assert.match(lee(dir, `${AL_LADO}/.agents/rules/architecture.md`), /^---\ntrigger: always_on\n/);
                    assert.ok(existe(dir, `${AL_LADO}/.agents/skills/plan/SKILL.md`));
                    assert.match(dicho, /· \.agents\/rules\/architecture\.md — la de Koa está en tmp\/[^\n]*\n\s+· \.agents\/rules\/propia\.md\n/);
                    assert.doesNotMatch(dicho, /se reemplazaron|chocan|volví a generar/);
                    assert.deepEqual(anotados(dir, ...ANOTADO), ANOTADO);

                    const linter = await node(dir, 'scripts/architect.js');
                    assert.equal(linter.exit, 0, linter.salida);
                    await commit(dir);
                    assert.equal((await node(dir, 'scripts/check-agents-mirror.mjs', '--fix')).exit, 0);
                    await inyectar(dir, cli, '--with-antigravity');
                    assert.deepEqual(await cambios(dir), ['M blueprint.json'], 'ni agents:sync ni volver a correrlo');
                });
            }

        }

        for (const [desde, { conHistorial = false, recortado = false }] of Object.entries({
            'sin el historial de Koa': {},
            'desde un clon que empieza después de la suya': { conHistorial: true, recortado: true },
            'desde un clon completo': { conHistorial: true },
        })) {
            test(`al actualizar ${desde}, sus hooks quedan junto a los nuevos de Koa, y lo que cambió en una copia se nombra`, async () => {
                const [primero, dir] = await Promise.all([koa({ conHistorial }), proyecto({ 'package.json': VACIO })]);
                await inyectar(dir, primero, '--with-antigravity');
                escribe(dir, HOOKS, JSON.stringify({ ...mios, ...JSON.parse(lee(dir, HOOKS)) }));
                cambia(dir, '.agents/rules/dates.md', '\n# ', '\nAlgo mío.\n\n# ');
                cambia(dir, '.claude/rules/models.md', '\n# ', '\nY esto, sin sincronizar.\n\n# ');
                // Los dos commits de Koa son de hoy: lo que los separa es que el proyecto diga que es de antes.
                if (recortado) escribe(dir, 'blueprint.json', JSON.stringify({ ...JSON.parse(lee(dir, 'blueprint.json')), generatedAt: '2020-01-01' }));
                await commit(dir);
                cambia(primero, 'templates/adapters/antigravity/hooks.json', 'read_file|write_file|edit_file', 'read_file|write_file|edit_file|otra');
                if (conHistorial) await commit(primero);
                const cli = recortado ? await recortar(primero) : primero;

                const dicho = await inyectar(dir, cli, '--with-antigravity');
                assert.deepEqual(JSON.parse(lee(dir, HOOKS)), { ...deKoa(cli), ...mios });
                assert.match(lee(dir, HOOKS), /edit_file\|otra/);
                assert.match(dicho, /volví a generar[^\n]*\n\s+· \.agents\/rules\/dates\.md\n/);
                assert.doesNotMatch(lee(dir, '.agents/rules/dates.md'), /Algo mío/);
                // La de `.claude/` solo queda si se sabe que la cambió; la copia dice siempre lo mismo que ella.
                assert.equal(/sin sincronizar/.test(lee(dir, '.agents/rules/models.md')), conHistorial && !recortado);
                assert.equal((await node(dir, 'scripts/check-agents-mirror.mjs')).exit, 0);
            });
        }

        test('sin repetir la opción, actualizar también trae el puente y las copias al día (HUE-076)', async () => {
            const [cli, dir] = await Promise.all([koa({ conHistorial: false }), proyecto({ 'package.json': VACIO })]);
            await inyectar(dir, cli, '--with-antigravity');
            await commit(dir);
            for (const f of ['templates/adapters/antigravity/scripts/antigravity-bridge.cjs', 'templates/.claude/rules/dates.md']) escribe(cli, f, `${lee(cli, f)}// Lo nuevo.\n`);
            await inyectar(dir, cli);
            for (const f of ['.agents/scripts/antigravity-bridge.cjs', '.agents/rules/dates.md']) assert.match(lee(dir, f), /Lo nuevo\.\n$/, f);
        });

        test('las copias sin traducir de las primeras versiones del adaptador se rehacen sin decir que las cambió', async () => {
            const dir = await proyecto({ 'package.json': VACIO });
            await inyectar(dir, RAIZ, '--with-antigravity');
            fs.cpSync(path.join(dir, '.claude', 'rules'), path.join(dir, '.agents', 'rules'), { recursive: true });
            await commit(dir);
            assert.doesNotMatch(await inyectar(dir, RAIZ, '--with-antigravity'), /volví a generar/);
            assert.match(lee(dir, '.agents/rules/facades.md'), /^---\ntrigger: model_decision\n/);
        });

        test('.agents/rules enlazada a .claude/rules: no cambia las de Claude Code, y dice cómo le llegan a Antigravity', async () => {
            const suya = '---\npaths:\n  - "src/**"\n---\n\n# Mía\n';
            const dir = await proyecto({ 'package.json': VACIO, '.claude/rules/propia.md': suya, '.agents/LEEME.md': 'x\n' });
            fs.symlinkSync(path.join(dir, '.claude', 'rules'), path.join(dir, '.agents', 'rules'), 'junction');

            assert.match(await inyectar(dir, RAIZ, '--with-antigravity'), /\.agents\/rules y \.claude\/rules son la misma carpeta/);
            const intactas = () => {
                assert.equal(lee(dir, '.claude/rules/propia.md'), suya);
                assert.equal(lee(dir, '.claude/rules/facades.md'), lee(RAIZ, 'templates/.claude/rules/facades.md'));
            };
            intactas();
            assert.doesNotMatch((await node(dir, 'scripts/architect.js')).salida, /ARCH-35\]/);

            // Lo que le dice que haga, en ese orden.
            fs.unlinkSync(path.join(dir, '.agents', 'rules'));
            cambia(dir, 'blueprint.json', '"!.agents/rules/**"', '"!otra"');
            assert.equal((await node(dir, 'scripts/check-agents-mirror.mjs', '--fix')).exit, 0);
            assert.match(lee(dir, '.agents/rules/propia.md'), /^---\ntrigger: model_decision\n/);
            intactas();
        });

        test('un hooks.json que no se puede leer queda, y avisa que los de Koa no están conectados', async () => {
            const roto = '{ "mis-hooks": {,} }\n';
            const dir = await proyecto({ 'package.json': VACIO, [HOOKS]: roto });
            assert.match(await inyectar(dir, RAIZ, '--with-antigravity'), /\.agents\/hooks\.json no es un JSON válido: los hooks de Koa no quedaron conectados/);
            assert.equal(lee(dir, HOOKS), roto);
            assert.deepEqual(anotados(dir, HOOKS), []);
        });
    });

    describe('con código, scripts y formato propios', { concurrency: false }, () => {
        let dir, dicho;
        before(async () => { dir = await proyecto(SUYO); dicho = await inyectar(dir); });

        test('lo del proyecto queda como estaba, y sus scripts siguen corriendo', async () => {
            for (const f of Object.keys(SUYO).filter((x) => x !== 'package.json')) assert.equal(lee(dir, f), SUYO[f], f);
            assert.ok(!existe(dir, '.agents/hooks.json'), 'su .agents/ es de otra herramienta: el puente no llega sin pedirlo');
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
            for (const c of ['indices:sync', 'check:bento', 'lint:specs', 'specs:zonas', 'frenos', 'assignments:audit', 'assignments:sync', 'agents:sync']) {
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

    test('lo que el proyecto marca con «!» en blueprint.json no se toca al actualizar: un archivo o una carpeta', async () => {
        const [cli, dir] = await Promise.all([koa({ conHistorial: false }), proyecto({ 'package.json': VACIO })]);
        await inyectar(dir, cli);
        const { managedPaths, ...resto } = JSON.parse(lee(dir, 'blueprint.json'));
        escribe(dir, 'blueprint.json', JSON.stringify({ ...resto, managedPaths: [...managedPaths, '!docs/BRAND_GUIDELINES.md', '!.claude/skills/plan/**'] }));
        const [marcados, sinMarcar] = [['docs/BRAND_GUIDELINES.md', '.claude/skills/plan/SKILL.md'], '.claude/skills/verify/SKILL.md'];
        for (const f of [...marcados, sinMarcar]) escribe(dir, f, 'Lo mío.\n');

        assert.match(await inyectar(dir, cli), /1 archivo\(s\) tenían otro contenido y se reemplazaron[^\n]*\n\s+· \.claude\/skills\/verify\/SKILL\.md\n/);
        assert.deepEqual(marcados.map((f) => lee(dir, f)), ['Lo mío.\n', 'Lo mío.\n']);
        assert.deepEqual(anotados(dir, 'docs/BRAND_GUIDELINES.md', '.claude/skills/plan/**').length, 2, 'y siguen marcados');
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
