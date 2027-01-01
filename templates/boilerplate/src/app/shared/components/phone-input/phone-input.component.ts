import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { IconComponent } from '@shared/components/icon/icon.component';
import { ClickOutsideDirective } from '@core/directives/click-outside.directive';
import { DIAL_CODES, normalizePhone, validatePhone, type DialCode } from '@core/utils/phone.utils';

/** Prefijos con código, del más largo al más corto: "+591" se reconoce antes que "+59…". */
const DIAL_CODES_BY_LENGTH = DIAL_CODES.filter((d) => d.dialCode).sort(
  (a, b) => b.dialCode.length - a.dialCode.length,
);

/**
 * Teléfono con prefijo de país. Emite el número en E.164 (`+56912345678`), o `''` si está
 * vacío. Al recibir un valor E.164 lo separa en prefijo y dígitos.
 *
 * El prefijo se elige de una lista propia (código de país en texto, sin banderas: no
 * dependen de una fuente de íconos y un lector de pantalla las lee igual). Escape o un clic
 * fuera la cierran. El feedback aparece al salir del campo, como en `app-email-input`.
 *
 * @example
 * <app-phone-input id="contact-phone" [value]="phone()" (valueChange)="phone.set($event)" />
 */
@Component({
  selector: 'app-phone-input',
  standalone: true,
  imports: [IconComponent, ClickOutsideDirective],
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

      <div class="flex gap-2">
        <div
          class="relative"
          appClickOutside
          [clickOutsideEnabled]="dropdownOpen()"
          (clickOutside)="dropdownOpen.set(false)"
          (keydown.escape)="dropdownOpen.set(false)"
        >
          <button
            type="button"
            class="field-input flex w-auto cursor-pointer items-center gap-1.5 whitespace-nowrap"
            (click)="toggleDropdown()"
            [attr.aria-label]="countryTag(selectedDialCode()) + ' ' + selectedDialCode().dialCode + ', prefijo de ' + selectedDialCode().label"
            [attr.aria-expanded]="dropdownOpen()"
            aria-haspopup="listbox"
            data-llm-action="toggle-dial-code-dropdown"
          >
            <span class="micro-label">{{ countryTag(selectedDialCode()) }}</span>
            <span>{{ selectedDialCode().dialCode }}</span>
            <app-icon name="chevron-down" [size]="14" [ariaHidden]="true" />
          </button>

          @if (dropdownOpen()) {
            <div
              class="absolute left-0 top-full z-50 mt-1 max-h-60 min-w-52 overflow-y-auto rounded-xl border border-border-default bg-surface shadow-lg"
              role="listbox"
              aria-label="Seleccionar prefijo de país"
            >
              @for (code of dialCodes; track code.countryCode) {
                <button
                  type="button"
                  role="option"
                  class="dial-option flex w-full cursor-pointer items-center gap-2.5 border-none bg-transparent px-3 py-2.5 text-left text-text-primary"
                  [class.dial-option--selected]="code.dialCode === dialCode()"
                  [attr.aria-selected]="code.dialCode === dialCode()"
                  (click)="selectDialCode(code.dialCode)"
                >
                  <span class="micro-label w-8">{{ countryTag(code) }}</span>
                  <span class="flex-1 truncate text-sm">{{ code.label }}</span>
                  <span class="shrink-0 font-mono text-xs text-text-muted">{{ code.dialCode }}</span>
                </button>
              }
            </div>
          }
        </div>

        <input
          [id]="id()"
          [name]="id()"
          type="tel"
          inputmode="numeric"
          class="field-input flex-1"
          [class.field-input--invalid]="showFeedback() && !isValid()"
          [class.field-input--valid]="showFeedback() && isValid()"
          [value]="digits()"
          (input)="onDigitsInput($any($event.target).value)"
          (keydown)="onKeyDown($event)"
          (blur)="onBlur()"
          [placeholder]="placeholder()"
          autocomplete="tel-national"
          data-llm-description="Phone number input with country dial code"
          [attr.aria-required]="required()"
          [attr.aria-invalid]="showFeedback() && !isValid()"
          [attr.aria-describedby]="feedbackId()"
        />
      </div>

      @if (showFeedback() && !isValid()) {
        <p [id]="feedbackId()" class="field-error m-0" role="alert">
          <app-icon name="alert-circle" [size]="12" [ariaHidden]="true" />
          Número incompleto: revisá el formato ({{ placeholder() }})
        </p>
      } @else if (showFeedback() && isValid()) {
        <p [id]="feedbackId()" class="field-success m-0">
          <app-icon name="check-circle" [size]="12" [ariaHidden]="true" />
          Número válido
        </p>
      } @else {
        <p [id]="feedbackId()" class="field-hint m-0">Formato: {{ placeholder() }}</p>
      }
    </div>
  `,
  styles: [
    `
      .dial-option:hover {
        background: var(--bg-subtle);
      }
      .dial-option--selected {
        background: color-mix(in srgb, var(--ds-brand) 8%, transparent);
        font-weight: var(--font-semibold);
      }
    `,
  ],
})
export class PhoneInputComponent {
  /** Número en E.164 (`+56912345678`) o vacío. */
  readonly value = input<string>('');
  readonly id = input<string>('phone');
  readonly label = input<string>('Teléfono');
  readonly required = input<boolean>(false);
  /** Prefijo inicial cuando el valor llega vacío. Por defecto, el primero de `DIAL_CODES`. */
  readonly defaultDialCode = input<string>(DIAL_CODES[0].dialCode);
  /** Muestra el feedback sin esperar el blur (ej. al intentar enviar el formulario). */
  readonly forceDirty = input<boolean>(false);
  readonly valueChange = output<string>();

  protected readonly dialCodes: DialCode[] = DIAL_CODES;

  /** `null` = la persona todavía no eligió: manda `defaultDialCode`. */
  private readonly chosenDialCode = signal<string | null>(null);
  protected readonly dialCode = computed(() => this.chosenDialCode() ?? this.defaultDialCode());
  protected readonly digits = signal('');
  protected readonly blurred = signal(false);
  protected readonly dropdownOpen = signal(false);

  readonly isValid = computed(() => validatePhone(this.digits(), this.dialCode()));
  readonly e164Value = computed(() => normalizePhone(this.digits(), this.dialCode()));
  readonly showFeedback = computed(() => this.blurred() || this.forceDirty());

  readonly selectedDialCode = computed(
    () => this.dialCodes.find((d) => d.dialCode === this.dialCode()) ?? this.dialCodes[0],
  );
  readonly placeholder = computed(() => this.selectedDialCode().placeholder);
  protected readonly feedbackId = computed(() => `${this.id()}-feedback`);

  constructor() {
    // Valor que llega de afuera (edición de un registro, reset del formulario): se separa en
    // prefijo y dígitos. Lo que el propio componente emitió no se vuelve a parsear.
    effect(() => {
      const incoming = this.value();
      if (!incoming) {
        this.digits.set('');
        return;
      }
      if (incoming === this.e164Value()) return;
      const code = DIAL_CODES_BY_LENGTH.find((d) => incoming.startsWith(d.dialCode));
      if (code) {
        this.chosenDialCode.set(code.dialCode);
        this.digits.set(incoming.slice(code.dialCode.length).replace(/\D/g, ''));
      } else {
        this.digits.set(incoming.replace(/\D/g, '').slice(0, 15));
      }
    });
  }

  protected countryTag(code: DialCode): string {
    return code.countryCode === 'OTHER' ? '—' : code.countryCode;
  }

  protected toggleDropdown(): void {
    this.dropdownOpen.update((open) => !open);
  }

  selectDialCode(dialCode: string): void {
    this.chosenDialCode.set(dialCode);
    this.dropdownOpen.set(false);
    this.emit();
  }

  onDigitsInput(raw: string): void {
    this.digits.set(raw.replace(/\D/g, ''));
    this.emit();
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey) return;
    const allowed = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Home', 'End'];
    if (allowed.includes(event.key) || /^\d$/.test(event.key)) return;
    event.preventDefault();
  }

  protected onBlur(): void {
    this.blurred.set(true);
  }

  private emit(): void {
    this.valueChange.emit(this.digits() ? this.e164Value() : '');
  }
}
