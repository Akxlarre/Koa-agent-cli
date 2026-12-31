/**
 * lib/entregado.js — Qué hacer con un archivo del harness que el proyecto quizás cambió
 *
 * Al actualizar, lo que nadie tocó se reemplaza y lo que el proyecto cambió no se pierde. Para saber cuál es
 * cuál no hace falta guardar nada en cada proyecto: si el contenido está en el historial de este repo, lo
 * escribió Koa. Y la versión del historial que más se le parece, entre las que pudo tener, es el punto de partida
 * del cambio, que es lo que `git merge-file` necesita para unirlo con la versión nueva.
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
 * Las versiones que hubo de cada archivo de `ruta` en un repositorio, de la más nueva a la más vieja.
 *
 * Con `-m`, para ver también lo que se escribió al resolver un merge. Y no `rev-list --objects`, que nombra una
 * sola vez dos archivos con el mismo contenido.
 *
 * `corte` es que la trae el commit donde un clon recortado deja de tener historia: puede haber habido otras antes.
 */
function versionesDe(raiz, ruta) {
    const log = git(raiz, ['log', '-m', '--raw', '--no-abbrev', '--no-renames', '--relative', '--format=@%cI %D', '--', ruta]);
    if (!log) return null;
    const porRuta = new Map();
    let commit;
    for (const linea of log.split('\n')) {
        const [, desde, refs] = /^@(\S+) (.*)$/.exec(linea) ?? [];
        if (desde) commit = { desde, corte: refs.split(', ').includes('grafted') };
        const [, sha, archivo] = /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]*[1-9a-f][0-9a-f]*) [AM]\t(.+)$/.exec(linea) ?? [];
        if (!sha) continue;
        if (!porRuta.has(archivo)) porRuta.set(archivo, new Map());
        porRuta.get(archivo).set(sha, commit); // la última que se ve es la más vieja: desde cuándo existe
    }
    return (archivo) => [...(porRuta.get(archivo) ?? [])].map(([sha, c]) => ({ texto: git(raiz, ['cat-file', 'blob', sha]) ?? '', ...c }));
}

/**
 * Las versiones que Koa entregó de cada archivo de `templates/`.
 *
 * @returns {((rel: string) => { texto: string, desde: string, corte: boolean }[]) | null} por su ruta dentro de `templates/`
 */
export function historial(raizKoa) {
    const versiones = versionesDe(raizKoa, 'templates');
    return versiones && ((rel) => versiones(`templates/${rel}`));
}

/** Un clon recortado (`--depth`) no tiene las versiones viejas. */
export const recortado = (raizKoa) => git(raizKoa, ['rev-parse', '--is-shallow-repository'])?.trim() !== 'false';

/** Lo que el proyecto borró, según su propio git: si lo sacó a propósito, actualizar no lo trae de vuelta. */
export function borrados(proyecto, rutas) {
    const log = git(proyecto, ['log', '--diff-filter=D', '--no-renames', '--relative', '--name-only', '--format=', '--', ...rutas]);
    return new Set((log ?? '').split('\n').filter(Boolean));
}

/** Lo que decía antes un archivo del proyecto, según su propio git. */
export const anteriores = (proyecto, rel) => (versionesDe(proyecto, rel)?.(rel) ?? []).map((v) => v.texto);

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
const vacio = (x) => (Array.isArray(x) ? [] : esObjeto(x) ? {} : undefined);

/**
 * Qué identifica a un elemento de una lista. Un hook es su comando con sus `args` y su `if`: `bash` con otro script es
 * otro. Cómo escribe la ruta al proyecto no cuenta: `node .claude/x.js` y `node "${CLAUDE_PROJECT_DIR}/.claude/x.js"`
 * son el mismo, y Koa pasó de una forma a la otra.
 */
const clave = (x) => JSON.stringify(typeof x?.command === 'string'
    ? [x.command.replace(/"?\$\{?CLAUDE_PROJECT_DIR\}?"?\/([\w./-]+)"?/g, '$1'), x.args, x.if]
    : x);

const esGrupo = (x) => Array.isArray(x?.hooks);

/**
 * Une los grupos de un evento, hook por hook. Por grupo no alcanza: Koa les cambia el `matcher`, el proyecto también, y
 * se perdía lo que el otro había cambiado adentro (HUE-071).
 */
function unirHooks(base, mio, nuevo) {
    const [b, m, n] = [base, mio, nuevo].map((lista) => (Array.isArray(lista) ? lista : []).filter(esGrupo)
        .flatMap(({ hooks, ...grupo }) => hooks.map((hook) => ({ hook, grupo, id: clave(hook), en: grupo.matcher ?? '' }))));
    const elDe = (x, lista) => lista.find((y) => y.id === x.id && y.en === x.en);
    // El mismo hook en otra versión: en el mismo grupo o, si lo movieron, en uno que `desde` no tiene.
    const seguir = (x, desde, hacia) => elDe(x, hacia) ?? hacia.find((y) => y.id === x.id && !elDe(y, desde));

    const deKoa = new Set(b.map((x) => seguir(x, b, m))); // lo que el proyecto tiene de Koa, aunque lo haya cambiado
    const unidos = n.flatMap((x) => {
        const antes = seguir(x, n, b);
        const suyo = antes ? seguir(antes, b, m) : elDe(x, m);
        if (!suyo) return antes ? [] : [x]; // si estaba y ya no está, lo sacó el proyecto
        deKoa.add(suyo);
        const partida = antes?.hook ?? { command: suyo.hook.command }; // si no se sabe, la ruta queda como la escribe Koa
        return [{ hook: unirJson(partida, suyo.hook, x.hook), grupo: unirJson(antes?.grupo, suyo.grupo, x.grupo) }];
    });

    const grupos = new Map(); // dos con el mismo `matcher` son uno: así los trata Claude Code
    for (const { hook, grupo } of [...unidos, ...m.filter((x) => !deKoa.has(x) && !elDe(x, b))]) {
        const en = grupo.matcher ?? '';
        if (!grupos.has(en)) grupos.set(en, { ...grupo, hooks: [] });
        grupos.get(en).hooks.push(hook);
    }
    return [...grupos.values(), ...mio.filter((x) => !esGrupo(x))];
}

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
        if ([...mio, ...nuevo].some(esGrupo)) return unirHooks(base, mio, nuevo);
        const [b, m, n] = [base, mio, nuevo].map((lista) => new Map((Array.isArray(lista) ? lista : []).map((x) => [clave(x), x])));
        const deKoa = [...n].filter(([k]) => m.has(k) || !b.has(k)).map(([k, x]) => (m.has(k) ? unirJson(b.get(k), m.get(k), x) : x));
        return [...deKoa, ...[...m].filter(([k]) => !n.has(k) && !b.has(k)).map(([, x]) => x)];
    }
    if (esObjeto(mio) && esObjeto(nuevo)) {
        const b = esObjeto(base) ? base : {};
        const unido = {};
        for (const k of new Set([...Object.keys(nuevo), ...Object.keys(mio)])) {
            // Lo que uno de los dos sacó no vuelve. Si el otro le había agregado algo, queda eso.
            const nada = k in b && !(k in mio && k in nuevo) ? vacio(b[k]) : undefined;
            const r = unirJson(b[k], k in mio ? mio[k] : nada, k in nuevo ? nuevo[k] : nada);
            if (r !== undefined && !(nada && igual(r, nada))) unido[k] = r;
        }
        return unido;
    }
    return mio;
}

/**
 * Las versiones más parecidas a lo que tiene el proyecto, de la más nueva a la más vieja: las que menos líneas tienen
 * distintas, según `git diff`.
 */
function parecidas(versiones, mio, igualar, dir) {
    fs.writeFileSync(path.join(dir, 'mio'), igualar(mio));
    const lineas = versiones.map((v) => {
        fs.writeFileSync(path.join(dir, 'version'), igualar(v.texto));
        const r = spawnSync('git', ['diff', '--no-index', '--numstat', 'version', 'mio'], { cwd: dir, encoding: 'utf8' });
        return (r.stdout || '0 0').split(/\s/).slice(0, 2).reduce((n, x) => n + (Number(x) || 0), 0); // «-» si es binario
    });
    return versiones.filter((_, i) => lineas[i] === Math.min(...lineas));
}

/** Lo que `a` tiene y `b` no. */
const menos = (a, b) => unirJson(b, {}, a);

/**
 * Une un JSON con la versión nueva. De cuál partió no lo dice el parecido solo (HUE-071):
 *
 * - Un cambio propio puede parecerse a una versión posterior, y lo que esa agregó no llegaría nunca. Se descartan las
 *   que conectan un hook cuyo archivo el proyecto no `tuvo`.
 * - Sin el hook que trajo la última, `settings.json` es igual a la anterior, y ese hook volvería como si fuera nuevo. Lo
 *   que el proyecto tuvo y sacó, según sus `anteriores`, no cuenta como diferencia.
 */
function unirDesdeLaSuya(mio, nuevo, versiones, { anteriores, tuvo }, dir) {
    const conecta = (t) => [...JSON.stringify(JSON.parse(t).hooks ?? {}).matchAll(/\.claude\/[\w./-]+\.js\b/g)].map(([ruta]) => ruta);
    const posibles = versiones.filter((v) => conecta(v.texto).every(tuvo));
    const sacado = anteriores.map((t) => { try { return menos(JSON.parse(t), mio); } catch { return {}; } }); // no era un JSON válido
    const comparable = (t) => JSON.stringify(sacado.reduce((x, s) => menos(x, s), JSON.parse(t)), null, 1);
    const [suya] = parecidas(posibles.length ? posibles : versiones, JSON.stringify(mio), comparable, dir);
    return unirJson(JSON.parse(suya.texto), mio, nuevo);
}

/**
 * @param {string} actual lo que hay en el proyecto
 * @param {string} nuevo  lo que trae esta versión de Koa
 * @param {{ texto: string, desde: string }[]} versiones las que Koa entregó, con las variables ya puestas
 * @param {string} [opciones.fecha] cuándo se generó o se actualizó el proyecto por última vez
 * @param {boolean} [opciones.primera] todavía no hay nada de Koa: el archivo puede llamarse igual y no tener nada que ver
 * @param {string[]} [opciones.anteriores] de un JSON, lo que decía antes en el proyecto
 * @param {(ruta: string) => boolean} [opciones.tuvo] de un JSON, si el proyecto tuvo alguna vez el archivo de un hook
 * @returns {{ que: 'reemplazar' | 'unir' | 'al-lado' | 'no-se-sabe', texto: string }} `no-se-sabe` es que un clon
 *          recortado no tiene la versión del proyecto
 */
export function resolver(actual, nuevo, versiones, { json = false, fecha, primera = false, anteriores = [], tuvo = () => true } = {}) {
    const mio = unix(actual);
    const deKoa = versiones.some((v) => unix(v.texto) === mio);
    if (mio === unix(nuevo) || (deKoa && anteriores.length === 0)) return { que: 'reemplazar', texto: nuevo };
    if (!primera) {
        // Tampoco partió de una que salió después: lo que esa cambió parecería escrito por la persona, y lo que agregó,
        // sacado (HUE-072). Y si un clon recortado empieza después, la suya puede ser una que no está.
        const yaEstaba = (v) => new Date(v.desde) <= new Date(fecha);
        if (versiones.some((v) => v.corte && !yaEstaba(v))) return { que: deKoa ? 'reemplazar' : 'no-se-sabe', texto: nuevo };
        if (versiones.some(yaEstaba)) versiones = versiones.filter(yaEstaba); // o ninguna: Koa se commiteó después de inyectarlo
    }
    // Un JSON propio no partió de ninguna versión de Koa: se suma lo de los dos, y no se saca nada.
    if (primera && json) versiones = [{ texto: '{}', desde: '' }];
    if (versiones.length === 0) return { que: 'al-lado', texto: nuevo }; // Koa nunca lo entregó: es del proyecto

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-unir-'));
    try {
        if (json) {
            let m;
            try { m = JSON.parse(mio); } catch { return { que: 'al-lado', texto: nuevo }; }
            const unido = unirDesdeLaSuya(m, JSON.parse(nuevo), versiones, { anteriores, tuvo }, dir);
            if (deKoa && igual(unido, JSON.parse(nuevo))) return { que: 'reemplazar', texto: nuevo }; // no había sacado nada
            return { que: 'unir', texto: `${JSON.stringify(unido, null, 2)}\n` };
        }
        // Si empatan, la que Koa entregaba en `fecha`. Sin fecha, la más vieja: en la duda se avisa de un choque, no se calla.
        const base = parecidas(versiones, mio, unix, dir).at(Number.isNaN(Date.parse(fecha)) ? -1 : 0).texto;
        const f = (n, t) => { fs.writeFileSync(path.join(dir, n), unix(t)); return n; };
        const r = spawnSync('git', ['merge-file', '-p', f('mio', mio), f('base', base), f('nuevo', nuevo)], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
        // La primera vez, un merge que no trajo nada de Koa no unió nada: que su versión quede a la vista.
        return r.status === 0 && !(primera && r.stdout === mio) ? { que: 'unir', texto: r.stdout } : { que: 'al-lado', texto: nuevo };
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}
