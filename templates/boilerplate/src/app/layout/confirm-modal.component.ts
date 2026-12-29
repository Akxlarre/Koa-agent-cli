import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ModalFocusDirective } from '@core/directives/modal-focus.directive';
import { ConfirmModalService, type ConfirmSeverity } from '@core/services/confirm-modal.service';
import { IconComponent } from '@shared/components/icon/icon.component';

const LOOK: Record<ConfirmSeverity, { icon: string; classes: string }> = {
  danger: { icon: 'alert-circle', classes: 'bg-error-subtle text-error' },
  warn: { icon: 'alert-triangle', classes: 'bg-warning-subtle text-warning' },
  success: { icon: 'check-circle', classes: 'bg-success-subtle text-success' },
  info: { icon: 'info', classes: 'bg-info-subtle text-info' },
  secondary: { icon: 'info', classes: 'bg-info-subtle text-info' },
};

/**
 * El diálogo de `ConfirmModalService`. Está una sola vez, en la raíz de la app: sin él, `confirm()`
 * espera una respuesta que nadie puede dar.
 *
 * El foco empieza en Cancelar (o en el motivo, si se pide) y Escape cancela.
 */
@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, ModalFocusDirective],
  template: `
    @for (question of pending(); track question) {
      <!-- z: sobre los paneles de PrimeNG, que empiezan en 1000. stopPropagation: si hay un drawer
           abierto debajo, Escape cierra solo la pregunta. -->
      <div
        class="fixed inset-0 z-[1300] flex items-center justify-center bg-[var(--overlay-backdrop)] p-4"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-message"
        appModalFocus
        (keydown.escape)="$event.stopPropagation(); modal.cancel()"
      >
        <div class="flex w-full max-w-sm flex-col gap-6 rounded-xl bg-surface p-6 shadow-lg">
          <div class="flex items-start gap-4">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
              [class]="look().classes"
            >
              <app-icon [name]="look().icon" [size]="20" [ariaHidden]="true" />
            </div>
            <div class="flex flex-col gap-1">
              <h2 id="confirm-modal-title" class="m-0 text-lg font-semibold text-text-primary">
                {{ question.title }}
              </h2>
              <p
                id="confirm-modal-message"
                class="m-0 whitespace-pre-line text-sm text-text-secondary"
              >
                {{ question.message }}
              </p>
            </div>
          </div>

          @if (question.reason; as reason) {
            <div class="flex flex-col gap-1.5">
              <label for="confirm-modal-reason" class="field-label">{{ reason.label }}</label>
              <textarea
                #reasonInput
                id="confirm-modal-reason"
                rows="3"
                required
                class="field-input"
                [placeholder]="reason.placeholder ?? ''"
                [value]="modal.reason()"
                (input)="modal.setReason(reasonInput.value)"
              ></textarea>
              @if ((reason.minLength ?? 1) > 1) {
                <p class="m-0 text-xs text-text-muted">Al menos {{ reason.minLength }} caracteres.</p>
              }
            </div>
          }

          <div class="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              class="btn-secondary"
              data-llm-action="confirm-modal-cancel"
              (click)="modal.cancel()"
            >
              {{ question.cancelLabel }}
            </button>
            <button
              type="button"
              [class]="question.severity === 'danger' ? 'btn-danger-solid' : 'btn-primary'"
              [disabled]="!modal.reasonValid()"
              data-llm-action="confirm-modal-accept"
              (click)="modal.accept()"
            >
              {{ question.confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmModalComponent {
  protected readonly modal = inject(ConfirmModalService);

  /**
   * La pregunta abierta, como lista de cero o una. Con `@if`, dos preguntas seguidas compartirían el
   * mismo botón y un Enter repetido confirmaría la segunda sin leerla.
   */
  protected readonly pending = computed(() => {
    const question = this.modal.config();
    return question ? [question] : [];
  });

  protected readonly look = computed(() => LOOK[this.modal.config()?.severity ?? 'secondary']);
}
