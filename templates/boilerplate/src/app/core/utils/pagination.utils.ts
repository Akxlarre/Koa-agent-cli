/**
 * Cuentas de una lista por páginas. Functional Core: sin Angular ni DOM. Las páginas empiezan en 1.
 */

/** Cuántas páginas son. Una lista vacía tiene una. */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** La página pedida, o la última si ya no existe: al filtrar, la lista se acorta. */
export function clampPage(page: number, total: number, pageSize: number): number {
  return Math.min(Math.max(1, page), pageCount(total, pageSize));
}

/** Las filas de una página. */
export function pageRows<T>(rows: readonly T[], page: number, pageSize: number): T[] {
  const start = (clampPage(page, rows.length, pageSize) - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}

/**
 * Los números a mostrar: la primera, la última y las de alrededor. `null` es un salto («…»). Siempre
 * son siete lugares, así los botones no se corren al pasar de página.
 */
export function pageSteps(page: number, count: number): (number | null)[] {
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (count <= 7) return range(1, count);
  if (page <= 4) return [...range(1, 5), null, count];
  if (page >= count - 3) return [1, null, ...range(count - 4, count)];
  return [1, null, page - 1, page, page + 1, null, count];
}
