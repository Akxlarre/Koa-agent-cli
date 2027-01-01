export type AccionHistorial = 'INSERT' | 'UPDATE' | 'DELETE';

/** Lo que se eligió en la pantalla. Lo que queda en `null` no filtra. */
export interface FiltrosHistorial {
  accion: AccionHistorial | null;
  tabla: string | null;
  /** La clave de un registro de `tabla`: deja solo lo que le pasó a ese. */
  fila: string | null;
  /** El `id` de una persona, o `SISTEMA`: lo que no hizo ninguna. */
  persona: string | null;
  /** Cuántos días atrás, contando hoy. */
  dias: number | null;
}

export const SISTEMA = 'sistema';

/** Una columna que cambió, ya escrita para leerse. */
export interface CampoCambiado {
  nombre: string;
  /** `null`: no había nada, porque el registro se creó ahí. */
  antes: string | null;
  /** `null`: no quedó nada, porque el registro se borró. */
  despues: string | null;
}

/** Una línea del historial. */
export interface Cambio {
  id: number;
  accion: AccionHistorial;
  tabla: string;
  fila: string;
  /** El registro, como lo reconoce una persona: «Facturas 12». */
  registro: string;
  quien: string;
  /** Qué hizo, en una frase que sigue a `quien`: «cambió Estado: pendiente → pagada». */
  resumen: string;
  cuando: string;
  campos: CampoCambiado[];
}

export interface OpcionHistorial {
  label: string;
  value: string;
  hint?: string;
}

export interface VistaHistorial {
  cambios: Cambio[];
  hayMas: boolean;
  tablas: OpcionHistorial[];
  personas: OpcionHistorial[];
}
