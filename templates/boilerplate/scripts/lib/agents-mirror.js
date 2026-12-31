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
 * Otras herramientas también leen .agents/, así que el proyecto puede tener ahí lo suyo: lo que
 * declara con «!» en `managedPaths` (blueprint.json) no se compara ni se regenera (HUE-075).
 *
 * Lo usan tres: architect.js (reporta el desfase), check-agents-mirror.mjs (lo repara con --fix)
 * y el CLI de Koa al instalar el adaptador.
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

/** Lo que solo pone Koa en .agents/. Si no está, la carpeta es de otra herramienta y no hay espejo que cuidar. */
export const BRIDGE = '.agents/scripts/antigravity-bridge.cjs';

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
 * Sigue los enlaces, salvo el que está roto y el que apunta a una carpeta que lo contiene.
 *
 * @param {string} dir
 * @returns {Map<string, Buffer>}
 */
export function readTree(dir) {
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  const walk = (current, parents) => {
    const real = fs.realpathSync(current);
    if (parents.includes(real)) return;
    for (const name of fs.readdirSync(current)) {
      const full = path.join(current, name);
      const stat = fs.statSync(full, { throwIfNoEntry: false });
      if (stat?.isDirectory()) walk(full, [...parents, real]);
      else if (stat) out.set(path.relative(dir, full).split(path.sep).join('/'), fs.readFileSync(full));
    }
  };
  walk(dir, []);
  return out;
}

/** ¿Las dos rutas llevan al mismo archivo o carpeta? Escribir en una sería cambiar la otra. */
export const samePath = (a, b) => fs.existsSync(a) && fs.existsSync(b) && fs.realpathSync(a) === fs.realpathSync(b);

/**
 * Las rutas que el proyecto declara suyas con «!»: un archivo, o una carpeta con todo lo que tenga.
 *
 * @param {unknown} managedPaths
 * @returns {{ entry: string, path: string, covers: (relPath: string) => boolean }[]}
 */
export function projectPaths(managedPaths) {
  return [managedPaths].flat().filter((entry) => typeof entry === 'string' && entry.startsWith('!')).map((entry) => {
    const own = entry.slice(1).replace(/\/(?:\*\*)?$/, '');
    return { entry, path: own, covers: (rel) => rel === own || rel.startsWith(`${own}/`) };
  });
}

/** Cómo se declara un archivo del espejo: una regla es un archivo, y una skill es su carpeta entera. */
export function projectEntry(mirror, relPath) {
  const [name, ...inside] = relPath.split('/');
  return `!${mirror}/${name}${inside.length ? '/**' : ''}`;
}

/**
 * diffMirror sobre el disco, sin lo que el proyecto declara suyo.
 *
 * @param {string} root
 * @param {{ source: string, mirror: string, transform?: (text: string, relPath: string) => string }} pair  uno de MIRRORS
 * @param {unknown} managedPaths
 * @returns {{ sourceFiles: Map<string, Buffer>, missing: string[], stale: string[], orphan: string[], linked: string[], unused: string[] }}
 *   linked: habría que traducirlo, pero es un enlace a su fuente: hacerlo cambiaría la regla para Claude Code.
 *   unused: lo declarado con «!» que ya no es distinto de la fuente.
 */
export function compareMirror(root, { source, mirror, transform }, managedPaths) {
  const sourceFiles = readTree(path.join(root, source));
  const diff = diffMirror(sourceFiles, readTree(path.join(root, mirror)), transform);
  const declared = projectPaths(managedPaths);
  const protects = (p) => [...diff.stale, ...diff.orphan].some((rel) => p.covers(`${mirror}/${rel}`));
  const owned = declared.filter(protects);
  const rest = (list) => list.filter((rel) => !owned.some((p) => p.covers(`${mirror}/${rel}`)));
  const isLink = (rel) => samePath(path.join(root, source, rel), path.join(root, mirror, rel));
  const stale = rest(diff.stale);
  return {
    sourceFiles,
    missing: rest(diff.missing),
    stale: stale.filter((rel) => !isLink(rel)),
    orphan: rest(diff.orphan),
    linked: stale.filter(isLink),
    unused: declared.filter((p) => `${p.path}/`.startsWith(`${mirror}/`) && !protects(p)).map((p) => p.entry),
  };
}

/**
 * Los problemas del espejo de un proyecto, cada uno con su archivo. El que trae `content` se arregla
 * escribiéndolo; los demás los decide una persona.
 *
 * @param {string} root
 * @returns {{ file: string, message: string, content?: Buffer }[]}
 */
export function checkMirrors(root) {
  if (!fs.existsSync(path.join(root, BRIDGE))) return [];
  const blueprint = path.join(root, 'blueprint.json');
  let managedPaths;
  try {
    if (fs.existsSync(blueprint)) managedPaths = JSON.parse(fs.readFileSync(blueprint, 'utf8'))?.managedPaths;
  } catch (e) {
    // Sin saber qué es del proyecto, regenerar lo pisaría.
    return [{ file: 'blueprint.json', message: `No es un JSON válido, y ahí dice qué es tuyo en .agents/: no se comparó nada (${e.message}).` }];
  }

  return MIRRORS.flatMap((pair) => {
    const { source, mirror, transform } = pair;
    const { sourceFiles, missing, stale, orphan, linked, unused } = compareMirror(root, pair, managedPaths);
    const links = linked.length && samePath(path.join(root, source), path.join(root, mirror)) ? [''] : linked;
    const copy = (rel, message) => ({
      file: `${mirror}/${rel}`, message, content: expectedMirror(rel, sourceFiles.get(rel), transform),
    });
    return [
      ...missing.map((rel) => copy(rel, `Falta la copia de ${source}/${rel}.`)),
      ...stale.map((rel) => copy(rel, `Desfasado respecto de ${source}/${rel}.`)),
      ...orphan.map((rel) => ({
        file: `${mirror}/${rel}`,
        message: `No existe en ${source}/. Bórralo, agrégalo ahí o, si es solo para Antigravity, suma "${projectEntry(mirror, rel)}" a managedPaths en blueprint.json.`,
      })),
      ...links.map((rel) => ({
        file: path.posix.join(mirror, rel),
        message: `Es lo mismo que ${path.posix.join(source, rel)}, por un enlace: traducirlo para Antigravity lo cambiaría también para Claude Code. Quita el enlace, no el contenido, y corre "npm run agents:sync".`,
      })),
      ...unused.map((entry) => ({
        file: 'blueprint.json',
        message: `"${entry}" sobra: ahí ya no hay nada distinto de ${source}/. Quita esa línea, o los cambios de ${source}/ no van a llegar.`,
      })),
    ];
  });
}
