import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TOAST_LIFE, ToastService, type ToastSeverity } from '@core/services/toast.service';
import { IconComponent } from '@shared/components/icon/icon.component';

const ICON: Record<ToastSeverity, string> = {
  success: 'check',
  info: 'info',
  warning: 'alert-triangle',
  error: 'x-circle',
};

/**
 * Los avisos de `ToastService`, abajo a la derecha. Está una sola vez, en la raíz de la app.
 *
 * Mientras el mouse o el foco están en uno, no se va. Los estilos están en `_overlays.scss`.
 */
@Component({
  selector: 'app-toasts',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'toasts' },
  template: `
    @for (toast of service.toasts(); track toast.id) {
      <div
        class="toast"
        [attr.data-severity]="toast.severity"
        [style.--duration-toast-life]="life[toast.severity] + 'ms'"
        role="alert"
        aria-atomic="true"
        animate.leave="is-leaving"
        (mouseenter)="service.hold(toast.id)"
        (mouseleave)="onLeave($event, toast.id)"
        (focusin)="service.hold(toast.id)"
        (focusout)="onLeave($event, toast.id)"
      >
        <div class="toast__content">
          <app-icon class="toast__icon" [name]="icon[toast.severity]" [size]="16" [ariaHidden]="true" />
          <div class="min-w-0 flex-1">
            <p class="m-0 text-sm/normal font-medium">{{ toast.summary }}</p>
            @if (toast.detail) {
              <p class="m-0 mt-0.5 text-sm/normal text-text-secondary">{{ toast.detail }}</p>
            }
          </div>
          <button
            type="button"
            class="toast__close"
            aria-label="Cerrar"
            data-llm-action="dismiss-toast"
            (click)="service.dismiss(toast.id)"
          >
            <app-icon name="x" [size]="20" [ariaHidden]="true" />
          </button>
        </div>
      </div>
    }
  `,
})
export class ToastsComponent {
  protected readonly service = inject(ToastService);
  protected readonly icon = ICON;
  protected readonly life = TOAST_LIFE;

  /** Sale el mouse y queda el foco, o al revés: todavía lo está leyendo. */
  protected onLeave(event: Event, id: number): void {
    const toast = event.currentTarget as HTMLElement;
    if (!toast.matches(':hover, :focus-within')) this.service.release(id);
  }
}
