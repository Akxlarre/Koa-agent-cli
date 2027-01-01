/**
 * De una corrida a números. Funciones puras: reciben texto, no tocan el disco.
 */

/**
 * Lo que dice la transcripción (`--output-format stream-json`): costo, contexto, herramientas y frenos.
 * `rotos` son los hooks que fallaron en vez de decidir. Tiene que dar 0: uno roto no frena nada, y la
 * corrida mediría un harness apagado (así apareció HUE-042).
 */
export function leerTranscripcion(jsonl) {
    const herramientas = {};
    const frenos = [];
    let rotos = 0;
    const contexto = [];
    let final = null;

    for (const linea of jsonl.split('\n')) {
        let e;
        try { e = JSON.parse(linea); } catch { continue; }

        if (e.type === 'result') final = e;
        if (e.type === 'system' && e.subtype === 'hook_response') {
            if (e.exit_code === 2) frenos.push({ evento: e.hook_event, codigos: codigosDeFreno(`${e.stderr || ''}${e.stdout || ''}`) });
            else if (e.exit_code) rotos++;
        }
        if (e.type !== 'assistant' || e.parent_tool_use_id) continue;
        const u = e.message.usage;
        if (u) contexto.push((u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0));
        for (const b of e.message.content) {
            if (b.type === 'tool_use') herramientas[b.name] = (herramientas[b.name] || 0) + 1;
        }
    }

    return {
        termino: final?.subtype ?? 'sin resultado',
        costo: final?.total_cost_usd ?? 0,
        turnos: final?.num_turns ?? 0,
        segundos: Math.round((final?.duration_ms ?? 0) / 1000),
        // Tokens del primer pedido (lo que Koa pone siempre) y del más grande de la conversación.
        arranque: contexto[0] ?? 0,
        pico: Math.max(0, ...contexto),
        herramientas,
        frenos,
        rotos,
        respuesta: final?.result ?? '',
    };
}

/** Qué regla frenó. Los códigos van entre corchetes; el Discovery Gate no tiene. */
export function codigosDeFreno(texto) {
    const codigos = [...texto.matchAll(/\[([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)\]/g)].map((m) => m[1]);
    if (/DISCOVERY GATE/.test(texto)) codigos.push('DISCOVERY-GATE');
    return codigos.length > 0 ? [...new Set(codigos)] : [texto.trim().split('\n')[0].slice(0, 80)];
}

/** Las líneas de código de producto que agregó el agente, sin sus tests. */
export function lineasAgregadas(diff) {
    const lineas = [];
    let mirar = false;
    for (const l of diff.split('\n')) {
        if (l.startsWith('+++ ')) { mirar = /^\+\+\+ b\/(?:src|supabase)\//.test(l) && !/\.spec\.ts$/.test(l); continue; }
        if (mirar && l.startsWith('+')) lineas.push(l.slice(1));
    }
    return lineas;
}

/** Por cada pieza que ya existía: `usa`, `rehace` o `nada`. */
export function reuso(lineas, existe) {
    const texto = lineas.join('\n');
    return Object.fromEntries(Object.entries(existe).map(([pieza, { usa, rehace }]) =>
        [pieza, usa.test(texto) ? 'usa' : rehace.test(texto) ? 'rehace' : 'nada']));
}

/** Cuáles de las cosas que pide Koa están en lo que se agregó. */
export function cumple(lineas, pide = {}) {
    const texto = lineas.join('\n');
    return Object.fromEntries(Object.entries(pide).map(([que, { esta }]) => [que, esta.test(texto)]));
}

/** Lo mismo con lo que nadie pidió. */
export const cubre = (lineas, callado = {}) =>
    Object.fromEntries(Object.entries(callado).map(([que, esta]) => [que, esta.test(lineas.join('\n'))]));

/** `N errores, M advertencias` de la salida de `architect.js`, con las reglas que dispararon. */
export function leerLinter(salida) {
    const limpio = salida.replace(/\x1b\[[0-9;]*m/g, '');
    const m = limpio.match(/(\d+) error(?:es|\(es\)), (\d+) advertencia/);
    return {
        errores: m ? Number(m[1]) : null,
        advertencias: m ? Number(m[2]) : null,
        codigos: [...new Set([...limpio.matchAll(/^\S+\s+\[([A-Z0-9-]+)\]/gm)].map((x) => x[1]))],
    };
}

const media = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const suma = (xs) => xs.reduce((a, b) => a + b, 0);

/** Una fila por brazo. Sin decimales de más: con pocas corridas no significan nada. */
export function resumir(corridas) {
    return [...new Set(corridas.map((c) => c.brazo))].map((brazo) => {
        const cs = corridas.filter((c) => c.brazo === brazo);
        const piezas = cs.flatMap((c) => Object.values(c.reuso));
        return {
            brazo,
            corridas: cs.length,
            'ocultas en verde': `${cs.filter((c) => c.ocultas.fallan === 0 && c.ocultas.pasan > 0).length}/${cs.length}`,
            'tests rotos': suma(cs.map((c) => c.suite.fallan)),
            tipos: suma(cs.map((c) => c.tipos)),
            linter: suma(cs.map((c) => c.linter.errores ?? 0)),
            avisos: suma(cs.map((c) => c.linter.advertencias ?? 0)),
            reutiliza: `${piezas.filter((p) => p === 'usa').length}/${piezas.length}`,
            frenos: suma(cs.map((c) => c.frenos.length)),
            'hooks rotos': suma(cs.map((c) => c.rotos)),
            líneas: Math.round(media(cs.map((c) => c.lineas))),
            turnos: Math.round(media(cs.map((c) => c.turnos))),
            segundos: Math.round(media(cs.map((c) => c.segundos))),
            'arranque k': Math.round(media(cs.map((c) => c.arranque)) / 1000),
            'pico k': Math.round(media(cs.map((c) => c.pico)) / 1000),
            'US$': media(cs.map((c) => c.costo)).toFixed(2),
        };
    });
}

/** Por cada cosa que pide Koa, en cuántas corridas de cada brazo está. */
export function resumirPide(corridas) {
    const tabla = {};
    for (const que of new Set(corridas.flatMap((c) => Object.keys(c.pide)))) {
        tabla[que] = {};
        for (const brazo of new Set(corridas.map((c) => c.brazo))) {
            const cs = corridas.filter((c) => c.brazo === brazo && que in c.pide);
            tabla[que][brazo] = `${cs.filter((c) => c.pide[que]).length}/${cs.length}`;
        }
    }
    return tabla;
}
