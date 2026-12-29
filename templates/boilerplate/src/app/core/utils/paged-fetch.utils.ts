/**
 * Paginación completa contra PostgREST.
 *
 * PostgREST corta toda respuesta en `max_rows` (1.000 de fábrica en Supabase)
 * **sin avisar**: no hay error ni encabezado que lo delate, el reporte simplemente
 * suma menos. Para listados que deben traer todo (reportes, exportaciones), se
 * piden páginas con `range(from, to)` hasta que una venga incompleta.
 *
 * Dos condiciones para que esto sea correcto:
 *  - La consulta que arma `fetchPage` necesita un orden estable, con `id` como
 *    desempate (`.order('created_at').order('id')`); si no, dos páginas pueden
 *    solaparse o saltarse filas.
 *  - `pageSize` no puede superar el `max_rows` del servidor: una página de 1.000
 *    pedida como de 5.000 parece "la última" y corta el resultado igual.
 *
 * Devuelve `{ data, error }` como supabase-js, para componer con `assertReadOk`:
 *
 * @example
 * const rows = assertReadOk(
 *   await fetchAllPages((from, to) =>
 *     this.client.from('payments').select('*').order('id').range(from, to),
 *   ),
 * );
 */

/** Resultado mínimo de una consulta de Supabase: lo que devuelve `await query.range(...)`. */
export interface PageResult<T> {
  data: T[] | null;
  error: unknown;
}

/** El `max_rows` de fábrica. Si lo bajas (`[api]` en `supabase/config.toml`), baja también este. */
export const POSTGREST_MAX_ROWS = 1000;

export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize: number = POSTGREST_MAX_ROWS,
): Promise<{ data: T[]; error: null } | { data: null; error: unknown }> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError(`fetchAllPages: pageSize must be a positive integer (got ${pageSize})`);
  }
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) return { data: null, error };
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return { data: rows, error: null };
  }
}
