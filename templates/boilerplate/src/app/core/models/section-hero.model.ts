/** Modelos de `app-section-hero`, la cabecera de una pantalla. */

/** Etiqueta de contexto en la cabecera (ej. "12 pendientes", "2 alertas"). */
export interface SectionHeroChip {
  label: string;
  icon?: string;
  style?: 'default' | 'warning' | 'error' | 'success';
}

/**
 * Ítem de un menú desplegable colgado de una acción del hero.
 * Cada selección emite `actionClick` con su propio `id`.
 */
export interface SectionHeroMenuItem {
  id: string;
  label: string;
  icon?: string;
  disabled?: boolean;
  /** Encabezado de grupo no seleccionable (separa secciones dentro del menú). */
  header?: boolean;
  /** Texto auxiliar bajo el label (ej: motivo por el que está deshabilitado). */
  hint?: string;
}

/** KPI de la banda del hero (`density="slim"`). */
export interface SectionHeroKpi {
  id: string;
  label: string;
  value: string | number;
  prefix?: string;
  suffix?: string;
  /** Positivo = verde (▲), negativo = rojo (▼). */
  trend?: number;
  /** Sufijo unitario pegado al valor del trend sin espacio (ej: '%'). */
  trendSuffix?: string;
  /** Frase descriptiva separada del trend por un espacio (ej: 'vs mes pasado'). */
  trendLabel?: string;
  /** Texto adicional (ej: '3 operaciones') renderizado bajo o junto al valor. */
  subValue?: string;
  /** 6-8 puntos normalizados 0-1 para el sparkline SVG inline. */
  sparkline?: number[];
  color?: 'default' | 'success' | 'warning' | 'error';
  /** Si true, el KPI se renderiza como button y emite kpiClick con su id. */
  clickable?: boolean;
}

/** Acción (CTA) del hero. Solo una debe tener primary: true. */
export interface SectionHeroAction {
  id: string;
  label: string;
  icon?: string;
  primary?: boolean;
  /** Si se define, se usa routerLink; si no, se emite actionClick. */
  route?: string;
  disabled?: boolean;
  /** Aplica estilo de peligro (error token) al botón. */
  danger?: boolean;
  /** Cambia el ícono por un spinner y no deja volver a pulsar el botón. */
  loading?: boolean;
  /**
   * Si se define, el botón actúa como disparador de un menú desplegable en vez
   * de emitir `actionClick` directamente. Cada ítem emite su propio id al click.
   */
  menu?: SectionHeroMenuItem[];
  /** No se ve cuando la cabecera es angosta (el celular, o el panel lateral abierto). */
  hiddenOnMobile?: boolean;
}
