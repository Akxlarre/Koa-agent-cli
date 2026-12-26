/**
 * a11y-guardrails.js — Accesibilidad que se puede comprobar leyendo el template.
 *
 * Por qué existe: en un proyecto real la deuda se estimaba de oído («2 archivos conocidos») y
 * al medirla eran 94 botones de solo ícono sin nombre accesible, en 41 archivos.
 *
 *   A11Y-03  findIconOnlyButtonsWithoutLabel — <button> con <app-icon>, sin texto visible,
 *            sin aria-label, sin [title] ni pButton label="..." → sin nombre accesible.
 *
 * A diferencia de ARCH-15/16/17 (ratchets con backlog pre-existente), A11Y-03 arranca en
 * CERO y es ERROR duro desde el día uno — no hay backlog legítimo que tolerar en a11y.
 *
 * Micro-suite: `node scripts/lib/a11y-guardrails.test.mjs`
 */

const BUTTON_RE = /<button\b[^>]*>[\s\S]*?<\/button>/g;

/**
 * Quita la sintaxis de control de flujo de Angular (`@if(...) { }@else{ }`, `@switch`,
 * `@for`) dejando su CONTENIDO intacto, para que el chequeo de "texto visible" de abajo
 * no confunda `@if (cond) {` con texto real.
 *
 * Bug real encontrado en vivo: la primera versión de este detector usaba `[^)]*` para la
 * condición del `@if`, que se rompe con condiciones que tienen SUS PROPIOS paréntesis
 * anidados — ej. `@if (isExporting() === row.id) {`. `[^)]*` para en el PRIMER `)` que
 * encuentra (el de `isExporting()`), nunca llega al que cierra la condición completa,
 * así que el regex no matchea nada y el `@if(...) {` entero queda como "texto visible" →
 * botones con solo un ícono, alternado por `@if/@else`, se colaban sin `aria-label`.
 *
 * Fix: `.*` GREEDY (no `[^)]*`) — al no excluir `)`, backtrackea hasta encontrar el ÚLTIMO
 * `)` seguido de `{` en la misma línea, que es el cierre real de la condición sin importar
 * cuántos paréntesis anidados tenga. `.` no cruza líneas, así que asume condición+llave en
 * una sola línea — cierto en este codebase porque Prettier lo formatea así.
 */
function stripControlFlowSyntax(block) {
  return block
    .replace(/@if\s*\(.*\)\s*\{/g, '')
    .replace(/@else\s+if\s*\(.*\)\s*\{/g, '')
    .replace(/@else\s*\{/g, '')
    .replace(/@switch\s*\(.*\)\s*\{/g, '')
    .replace(/@case\s*\(.*\)\s*:?\s*\{?/g, '')
    .replace(/@default\s*:?\s*\{?/g, '')
    .replace(/@for\s*\(.*\)\s*\{/g, '')
    .replace(/^\s*\}\s*$/gm, '');
}

export function findIconOnlyButtonsWithoutLabel(content) {
  const hits = [];
  let m;
  BUTTON_RE.lastIndex = 0;
  while ((m = BUTTON_RE.exec(content)) !== null) {
    const block = m[0];

    if (!/<app-icon\b/.test(block)) continue;
    if (/aria-label/.test(block)) continue;
    if (/\[title\]=/.test(block)) continue;
    if (/(?<!\[)title="[^"]+"/.test(block)) continue;
    // pButton label="..." — PrimeNG renderiza el texto como hijo del botón, no
    // aparece entre los tags del template estático, así que hay que excluirlo
    // explícitamente (fue un falso positivo real del heurístico inicial).
    if (/\blabel="[^"]+"/.test(block)) continue;
    // El contenido viene de otro lado (un <ng-template> o quien usa el componente): puede traer el
    // texto, y desde acá no se sabe.
    if (/\bngTemplateOutlet\b|<ng-content\b/.test(block)) continue;

    const stripped = stripControlFlowSyntax(block)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\{\{[\s\S]*?\}\}/g, 'X');
    if (stripped.split(' ').join('').trim().length > 0) continue;

    const icon =
      block.match(/<app-icon\s+name="([^"]+)"/)?.[1] ??
      (/<app-icon\s+\[name\]=/.test(block) ? '(dinámico)' : '?');
    hits.push(icon);
  }
  return hits;
}
