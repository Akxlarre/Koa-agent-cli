/**
 * transition-shorthand-tokens.js — ARCH-34: token shorthand de transition usado como lista
 * de propiedades.
 *
 * Los tokens `--transition-*` del DS son shorthands completos de `transition`
 * (`color 150ms ease, background-color 150ms ease`). La utilidad de Tailwind v4
 * `transition-(--x)` (y `transition-[var(--x)]`) no escribe `transition`: escribe
 * `transition-property: var(--x)` más la duración y el easing por defecto. Un shorthand con
 * duraciones no es una lista de propiedades válida, así que la declaración queda inválida al
 * computar y `transition-property` vuelve a su valor inicial, `all`: el elemento anima todo
 * (outline, box-shadow, tamaño) y no solo lo que el token nombra.
 *
 * Se parece mucho a lo buscado —el hover sigue animando—, por eso nadie lo ve en revisión.
 *
 * La forma correcta es la propiedad arbitraria `[transition:var(--x)]`, o
 * `transition: var(--x)` en SCSS.
 *
 *   node --test scripts/lib/transition-shorthand-tokens.test.mjs
 */

/** Saca comentarios de bloque y de línea (los de línea solo si arrancan la línea o tras espacio). */
export function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');
}

/**
 * Nombres de custom properties cuyo valor es un shorthand de transition: incluye una duración
 * (`150ms`, `0.2s`) o un token de duración (`var(--duration-*)`).
 * @param {string} css contenido de uno o más archivos de estilos
 * @returns {Set<string>} p. ej. `--transition-color`
 */
export function findShorthandTransitionTokens(css) {
  const tokens = new Set();
  const decl = /(--[\w-]+)\s*:\s*([^;{}]+);/g;
  for (const [, name, value] of stripComments(css).matchAll(decl)) {
    if (/var\(\s*--duration-[\w-]+/.test(value) || /(^|[\s,(])\d*\.?\d+m?s\b/.test(value)) {
      tokens.add(name);
    }
  }
  return tokens;
}

// transition-(--x) o transition-[var(--x)], con o sin variantes delante (hover:, md:, !).
const USAGE = /(^|[\s"'`:!])transition-(?:\((--[\w-]+)\)|\[var\((--[\w-]+)\)\])/g;

/**
 * Usos de la utilidad de Tailwind `transition-(...)` con un token shorthand.
 * @param {string} source contenido de un template o archivo de src/
 * @param {Set<string>} shorthandTokens salida de findShorthandTransitionTokens
 * @returns {{ line: number, token: string, sample: string }[]}
 */
export function findShorthandUtilityUsages(source, shorthandTokens) {
  const out = [];
  source.split('\n').forEach((text, i) => {
    for (const match of text.matchAll(USAGE)) {
      const token = match[2] ?? match[3];
      if (!shorthandTokens.has(token)) continue;
      out.push({ line: i + 1, token, sample: match[0].slice(match[1].length) });
    }
  });
  return out;
}
