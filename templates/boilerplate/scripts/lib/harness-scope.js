/**
 * harness-scope.js — ARCH-45 y ARCH-46: los dos catálogos del harness dicen la verdad.
 *
 *   ARCH-45  docs/PATTERNS.md cita un archivo que ya no existe
 *   ARCH-46  docs/HARNESS-SCOPE.md no clasifica una regla, antipatrón o skill (o clasifica uno
 *            que ya no está, o usa un alcance inventado)
 *
 * Un catálogo que manda a copiar un archivo borrado es peor que no tener catálogo, y una tabla
 * de alcance a la que le falta la pieza nueva es justo la que nadie consulta al exportarla.
 *
 * Funciones puras. El disco lo lee scripts/architect.js.
 */

const REPO_PATH_RE = /`((?:src|supabase|scripts|e2e|\.claude|docs|indices)\/[^`\s]+)`/g;

/** Rutas del repositorio citadas entre backticks. */
export function extractRepoPaths(text) {
  return [...new Set([...text.matchAll(REPO_PATH_RE)].map((match) => match[1]))];
}

/**
 * @param {string} text contenido del catálogo
 * @param {(relPath: string) => boolean} exists consulta al disco, inyectada por el caller
 */
export function findMissingReferences(text, exists) {
  return extractRepoPaths(text).filter((relPath) => !exists(relPath));
}

/**
 * - blueprint: viene de Koa y vale tal cual; Inject Only la actualiza.
 * - mixto: la regla es genérica, pero el proyecto le agregó ejemplos o secciones propias.
 * - proyecto: la escribió el proyecto y depende de su negocio.
 */
export const SCOPES = ['blueprint', 'mixto', 'proyecto'];

/**
 * Lee la tabla de alcance: filas `| \`id\` | alcance | nota |`.
 * @returns {Record<string, string>} id → alcance tal como está escrito
 */
export function parseScopeTable(text) {
  const table = {};
  for (const line of text.split('\n')) {
    const match = line.match(/^\|\s*`([^`]+)`\s*\|\s*([^|]*?)\s*\|/);
    if (match) table[match[1]] = match[2];
  }
  return table;
}

/**
 * Compara las piezas que existen contra la tabla.
 *  - missing: pieza que existe y la tabla no clasifica.
 *  - stale:   fila de una pieza que ya no existe.
 *  - invalid: fila con un alcance fuera de SCOPES.
 */
export function findScopeGaps(existingIds, table) {
  const existing = new Set(existingIds);
  return {
    missing: existingIds.filter((id) => !(id in table)).sort(),
    stale: Object.keys(table).filter((id) => !existing.has(id)).sort(),
    invalid: Object.entries(table)
      .filter(([id, scope]) => existing.has(id) && !SCOPES.includes(scope))
      .map(([id, scope]) => ({ id, scope })),
  };
}
