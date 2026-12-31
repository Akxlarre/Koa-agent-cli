/**
 * lib/entregado.js — Qué hacer con un archivo del harness que el proyecto quizás cambió
 *
 * Al actualizar, lo que nadie tocó se reemplaza y lo que el proyecto cambió no se pierde. Para saber cuál es
 * cuál no hace falta guardar nada en cada proyecto: si el contenido está en el historial de este repo, lo
 * escribió Koa. Y la versión del historial que más se le parece es el punto de partida del cambio, que es lo
 * que `git merge-file` necesita para unirlo con la versión nueva.
 *
 * Sin historial (el paquete instalado desde npm, o un clon recortado) no se sabe: `historial` devuelve null. La
 * primera vez no hace falta: todavía no hay nada de Koa, así que lo que existe es del proyecto (HUE-070).
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const git = (raiz, args, extra = {}) => {
    const r = spawnSync('git', ['-C', raiz, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...extra });
    return r.error || r.status !== 0 ? null : r.stdout;
};
const unix = (t) => t.replace(/\r\n/g, '\n');

/**
 * Las versiones que Koa entregó de cada archivo de `templates/`, de la más nueva a la más vieja.
 *
 * Con `-m`, para ver también lo que se escribió al resolver un merge. Y no `rev-list --objects`, que nombra una
 * sola vez dos archivos con el mismo contenido.
 *
 * @returns {((rel: string) => { texto: string, desde: string }[]) | null} por su ruta dentro de `templates/`
 */
export function historial(raizKoa) {
    const log = git(raizKoa, ['log', '-m', '--raw', '--no-abbrev', '--no-renames', '--format=@%cI', '--', 'templates']);
    if (!log) return null;
    const porRuta = new Map();
    let desde = '';
    for (const linea of log.split('\n')) {
        if (linea.startsWith('@')) desde = linea.slice(1);
        const [, sha, ruta] = /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]*[1-9a-f][0-9a-f]*) [AM]\ttemplates\/(.+)$/.exec(linea) ?? [];
        if (!sha) continue;
        if (!porRuta.has(ruta)) porRuta.set(ruta, new Map());
        porRuta.get(ruta).set(sha, desde); // la última que se ve es la más vieja: desde cuándo existe
    }
    return (rel) => [...(porRuta.get(rel) ?? [])].map(([sha, d]) => ({ texto: git(raizKoa, ['cat-file', 'blob', sha]) ?? '', desde: d }));
}

/** Un clon recortado (`--depth`) no tiene las versiones viejas. */
export const recortado = (raizKoa) => git(raizKoa, ['rev-parse', '--is-shallow-repository'])?.trim() !== 'false';

/** Lo que el proyecto borró, según su propio git: si lo sacó a propósito, actualizar no lo trae de vuelta. */
export function borrados(proyecto, rutas) {
    const log = git(proyecto, ['log', '--diff-filter=D', '--no-renames', '--relative', '--name-only', '--format=', '--', ...rutas]);
    return new Set((log ?? '').split('\n').filter(Boolean));
}

/** Los comandos que el proyecto quitó alguna vez de su `package.json`. Uno que solo cambió también sale acá. */
export function comandosBorrados(proyecto) {
    const log = git(proyecto, ['log', '-p', '--no-color', '--no-renames', '--relative', '--format=', '--', 'package.json']);
    return new Set([...(log ?? '').matchAll(/^-\s+"([^"]+)"\s*:/gm)].map((m) => m[1]));
}

/**
 * Una versión con las variables (`{{PROJECT_NAME}}`, la versión, la fecha) como quedaron en el proyecto: el
 * nombre o la fecha de la entrega anterior son datos de Koa, no un cambio de la persona.
 */
export function conSusVariables(version, actual) {
    const mias = unix(actual).split('\n');
    return unix(version).split('\n').map((l) => {
        if (!/\{\{\w+\}\}/.test(l)) return l;
        const forma = new RegExp(`^${l.split(/\{\{\w+\}\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
        return mias.find((m) => forma.test(m)) ?? l;
    }).join('\n');
}

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
/**
 * Qué identifica a un elemento de una lista. En `hooks`, un grupo es su `matcher`, y un hook es su comando con sus
 * `args` y su `if`: `bash` con otro script es otro hook.
 */
const clave = (x) => {
    if (esObjeto(x) && (x.matcher || x.hooks)) return x.matcher ?? '';
    return JSON.stringify(x?.command ? [x.command, x.args, x.if] : x);
};

/** Una lista por clave. Dos grupos de hooks con el mismo `matcher` son uno: así los trata Claude Code. */
const porClave = (lista) => {
    const m = new Map();
    for (const x of Array.isArray(lista) ? lista : []) {
        const previo = m.get(clave(x));
        m.set(clave(x), previo?.hooks && x.hooks ? { ...previo, hooks: [...previo.hooks, ...x.hooks] } : x);
    }
    return m;
};

/**
 * Une dos cambios de un JSON por su estructura. `settings.json` es donde un proyecto suma sus hooks y permisos,
 * y Claude Code lo reescribe con otro formato: línea por línea, chocaría siempre.
 *
 * Donde los dos cambiaron el mismo valor, queda el del proyecto.
 */
export function unirJson(base, mio, nuevo) {
    if (igual(mio, base)) return nuevo;
    if (igual(nuevo, base) || igual(mio, nuevo)) return mio;
    if (Array.isArray(mio) && Array.isArray(nuevo)) {
        const [b, m, n] = [base, mio, nuevo].map(porClave);
        const deKoa = [...n].filter(([k]) => m.has(k) || !b.has(k)).map(([k, x]) => (m.has(k) ? unirJson(b.get(k), m.get(k), x) : x));
        return [...deKoa, ...[...m].filter(([k]) => !n.has(k) && !b.has(k)).map(([, x]) => x)];
    }
    if (esObjeto(mio) && esObjeto(nuevo)) {
        const b = esObjeto(base) ? base : {};
        return Object.fromEntries([...new Set([...Object.keys(nuevo), ...Object.keys(mio)])]
            .filter((k) => !(k in b) || (k in mio && k in nuevo) || !igual((k in mio ? mio : nuevo)[k], b[k]))
            .map((k) => [k, k in mio && k in nuevo ? unirJson(b[k], mio[k], nuevo[k]) : (k in mio ? mio : nuevo)[k]]));
    }
    return mio;
}

/**
 * La versión de la que partió el proyecto: la que menos líneas tiene distintas, según `git diff`. Si empatan, la
 * que Koa entregaba en `fecha`, que es cuando se generó o se actualizó el proyecto por última vez. Sin fecha, la más
 * vieja: en la duda se avisa de un choque, no se calla.
 */
function puntoDePartida(versiones, mio, fecha, igualar, dir) {
    fs.writeFileSync(path.join(dir, 'mio'), igualar(mio));
    const lineas = versiones.map((v) => {
        fs.writeFileSync(path.join(dir, 'version'), igualar(v.texto));
        const r = spawnSync('git', ['diff', '--no-index', '--numstat', 'version', 'mio'], { cwd: dir, encoding: 'utf8' });
        return (r.stdout || '0 0').split(/\s/).slice(0, 2).reduce((n, x) => n + (Number(x) || 0), 0); // «-» si es binario
    });
    const cerca = versiones.filter((_, i) => lineas[i] === Math.min(...lineas));
    return (cerca.find((v) => new Date(v.desde) <= new Date(fecha)) ?? cerca.at(-1)).texto;
}

/**
 * @param {string} actual lo que hay en el proyecto
 * @param {string} nuevo  lo que trae esta versión de Koa
 * @param {{ texto: string, desde: string }[]} versiones las que Koa entregó, con las variables ya puestas
 * @param {boolean} [opciones.primera] todavía no hay nada de Koa: el archivo puede llamarse igual y no tener nada que ver
 * @returns {{ que: 'reemplazar' | 'unir' | 'al-lado', texto: string }}
 */
export function resolver(actual, nuevo, versiones, { json = false, fecha, primera = false } = {}) {
    const mio = unix(actual);
    if (mio === unix(nuevo) || versiones.some((v) => unix(v.texto) === mio)) return { que: 'reemplazar', texto: nuevo };
    // Un JSON propio no partió de ninguna versión de Koa: se suma lo de los dos, y no se saca nada.
    if (primera && json) versiones = [{ texto: '{}', desde: '' }];
    if (versiones.length === 0) return { que: 'al-lado', texto: nuevo }; // Koa nunca lo entregó: es del proyecto

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-unir-'));
    try {
        // En un JSON el formato no cuenta: el proyecto puede tenerlo escrito de otra forma.
        const igualar = (t) => { try { return json ? JSON.stringify(JSON.parse(t), null, 1) : unix(t); } catch { return unix(t); } };
        const base = puntoDePartida(versiones, mio, fecha, igualar, dir);
        if (json) {
            try {
                return { que: 'unir', texto: `${JSON.stringify(unirJson(...[base, mio, nuevo].map((t) => JSON.parse(t))), null, 2)}\n` };
            } catch {
                return { que: 'al-lado', texto: nuevo }; // el del proyecto no es un JSON válido
            }
        }
        const f = (n, t) => { fs.writeFileSync(path.join(dir, n), unix(t)); return n; };
        const r = spawnSync('git', ['merge-file', '-p', f('mio', mio), f('base', base), f('nuevo', nuevo)], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
        // La primera vez, un merge que no trajo nada de Koa no unió nada: que su versión quede a la vista.
        return r.status === 0 && !(primera && r.stdout === mio) ? { que: 'unir', texto: r.stdout } : { que: 'al-lado', texto: nuevo };
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}
