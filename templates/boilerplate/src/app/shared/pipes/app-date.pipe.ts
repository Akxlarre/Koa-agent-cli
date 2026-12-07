import { Pipe, PipeTransform } from '@angular/core';
import { formatAppPattern } from '@core/utils/app-time.utils';

/**
 * AppDatePipe — Fecha u hora con la zona del negocio fija (`APP_TIME_ZONE`).
 *
 * Reemplaza al pipe `date` de Angular, que formatea con la zona horaria del navegador:
 * el mismo registro muestra otro día según desde dónde se mire. Acepta los patrones
 * que se usan con él (yyyy, MM, MMM, MMMM, dd, d, EEE, EEEE, HH, mm, ss y texto entre
 * comillas simples). Una fecha pura ('YYYY-MM-DD') no se desplaza.
 *
 * @example
 * {{ order.paidAt | appDate: 'dd/MM/yyyy HH:mm' }}
 * {{ order.paidAt | appDate: 'yyyy-MM-dd' }}   // en vez de `| slice: 0 : 10`
 *
 * Devuelve null si no hay fecha, igual que el pipe `date`: permite `?? '—'`.
 */
@Pipe({
  name: 'appDate',
  standalone: true,
})
export class AppDatePipe implements PipeTransform {
  transform(
    value: Date | string | number | null | undefined,
    pattern = 'dd/MM/yyyy',
  ): string | null {
    if (value === null || value === undefined || value === '') return null;
    return formatAppPattern(typeof value === 'number' ? new Date(value) : value, pattern);
  }
}
