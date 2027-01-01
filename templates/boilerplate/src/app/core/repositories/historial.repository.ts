import { Injectable, inject } from '@angular/core';
import {
  SISTEMA,
  type AccionHistorial,
  type FiltrosHistorial,
} from '@core/models/ui/historial.model';
import { SupabaseService } from '@core/services/supabase.service';
import { addDaysIso, appDayRange, todayIso } from '@core/utils/app-time.utils';
import { assertReadOk } from '@core/utils/db-error.utils';

/** Fila de `historial`. La escribe un trigger: desde la app solo se lee, y solo la lee un admin. */
export interface HistorialRow {
  id: number;
  tabla: string;
  fila: string;
  accion: AccionHistorial;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  persona: string | null;
  cuando: string;
}

/** HistorialRepository — ÚNICO lugar que lee la tabla `historial`. */
@Injectable({ providedIn: 'root' })
export class HistorialRepository {
  private client = inject(SupabaseService).db;

  /**
   * De lo más nuevo a lo más viejo. `antesDe` es el `id` de la última que ya se tiene: seguir desde ella,
   * y no desde un número de página, evita repetir filas cuando se anotan otras mientras alguien mira.
   */
  async find(filtros: FiltrosHistorial, limite: number, antesDe?: number): Promise<HistorialRow[]> {
    let consulta = this.client
      .from('historial')
      .select('id, tabla, fila, accion, antes, despues, persona, cuando');

    if (filtros.accion) consulta = consulta.eq('accion', filtros.accion);
    if (filtros.tabla) consulta = consulta.eq('tabla', filtros.tabla);
    if (filtros.fila !== null) consulta = consulta.eq('fila', filtros.fila);
    if (filtros.persona === SISTEMA) consulta = consulta.is('persona', null);
    else if (filtros.persona) consulta = consulta.eq('persona', filtros.persona);
    if (filtros.dias) {
      consulta = consulta.gte(
        'cuando',
        appDayRange(addDaysIso(todayIso(), 1 - filtros.dias)).start,
      );
    }
    if (antesDe !== undefined) consulta = consulta.lt('id', antesDe);

    return assertReadOk(await consulta.order('id', { ascending: false }).limit(limite));
  }

  /** Las tablas que tienen algo anotado. */
  async findTablas(): Promise<string[]> {
    return assertReadOk(await this.client.rpc('historial_tablas'));
  }
}
