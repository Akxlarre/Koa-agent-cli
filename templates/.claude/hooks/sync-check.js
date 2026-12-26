#!/usr/bin/env node
/**
 * sync-check.js — Stop Hook (command)
 *
 * Corre al terminar de responder. Si la sesión escribió algo después de la última
 * sincronización, corre el auto-indexer (scripts/indices-sync.js) y el cierre
 * sigue. Es un paso mecánico: no se le pide al agente.
 *
 * HUE-035 — Antes salía en 2 para que el agente corriera el script, mientras hubiera
 * fuentes más nuevos que los índices. Pero el script no reescribe un índice que no
 * cambió: tras un refactor esas fechas no se movían, y el aviso volvía en cada
 * cierre sin nada que lo apagara. Por eso la referencia es la caché del script,
 * que se guarda en cada corrida.
 *
 * No borra session-writes.json: lo usan spec-diff-check y spec-reflection, y la
 * limpieza es de session-start (ACO-001).
 *
 * Exit codes:
 *   0 — nada que sincronizar, o sincronizado (si algo cambió, se le dice al humano)
 *   2 — el auto-indexer no pudo correr; una vez por causa, y nunca encadenado
 */

require('./lib/raiz.js').entrar();

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const payload = require('./lib/payload.js');
const budget = require('./lib/budget.js');

const TOPE_MS = 30_000;

payload.read().then((PAYLOAD) => {
  try { sincronizar(PAYLOAD); } catch { process.exit(0); }
});

function sincronizar(PAYLOAD) {
  const cwd = PAYLOAD.cwd;
  if (!hayPendientes(cwd)) process.exit(0);

  const antes = fechasDeIndices(cwd);
  const corrida = correrAutoIndexer(cwd);

  if (corrida.error) {
    // `avisar` va segundo: si este cierre ya viene de otro hook de Stop, el agente
    // no va a leer esto y el aviso no se puede dar por hecho.
    if (PAYLOAD.raw.stop_hook_active || !budget.avisar(PAYLOAD, 'sync-check', corrida.error)) {
      process.exit(0);
    }
    process.stderr.write(
      `\u{1F4CB} SYNC CHECK: no se pudieron sincronizar los índices.\n\n${corrida.error}\n\n`
      + 'Hasta que corra, indices/ no refleja lo que escribiste en esta sesión. Si puedes\n'
      + 'resolver la causa, hazlo y corre `npm run indices:sync`; si no, avísale al humano.\n'
    );
    process.exit(2);
  }

  const ahora = fechasDeIndices(cwd);
  const cambiaron = Object.keys(ahora).filter((f) => ahora[f] !== antes[f]);
  const lineas = [
    cambiaron.length > 0 && `Índices sincronizados: ${cambiaron.join(', ')}`,
    corrida.avisos && budget.avisar(PAYLOAD, 'sync-check', corrida.avisos),
  ].filter(Boolean);
  if (lineas.length > 0) process.stdout.write(JSON.stringify({ systemMessage: lineas.join('\n') }));
  process.exit(0);
}

/** ¿La sesión escribió algo después de la última corrida del auto-indexer? */
function hayPendientes(cwd) {
  const temp = path.join(cwd, '.claude', 'temp');
  let escritos;
  try { escritos = JSON.parse(fs.readFileSync(path.join(temp, 'session-writes.json'), 'utf-8')); } catch { return false; }
  if (!Array.isArray(escritos)) return false;

  const ultima = fecha(path.join(temp, 'indices-cache.json'));
  return escritos.some((f) => ultimoCambio(path.resolve(cwd, f)) > ultima);
}

/**
 * Cuándo cambió un archivo. Si ya no está, la fecha es la de su carpeta: borrar
 * también la mueve, y el índice sigue nombrando lo borrado.
 */
function ultimoCambio(ruta) {
  while (!fs.existsSync(ruta)) ruta = path.dirname(ruta);
  return fecha(ruta);
}

function fecha(ruta) {
  try { return fs.statSync(ruta).mtimeMs; } catch { return 0; }
}

function fechasDeIndices(cwd) {
  const dir = path.join(cwd, 'indices');
  try {
    return Object.fromEntries(fs.readdirSync(dir).map((f) => [f, fecha(path.join(dir, f))]));
  } catch {
    return {};
  }
}

/** @returns {{ error?: string, avisos?: string }} */
function correrAutoIndexer(cwd) {
  const rel = 'scripts/indices-sync.js';
  if (!fs.existsSync(path.join(cwd, rel))) return { error: `No existe ${rel}.` };

  const r = spawnSync(process.execPath, [rel], { cwd, encoding: 'utf8', timeout: TOPE_MS });
  const dicho = (r.stderr || '').replace(/\x1b\[[0-9;]*m/g, '').trim();
  if (r.status !== 0) return { error: dicho || r.error?.message || `${rel} salió con código ${r.status}.` };

  // Por stderr el script solo avisa de índices que no pudo escribir. Lo demás que
  // aparezca ahí (un warning de Node) no es para el humano.
  return { avisos: dicho.split('\n').filter((l) => l.includes('⚠')).map((l) => l.trim()).join('\n') };
}
