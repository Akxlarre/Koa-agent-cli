/**
 * lib/raiz.js — Dónde está el proyecto, aunque el agente se haya movido
 *
 * Claude Code corre cada hook en la carpeta actual, y un `cd src/app` en Bash la cambia para el
 * resto de la sesión. Con rutas relativas, desde ahí ningún hook encontraba su archivo: salían en 1,
 * que no bloquea, y el harness entero quedaba apagado sin avisar (HUE-042).
 *
 * El `cwd` del payload tampoco sirve de raíz: dice dónde está parado el agente. La raíz es la
 * carpeta más cercana, subiendo desde ahí, que tiene este harness. No es `CLAUDE_PROJECT_DIR` a
 * secas porque al entrar en un worktree esa variable sigue apuntando al checkout original, y los
 * índices y el estado que valen son los del worktree.
 *
 * Todo hook empieza con `require('./lib/raiz.js').entrar();`. Lo exige `raiz.test.js`.
 */

const fs = require('fs');
const path = require('path');

const ESTE_ARCHIVO = path.join('.claude', 'hooks', 'lib', 'raiz.js');

/** La carpeta con harness más cercana hacia arriba, o `null` si `desde` está fuera de un proyecto. */
function buscarRaiz(desde) {
  for (let dir = path.resolve(desde); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, ESTE_ARCHIVO))) return dir;
    if (dir === path.dirname(dir)) return null;
  }
}

/** Como `buscarRaiz`, y si el agente salió del proyecto (`cd /tmp`), el proyecto de la sesión. */
function raizDelProyecto(desde = process.cwd()) {
  return buscarRaiz(desde) ?? process.env.CLAUDE_PROJECT_DIR ?? path.resolve(desde);
}

/** Para el hook en la raíz: desde acá, toda ruta relativa y todo `process.cwd()` es del proyecto. */
function entrar() {
  try { process.chdir(raizDelProyecto()); } catch { /* fail-open: queda donde estaba */ }
}

module.exports = { buscarRaiz, raizDelProyecto, entrar };
