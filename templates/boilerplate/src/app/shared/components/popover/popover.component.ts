import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FloatingPanelDirective } from '@core/directives/floating-panel.directive';

/**
 * PopoverComponent — un panel chico que se abre desde un botón, con lo que se le ponga adentro.
 *
 * Se cierra con Escape, con un clic afuera o con el mismo botón. Para una lista de acciones está
 * `app-menu`. Si adentro hay algo que leer o usar, lleva el foco ahí en `(opened)`.
 *
 * @example
 * <button type="button" aria-haspopup="dialog" [attr.aria-expanded]="filters.isOpen()" (click)="filters.toggle($event)">
 *   Filtros
 * </button>
 * <app-popover #filters ariaLabel="Filtros">…</app-popover>
 */
@Component({
  selector: 'app-popover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FloatingPanelDirective],
  // No ocupa lugar: el panel se dibuja aparte.
  host: { style: 'display: contents' },
  template: `
    @if (anchor(); as button) {
      <div
        class="floating-panel--wide p-3"
        role="dialog"
        [attr.aria-label]="ariaLabel()"
        [appFloatingPanel]="button"
        animate.leave="is-leaving"
        (shown)="opened.emit()"
        (dismissed)="close()"
      >
        <ng-content />
      </div>
    }
  `,
})
export class PopoverComponent {
  /** Cómo se llama el panel para un lector de pantalla. */
  readonly ariaLabel = input.required<string>();

  /** Ya se ve. */
  readonly opened = output<void>();

  protected readonly anchor = signal<HTMLElement | null>(null);

  isOpen(): boolean {
    return this.anchor() !== null;
  }

  /** Va en el `(click)` del botón que lo abre. */
  toggle(event: Event): void {
    this.anchor.set(this.isOpen() ? null : (event.currentTarget as HTMLElement));
  }

  close(): void {
    this.anchor.set(null);
  }
}
