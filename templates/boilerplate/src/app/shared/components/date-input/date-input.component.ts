import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePickerModule } from 'primeng/datepicker';
import { calendarDateToIso, isoToCalendarDate } from '@core/utils/app-time.utils';
import { nextDateMaskInput } from './date-mask';

/**
 * Fecha de calendario (`YYYY-MM-DD`) con `p-datepicker` y máscara dd/mm/aaaa al tipear.
 *
 * Entra y sale como ISO de calendario, nunca como `Date`: el día lo eligió la persona, así
 * que no tiene zona que convertir (ARCH-32). La conversión pasa por `app-time.utils`.
 *
 * @example
 * <app-date-input id="due-date" label="Vencimiento" [value]="due()" (valueChange)="due.set($event)" />
 */
@Component({
  selector: 'app-date-input',
  standalone: true,
  imports: [FormsModule, DatePickerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Sin esto, id="…" queda también en este elemento, y la etiqueta apunta acá en vez de al campo.
  host: { '[attr.id]': 'null' },
  template: `
    @if (label()) {
      <label class="field-label mb-1" [attr.for]="id()">
        {{ label() }}
        @if (required()) {
          <span class="text-error" aria-hidden="true">*</span>
        }
      </label>
    }
    <p-datepicker
      [inputId]="id()"
      [ngModel]="dateValue()"
      (ngModelChange)="onDateChange($event)"
      dateFormat="dd/mm/yy"
      [showIcon]="true"
      [inline]="inline()"
      [readonlyInput]="readonlyInput()"
      [style]="{ width: '100%' }"
      [placeholder]="placeholder()"
      [minDate]="minDate()"
      [maxDate]="maxDate()"
      [disabled]="disabled()"
      [attr.aria-required]="required() || null"
      data-llm-description="date picker input"
    />
  `,
})
export class DateInputComponent {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Fecha `YYYY-MM-DD`, o `''` si no hay. */
  readonly value = input.required<string>();
  readonly label = input<string>('');
  readonly id = input<string>('date');
  readonly required = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly inline = input<boolean>(false);
  /** Impide tipear: solo se elige en el calendario. */
  readonly readonlyInput = input<boolean>(false);
  /** Límites `YYYY-MM-DD`, inclusivos. */
  readonly min = input<string>('');
  readonly max = input<string>('');
  readonly placeholder = input<string>('dd/mm/aaaa');

  readonly valueChange = output<string>();

  protected readonly minDate = computed(() => isoToCalendarDate(this.min()));
  protected readonly maxDate = computed(() => isoToCalendarDate(this.max()));
  protected readonly dateValue = computed(() => isoToCalendarDate(this.value()));

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const nativeInput = this.el.nativeElement.querySelector('input');
      if (!nativeInput) return;
      const onKeydown = (e: KeyboardEvent) => this.mask(e, nativeInput);
      nativeInput.addEventListener('keydown', onKeydown);
      destroyRef.onDestroy(() => nativeInput.removeEventListener('keydown', onKeydown));
    });
  }

  protected onDateChange(date: Date | null): void {
    this.valueChange.emit(date ? calendarDateToIso(date) : '');
  }

  /** Solo dígitos, con las barras puestas solas después del día y del mes. */
  private mask(e: KeyboardEvent, inp: HTMLInputElement): void {
    if (this.readonlyInput() || e.ctrlKey || e.metaKey) return;
    const pos = inp.selectionStart ?? inp.value.length;
    const end = inp.selectionEnd ?? pos;
    const next = nextDateMaskInput(inp.value, pos, end, e.key);
    if (next === 'allow') return;
    e.preventDefault();
    if (next === 'block') return;
    inp.value = next.value;
    inp.setSelectionRange(next.caret, next.caret);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
