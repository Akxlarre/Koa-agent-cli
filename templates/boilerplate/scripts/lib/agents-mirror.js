/**
 * agents-mirror.js — ARCH-35: .agents/ es un espejo de .claude/, no una segunda fuente.
 *
 * Antigravity lee sus reglas y skills de .agents/rules y .agents/skills. Salen de
 * .claude/rules y .claude/skills: si alguien cambia una regla en .claude/ y no actualiza el
 * espejo, el agente de Antigravity trabaja con la versión vieja sin que nada avise.
 *
 * Las skills se copian tal cual. Las reglas se traducen (toAntigravityRule): el frontmatter
 * de Claude Code no le sirve a Antigravity, que descarta la regla sin decir nada.
 *
 * Todo es puro salvo readTree. Lo usan tres: architect.js (reporta el desfase),
 * check-agents-mirror.mjs (lo repara con --fix) y el CLI de Koa al generar el proyecto.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathsDe } from './rules-budget.js';

/**
 * Las reglas que Antigravity carga enteras en cada conversación. Las demás le llegan como
 * una descripción, y el agente las abre cuando le hacen falta.
 *
 * Entran las que valen para cualquier cambio y no para una carpeta. `dates` es el caso
 * claro: sus `paths:` apuntan a utils/ y pipes/, pero una fecha se muestra en cualquier lado.
 *
 * Que sean pocas: comparten unos 20.000 tokens con AGENTS.md, GEMINI.md y las reglas globales
 * de cada persona, y cuando no entran Antigravity saca las más grandes sin avisar.
 */
export const ALWAYS_ON = ['architecture.md', 'ai-readability.md', 'dates.md'];

/**
 * La regla con el frontmatter que Antigravity entiende.
 *
 *   ya trae `trigger:`            no se toca: así una regla decide por sí misma
 *   ALWAYS_ON, o sin `paths:`     always_on (en Claude Code, sin `paths:` se carga siempre)
 *   con `paths:`                  model_decision + una descripción que dice cuándo abrirla
 *
 * No se usa `trigger: glob`: no se activa cuando el agente lee un archivo que coincide.
 * `paths:` y `enforcement:` no viajan: son de Claude Code y de este harness. Copiada tal cual,
 * con `paths:` y sin `trigger:`, Antigravity no carga la regla.
 *
 * @param {string} text
 * @param {string} relPath  ruta dentro de rules/, p. ej. "facades.md"
 */
export function toAntigravityRule(text, relPath) {
  const src = text.replace(/\r\n/g, '\n');
  const [, frontmatter = '', body = `\n${src}`] = /^---\n([\s\S]*?\n)---\n([\s\S]*)$/.exec(src) ?? [];
  if (/^trigger:/m.test(frontmatter)) return src;

  const rest = frontmatter.replace(/^(?:paths:\n(?:[ \t]+-.*\n)*|enforcement:.*\n)/gm, '');
  const globs = pathsDe(src);
  if (ALWAYS_ON.includes(relPath) || globs.length === 0) {
    return `---\ntrigger: always_on\n${rest}---\n${body}`;
  }

  const title = /^# (.+)$/m.exec(body)?.[1].trim() ?? path.basename(relPath, '.md');
  // Una cadena JSON es también una cadena YAML válida: deja escapadas las comillas del título.
  const description = /^description:/m.test(rest)
    ? ''
    : `description: ${JSON.stringify(`${title}. Léela antes de leer o editar: ${globs.join(', ')}`)}\n`;
  return `---\ntrigger: model_decision\n${description}${rest}---\n${body}`;
}

/** Pares fuente → espejo, relativos a la raíz del proyecto. */
export const MIRRORS = [
  { source: '.claude/rules', mirror: '.agents/rules', transform: toAntigravityRule },
  { source: '.claude/skills', mirror: '.agents/skills' },
];

/**
 * El contenido que le toca al espejo para un archivo de la fuente.
 *
 * @param {string} relPath
 * @param {Buffer} content
 * @param {(text: string, relPath: string) => string} [transform]
 * @returns {Buffer}
 */
export function expectedMirror(relPath, content, transform) {
  if (!transform || !isText(relPath)) return content;
  return Buffer.from(transform(content.toString('utf8'), relPath), 'utf8');
}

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
 * @param {(text: string, relPath: string) => string} [transform]  la traducción del par en MIRRORS
 * @returns {{ missing: string[], stale: string[], orphan: string[] }}
 *   missing: está en la fuente y falta en el espejo.
 *   stale:   el espejo no tiene lo que la fuente dice hoy.
 *   orphan:  está solo en el espejo (se borró o renombró en la fuente).
 */
export function diffMirror(sourceFiles, mirrorFiles, transform) {
  const missing = [];
  const stale = [];
  const orphan = [];

  for (const [rel, content] of sourceFiles) {
    if (!mirrorFiles.has(rel)) missing.push(rel);
    else if (!sameContent(rel, expectedMirror(rel, content, transform), mirrorFiles.get(rel))) stale.push(rel);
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
