#!/usr/bin/env node
/**
 * ¿Qué aporta cada capa del harness? El mismo pedido, en el proyecto completo y en el mismo
 * proyecto sin esa capa.
 *
 *   node evals/capas/correr.mjs --base <proyecto generado> --salida <carpeta> [opciones]
 *
 *   --brazos completo,sin-indices   cuáles (por defecto, todos los de brazos.mjs)
 *   --tareas buscador,reparto       cuáles (por defecto, todas las de tareas.mjs)
 *   --n 1                           repeticiones de cada par
 *   --paralelo 3                    corridas a la vez
 *   --modelo <id>                   por defecto, el de Claude Code
 *   --tope 3                        dólares como máximo por corrida
 *   --en-seco                       no llama al modelo: prepara cada copia y la chequea tal cual
 *   --conservar                     no borra las copias al terminar
 *   --resumir                       no corre nada: imprime la tabla de lo que hay en --salida
 *   --repasar                       vuelve a pasar las pruebas ocultas sobre los patches guardados, sin
 *                                   llamar al modelo: para cuando se corrigió una prueba, no el código
 *
 * CADA CORRIDA GASTA USO REAL DEL MODELO. Empieza con una sola para ver cuánto cuesta.
 *
 * La base tiene que estar sana y con dependencias. Cada corrida trabaja en su propia copia, con un
 * entorno mínimo: sin tus ajustes, tus servidores MCP ni tus tokens.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import { TAREAS } from './tareas.mjs';
import { BRAZOS } from './brazos.mjs';
import { levantarApi, levantarPostgres, migrar } from './base-datos.mjs';
import { leerTranscripcion, lineasAgregadas, reuso, cumple, cubre, leerLinter, resumir, resumirPide } from './medir.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const { values: op } = parseArgs({
    options: {
        base: { type: 'string' }, salida: { type: 'string' }, brazos: { type: 'string' },
        tareas: { type: 'string' }, n: { type: 'string', default: '1' }, modelo: { type: 'string' },
        paralelo: { type: 'string', default: '3' }, tope: { type: 'string', default: '3' },
        'en-seco': { type: 'boolean', default: false }, conservar: { type: 'boolean', default: false },
        resumir: { type: 'boolean', default: false }, repasar: { type: 'boolean', default: false },
    },
});
if (!op.salida || (!op.base && !op.resumir)) {
    console.error('Uso: node evals/capas/correr.mjs --base <proyecto generado> --salida <carpeta>');
    process.exit(1);
}

const salida = path.resolve(op.salida);
const registro = path.join(salida, 'resultados.jsonl');
const elegir = (pedido, todos) => (pedido ? pedido.split(',') : Object.keys(todos)).map((k) => {
    if (!todos[k]) throw new Error(`no existe «${k}». Hay: ${Object.keys(todos).join(', ')}`);
    return k;
});

/** Lo justo para que `claude` y npm funcionen. Nada de `CLAUDE_*` de otra sesión, ni tokens. */
const entorno = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
    /^(PATH|HOME|USER|LANG|SHELL|TMPDIR|USERPROFILE|APPDATA|SYSTEMROOT|COMSPEC)$/i.test(k)
    || /^ANTHROPIC_/.test(k) || /proxy$/i.test(k) || /^(NODE_EXTRA_CA_CERTS|SSL_CERT_FILE)$/.test(k)));
Object.assign(entorno, { CI: '1', NG_CLI_ANALYTICS: 'false', TERM: 'dumb' });

const PERMITIDAS = ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'Skill', 'Agent', 'Bash(npm run *)', 'Bash(npx tsc *)',
    'Bash(npx ngc *)', 'Bash(npx ng *)', 'Bash(npx vitest *)', 'Bash(node scripts/*)', 'Bash(node .claude/scripts/*)'];
const PROHIBIDAS = ['WebFetch', 'WebSearch', 'Bash(npm run claude*)', 'Bash(npm run supabase*)', 'Bash(npm run start*)',
    'Bash(npx ng serve*)', 'Bash(git push*)'];

function sh(cwd, cmd, args, { ms = 5 * 60_000, extra = {} } = {}) {
    const r = spawnSync(cmd, args, { cwd, env: { ...entorno, ...extra }, encoding: 'utf8', timeout: ms, maxBuffer: 64 * 1024 * 1024 });
    return { codigo: r.status, texto: `${r.stdout || ''}${r.stderr || ''}` };
}
const git = (cwd, ...args) => sh(cwd, 'git', ['-c', 'user.name=eval', '-c', 'user.email=eval@local', ...args]).texto;

/**
 * Copia la base y le quita la capa. El agente ve un solo commit: si viera en `git log` lo que se le
 * quitó, sabría que está en un experimento. El original queda en `refs/eval/base`.
 */
function preparar(dir, brazo, tarea) {
    const base = path.resolve(op.base);
    // Rutas de la raíz, no nombres: `dist` también es la carpeta de medio node_modules.
    const fuera = ['.git', '.angular', 'dist', 'coverage', path.join('.claude', 'temp')].map((r) => path.join(base, r));
    fs.cpSync(base, dir, {
        recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE,
        filter: (origen) => !fuera.includes(origen),
    });
    const { semilla } = TAREAS[tarea];
    if (semilla) {
        fs.cpSync(path.join(AQUI, 'semillas', semilla), dir, { recursive: true });
        sh(dir, 'npm', ['run', 'indices:sync']);
        fs.rmSync(path.join(dir, '.claude', 'temp'), { recursive: true, force: true });
    }
    git(dir, 'init', '-q');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'chore: proyecto inicial');
    git(dir, 'update-ref', 'refs/eval/base', 'HEAD');
    BRAZOS[brazo].quitar(dir);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '--amend', '--allow-empty', '--no-edit');
    git(dir, 'update-ref', 'refs/eval/brazo', 'HEAD');
}

/** Cada agente corre en su propio grupo: si se corta este proceso, hay que cerrarlos uno por uno. */
const vivos = new Set();
for (const senal of ['SIGINT', 'SIGTERM']) {
    process.on(senal, () => { for (const matar of vivos) matar(); process.exit(1); });
}

function lanzar(dir, tarea, transcripcion) {
    const args = ['-p', TAREAS[tarea].pedido, '--output-format', 'stream-json', '--verbose', '--include-hook-events',
        '--setting-sources', 'project', '--strict-mcp-config', '--no-session-persistence',
        '--permission-mode', 'acceptEdits', '--permission-prompts', 'none',
        '--allowedTools', PERMITIDAS.join(','), '--disallowedTools', PROHIBIDAS.join(','),
        '--max-budget-usd', op.tope];
    if (op.modelo) args.push('--model', op.modelo);
    return new Promise((listo) => {
        const archivo = fs.openSync(transcripcion, 'w');
        const hijo = spawn('claude', args, { cwd: dir, env: entorno, stdio: ['ignore', archivo, archivo], detached: true });
        const matar = () => { try { process.kill(-hijo.pid, 'SIGTERM'); } catch { /* ya no está */ } };
        const reloj = setTimeout(matar, 25 * 60_000);
        const cerrar = () => { clearTimeout(reloj); vivos.delete(matar); fs.closeSync(archivo); listo(); };
        vivos.add(matar);
        hijo.on('close', () => { matar(); cerrar(); }); // también lo que el agente haya dejado corriendo
        hijo.on('error', (e) => { console.error(e.message); cerrar(); });
    });
}

/** Corre Vitest y cuenta. Guarda el motivo de cada fallo: sin él, un rojo de la medición parece del agente. */
function vitest(dir, args = [], extra = {}) {
    const informe = path.join(dir, '.eval-vitest.json');
    fs.rmSync(informe, { force: true });
    sh(dir, 'npx', ['vitest', 'run', ...args, '--reporter=json', `--outputFile=${informe}`], { extra });
    const r = { pasan: 0, fallan: 0, detalle: [] };
    try {
        for (const a of JSON.parse(fs.readFileSync(informe, 'utf8')).testResults) {
            if (a.assertionResults.length === 0) { r.fallan++; r.detalle.push(`${path.basename(a.name)}: no cargó`); }
            for (const t of a.assertionResults) {
                if (t.status === 'passed') r.pasan++;
                else { r.fallan++; r.detalle.push(`${t.fullName}: ${(t.failureMessages?.[0] ?? '').split('\n')[0].slice(0, 200)}`); }
            }
        }
    } catch { r.fallan++; r.detalle.push('vitest no dejó informe'); }
    return r;
}

/**
 * Van aparte y en `forks`. AnalogJS usa `vmThreads`, y ahí cargar una página diferida en medio de la
 * suite puede fallar con «Module status must not be unlinked or linking»: un rojo que no es del agente.
 */
async function probarOcultas(dir, tarea) {
    const carpeta = path.join(dir, 'src', 'app', '__oculto__');
    fs.mkdirSync(carpeta, { recursive: true });
    for (const f of [TAREAS[tarea].base ? 'comun-base.ts' : 'comun.ts', TAREAS[tarea].oculto]) fs.copyFileSync(path.join(AQUI, 'ocultos', f), path.join(carpeta, f));
    const pedir = (extra) => vitest(dir, ['src/app/__oculto__', '--pool=forks'], extra);
    return TAREAS[tarea].base ? conBase(path.join(dir, 'supabase', 'migrations'), pedir) : pedir({});
}

/** Las migraciones del agente en una base nueva. Una que no aplica es un fallo suyo, y se cuenta con su motivo. */
async function conBase(migraciones, probar) {
    const pg = await levantarPostgres();
    let api = null;
    try {
        const error = migrar(pg, 'eval', migraciones);
        if (error) return { pasan: 0, fallan: 1, detalle: [`la migración no aplica: ${error.slice(0, 400)}`] };
        api = await levantarApi(pg, 'eval');
        return probar({ KOA_PG: `${pg.puerto}`, KOA_BASE: 'eval', KOA_API: api.url, KOA_SECRETO: api.secreto });
    } finally {
        api?.cerrar();
        pg.cerrar();
    }
}

/** Lo que hay que mirar en la copia antes de borrarla. El resto sale después, de los archivos guardados. */
async function chequear(dir, tarea) {
    git(dir, 'add', '-A');
    const diff = git(dir, 'diff', '--cached', 'refs/eval/brazo', '--', '.', ':!indices', ':!.claude');
    const indices = git(dir, 'diff', '--cached', '--name-only', 'refs/eval/brazo', '--', 'indices').split('\n').filter(Boolean);

    // El linter mira también el harness: se le devuelve lo que el brazo quitó.
    const quitado = git(dir, 'diff', '--name-only', 'refs/eval/base', 'refs/eval/brazo').split('\n').filter(Boolean);
    if (quitado.length > 0) git(dir, 'checkout', 'refs/eval/base', '--', ...quitado);
    const linter = leerLinter(sh(dir, 'node', ['scripts/architect.js']).texto);

    const errores = (t) => (t.match(/error (?:TS|NG)-?\d+/g) || []).length;
    const tipos = errores(sh(dir, 'npx', ['ngc', '-p', 'tsconfig.app.json', '--noEmit']).texto)
        + errores(sh(dir, 'npx', ['tsc', '-p', 'tsconfig.spec.json', '--noEmit']).texto);

    const suite = vitest(dir);
    const ocultas = await probarOcultas(dir, tarea);

    return { diff, datos: { ocultas, suite, tipos, linter, indices } };
}

/** Suma a una fila lo que se calcula de su transcripción y su diff: se puede afinar sin volver a gastar. */
function completar(fila) {
    const leer = (ext) => fs.readFileSync(path.join(salida, `${fila.id}.${ext}`), 'utf8');
    const lineas = lineasAgregadas(leer('patch'));
    const { existe, pide, callado } = TAREAS[fila.tarea];
    return { ...fila, ...leerTranscripcion(leer('jsonl')), lineas: lineas.length, reuso: reuso(lineas, existe), pide: { ...cumple(lineas, pide), ...cubre(lineas, callado) } };
}

async function corrida({ brazo, tarea, rep }) {
    const id = `${tarea}--${brazo}--${rep}`;
    const dir = path.join(salida, 'copias', id);
    fs.rmSync(dir, { recursive: true, force: true });
    preparar(dir, brazo, tarea);
    const transcripcion = path.join(salida, `${id}.jsonl`);
    if (op['en-seco']) fs.writeFileSync(transcripcion, '');
    else await lanzar(dir, tarea, transcripcion);
    const { diff, datos } = await chequear(dir, tarea);
    fs.writeFileSync(path.join(salida, `${id}.patch`), diff);
    fs.appendFileSync(registro, `${JSON.stringify({ id, brazo, tarea, rep, ...datos })}\n`);
    const t = completar({ id, brazo, tarea, rep, ...datos });
    if (!op.conservar) fs.rmSync(dir, { recursive: true, force: true });
    console.log(`${id}: ocultas ${datos.ocultas.pasan}/${datos.ocultas.pasan + datos.ocultas.fallan}, `
        + `linter ${datos.linter.errores}, tipos ${datos.tipos}, ${t.turnos} turnos, ${t.segundos}s, US$${t.costo.toFixed(2)} (${t.termino})`);
}

/** Las pruebas ocultas otra vez, sobre el código que dejó cada agente. */
async function repasar() {
    const filas = leerRegistro();
    for (const f of filas) {
        const dir = path.join(salida, 'copias', `${f.id}--repaso`);
        fs.rmSync(dir, { recursive: true, force: true });
        preparar(dir, f.brazo, f.tarea);
        const r = sh(dir, 'git', ['apply', path.join(salida, `${f.id}.patch`)]);
        if (r.codigo !== 0) throw new Error(`${f.id}: su patch no aplica sobre esta base.\n${r.texto}`);
        const antes = f.ocultas;
        f.ocultas = await probarOcultas(dir, f.tarea);
        fs.rmSync(dir, { recursive: true, force: true });
        console.log(`${f.id}: ${antes.pasan}/${antes.pasan + antes.fallan} → ${f.ocultas.pasan}/${f.ocultas.pasan + f.ocultas.fallan}`);
    }
    fs.writeFileSync(registro, filas.map((f) => `${JSON.stringify(f)}\n`).join(''));
}

/** Sin esto, una base rota se mide como si el agente la hubiera roto. */
async function exigirBaseSana(tarea) {
    const dir = path.join(salida, 'copias', 'base');
    fs.rmSync(dir, { recursive: true, force: true });
    preparar(dir, 'completo', tarea);
    const { datos: d } = await chequear(dir, tarea);
    fs.rmSync(dir, { recursive: true, force: true });
    if (d.tipos !== 0 || d.linter.errores !== 0 || d.suite.fallan !== 0 || d.suite.pasan === 0 || d.ocultas.pasan !== 0) {
        console.error(`La base no sirve de punto de partida: ${JSON.stringify(d, null, 2)}`);
        process.exit(1);
    }
    console.log(`Base sana: ${d.suite.pasan} tests, sin errores de tipos ni de linter.`);
}

const leerRegistro = () => (fs.existsSync(registro) ? fs.readFileSync(registro, 'utf8') : '')
    .split('\n').filter(Boolean).map((l) => JSON.parse(l));

if (op.repasar) await repasar();
else if (!op.resumir) {
    fs.mkdirSync(path.join(salida, 'copias'), { recursive: true });
    const cola = [];
    for (let rep = 1; rep <= Number(op.n); rep++) {
        for (const tarea of elegir(op.tareas, TAREAS)) for (const brazo of elegir(op.brazos, BRAZOS)) cola.push({ brazo, tarea, rep });
    }
    const hechas = new Set(leerRegistro().map((f) => f.id));
    const faltan = cola.filter((c) => !hechas.has(`${c.tarea}--${c.brazo}--${c.rep}`));
    console.log(`${faltan.length} corrida(s), ${cola.length - faltan.length} ya hechas.`);
    // Una por semilla: las tareas que no traen ninguna parten todas del mismo proyecto.
    for (const t of new Map(faltan.map((f) => [TAREAS[f.tarea].semilla, f.tarea])).values()) await exigirBaseSana(t);
    await Promise.all(Array.from({ length: Number(op.paralelo) }, async () => {
        while (faltan.length > 0) await corrida(faltan.shift());
    }));
}

const corridas = leerRegistro().map(completar);
console.table(resumir(corridas));
console.table(resumirPide(corridas));
console.log(`Total: US$${corridas.reduce((n, c) => n + c.costo, 0).toFixed(2)} en ${corridas.length} corridas, a precio de lista.`);
