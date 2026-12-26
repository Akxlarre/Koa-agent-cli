/**
 * lib/colores.js — Los colores de la paleta de Tailwind, para ARCH-08 en el guard.
 *
 * Es la misma definición que `scripts/lib/hardcoded-colors.js`, que usa el linter. Son dos archivos
 * porque un hook es CommonJS y vive en otro árbol. `colores.test.js` exige que digan lo mismo: cuando
 * la regla estaba copiada en cuatro lugares, una se quedó atrás y ninguna tenía los grises, que son el
 * ejemplo de lo prohibido en las guías (`text-gray-500`).
 *
 * Micro-suite: `node --test .claude/tests/colores.test.js`
 */

const UTILIDADES =
  'text|bg|border|divide|outline|ring|shadow|fill|stroke|decoration|accent|caret|placeholder|from|via|to'
  + '|scrollbar-thumb|scrollbar-track';

const LADOS = 'x|y|t|r|b|l|s|e|bs|be|offset';

const FAMILIAS =
  'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
  + '|slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe';

const PALETA_RE = new RegExp(
  `\\b(?:${UTILIDADES})(?:-(?:${LADOS}))?-(?:${FAMILIAS})-\\d{2,3}\\b`, 'g');

/** Los colores de la paleta que usa un texto, sin repetir. */
function coloresDePaleta(texto) {
  return [...new Set(String(texto || '').match(PALETA_RE) || [])];
}

module.exports = { coloresDePaleta, UTILIDADES, LADOS, FAMILIAS };
