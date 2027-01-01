import { computed, Directive, input, model, signal } from '@angular/core';
import type { ControlValueAccessor } from '@angular/forms';

/**
 * Base de un campo propio: lo que hace falta para que sirva en un formulario (`formControlName`,
 * `ngModel`) y también suelto, con `[value]` y `(valueChange)`. La usan `app-select` y `app-segmented`.
 *
 * El campo la extiende, se registra como `NG_VALUE_ACCESSOR`, llama a `commit()` cuando la persona
 * elige y a `onTouched()` cuando sale.
 */
@Directive()
export abstract class FieldControlDirective<T> implements ControlValueAccessor {
  readonly value = model<T | null>(null);
  readonly disabled = input<boolean>(false);

  private readonly disabledByForm = signal(false);
  protected readonly isDisabled = computed(() => this.disabled() || this.disabledByForm());

  private onChange: (value: T | null) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  protected commit(value: T | null): void {
    this.value.set(value);
    this.onChange(value);
  }

  writeValue(value: T | null): void {
    this.value.set(value ?? null);
  }

  registerOnChange(fn: (value: T | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabledByForm.set(disabled);
  }
}
