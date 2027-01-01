import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { HistorialRepository, type HistorialRow } from '@core/repositories/historial.repository';
import { ProfilesRepository } from '@core/repositories/profiles.repository';
import { ToastService } from '@core/services/toast.service';
import { HistorialFacade } from './historial.facade';

const fila = (id: number, datos: Partial<HistorialRow> = {}): HistorialRow => ({
  id,
  tabla: 'facturas',
  fila: '12',
  accion: 'UPDATE',
  antes: { estado: 'pendiente' },
  despues: { estado: 'pagada' },
  persona: 'u1',
  cuando: '2026-03-02T12:00:00Z',
  ...datos,
});
/** De `desde` hacia atrás, como las da la base. */
const filas = (desde: number, cuantas: number) =>
  Array.from({ length: cuantas }, (_, i) => fila(desde - i));

describe('HistorialFacade', () => {
  let facade: HistorialFacade;
  const repo = { find: vi.fn(), findTablas: vi.fn() };
  const profiles = { findAllNames: vi.fn() };
  const toast = { error: vi.fn() };
  const ids = () => facade.data()?.cambios.map((c) => c.id);

  beforeEach(() => {
    vi.resetAllMocks();
    repo.find.mockResolvedValue([fila(1)]);
    repo.findTablas.mockResolvedValue(['facturas']);
    profiles.findAllNames.mockResolvedValue([
      { id: 'u1', display_name: 'Ana Rojas', email: 'ana@ejemplo.com' },
      { id: 'u2', display_name: ' ', email: 'beto@ejemplo.com' },
    ]);
    TestBed.configureTestingModule({
      providers: [
        { provide: HistorialRepository, useValue: repo },
        { provide: ProfilesRepository, useValue: profiles },
        { provide: ToastService, useValue: toast },
      ],
    });
    facade = TestBed.inject(HistorialFacade);
  });

  it('dice quién fue: con nombre, con correo si no tiene, y sin inventar a nadie', async () => {
    repo.find.mockResolvedValue([
      fila(4),
      fila(3, { persona: 'u2' }),
      fila(2, { persona: null }),
      fila(1, { persona: 'ya-no-está' }),
    ]);
    await facade.initialize();
    expect(facade.data()!.cambios.map((c) => c.quien)).toEqual([
      'Ana Rojas',
      'beto@ejemplo.com',
      'Sistema',
      'Una cuenta borrada',
    ]);
  });

  it('cargarMas() sigue desde la última fila, sin repetir ni saltear', async () => {
    repo.find
      .mockResolvedValueOnce(filas(120, 51))
      .mockResolvedValueOnce(filas(70, 51))
      .mockResolvedValueOnce(filas(20, 20));
    await facade.initialize();
    expect(facade.data()!.hayMas).toBe(true);
    await facade.cargarMas();
    expect(repo.find).toHaveBeenLastCalledWith(facade.filtros(), 51, 71);
    await facade.cargarMas();
    expect(ids()).toEqual(Array.from({ length: 120 }, (_, i) => 120 - i));
    expect(facade.data()!.hayMas).toBe(false);

    await facade.cargarMas();
    expect(repo.find).toHaveBeenCalledTimes(3);
  });

  it('cargarMas() — si cambió el filtro mientras tanto, esas filas no se mezclan', async () => {
    repo.find.mockResolvedValueOnce(filas(120, 51));
    await facade.initialize();
    let responder!: (filas: HistorialRow[]) => void;
    repo.find.mockReturnValueOnce(new Promise((resolve) => (responder = resolve)));
    const mas = facade.cargarMas();
    repo.find.mockResolvedValueOnce([fila(9)]);
    facade.filtrar({ persona: 'u2' });
    await vi.waitFor(() => expect(ids()).toEqual([9]));
    responder(filas(70, 51));
    await mas;
    expect(ids()).toEqual([9]);
    expect(facade.cargandoMas()).toBe(false);
  });

  it('cargarMas() — si falla, avisa y deja lo que había', async () => {
    repo.find
      .mockResolvedValueOnce(filas(120, 51))
      .mockRejectedValueOnce(new Error('relation "historial"'));
    await facade.initialize();
    await facade.cargarMas();
    expect(ids()).toHaveLength(50);
    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo cargar más',
      expect.not.stringContaining('relation'),
    );
  });

  it('elegir otra tabla suelta el registro: su clave es de la tabla anterior', async () => {
    await facade.initialize();
    facade.filtrar({ accion: 'DELETE', persona: 'u1' });
    facade.verRegistro({ tabla: 'facturas', fila: '12' });
    // Con los demás filtros puestos, «todo lo de este registro» escondería una parte.
    expect(facade.filtros()).toEqual({
      accion: null,
      tabla: 'facturas',
      fila: '12',
      persona: null,
      dias: null,
    });
    facade.filtrar({ dias: 7 });
    expect(facade.filtros().fila).toBe('12');
    facade.filtrar({ tabla: 'pagos' });
    expect(facade.filtros()).toMatchObject({ tabla: 'pagos', fila: null, dias: 7 });
    expect(facade.hayFiltros()).toBe(true);
    facade.limpiarFiltros();
    expect(facade.hayFiltros()).toBe(false);
  });
});
