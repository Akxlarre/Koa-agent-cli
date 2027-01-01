import { ChangeDetectionStrategy, Component, forwardRef, input, model } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import type { SelectOption } from '@core/models/select.model';
import { FieldControlDirective } from '@core/directives/field-control.directive';

let nextId = 0;

/**
 * SegmentedComponent — elegir una de pocas opciones cortas, todas a la vista (ej: claro, oscuro, sistema).
 *
 * Sirve en un formulario o suelto, como `app-select`, que es para más opciones o más largas. Para cambiar
 * lo que se ve en la pantalla está `app-tabs`.
 *
 * @example
 * <p id="tema">Tema</p>
 * <app-segmented ariaLabelledBy="tema" [options]="temas" [value]="tema()" (valueChange)="cambiar($event)" />
 */
@Component({
  selector: 'app-segmented',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SegmentedComponent), multi: true },
  ],
  host: {
    role: 'radiogroup',
    '[attr.aria-label]': 'ariaLabel()',
    '[attr.aria-labelledby]': 'ariaLabelledBy()',
    '(focusout)': 'onTouched()',
  },
  template: `
    @for (option of options(); track option.value) {
      <label>
        <input
          type="radio"
          class="sr-only"
          [name]="name"
          [checked]="option.value === value()"
          [disabled]="option.disabled || isDisabled()"
          (change)="commit(option.value)"
        />
        <span>{{ option.label }}</span>
      </label>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 9px;
      max-width: 100%;
      padding: 5px;
      overflow-x: auto;
      border-radius: var(--radius-lg);
      background: var(--bg-subtle);
      scrollbar-width: none;
    }

    label {
      position: relative;
      flex-shrink: 0;
      cursor: pointer;
      user-select: none;
    }

    span {
      display: block;
      padding: 0.3125rem var(--space-4);
      border-radius: var(--radius-md);
      color: var(--text-muted);
      font-size: var(--text-sm);
      font-weight: var(--font-medium);
      line-height: var(--leading-normal);
      transition:
        color 0.2s,
        background-color 0.2s;
    }

    label:hover input:enabled + span {
      color: var(--text-primary);
    }

    input:checked + span {
      background: var(--bg-surface);
      color: var(--text-primary);
      box-shadow: var(--shadow-sm);
    }

    input:focus-visible + span {
      outline: 2px solid var(--brand-strong);
      outline-offset: -2px;
    }

    input:disabled + span {
      opacity: 0.6;
      cursor: not-allowed;
    }
  `,
})
export class SegmentedComponent<T = string> extends FieldControlDirective<T | null> {
  readonly value = model<T | null>(null);
  protected readonly empty = null;

  readonly options = input.required<readonly SelectOption<T>[]>();
  readonly ariaLabel = input<string | null>(null);
  readonly ariaLabelledBy = input<string | null>(null);

  protected readonly name = `segmented-${nextId++}`;
}
