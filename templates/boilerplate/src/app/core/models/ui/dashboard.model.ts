import type { SectionHeroKpi } from '@core/models/section-hero.model';

/** De qué es la novedad: es lo que filtran las pestañas del inicio. */
export type ActivityKind = 'team' | 'billing' | 'system';

export type ActivityTone = 'neutral' | 'brand' | 'success' | 'warning' | 'error';

/** Algo que pasó, para la lista «Actividad reciente». */
export interface Activity {
  id: string;
  kind: ActivityKind;
  tone: ActivityTone;
  /** Ícono Lucide en kebab-case. Tiene que estar registrado en `app.config.ts`. */
  icon: string;
  title: string;
  description: string;
  /** Instante ISO: la pantalla lo muestra como «hace 5 minutos». */
  at: string;
}

/** Todo lo que muestra la pantalla de inicio. */
export interface DashboardSummary {
  kpis: SectionHeroKpi[];
  activity: Activity[];
}
