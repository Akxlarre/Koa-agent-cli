import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  LucideAngularModule,
  Edit,
  History,
  Plus,
  Search,
  Trash2,
  X,
  ChevronDown,
  AlertCircle,
  RefreshCw,
} from 'lucide-angular';
import { vi } from 'vitest';
import { HistorialFacade } from '@core/facades/historial.facade';
import type { Cambio, FiltrosHistorial, VistaHistorial } from '@core/models/ui/historial.model';
import { LayoutDrawerFacadeService } from '@core/services/layout-drawer.facade.service';
import { HistorialDetalleComponent } from './historial-detalle.component';
import { HistorialComponent } from './historial.component';

const CAMBIO: Cambio = {
  id: 1,
  accion: 'UPDATE',
  tabla: 'facturas',
  fila: '12',
  registro: 'Facturas 12',
  quien: 'Ana Rojas',
  resumen: 'cambió Estado: pendiente → pagada',
  cuando: '2026-03-02T12:00:00Z',
  campos: [{ nombre: 'Estado', antes: 'pendiente', despues: 'pagada' }],
};

describe('Historial', () => {
  const data = signal<VistaHistorial | null>(null);
  const error = signal<string | null>(null);
  const hayFiltros = signal(false);
  const facade = {
    data,
    error,
    hayFiltros,
    hasData: () => data() !== null,
    isLoading: signal(false),
    refreshFailed: signal(false),
    cargandoMas: signal(false),
    filtros: signal<FiltrosHistorial>({
      accion: null,
      tabla: null,
      fila: null,
      persona: null,
      dias: null,
    }),
    initialize: vi.fn(),
    limpiarFiltros: vi.fn(),
    cargarMas: vi.fn(),
    verRegistro: vi.fn(),
  };
  const drawer = { open: vi.fn(), close: vi.fn() };
  const vista = (cambios: Cambio[], hayMas = false): VistaHistorial => ({
    cambios,
    hayMas,
    tablas: [],
    personas: [],
  });

  beforeEach(() => {
    vi.clearAllMocks();
    data.set(null);
    error.set(null);
    hayFiltros.set(false);
    TestBed.configureTestingModule({
      imports: [
        LucideAngularModule.pick({
          Edit,
          History,
          Plus,
          Search,
          Trash2,
          X,
          ChevronDown,
          AlertCircle,
          RefreshCw,
        }),
      ],
      providers: [
        { provide: HistorialFacade, useValue: facade },
        { provide: LayoutDrawerFacadeService, useValue: drawer },
      ],
    });
  });

  async function pantalla(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(HistorialComponent);
    await fixture.whenStable();
    return fixture.nativeElement;
  }
  const boton = (host: HTMLElement, accion: string) =>
    host.querySelector<HTMLButtonElement>(`[data-llm-action="${accion}"]`);

  it('cada línea dice qué registro, quién y qué hizo, y abre su detalle', async () => {
    data.set(vista([CAMBIO]));
    const host = await pantalla();
    const linea = boton(host, 'ver-cambio')!;
    expect(linea.textContent!.replace(/\s+/g, ' ')).toContain(
      'Facturas 12 Ana Rojas cambió Estado: pendiente → pagada',
    );
    linea.click();
    expect(drawer.open).toHaveBeenCalledWith(
      HistorialDetalleComponent,
      'Facturas 12',
      'edit',
      undefined,
      { cambio: CAMBIO },
    );
  });

  it('ofrece más solo si hay más', async () => {
    data.set(vista([CAMBIO]));
    expect(boton(await pantalla(), 'mostrar-mas-historial')).toBeNull();
    data.set(vista([CAMBIO], true));
    boton(await pantalla(), 'mostrar-mas-historial')!.click();
    expect(facade.cargarMas).toHaveBeenCalledOnce();
  });

  it('distingue entre no haber nada, no haber nada con esos filtros y no haber podido cargar', async () => {
    data.set(vista([]));
    expect((await pantalla()).textContent).toContain('Todavía no hay nada anotado');
    hayFiltros.set(true);
    expect((await pantalla()).textContent).toContain('Nada con estos filtros');
    data.set(null);
    error.set('Error de conexión.');
    expect((await pantalla()).textContent).toContain('Error de conexión.');
  });

  it('el detalle muestra lo que había y lo que quedó, y lleva a todo lo del registro', async () => {
    const fixture = TestBed.createComponent(HistorialDetalleComponent);
    fixture.componentRef.setInput('cambio', CAMBIO);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('dl')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'EstadoAntes: pendiente Después: pagada',
    );
    boton(host, 'ver-registro-completo')!.click();
    expect(facade.verRegistro).toHaveBeenCalledWith(CAMBIO);
    expect(drawer.close).toHaveBeenCalledOnce();
  });
});
