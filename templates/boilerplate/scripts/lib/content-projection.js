/**
 * content-projection.js — ARCH-52: dos <ng-content> iguales en el mismo template.
 *
 * Angular manda el contenido a uno solo, el último. Con uno en cada rama de un `@if / @else`, la primera
 * rama queda siempre vacía. No falla ni avisa: el componente se ve bien hasta que alguien usa la otra
 * variante, y ahí faltan los botones o el texto que le pasaron.
 *
 * Función pura. Micro-suite: `node --test scripts/lib/content-projection.test.mjs`
 */

const SLOT_RE = /<ng-content\b([^>]*)>/g;
const SELECT_RE = /\bselect\s*=\s*(["'])([\s\S]*?)\1/;

/**
 * Los destinos repetidos: el `select`, o '' si es el que recibe todo.
 *
 * @param {string} template
 * @returns {{ slot: string, times: number }[]}
 */
export function findRepeatedSlots(template) {
  const times = new Map();
  for (const [, attrs] of template.replace(/<!--[\s\S]*?-->/g, '').matchAll(SLOT_RE)) {
    const select = (attrs.match(SELECT_RE)?.[2] ?? '').replace(/\s+/g, ' ').trim();
    const slot = select === '*' ? '' : select;
    times.set(slot, (times.get(slot) ?? 0) + 1);
  }
  return [...times].filter(([, n]) => n > 1).map(([slot, n]) => ({ slot, times: n }));
}
