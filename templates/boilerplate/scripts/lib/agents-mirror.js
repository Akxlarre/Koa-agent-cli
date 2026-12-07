/**
 * agents-mirror.js — ARCH-35: .agents/ es un espejo de .claude/, no una segunda fuente.
 *
 * Antigravity lee sus reglas y skills de .agents/rules y .agents/skills. Son copias de
 * .claude/rules y .claude/skills: si alguien cambia una regla en .claude/ y no la copia, el
 * agente de Antigravity trabaja con la versión vieja sin que nada avise.
 *
 * La comparación (diffMirror, sameContent) es pura. readTree es la única que toca disco y
 * la comparten los dos que la usan: architect.js (que reporta) y check-agents-mirror.mjs
 * (que además copia con --fix).
 */
import fs from 'node:fs';
import path from 'node:path';

/** Pares fuente → espejo, relativos a la raíz del proyecto. */
export const MIRRORS = [
  { source: '.claude/rules', mirror: '.agents/rules' },
  { source: '.claude/skills', mirror: '.agents/skills' },
];

const TEXT_EXTENSIONS = ['.md', '.mdc', '.txt', '.html', '.json', '.xml', '.js', '.cjs', '.mjs', '.ts'];

function isText(relPath) {
  return TEXT_EXTENSIONS.some((ext) => relPath.toLowerCase().endsWith(ext));
}

/**
 * Dos contenidos son iguales si coinciden byte a byte, o si son texto y solo difieren en los
 * finales de línea (git en Windows puede dejar CRLF en un lado y LF en el otro).
 *
 * @param {string} relPath
 * @param {Buffer} a
 * @param {Buffer} b
 */
export function sameContent(relPath, a, b) {
  if (a.equals(b)) return true;
  if (!isText(relPath)) return false;
  const norm = (buf) => buf.toString('utf8').replace(/\r\n/g, '\n');
  return norm(a) === norm(b);
}

/**
 * Compara una fuente con su espejo.
 *
 * @param {Map<string, Buffer>} sourceFiles  ruta relativa (con "/") → contenido
 * @param {Map<string, Buffer>} mirrorFiles  ruta relativa (con "/") → contenido
 * @returns {{ missing: string[], stale: string[], orphan: string[] }}
 *   missing: está en la fuente y falta en el espejo.
 *   stale:   está en los dos con contenido distinto.
 *   orphan:  está solo en el espejo (se borró o renombró en la fuente).
 */
export function diffMirror(sourceFiles, mirrorFiles) {
  const missing = [];
  const stale = [];
  const orphan = [];

  for (const [rel, content] of sourceFiles) {
    if (!mirrorFiles.has(rel)) missing.push(rel);
    else if (!sameContent(rel, content, mirrorFiles.get(rel))) stale.push(rel);
  }
  for (const rel of mirrorFiles.keys()) {
    if (!sourceFiles.has(rel)) orphan.push(rel);
  }

  return { missing: missing.sort(), stale: stale.sort(), orphan: orphan.sort() };
}

/**
 * Lee un árbol como Map(ruta relativa con "/" → Buffer). Un directorio que no existe es un
 * árbol vacío: así un espejo borrado entero aparece como todo `missing`, no como un error.
 *
 * @param {string} dir
 * @returns {Map<string, Buffer>}
 */
export function readTree(dir) {
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  const walk = (current) => {
    for (const name of fs.readdirSync(current)) {
      const full = path.join(current, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else out.set(path.relative(dir, full).split(path.sep).join('/'), fs.readFileSync(full));
    }
  };
  walk(dir);
  return out;
}
