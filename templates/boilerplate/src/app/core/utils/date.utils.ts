/**
 * Fechas: viven en `app-time.utils.ts`.
 *
 * Acá había `toISODate()` (`toISOString().split('T')[0]`: el día en UTC, no el del
 * negocio — desde las 19:00–21:00 en América ya es mañana) y `formatDate()` (sin
 * `timeZone`: el día del navegador). Son justo los dos patrones que ARCH-32 bloquea.
 *
 *   toISODate(new Date())  →  todayIso()
 *   toISODate(instante)    →  toAppDate(instante)
 *   formatDate(x)          →  formatAppDate(x)
 */

/**
 * Capitalizes the first letter of a string.
 */
export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
