/**
 * pattern-guards.js — ARCH-42, ARCH-43 y ARCH-47: tres patrones de src/app que vivían solo en la
 * prosa de .claude/rules.
 *
 *   ARCH-42  Facade que lee una señal de alcance y no declara queryKey()           (facades.md)
 *   ARCH-43  Facade con initialize() propio sin las dos piezas de SWR              (swr-pattern.md)
 *   ARCH-47  Página de features/ con .bento-grid sin modificador de pantalla completa
 *            (solo con el preset b2b-app)                                       (screen-contract.md)
 *
 * Funciones puras: reciben texto y devuelven datos. El disco lo lee scripts/architect.js.
 *
 * Las tres detectan por PRESENCIA de un identificador, no por uso correcto: es la mitad barata del
 * chequeo. Un queryKey() que no incluye la señal de alcance pasa.
 */

/** Quita comentarios de bloque y de línea: un identificador nombrado en un comentario no cuenta. */
export function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}

// ── ARCH-42 ─────────────────────────────────────────────────────────────────────────────────

/**
 * El Facade lee alguna señal de alcance y no declara queryKey().
 *
 * Una señal de alcance es la que cambia QUÉ datos se piden: la organización, el proyecto o el
 * espacio activo. Sin queryKey(), BaseFacade no sabe que cambió la pregunta: deja en pantalla lo
 * del alcance anterior mientras carga, y para siempre si la carga falla. Un Facade que no extiende
 * BaseFacade cumple con createRequestGuard(), que al menos ordena las respuestas. Cuáles son
 * señales de alcance depende del dominio, así que la lista la declara el proyecto
 * (`facades.scopeSignals` en qa-guardrails.allowlist.json); sin lista, la regla no busca nada.
 *
 * @param {string} source
 * @param {string[]} scopeSignals nombres de signal, sin paréntesis
 * @returns {string[]} señales leídas sin declarar de qué consulta son ([] si cumple)
 */
export function scopeSignalsWithoutGuard(source, scopeSignals = []) {
  const code = stripComments(source);
  if (/\bqueryKey\(\)|\bcreateRequestGuard\(/.test(code)) return [];
  return scopeSignals.filter((name) => new RegExp(`\\b${name}\\(\\)`).test(code));
}

// ── ARCH-43 ─────────────────────────────────────────────────────────────────────────────────

const INITIALIZE_RE = /^[ \t]*(?:public[ \t]+|override[ \t]+)*(?:async[ \t]+)?initialize\(/m;
export const SWR_PIECES = ['_initialized', 'refreshSilently'];

/**
 * Piezas de SWR que le faltan a un Facade que define su propio initialize(). [] si no lo define
 * (hereda el de BaseFacade, que ya las trae), si lo extiende llamando a super.initialize() —el
 * patrón de Realtime de swr-pattern.md— o si tiene las dos.
 */
export function swrGaps(source) {
  const code = stripComments(source);
  if (!INITIALIZE_RE.test(code) || /\bsuper\.initialize\(/.test(code)) return [];
  return SWR_PIECES.filter((piece) => !new RegExp(`\\b${piece}\\b`).test(code));
}

// ── ARCH-47 ─────────────────────────────────────────────────────────────────────────────────

const GRID_CLASS_RE = /class="[^"]*\bbento-grid(?![-\w])[^"]*"/g;

/**
 * El archivo declara una grilla bento y ninguna lleva un modificador de pantalla completa
 * (`--fill-screen`, `--fill-screen-2`, `--fill-screen-kpi`).
 */
export function hasGridWithoutFillScreen(source) {
  const grids = stripComments(source).match(GRID_CLASS_RE) ?? [];
  return grids.length > 0 && !grids.some((cls) => /\bbento-grid--fill-screen/.test(cls));
}
