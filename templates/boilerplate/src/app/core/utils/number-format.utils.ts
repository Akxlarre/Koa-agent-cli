import { formatNumber } from '@angular/common';

/**
 * Un número para mostrar, escrito como en el idioma de la app: 24819 → «24.819», 4.7 → «4,7».
 * Con decimales muestra uno. `like` decide si los lleva: mientras un contador va de 0 a 4.7, todos
 * los pasos llevan uno y el ancho no salta.
 */
export function formatCount(value: number, locale: string, like = value): string {
  return formatNumber(value, locale, Number.isInteger(like) ? '1.0-0' : '1.1-1');
}
