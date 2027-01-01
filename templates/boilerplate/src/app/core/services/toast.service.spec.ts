import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;
  const summaries = () => service.toasts().map((toast) => toast.summary);

  beforeEach(() => {
    vi.useFakeTimers();
    service = TestBed.inject(ToastService);
  });
  afterEach(() => vi.useRealTimers());

  it.each(['success', 'error', 'warning', 'info'] as const)('%s() muestra su aviso', (severity) => {
    service[severity]('Título', 'Detalle');
    expect(service.toasts()).toMatchObject([{ severity, summary: 'Título', detail: 'Detalle' }]);
  });

  it('el detalle es opcional', () => {
    service.success('Guardado');
    expect(service.toasts()[0].detail).toBe('');
  });

  it('se van solos, y el error dura más: hay que leerlo', () => {
    service.error('Falló');
    service.success('Guardado');
    expect(summaries()).toEqual(['Falló', 'Guardado']);

    vi.advanceTimersByTime(3000);
    expect(summaries()).toEqual(['Falló']);
    vi.advanceTimersByTime(3000);
    expect(summaries()).toEqual([]);
  });

  it('mientras alguien lo lee no se va, y después la cuenta empieza de nuevo', () => {
    service.success('Guardado');
    const [{ id }] = service.toasts();
    vi.advanceTimersByTime(2900);
    service.hold(id);
    vi.advanceTimersByTime(60_000);
    expect(summaries()).toEqual(['Guardado']);

    service.release(id);
    vi.advanceTimersByTime(2900);
    expect(summaries()).toEqual(['Guardado']);
    vi.advanceTimersByTime(100);
    expect(summaries()).toEqual([]);
  });

  it('cerrar uno deja los demás', () => {
    service.info('Uno');
    service.info('Dos');
    service.dismiss(service.toasts()[0].id);
    expect(summaries()).toEqual(['Dos']);
  });

  it('soltar uno que ya se cerró no hace nada', () => {
    service.info('Uno');
    const [{ id }] = service.toasts();
    service.dismiss(id);
    service.release(id);
    expect(vi.getTimerCount()).toBe(0);
  });
});
