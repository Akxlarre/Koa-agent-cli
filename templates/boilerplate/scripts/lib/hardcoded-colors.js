/**
 * hardcoded-colors.js — ARCH-08 y ARCH-50: un color escrito a mano en vez de un token.
 *
 *   ARCH-08  color de la paleta de Tailwind: `text-gray-500`, `bg-red-200`               error
 *   ARCH-50  blanco o negro opaco (`bg-white`) y valor crudo (`bg-[#ff0000]`)        trinquete
 *
 * Son dos porque no pesan lo mismo. Un color de la paleta nunca es correcto: para cada uno hay un
 * token. Un blanco fijo a veces lo es —el papel de un PDF dentro de un <iframe>, la perilla de un
 * interruptor—, y como error duro la regla se llena de hallazgos legítimos. En el trinquete, un
 * proyecto declara esos casos una vez y los nuevos se notan.
 *
 * Por qué importa: un color fijo no cambia con el tema. Un `bg-white` con el texto del tema encima
 * queda en 1.05:1 en modo oscuro —claro sobre blanco—, y el linter pasaba.
 *
 * ARCH-08 estaba escrita cuatro veces (dos en architect.js, dos en pre-write-guard.js). Una ya se
 * había quedado atrás, y ninguna tenía los grises: `text-gray-500` es el ejemplo de lo prohibido en
 * architecture.md y en visual-tokens.md, y no lo frenaba nadie. Ahora vive acá y, para el guard, en
 * .claude/hooks/lib/colores.js; un test exige que digan lo mismo.
 *
 * Funciones puras. Micro-suite: `node --test scripts/lib/hardcoded-colors.test.mjs`
 */
import { stripComments } from './pattern-guards.js';

/** Las utilidades de Tailwind que reciben un color. `inset-ring-` y `drop-shadow-` terminan en una de estas. */
export const COLOR_UTILITIES =
  'text|bg|border|divide|outline|ring|shadow|fill|stroke|decoration|accent|caret|placeholder|from|via|to'
  + '|scrollbar-thumb|scrollbar-track';

/** Lo que puede ir entre la utilidad y el color: `border-t-red-500`, `ring-offset-white`. */
export const COLOR_SIDES = 'x|y|t|r|b|l|s|e|bs|be|offset';

/** Las familias de la paleta. Un test las compara con las del Tailwind instalado. */
export const PALETTE_FAMILIES =
  'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
  + '|slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe';

const UTILITY = `\\b(?:${COLOR_UTILITIES})(?:-(?:${COLOR_SIDES}))?`;

const PALETTE_RE = new RegExp(`${UTILITY}-(?:${PALETTE_FAMILIES})-\\d{2,3}\\b`, 'g');

/** Con alfa (`bg-black/50`) es un velo: oscurece lo que tiene detrás igual en los dos temas. */
const OPAQUE_RE = new RegExp(`${UTILITY}-(?:white|black)\\b(?![-/])`, 'g');

/** Un velo blanco casi opaco ya no es un velo: en modo oscuro es una superficie clara. */
const NEARLY_WHITE_RE = /\bbg-white\/(?:[7-9]\d|100)\b/g;

/** `bg-[#fff]`, `text-[color:rgb(0,0,0)]`. `w-[42px]` y `bg-[color-mix(in_srgb,var(--ds-brand)…)]` no son. */
const RAW_VALUE_RE = new RegExp(
  `${UTILITY}-\\[(?:color:)?(?:#[0-9a-fA-F]{3,8}\\b|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\([\\d.]|(?:white|black)\\b)[^\\]]*\\]`,
  'g',
);

/** Al imprimir, el papel es blanco: `print:bg-white` es lo correcto. */
const PRINT_RE = /(?<![\w-])(?:[\w-]+:)*print:[^\s"'`]+/g;

const CLASS_ATTR_RE = /\bclass\s*=\s*(["'])([\s\S]*?)\1/g;
const OPACITY_RE = /(?:^|\s)opacity-(?:[1-9]?\d)(?:\s|$)/;

/** `opacity-10 bg-white` es un velo con la opacidad escrita aparte. */
function dropVeils(source) {
  return source.replace(CLASS_ATTR_RE, (attr, _quote, classes) => (OPACITY_RE.test(classes) ? '' : attr));
}

/**
 * ARCH-08 — colores de la paleta, sin repetir.
 *
 * @param {string} source un .ts o un .html
 * @returns {string[]}
 */
export function findPaletteColors(source) {
  return [...new Set(source.match(PALETTE_RE) ?? [])];
}

/**
 * ARCH-50 — blancos y negros opacos, y valores crudos. Uno por cada aparición: el trinquete los cuenta.
 *
 * @param {string} source un .ts o un .html
 * @returns {string[]}
 */
export function findFixedColors(source) {
  const code = dropVeils(stripComments(source)).replace(PRINT_RE, '');
  return [OPAQUE_RE, NEARLY_WHITE_RE, RAW_VALUE_RE].flatMap((re) => code.match(re) ?? []);
}
