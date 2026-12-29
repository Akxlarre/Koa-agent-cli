import { Injectable } from '@angular/core';
import { BaseFacade } from '@core/facades/base.facade';
import type { DashboardSummary } from '@core/models/ui/dashboard.model';

/**
 * DashboardFacade — las cifras y la actividad de la pantalla de inicio.
 *
 * Trae datos de ejemplo. Para usar los tuyos, haz que `fetchData()` llame a un Repository y quita la
 * etiqueta «Datos de ejemplo» de `dashboard.component.ts`. La pantalla no cambia: ya muestra la
 * carga, el error y la lista vacía.
 */
@Injectable({ providedIn: 'root' })
export class DashboardFacade extends BaseFacade<DashboardSummary> {
  protected override async fetchData(): Promise<DashboardSummary> {
    return sampleSummary(Date.now());
  }
}

function sampleSummary(now: number): DashboardSummary {
  const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const vsLastMonth = { trendSuffix: '%', trendLabel: 'vs. mes anterior' };

  return {
    kpis: [
      { id: 'users', label: 'Usuarios totales', value: 24819, trend: 12.4, ...vsLastMonth, sparkline: [0.2, 0.3, 0.28, 0.45, 0.6, 0.72, 0.95] },
      { id: 'revenue', label: 'Ingresos del mes', value: 84320, prefix: '$', trend: 8.1, ...vsLastMonth, sparkline: [0.35, 0.3, 0.5, 0.48, 0.6, 0.7, 0.85] },
      { id: 'conversion', label: 'Tasa de conversión', value: 4.7, suffix: '%', trend: -0.3, ...vsLastMonth, sparkline: [0.8, 0.75, 0.82, 0.7, 0.66, 0.6, 0.55] },
      { id: 'sessions', label: 'Sesiones activas', value: 1204, subValue: 'En este momento' },
    ],
    activity: [
      { id: 'a1', kind: 'team', tone: 'brand', icon: 'user', title: 'Nuevo usuario registrado', description: 'carlos.mendez@empresa.com se unió al plan Pro', at: minutesAgo(5) },
      { id: 'a2', kind: 'billing', tone: 'success', icon: 'check-circle', title: 'Pago procesado correctamente', description: 'Factura #1042 por $840 — Plan Enterprise', at: minutesAgo(18) },
      { id: 'a3', kind: 'system', tone: 'warning', icon: 'alert-circle', title: 'Alerta de uso elevado', description: 'El equipo «Desarrollo» superó el 85 % de su cuota', at: minutesAgo(65) },
      { id: 'a4', kind: 'system', tone: 'neutral', icon: 'download', title: 'Exportación completada', description: 'Reporte mensual de usuarios descargado', at: minutesAgo(130) },
      { id: 'a5', kind: 'system', tone: 'neutral', icon: 'settings', title: 'Configuración actualizada', description: 'Política de retención de datos ajustada a 90 días', at: minutesAgo(185) },
    ],
  };
}
