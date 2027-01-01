import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '@shared/components/icon/icon.component';
import { normalizeEmail, validateEmail } from '@core/utils/validation.utils';

/**
 * Campo de correo con validación de formato al salir del campo.
 *
 * Dumb: emite el valor normalizado (`valueChange`) y no guarda estado de negocio.
 * El feedback aparece recién al salir del campo (o con `forceDirty` al enviar):
 * marcar en rojo mientras la persona todavía escribe es hostil.
 *
 * @example
 * <app-email-input id="contact-email" [value]="email()" (valueChange)="email.set($event)" [required]="true" />
 */
@Component({
  selector: 'app-email-input',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Sin esto, id="…" queda también en este elemento, y la etiqueta apunta acá en vez de al campo.
  host: { '[attr.id]': 'null' },
  template: `
    <div class="flex flex-col gap-1.5">
      <label class="field-label" [for]="id()">
        {{ label() }}
        @if (required()) {
          <span class="text-error" aria-hidden="true">*</span>
        }
      </label>

      <input
        [id]="id()"
        [name]="id()"
        type="email"
        class="field-input"
        [class.field-input--invalid]="showFeedback() && !isValid()"
        [class.field-input--valid]="showFeedback() && isValid()"
        [ngModel]="value()"
        (ngModelChange)="valueChange.emit($event)"
        (blur)="onBlur($any($event.target).value)"
        [placeholder]="placeholder()"
        autocomplete="email"
        data-llm-description="Email address input with format validation"
        [attr.aria-required]="required()"
        [attr.aria-invalid]="showFeedback() && !isValid()"
        [attr.aria-describedby]="feedbackId()"
      />

      @if (showFeedback() && !isValid()) {
        <p [id]="feedbackId()" class="field-error m-0" role="alert">
          <app-icon name="alert-circle" [size]="12" [ariaHidden]="true" />
          Correo inválido: revisá que tenga la forma nombre&#64;dominio.com
        </p>
      } @else if (showFeedback() && isValid()) {
        <p [id]="feedbackId()" class="field-success m-0">
          <app-icon name="check-circle" [size]="12" [ariaHidden]="true" />
          Correo válido
        </p>
      } @else {
        <p [id]="feedbackId()" class="field-hint m-0">Formato: nombre&#64;dominio.com</p>
      }
    </div>
  `,
})
export class EmailInputComponent {
  readonly value = input.required<string>();
  readonly id = input<string>('email');
  readonly label = input<string>('Correo');
  readonly required = input<boolean>(false);
  readonly placeholder = input<string>('nombre@ejemplo.com');
  /** Muestra el feedback sin esperar el blur (ej. al intentar enviar el formulario). */
  readonly forceDirty = input<boolean>(false);
  readonly valueChange = output<string>();

  protected readonly blurred = signal(false);

  readonly isValid = computed(() => validateEmail(this.value()));
  readonly showFeedback = computed(() => this.blurred() || this.forceDirty());
  protected readonly feedbackId = computed(() => `${this.id()}-feedback`);

  protected onBlur(nativeValue?: string): void {
    this.blurred.set(true);
    this.valueChange.emit(normalizeEmail(nativeValue || this.value()));
  }
}
