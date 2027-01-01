import { Injectable, signal } from '@angular/core';

export type ToastSeverity = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  severity: ToastSeverity;
  summary: string;
  detail: string;
}

/** Cuánto se ve cada uno, en ms. El error, más: hay que leerlo. */
export const TOAST_LIFE: Record<ToastSeverity, number> = {
  success: 3000,
  info: 3000,
  warning: 4000,
  error: 6000,
};

/**
 * ToastService - Avisos que se van solos: se guardó, falló.
 *
 * Los dibuja `app-toasts`, que está una sola vez en la raíz de la app.
 *
 * Uso:
 * ```typescript
 * private toast = inject(ToastService);
 * this.toast.success('Guardado exitosamente');
 * this.toast.error('Error al procesar', 'Detalle del error');
 * ```
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly _toasts = signal<readonly Toast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private lastId = 0;

  /** Los que se ven ahora, del más viejo al más nuevo. */
  readonly toasts = this._toasts.asReadonly();

  success(summary: string, detail = ''): void {
    this.add('success', summary, detail);
  }

  error(summary: string, detail = ''): void {
    this.add('error', summary, detail);
  }

  warning(summary: string, detail = ''): void {
    this.add('warning', summary, detail);
  }

  info(summary: string, detail = ''): void {
    this.add('info', summary, detail);
  }

  dismiss(id: number): void {
    this.hold(id);
    this._toasts.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  /** Alguien lo está leyendo: no se va hasta `release()`. */
  hold(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
  }

  /** La cuenta empieza de nuevo. */
  release(id: number): void {
    const toast = this._toasts().find((t) => t.id === id);
    if (!toast) return;
    this.hold(id);
    this.timers.set(id, setTimeout(() => this.dismiss(id), TOAST_LIFE[toast.severity]));
  }

  private add(severity: ToastSeverity, summary: string, detail: string): void {
    const id = ++this.lastId;
    this._toasts.update((toasts) => [...toasts, { id, severity, summary, detail }]);
    this.release(id);
  }
}
