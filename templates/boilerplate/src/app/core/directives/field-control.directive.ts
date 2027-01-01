import { computed, Directive, input, type ModelSignal, signal } from '@angular/core';
import type { ControlValueAccessor } from '@angular/forms';

/**
 * Base de un campo propio: lo que hace falta para que sirva en un formulario (`formControlName`,
 * `ngModel`) y también suelto, con `[value]` y `(valueChange)`. La usan `app-select`,
 * `app-segmented` y `app-date-input`.
 *
 * El campo la extiende, dice cuál es su valor vacío, se registra como `NG_VALUE_ACCESSOR`, llama a `commit()` cuando la persona
 * elige y a `onTouched()` cuando sale.
 */
@Directive()
export abstract class FieldControlDirective<V> implements ControlValueAccessor {
  abstract readonly value: ModelSignal<V>;
  /** Lo que queda cuando el formulario se limpia. */
  protected abstract readonly empty: V;
  readonly disabled = input<boolean>(false);

  private readonly disabledByForm = signal(false);
  protected readonly isDisabled = computed(() => this.disabled() || this.disabledByForm());

  private onChange: (value: V) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  protected commit(value: V): void {
    this.value.set(value);
    this.onChange(value);
  }

  writeValue(value: V | null): void {
    this.value.set(value ?? this.empty);
  }

  registerOnChange(fn: (value: V) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabledByForm.set(disabled);
  }
}
