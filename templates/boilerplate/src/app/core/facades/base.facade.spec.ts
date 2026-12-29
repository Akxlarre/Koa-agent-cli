import { TestBed } from '@angular/core/testing';
import { Component, Injectable, effect, inject, signal } from '@angular/core';
import { vi } from 'vitest';
import { BaseFacade } from './base.facade';

// ── Subclase concreta para tests ──────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
class TestFacade extends BaseFacade<string[]> {
  fetchData = vi.fn<() => Promise<string[]>>().mockResolvedValue(['a', 'b', 'c']);
}

/** La sede activa: de ella depende qué filas se piden. */
const sede = signal('norte');

@Injectable({ providedIn: 'root' })
class PorSedeFacade extends BaseFacade<string[]> {
  fetchData = vi.fn<() => Promise<string[]>>();
  protected override queryKey(): string {
    return sede();
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Una respuesta de red que la prueba resuelve o rechaza cuando quiere. */
function respuesta<T>() {
  let ok!: (value: T) => void;
  let falla!: (error: Error) => void;
  const promesa = new Promise<T>((resolve, reject) => {
    ok = resolve;
    falla = reject;
  });
  return { promesa, ok, falla };
}

/** Deja correr todo lo pendiente: un refresco en segundo plano no se puede esperar. */
const asentar = () => new Promise<void>((resolve) => setTimeout(resolve));

function setup() {
  TestBed.configureTestingModule({});
  return TestBed.inject(TestFacade);
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('BaseFacade', () => {
  let facade: TestFacade;

  beforeEach(() => {
    facade = setup();
  });

  // Estado inicial
  describe('initial state', () => {
    it('data should be null', () => {
      expect(facade.data()).toBeNull();
    });

    it('isLoading should be false', () => {
      expect(facade.isLoading()).toBe(false);
    });

    it('error should be null', () => {
      expect(facade.error()).toBeNull();
    });

    it('hasData should be false', () => {
      expect(facade.hasData()).toBe(false);
    });
  });

  // Primera carga (con skeleton)
  describe('initialize() — first call', () => {
    it('should set data after successful fetch', async () => {
      await facade.initialize();
      expect(facade.data()).toEqual(['a', 'b', 'c']);
    });

    it('should set hasData to true after fetch', async () => {
      await facade.initialize();
      expect(facade.hasData()).toBe(true);
    });

    it('should set isLoading to false after fetch', async () => {
      await facade.initialize();
      expect(facade.isLoading()).toBe(false);
    });

    it('should set a sanitized error when fetchData throws', async () => {
      facade.fetchData.mockRejectedValueOnce(new Error('network error'));
      await facade.initialize();
      // sanitizeError() nunca expone el mensaje crudo a la UI: lo mapea a un
      // texto seguro. Ver BaseFacade.sanitizeError().
      expect(facade.error()).toBe('Error de conexión. Verifica tu internet e intenta de nuevo.');
      expect(facade.data()).toBeNull();
    });

    it('should set isLoading to false even on error', async () => {
      facade.fetchData.mockRejectedValueOnce(new Error('fail'));
      await facade.initialize();
      expect(facade.isLoading()).toBe(false);
    });
  });

  // Patrón SWR: segunda llamada
  describe('initialize() — SWR: second call', () => {
    it('should NOT call fetchData with skeleton on re-entry', async () => {
      await facade.initialize(); // primera carga
      facade.fetchData.mockClear();

      // No await — SWR dispara refresh en background
      facade.initialize();
      expect(facade.isLoading()).toBe(false); // nunca pone loading en re-visita
    });

    it('should silently refresh data on re-entry', async () => {
      await facade.initialize();
      facade.fetchData.mockResolvedValueOnce(['x', 'y']);
      await facade.initialize(); // segunda llamada — refresh silencioso
      expect(facade.data()).toEqual(['x', 'y']);
    });

    it('should keep stale data if silent refresh fails', async () => {
      await facade.initialize();
      facade.fetchData.mockRejectedValueOnce(new Error('timeout'));
      await facade.initialize(); // segunda llamada con error
      expect(facade.data()).toEqual(['a', 'b', 'c']); // datos stale intactos
    });
  });

  // Fallas de carga: qué se muestra y qué se avisa
  describe('failed loads', () => {
    it('should clear the error when a later load succeeds', async () => {
      facade.fetchData.mockRejectedValueOnce(new Error('fail'));
      await facade.initialize();
      expect(facade.error()).not.toBeNull();

      await facade.initialize(); // la persona volvió a entrar a la página
      expect(facade.data()).toEqual(['a', 'b', 'c']);
      expect(facade.error()).toBeNull();
    });

    it('should show the skeleton again when the first load never succeeded', async () => {
      facade.fetchData.mockRejectedValueOnce(new Error('fail'));
      await facade.initialize();

      const reintento = facade.initialize();
      expect(facade.isLoading()).toBe(true);
      expect(facade.error()).toBeNull();
      await reintento;
    });

    it('should flag a failed refresh and keep the visible data', async () => {
      await facade.initialize();
      facade.fetchData.mockRejectedValueOnce(new Error('timeout'));
      facade.initialize();
      await asentar();

      expect(facade.refreshFailed()).toBe(true);
      expect(facade.error()).toBeNull();
      expect(facade.data()).toEqual(['a', 'b', 'c']);
    });

    it('should clear refreshFailed when the next refresh succeeds', async () => {
      await facade.initialize();
      facade.fetchData.mockRejectedValueOnce(new Error('timeout'));
      facade.initialize();
      await asentar();

      facade.initialize();
      await asentar();
      expect(facade.refreshFailed()).toBe(false);
    });
  });

  // Respuestas que llegan en otro orden
  describe('out-of-order responses', () => {
    it('should keep the newest load when the older one arrives last', async () => {
      const vieja = respuesta<string[]>();
      const nueva = respuesta<string[]>();
      facade.fetchData.mockReturnValueOnce(vieja.promesa).mockReturnValueOnce(nueva.promesa);
      facade.initialize();
      facade.initialize();

      nueva.ok(['nueva']);
      await asentar();
      vieja.ok(['vieja']);
      await asentar();
      expect(facade.data()).toEqual(['nueva']);
    });

    it('should stay loading while the newest load is pending', async () => {
      const vieja = respuesta<string[]>();
      const nueva = respuesta<string[]>();
      facade.fetchData.mockReturnValueOnce(vieja.promesa).mockReturnValueOnce(nueva.promesa);
      facade.initialize();
      facade.initialize();

      vieja.ok(['vieja']);
      await asentar();
      expect(facade.data()).toBeNull();
      expect(facade.isLoading()).toBe(true);

      nueva.ok(['nueva']);
      await asentar();
      expect(facade.isLoading()).toBe(false);
    });

    it('should ignore the failure of a superseded load', async () => {
      const vieja = respuesta<string[]>();
      facade.fetchData.mockReturnValueOnce(vieja.promesa).mockResolvedValueOnce(['nueva']);
      facade.initialize();
      facade.initialize();
      await asentar();

      vieja.falla(new Error('timeout'));
      await asentar();
      expect(facade.data()).toEqual(['nueva']);
      expect(facade.error()).toBeNull();
      expect(facade.refreshFailed()).toBe(false);
    });

    it('should not let an in-flight load refill a facade that was reset', async () => {
      const enCurso = respuesta<string[]>();
      facade.fetchData.mockReturnValueOnce(enCurso.promesa);
      facade.initialize();
      facade.reset();

      enCurso.ok(['dato de antes']);
      await asentar();
      expect(facade.data()).toBeNull();
      expect(facade.isLoading()).toBe(false);
    });
  });

  // Otra consulta: cambió el filtro del que dependen los datos
  describe('queryKey()', () => {
    let porSede: PorSedeFacade;

    beforeEach(async () => {
      sede.set('norte');
      porSede = TestBed.inject(PorSedeFacade);
      porSede.fetchData.mockResolvedValueOnce(['alumno de norte']);
      await porSede.initialize();
    });

    it('should drop the visible data and show the skeleton when the query changes', () => {
      porSede.fetchData.mockReturnValueOnce(respuesta<string[]>().promesa);
      sede.set('sur');
      porSede.initialize();
      expect(porSede.data()).toBeNull();
      expect(porSede.isLoading()).toBe(true);
    });

    it('should show an error, not the previous query, when the new one fails', async () => {
      porSede.fetchData.mockRejectedValueOnce(new Error('timeout'));
      sede.set('sur');
      await porSede.initialize();
      expect(porSede.data()).toBeNull();
      expect(porSede.error()).not.toBeNull();
    });

    it('should keep the data while refreshing the same query', () => {
      porSede.fetchData.mockReturnValueOnce(respuesta<string[]>().promesa);
      porSede.initialize();
      expect(porSede.data()).toEqual(['alumno de norte']);
      expect(porSede.isLoading()).toBe(false);
    });
  });

  // El effect() del Smart Component (facades.md §8)
  describe('initialize() inside an effect()', () => {
    it('should load once per query, not once per response', async () => {
      sede.set('norte');
      const porSede = TestBed.inject(PorSedeFacade);
      porSede.fetchData.mockImplementation(async () => [sede()]);

      @Component({ selector: 'app-pagina', template: '' })
      class PaginaComponent {
        private readonly facade = inject(PorSedeFacade);
        constructor() {
          effect(() => {
            sede();
            this.facade.initialize();
          });
        }
      }

      const fixture = TestBed.createComponent(PaginaComponent);
      for (let i = 0; i < 5; i++) {
        fixture.detectChanges();
        await asentar();
      }
      expect(porSede.fetchData).toHaveBeenCalledTimes(1);

      sede.set('sur');
      for (let i = 0; i < 5; i++) {
        fixture.detectChanges();
        await asentar();
      }
      expect(porSede.fetchData).toHaveBeenCalledTimes(2);
      expect(porSede.data()).toEqual(['sur']);
    });
  });

  // reset()
  describe('reset()', () => {
    it('should clear data', async () => {
      await facade.initialize();
      facade.reset();
      expect(facade.data()).toBeNull();
    });

    it('should force a full reload on next initialize()', async () => {
      await facade.initialize();
      facade.reset();
      facade.fetchData.mockClear();
      await facade.initialize();
      expect(facade.fetchData).toHaveBeenCalledTimes(1);
      expect(facade.isLoading()).toBe(false);
    });
  });

  // retryLoad()
  describe('retryLoad()', () => {
    it('should reset and reload after an error', async () => {
      facade.fetchData.mockRejectedValueOnce(new Error('fail'));
      await facade.initialize();
      expect(facade.error()).not.toBeNull();

      await facade.retryLoad();
      expect(facade.data()).toEqual(['a', 'b', 'c']);
      expect(facade.error()).toBeNull();
    });

    it('should show skeleton on retry (not SWR path)', async () => {
      facade.fetchData.mockRejectedValueOnce(new Error('fail'));
      await facade.initialize();

      // retryLoad llama reset() → _initialized = false → próximo initialize muestra skeleton
      facade.fetchData.mockResolvedValueOnce(['new']);
      await facade.retryLoad();
      expect(facade.data()).toEqual(['new']);
      expect(facade.isLoading()).toBe(false);
    });
  });

  // dispose() — hook para Realtime
  describe('dispose()', () => {
    it('should be callable without error (default no-op)', () => {
      expect(() => facade.dispose()).not.toThrow();
    });
  });
});
