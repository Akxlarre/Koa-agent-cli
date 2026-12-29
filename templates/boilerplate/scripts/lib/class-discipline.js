/**
 * class-discipline.js — Detección de indisciplina de clases del Design System.
 *
 * Detectores puros (Data In → Data Out, sin fs) + helpers de baseline (ratchet):
 *
 *   ARCH-15  findAdhocPills          — pill/badge ad-hoc (rounded-full + micro-texto + px-)
 *                                      en vez de <app-badge> o utilidades badge-*.
 *   ARCH-16  findButtonSizeOverrides — utilities de tamaño (px-/py-/p-, text-{size}, rounded-*)
 *                                      montadas sobre una utilidad btn-* (mutila su contrato).
 *   ARCH-17  findArbitraryTextSizes  — tamaños de fuente arbitrarios text-[NNpx] fuera de la
 *                                      escala tipográfica (--text-*).
 *   ARCH-19  findAdhocTypography     — un rol tipográfico recompuesto (.micro-label, .item-title).
 *   ARCH-24  findAdhocInputClusters  — un campo recompuesto en vez de .field-input.
 *   ARCH-53  findAdhocCards          — fondo + borde + radio de una card, en vez de .card.
 *
 * ARCH-50 (blanco, negro o valor crudo) usa el mismo ratchet y su detector vive en
 * hardcoded-colors.js, con la paleta de ARCH-08.
 *
 * Ratchet: el backlog pre-existente vive en class-discipline.baseline.json.
 * El linter solo reporta REGRESIONES (archivo supera su cuota del baseline).
 * Mejoras → se re-baselinea con `npm run lint:arch -- --update-ds-baseline`.
 *
 * Micro-suite: `node scripts/lib/class-discipline.test.mjs`
 */

// ── Extracción de atributos class estáticos ──────────────────────────────────
// Cubre class="..." en templates .html y en templates inline de .ts.
// Los bindings dinámicos ([class]="expr") no se analizan (v1, igual que ARCH-14).
const CLASS_ATTR_RE = /\bclass\s*=\s*"([^"]*)"/g;

export function extractClassAttributes(content) {
  const out = [];
  let m;
  CLASS_ATTR_RE.lastIndex = 0;
  while ((m = CLASS_ATTR_RE.exec(content)) !== null) {
    if (m[1].trim().length > 0) out.push(m[1]);
  }
  return out;
}

// ── ARCH-15: pills/badges ad-hoc ─────────────────────────────────────────────
// Heurística: rounded-full + tamaño micro de texto + padding horizontal.
// Exige px- para NO marcar avatares/dots (círculos w-N h-N con iniciales).
const MICRO_TEXT_RE = /(?:^|\s)(?:[\w-]+:)?text-(?:xs|2xs|\[1[0-3](?:\.\d+)?px\])(?=\s|$|\/)/;
const ROUNDED_FULL_RE = /(?:^|\s)(?:[\w-]+:)?rounded-full(?=\s|$)/;
const PX_PAD_RE = /(?:^|\s)(?:[\w-]+:)?px-(?:\d|\[)/;
const FIXED_CIRCLE_RE = /(?:^|\s)w-(?:\d|\[)[^\s]*/;

/** Archivos que SON el componente badge canónico — exentos de ARCH-15. */
export const PILL_WHITELIST_SEGMENTS = [
  'components/badge/',
  'components/task-status-badge/',
];

export function isPillWhitelisted(relPath) {
  const p = relPath.replace(/\\/g, '/');
  return PILL_WHITELIST_SEGMENTS.some((seg) => p.includes(seg));
}

// Opening tag completo (nombre + atributos), no solo el class="..." — necesario para
// distinguir un <button> interactivo de una pill real.
const OPENING_TAG_RE = /<(\w[\w-]*)\b([^>]*)>/g;

export function findAdhocPills(content) {
  const hits = [];
  OPENING_TAG_RE.lastIndex = 0;
  let m;
  while ((m = OPENING_TAG_RE.exec(content)) !== null) {
    const [, tagName, attrsRaw] = m;
    const classMatch = attrsRaw.match(/\bclass\s*=\s*"([^"]*)"/);
    if (!classMatch) continue;
    const attr = classMatch[1];
    if (!ROUNDED_FULL_RE.test(attr)) continue;
    if (!MICRO_TEXT_RE.test(attr)) continue;
    if (!PX_PAD_RE.test(attr)) continue;
    // Círculo de tamaño fijo con padding raro: igual lo dejamos pasar solo si
    // tiene w- Y h- (avatar/dot), que no es un pill de contenido.
    if (FIXED_CIRCLE_RE.test(attr) && /(?:^|\s)h-(?:\d|\[)/.test(attr)) continue;
    // <button> con (click) es un control interactivo (filtro, toggle), no un badge de
    // estado: eran falsos positivos. Un badge de estado real es <span>.
    if (tagName === 'button' && /\(click\)\s*=/.test(attrsRaw)) continue;
    hits.push(attr.trim().slice(0, 90));
  }
  return hits;
}

// ── ARCH-16: utilities de tamaño sobre btn-* ─────────────────────────────────
const BTN_UTILITY_RE =
  /(?:^|\s)btn-(?:primary|secondary|ghost|outline|neutral|danger-ghost|danger-solid|warning-soft|success-soft)(?=\s|$)/;
// Solo lo que mutila el contrato interno del botón: padding, tamaño de fuente y radio.
// Layout (w-, h-, flex, gap-, shrink-0, justify-*) está permitido por architecture.md.
const BTN_OVERRIDE_RE =
  /(?:^|\s)((?:[\w-]+:)?(?:p[xy]?-(?:\d|\[)[^\s]*|text-(?:xs|sm|base|lg|xl|\dxl|\[\d[^\s\]]*\])|rounded(?:-[\w[\]]+)?))(?=\s|$)/g;

export function findButtonSizeOverrides(content) {
  const hits = [];
  for (const attr of extractClassAttributes(content)) {
    if (!BTN_UTILITY_RE.test(attr)) continue;
    const offenders = [];
    let m;
    BTN_OVERRIDE_RE.lastIndex = 0;
    while ((m = BTN_OVERRIDE_RE.exec(attr)) !== null) offenders.push(m[1]);
    if (offenders.length > 0) {
      hits.push({ attr: attr.trim().slice(0, 90), offenders });
    }
  }
  return hits;
}

// ── ARCH-24: cluster de input ad-hoc ─────────────────────────────────────────
//
// `.field-input` nació de un cluster de catorce utilities escrito a mano en el
// login. Reemplazarlo no impide volver a escribirlo: el segundo formulario del
// proyecto estuvo a punto de copiarlo tal cual.
//
// La heurística busca el cluster completo —borde + fondo + padding + radio—
// sobre un campo de formulario. Menos de eso son casos legítimos: un `w-full`
// suelto, o un `bg-transparent` para un input embebido en una barra.

const CAMPO_RE = /^(?:input|select|textarea)$/;
const BORDE_RE = /(?:^|\s)(?:[\w-]+:)?border(?:-\[|-[\w-]+)/;
const FONDO_RE = /(?:^|\s)(?:[\w-]+:)?bg-(?:\[|[\w-]+)/;
const PADDING_RE = /(?:^|\s)(?:[\w-]+:)?p[xy]?-(?:\d|\[)/;
const RADIO_RE = /(?:^|\s)(?:[\w-]+:)?rounded(?:-|$|\s)/;

/** Ya usa la clase canónica: no hay nada que reportar. */
const CANONICA_RE = /(?:^|\s)field-input(?:--[\w-]+)?(?=\s|$)/;

export function findAdhocInputClusters(content) {
  const hits = [];
  OPENING_TAG_RE.lastIndex = 0;
  let m;
  while ((m = OPENING_TAG_RE.exec(content)) !== null) {
    const [, tagName, attrsRaw] = m;
    if (!CAMPO_RE.test(tagName)) continue;
    const classMatch = attrsRaw.match(/\bclass\s*=\s*"([^"]*)"/);
    if (!classMatch) continue;
    const attr = classMatch[1];
    if (CANONICA_RE.test(attr)) continue;
    if (!BORDE_RE.test(attr)) continue;
    if (!FONDO_RE.test(attr)) continue;
    if (!PADDING_RE.test(attr)) continue;
    if (!RADIO_RE.test(attr)) continue;
    hits.push(attr.trim().slice(0, 90));
  }
  return hits;
}

// ── ARCH-53: card compuesta a mano ───────────────────────────────────────────
//
// `bg-surface` + borde + radio es lo que define `.card`. En una app real había 40 armadas a mano, en
// 32 combinaciones: cuatro radios, tres sombras, cuatro paddings. Se ve despareja, y ninguna cambia
// cuando cambia el token.
//
// El fondo tiene que ser `bg-surface`, que es el de una card: una caja `bg-elevated` dentro de una card
// es otra cosa. Comparten la receta y no son cards: un menú flotante, un campo compuesto
// (`focus-within:`) y lo punteado, que es un estado vacío o una zona para soltar archivos.

const CONTENEDOR_RE = /^(?:div|section|article|li|aside|header|footer|main|nav|form|fieldset|ul|ol|dl|details)$/;
const FONDO_DE_CARD_RE = /(?:^|\s)bg-surface(?=\s|$)/;
const BORDE_COMPLETO_RE = /(?:^|\s)border(?:-\d)?(?=\s|$)/;
const RADIO_DE_CARD_RE = /(?:^|\s)rounded(?:-(?:md|lg|xl|[2-4]xl|\[[^\]]*\]|\([^)]*\)))?(?=\s|$)/;
const YA_ES_SUPERFICIE_RE = /(?:^|\s)(?:card|bento-card|surface-[\w-]+)(?=\s|$)/;
const NO_ES_CARD_RE = /(?:^|\s)(?:absolute|fixed|border-dashed|border-dotted|focus-within:\S+)(?=\s|$)/;

/** El marco de un icono o de un avatar: ancho y alto fijos, hasta 64px. */
function esCajaChica(attr) {
  const medida = (re) => Number(attr.match(re)?.[1] ?? Infinity);
  const lado = medida(/(?:^|\s)size-(\d+)(?=\s|$)/);
  const ancho = medida(/(?:^|\s)w-(\d+)(?=\s|$)/);
  const alto = medida(/(?:^|\s)h-(\d+)(?=\s|$)/);
  return lado <= 16 || (ancho <= 16 && alto <= 16);
}

export function findAdhocCards(content) {
  const hits = [];
  OPENING_TAG_RE.lastIndex = 0;
  let m;
  while ((m = OPENING_TAG_RE.exec(content)) !== null) {
    const [, tagName, attrsRaw] = m;
    if (!CONTENEDOR_RE.test(tagName)) continue;
    const classMatch = attrsRaw.match(/\bclass\s*=\s*"([^"]*)"/);
    if (!classMatch) continue;
    const attr = classMatch[1];
    if (![FONDO_DE_CARD_RE, BORDE_COMPLETO_RE, RADIO_DE_CARD_RE].every((re) => re.test(attr))) continue;
    if (YA_ES_SUPERFICIE_RE.test(attr) || NO_ES_CARD_RE.test(attr) || esCajaChica(attr)) continue;
    hits.push(attr.trim().replace(/\s+/g, ' ').slice(0, 90));
  }
  return hits;
}

// ── ARCH-17: tamaños de fuente arbitrarios ───────────────────────────────────
const ARBITRARY_TEXT_RE = /(?:^|\s)(?:[\w-]+:)?(text-\[\d+(?:\.\d+)?px\])(?=\s|$|\/)/g;

export function findArbitraryTextSizes(content) {
  const hits = [];
  for (const attr of extractClassAttributes(content)) {
    let m;
    ARBITRARY_TEXT_RE.lastIndex = 0;
    while ((m = ARBITRARY_TEXT_RE.exec(attr)) !== null) hits.push(m[1]);
  }
  return hits;
}

// ── ARCH-19: clusters tipográficos ad-hoc ────────────────────────────────────
// Recomposición a mano de un rol tipográfico que YA tiene clase semántica.
// En un proyecto real aparecieron 221 micro-labels escritos a mano en 25 variantes
// distintas (14 archivos mezclaban varias entre sí) + 166 títulos de ítem en 2 pesos.
//
// La causa raíz no fue falta de clase, sino una restricción de alcance mal puesta:
// `.kpi-label` (que ES el overline) estaba documentada como "SOLO datos numéricos",
// así que quien necesitaba un micro-label fuera de un KPI lo recomponía.
//
// NOTA: el detector marca también la familia `text-2xs`. Pasarla a `.micro-label` cambia
// 10px→12px, que en una tabla densa se nota: si no se migra, queda en el baseline.

const UPPERCASE_RE = /(?:^|\s)(?:[\w-]+:)?uppercase(?=\s|$)/;
const MUTED_RE = /(?:^|\s)(?:[\w-]+:)?text-text-muted(?=\s|$|\/)/;
const OVERLINE_SIZE_RE = /(?:^|\s)(?:[\w-]+:)?text-(?:xs|2xs)(?=\s|$|\/)/;
const TITLE_SIZE_RE = /(?:^|\s)(?:[\w-]+:)?text-sm(?=\s|$|\/)/;
const PRIMARY_RE = /(?:^|\s)(?:[\w-]+:)?text-text-primary(?=\s|$|\/)/;
const STRONG_WEIGHT_RE = /(?:^|\s)(?:[\w-]+:)?font-(?:semibold|bold)(?=\s|$)/;

/** Archivos que DEFINEN el vocabulario — exentos. */
export const TYPOGRAPHY_WHITELIST_SEGMENTS = ['styles/tokens/'];

export function isTypographyWhitelisted(relPath) {
  const p = relPath.replace(/\\/g, '/');
  return TYPOGRAPHY_WHITELIST_SEGMENTS.some((seg) => p.includes(seg));
}

export function findAdhocTypography(content) {
  const hits = [];
  for (const attr of extractClassAttributes(content)) {
    // Ya migrado → no es violación
    if (/(?:^|\s)(?:micro-label|item-title)(?=\s|$)/.test(attr)) continue;

    if (UPPERCASE_RE.test(attr) && MUTED_RE.test(attr) && OVERLINE_SIZE_RE.test(attr)) {
      hits.push('micro-label');
      continue;
    }
    if (
      !UPPERCASE_RE.test(attr) &&
      TITLE_SIZE_RE.test(attr) &&
      PRIMARY_RE.test(attr) &&
      STRONG_WEIGHT_RE.test(attr)
    ) {
      hits.push('item-title');
    }
  }
  return hits;
}

// ── Ratchet / baseline ───────────────────────────────────────────────────────
// Shape: { generatedAt, rules: { 'ARCH-15': { total, files: { relPath: n } }, ... } }

export const DS_RULES = ['ARCH-15', 'ARCH-16', 'ARCH-17', 'ARCH-19', 'ARCH-24', 'ARCH-50', 'ARCH-53'];

export function buildBaseline(countsByRule) {
  const rules = {};
  for (const rule of DS_RULES) {
    const files = {};
    let total = 0;
    const map = countsByRule[rule] || new Map();
    for (const [file, info] of [...map.entries()].sort()) {
      files[file] = info.count;
      total += info.count;
    }
    rules[rule] = { total, files };
  }
  return { generatedAt: new Date().toISOString(), rules };
}

/**
 * Compara conteos actuales contra el baseline.
 * Regresión = un archivo supera su cuota (o aparece nuevo con violaciones).
 */
export function compareWithBaseline(countsByRule, baseline) {
  const regressions = [];
  let currentTotal = 0;
  let baselineTotal = 0;
  for (const rule of DS_RULES) {
    const base = baseline?.rules?.[rule] || { total: 0, files: {} };
    baselineTotal += base.total;
    const map = countsByRule[rule] || new Map();
    for (const [file, info] of map.entries()) {
      currentTotal += info.count;
      const allowed = base.files[file] || 0;
      if (info.count > allowed) {
        regressions.push({
          rule,
          file,
          was: allowed,
          now: info.count,
          sample: info.sample,
        });
      }
    }
  }
  return { regressions, currentTotal, baselineTotal, improved: currentTotal < baselineTotal };
}
