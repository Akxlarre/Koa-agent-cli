import { Injectable, computed, inject, signal } from '@angular/core';
import { BaseFacade } from '@core/facades/base.facade';
import {
  SISTEMA,
  type Cambio,
  type FiltrosHistorial,
  type OpcionHistorial,
  type VistaHistorial,
} from '@core/models/ui/historial.model';
import { HistorialRepository, type HistorialRow } from '@core/repositories/historial.repository';
import { ProfilesRepository } from '@core/repositories/profiles.repository';
import { ToastService } from '@core/services/toast.service';
import { toSafeDbMessage } from '@core/utils/db-error.utils';
import {
  camposCambiados,
  nombreDelRegistro,
  nombreVisible,
  resumenDelCambio,
} from '@core/utils/historial.utils';

const POR_TANDA = 50;
const SIN_FILTROS: FiltrosHistorial = {
  accion: null,
  tabla: null,
  fila: null,
  persona: null,
  dias: null,
};

/** HistorialFacade — quién creó, cambió o borró cada registro. Solo lo lee un admin. */
@Injectable({ providedIn: 'root' })
export class HistorialFacade extends BaseFacade<VistaHistorial> {
  private readonly repo = inject(HistorialRepository);
  private readonly profiles = inject(ProfilesRepository);
  private readonly toast = inject(ToastService);

  private readonly _filtros = signal<FiltrosHistorial>(SIN_FILTROS);
  readonly filtros = this._filtros.asReadonly();
  readonly hayFiltros = computed(() =>
    Object.values(this._filtros()).some((valor) => valor !== null),
  );

  private readonly _cargandoMas = signal(false);
  readonly cargandoMas = this._cargandoMas.asReadonly();

  protected override queryKey(): string {
    return JSON.stringify(this._filtros());
  }

  protected override async fetchData(): Promise<VistaHistorial> {
    const [filas, tablas, cuentas] = await Promise.all([
      this.repo.find(this._filtros(), POR_TANDA + 1),
      this.repo.findTablas(),
      this.profiles.findAllNames(),
    ]);
    const personas = cuentas.map((c): OpcionHistorial => {
      const nombre = c.display_name?.trim();
      return nombre
        ? { label: nombre, value: c.id, hint: c.email ?? undefined }
        : { label: c.email ?? 'Sin nombre', value: c.id };
    });
    return {
      ...tanda(filas, personas),
      tablas: tablas.map((t) => ({ label: nombreVisible(t), value: t })),
      personas: [{ label: 'Sistema', value: SISTEMA, hint: 'Sin una persona detrás' }, ...personas],
    };
  }

  /** Cambia los filtros nombrados y deja los demás. Otra tabla suelta el registro que se miraba. */
  filtrar(cambio: Partial<FiltrosHistorial>): void {
    this._filtros.update((filtros) => ({
      ...filtros,
      ...('tabla' in cambio && { fila: null }),
      ...cambio,
    }));
    void this.initialize();
  }

  limpiarFiltros(): void {
    this._filtros.set(SIN_FILTROS);
    void this.initialize();
  }

  /** Todo lo que le pasó a un registro, sin los demás filtros, que esconderían una parte. */
  verRegistro({ tabla, fila }: Pick<Cambio, 'tabla' | 'fila'>): void {
    this._filtros.set({ ...SIN_FILTROS, tabla, fila });
    void this.initialize();
  }

  async cargarMas(): Promise<void> {
    const vista = this._data();
    const ultimo = vista?.cambios.at(-1);
    if (!vista?.hayMas || !ultimo || this._cargandoMas()) return;

    this._cargandoMas.set(true);
    try {
      const filas = await this.repo.find(this._filtros(), POR_TANDA + 1, ultimo.id);
      // Mientras tanto pudo cambiar el filtro o refrescarse la lista: esas filas ya no siguen a estas.
      if (this._data() !== vista) return;
      const nueva = tanda(filas, vista.personas);
      this._data.set({
        ...vista,
        hayMas: nueva.hayMas,
        cambios: [...vista.cambios, ...nueva.cambios],
      });
    } catch (e) {
      this.toast.error('No se pudo cargar más', toSafeDbMessage(e, 'Intenta de nuevo.'));
    } finally {
      this._cargandoMas.set(false);
    }
  }
}

/** Se pide una fila de más para saber si quedan: contarlas todas es caro en una tabla que solo crece. */
function tanda(
  filas: HistorialRow[],
  personas: OpcionHistorial[],
): Pick<VistaHistorial, 'cambios' | 'hayMas'> {
  const nombres = new Map(personas.map((p) => [p.value, p.label]));
  return {
    hayMas: filas.length > POR_TANDA,
    cambios: filas.slice(0, POR_TANDA).map((fila) => aCambio(fila, nombres)),
  };
}

function aCambio(row: HistorialRow, nombres: Map<string, string>): Cambio {
  const campos = camposCambiados(row);
  return {
    id: row.id,
    accion: row.accion,
    tabla: row.tabla,
    fila: row.fila,
    registro: nombreDelRegistro(row),
    quien: row.persona === null ? 'Sistema' : (nombres.get(row.persona) ?? 'Una cuenta borrada'),
    resumen: resumenDelCambio(row.accion, campos),
    cuando: row.cuando,
    campos,
  };
}
