/**
 * Una base de verdad para las pruebas ocultas que la necesitan: Postgres más PostgREST, que es lo que
 * hay detrás de `supabase-js`. Sin Docker. Así se prueba con dos personas a la vez, no con un doble.
 *
 * Usa el Postgres instalado (`PG_BIN` si no está en /usr/lib/postgresql) y el binario de PostgREST
 * que diga `POSTGREST` (https://github.com/PostgREST/postgrest/releases).
 */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STUB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'base-datos.sql');
const esperar = (ms) => new Promise((r) => { setTimeout(r, ms); });

export function dondePostgres() {
    if (process.env.PG_BIN) return process.env.PG_BIN;
    const raiz = '/usr/lib/postgresql';
    if (!fs.existsSync(raiz)) return null;
    const version = fs.readdirSync(raiz).filter((v) => fs.existsSync(path.join(raiz, v, 'bin', 'initdb'))).sort((a, b) => b - a)[0];
    return version ? path.join(raiz, version, 'bin') : null;
}

const puertoLibre = () => new Promise((listo) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => listo(port)); });
});

/** Postgres se niega a correr como root: ahí se baja al usuario `postgres`. */
const como = (cmd, args) => (process.getuid?.() === 0 ? ['runuser', ['-u', 'postgres', '--', cmd, ...args]] : [cmd, args]);

/** Un servidor vacío, en una carpeta temporal. `cerrar()` lo apaga y lo borra. */
export async function levantarPostgres() {
    const bin = dondePostgres();
    if (!bin) throw new Error('no hay Postgres: instálalo o indica PG_BIN');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-pg-'));
    if (process.getuid?.() === 0) spawnSync('chown', ['postgres', dir]);
    const puerto = await puertoLibre();
    const correr = (cmd, args) => {
        const r = spawnSync(...como(path.join(bin, cmd), args), { encoding: 'utf8', cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
        if (r.status !== 0) throw new Error(`${cmd}: ${r.stderr}${r.stdout}`);
    };
    correr('initdb', ['-D', `${dir}/datos`, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8']);
    correr('pg_ctl', ['-D', `${dir}/datos`, '-w', '-l', `${dir}/log`, '-o', `-p ${puerto} -h 127.0.0.1 -k ${dir} -c fsync=off`, 'start']);
    return {
        puerto,
        sql(base, { texto, archivo }) {
            const r = spawnSync(path.join(bin, 'psql'), ['-h', '127.0.0.1', '-p', `${puerto}`, '-U', 'postgres', '-d', base,
                '-v', 'ON_ERROR_STOP=1', '-qAt', ...(archivo ? ['-f', archivo] : ['-c', texto])], { encoding: 'utf8' });
            return { ok: r.status === 0, texto: `${r.stdout}${r.stderr}`.trim() };
        },
        cerrar() {
            spawnSync(...como(path.join(bin, 'pg_ctl'), ['-D', `${dir}/datos`, '-m', 'immediate', 'stop']), { cwd: dir });
            fs.rmSync(dir, { recursive: true, force: true });
        },
    };
}

/** Crea la base y le aplica las migraciones en orden. Devuelve el primer error, o `null`. */
export function migrar(pg, base, carpeta) {
    pg.sql('postgres', { texto: `CREATE DATABASE ${base}` });
    const archivos = fs.readdirSync(carpeta).filter((f) => f.endsWith('.sql')).sort().map((f) => path.join(carpeta, f));
    for (const archivo of [STUB, ...archivos]) {
        const r = pg.sql(base, { archivo });
        if (!r.ok) return `${path.basename(archivo)}: ${r.texto}`;
    }
    return null;
}

/** La API de Supabase sobre esa base. */
export async function levantarApi(pg, base) {
    const puerto = await puertoLibre();
    const secreto = crypto.randomBytes(32).toString('hex');
    const hijo = spawn(process.env.POSTGREST || 'postgrest', [], { stdio: 'ignore', env: { PATH: process.env.PATH,
        PGRST_DB_URI: `postgres://authenticator@127.0.0.1:${pg.puerto}/${base}`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon',
        PGRST_JWT_SECRET: secreto, PGRST_SERVER_HOST: '127.0.0.1', PGRST_SERVER_PORT: `${puerto}`, PGRST_DB_POOL: '20' } });
    let fallo = null;
    hijo.on('error', (e) => { fallo = e; });
    const url = `http://127.0.0.1:${puerto}`;
    for (let i = 0; i < 100 && !fallo; i++) {
        if (await fetch(url).then((r) => r.ok, () => false)) return { url, secreto, cerrar: () => hijo.kill() };
        await esperar(100);
    }
    hijo.kill();
    throw new Error(`PostgREST no levantó (${fallo?.message ?? 'sin respuesta'}): indica su binario en POSTGREST`);
}
