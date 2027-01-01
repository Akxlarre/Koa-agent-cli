import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SISTEMA, type FiltrosHistorial } from '@core/models/ui/historial.model';
import { SupabaseService } from '@core/services/supabase.service';
import { addDaysIso, appDayRange, todayIso } from '@core/utils/app-time.utils';
import { HistorialRepository } from './historial.repository';

const SIN_FILTROS: FiltrosHistorial = {
  accion: null,
  tabla: null,
  fila: null,
  persona: null,
  dias: null,
};

function setup(result: { data: unknown; error: unknown } = { data: [], error: null }) {
  const pedido: unknown[][] = [];
  const query: Record<string, unknown> = {
    then: (resolve: (value: unknown) => void) => resolve(result),
  };
  for (const metodo of ['select', 'eq', 'is', 'gte', 'lt', 'order', 'limit']) {
    query[metodo] = (...args: unknown[]) => {
      pedido.push([metodo, ...args]);
      return query;
    };
  }
  const db = { from: vi.fn(() => query), rpc: vi.fn(async () => result) };
  TestBed.configureTestingModule({ providers: [{ provide: SupabaseService, useValue: { db } }] });
  const filtros = () =>
    pedido.filter(([metodo]) => !['select', 'order', 'limit'].includes(metodo as string));
  return { repo: TestBed.inject(HistorialRepository), pedido, filtros, db };
}

describe('HistorialRepository', () => {
  it('sin filtros pide lo último, con límite', async () => {
    const { repo, pedido, filtros } = setup();
    await repo.find(SIN_FILTROS, 51);
    expect(filtros()).toEqual([]);
    expect(pedido).toContainEqual(['order', 'id', { ascending: false }]);
    expect(pedido).toContainEqual(['limit', 51]);
  });

  it('cada filtro llega a la base: traer todo y filtrar acá mostraría solo parte', async () => {
    const { repo, filtros } = setup();
    await repo.find(
      { accion: 'DELETE', tabla: 'pagos', fila: '7', persona: 'u1', dias: 7 },
      51,
      90,
    );
    expect(filtros()).toEqual([
      ['eq', 'accion', 'DELETE'],
      ['eq', 'tabla', 'pagos'],
      ['eq', 'fila', '7'],
      ['eq', 'persona', 'u1'],
      ['gte', 'cuando', appDayRange(addDaysIso(todayIso(), -6)).start],
      ['lt', 'id', 90],
    ]);
  });

  it('«Sistema» es lo que no tiene persona', async () => {
    const { repo, filtros } = setup();
    await repo.find({ ...SIN_FILTROS, persona: SISTEMA }, 51);
    expect(filtros()).toEqual([['is', 'persona', null]]);
  });

  it('una lectura que falla lanza: no se confunde con «no pasó nada»', async () => {
    const { repo } = setup({ data: null, error: { message: 'timeout', code: '57014' } });
    await expect(repo.find(SIN_FILTROS, 51)).rejects.toThrow('timeout');
    await expect(repo.findTablas()).rejects.toThrow('timeout');
  });
});
