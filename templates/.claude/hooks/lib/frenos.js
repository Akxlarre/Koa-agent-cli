/**
 * lib/frenos.js — Qué frenó cada hook, para decidir con datos cuál sobra (HUE-100)
 *
 * Un bloqueo vivía solo en la conversación. Sin registro, «esta regla molesta» y «esta regla nunca sirvió» eran
 * memoria de alguien. Cada línea de `.claude/logs/frenos.jsonl` es un hook que frenó, preguntó o devolvió un aviso;
 * las cuenta `npm run frenos`.
 *
 * Lo enciende `raiz.entrar()`, con lo que empieza todo hook: uno nuevo queda registrado sin hacer nada.
 *
 * No guarda lo que se iba a escribir ni el comando: ahí puede venir una clave. El archivo es de esta máquina, no va a git.
 */

const fs = require('fs');
const path = require('path');

const ARCHIVO = path.join('.claude', 'logs', 'frenos.jsonl');
const MAX_BYTES = 1024 * 1024;

let payload = {};

/** El payload del evento. Lo pasa `payload.js`; un hook que lee stdin por su cuenta la llama él. */
function entrada(raw) {
  if (raw && typeof raw === 'object') payload = raw;
}

/** Las reglas que nombra el mensaje. Sin ninguna, su primera línea, sin lo que cambia de una vez a otra. */
function reglasDe(mensaje) {
  const ids = [...new Set([...mensaje.matchAll(/\[([A-Z][A-Z0-9]*(?:-[A-Z]+)*-[A-Z]?\d+)\]/g)].map((m) => m[1]))];
  if (ids.length > 0) return ids;
  const linea = mensaje.split('\n').find((l) => /\p{L}/u.test(l)) ?? '';
  return [linea.replace(/^[^\p{L}]+/u, '').replace(/"[^"]*"/g, '"…"').replace(/[\s─:]+$/u, '').slice(0, 90) || 'sin mensaje'];
}

/** Qué decidió el hook, leído como lo lee Claude Code. `null` si dejó pasar. */
function decision(codigo, stdout, stderr) {
  const evento = payload.hook_event_name;
  // Después de la herramienta, o al terminar, ya no hay nada que frenar: vuelve al agente como aviso.
  const frena = evento && !['PreToolUse', 'UserPromptSubmit'].includes(evento) ? 'aviso' : 'freno';
  if (codigo === 2) return { tipo: frena, mensaje: stderr };
  if (codigo !== 0 || !stdout.trim().startsWith('{')) return null;
  const out = JSON.parse(stdout);
  const { permissionDecision: d, permissionDecisionReason: motivo = '' } = out.hookSpecificOutput ?? {};
  if (d === 'ask') return { tipo: 'pregunta', mensaje: motivo };
  if (d === 'deny' || out.decision === 'block') return { tipo: frena, mensaje: motivo || out.reason || '' };
  return null;
}

function anotar(raiz, hook, codigo, stdout, stderr) {
  const d = decision(codigo, stdout, stderr);
  if (!d) return;
  const ruta = payload.tool_input?.file_path ?? payload.tool_input?.path;
  const rel = typeof ruta === 'string' ? path.relative(process.cwd(), path.resolve(ruta)).replace(/\\/g, '/') : undefined;
  const destino = path.join(raiz, ARCHIVO);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  if (fs.existsSync(destino) && fs.statSync(destino).size > MAX_BYTES) { // queda la mitad más nueva
    const lineas = fs.readFileSync(destino, 'utf8').split('\n');
    fs.writeFileSync(destino, lineas.slice(Math.floor(lineas.length / 2)).join('\n'));
  }
  fs.appendFileSync(destino, `${JSON.stringify({
    fecha: new Date().toISOString(),
    tipo: d.tipo,
    hook,
    reglas: reglasDe(d.mensaje),
    herramienta: payload.tool_name,
    archivo: rel?.startsWith('..') ? path.basename(rel) : rel,
    sesion: payload.session_id,
    agente: payload.agent_type,
    modo: payload.permission_mode,
  })}\n`);
}

/**
 * Anota al salir lo que este hook decida. Nunca cambia la decisión: si no puede escribir, no dice nada.
 * En los tests no: provocan frenos a propósito, y el registro es del trabajo de verdad.
 */
function vigilar(raiz) {
  if (!raiz || process.env.NODE_TEST_CONTEXT || !process.argv[1]) return;
  const salida = { stdout: '', stderr: '' };
  for (const canal of ['stdout', 'stderr']) {
    const escribir = process[canal].write;
    process[canal].write = function (texto, ...resto) {
      salida[canal] += texto;
      return escribir.call(this, texto, ...resto);
    };
  }
  process.on('exit', (codigo) => {
    try { anotar(raiz, path.basename(process.argv[1], '.js'), codigo, salida.stdout, salida.stderr); } catch { /* fail-open */ }
  });
}

module.exports = { ARCHIVO, entrada, reglasDe, vigilar };
