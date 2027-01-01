import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  forwardRef,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { FieldControlDirective } from '@core/directives/field-control.directive';
import { FloatingPanelDirective } from '@core/directives/floating-panel.directive';
import { CalendarComponent } from '@shared/components/calendar/calendar.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { dateToText, maskDateText, nextDateMaskInput, parseDateText } from './date-mask';

/**
 * Campo de fecha: se escribe como dd/mm/aaaa o se elige en el calendario.
 *
 * Entra y sale como `YYYY-MM-DD`, nunca como `Date`: el día lo eligió la persona, así que no tiene zona
 * que convertir (ARCH-32). Mientras lo escrito no sea una fecha posible vale `''`, y al salir lo avisa.
 *
 * @example
 * <app-date-input id="due-date" label="Vencimiento" [value]="due()" (valueChange)="due.set($event)" />
 * <app-date-input id="due-date" label="Vencimiento" formControlName="dueDate" />
 */
@Component({
  selector: 'app-date-input',
  standalone: true,
  imports: [CalendarComponent, FloatingPanelDirective, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DateInputComponent), multi: true },
  ],
  // Sin esto, id="…" queda también en este elemento, y la etiqueta apunta acá en vez de al campo.
  host: { '[attr.id]': 'null', '(focusout)': 'onFocusOut($event)' },
  template: `
    @if (label()) {
      <label class="field-label mb-1" [id]="id() + '-label'" [attr.for]="inline() ? null : id()">
        {{ label() }}
        @if (required()) {
          <span class="text-error" aria-hidden="true">*</span>
        }
      </label>
    }
    @if (inline()) {
      <div class="inline" role="group" [attr.aria-labelledby]="label() ? id() + '-label' : null">
        <app-calendar [value]="value()" [min]="min()" [max]="max()" (valueChange)="commit($event)" />
      </div>
    } @else {
      <div #field class="field" [class.field--open]="open()">
        <input
          #box
          type="text"
          inputmode="numeric"
          autocomplete="off"
          class="field-input"
          [class.field-input--invalid]="invalid() || problem()"
          [id]="id()"
          [value]="text()"
          [placeholder]="placeholder()"
          [disabled]="isDisabled()"
          [readOnly]="readonlyInput()"
          [attr.aria-required]="required() || null"
          [attr.aria-invalid]="invalid() || !!problem() || null"
          [attr.aria-describedby]="problem() ? id() + '-problem' : describedBy()"
          data-llm-description="date input, dd/mm/yyyy"
          (click)="show(false)"
          (keydown)="onKeydown($event)"
          (input)="onInput($event)"
        />
        <button
          #toggle
          type="button"
          class="toggle"
          [disabled]="isDisabled()"
          aria-haspopup="dialog"
          [attr.aria-expanded]="open()"
          aria-label="Elegir fecha"
          data-llm-action="open-calendar"
          (click)="open() ? close() : show(true)"
        >
          <app-icon name="calendar" [size]="16" [ariaHidden]="true" />
        </button>
      </div>
      @if (problem(); as message) {
        <p [id]="id() + '-problem'" class="field-error m-0 mt-1.5" role="alert">
          <app-icon name="alert-circle" [size]="12" [ariaHidden]="true" />
          {{ message }}
        </p>
      }
      @if (open()) {
        <div
          #panel
          class="panel"
          role="dialog"
          aria-label="Calendario"
          [style.min-width.px]="field.offsetWidth"
          [appFloatingPanel]="field"
          animate.leave="is-leaving"
          (shown)="onShown()"
          (dismissed)="close()"
        >
          <app-calendar [value]="value()" [min]="min()" [max]="max()" (valueChange)="pick($event)" />
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .field {
      display: flex;
    }

    .field .field-input {
      flex: 1;
      min-width: 0;
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }

    .field .field-input:hover:enabled {
      border-color: var(--border-strong);
    }

    .field .field-input:focus:enabled,
    .field--open .field-input:enabled {
      border-color: var(--input-border-focus);
      box-shadow: var(--input-shadow-focus-neutral);
    }

    .field .field-input--invalid:enabled {
      border-color: var(--input-border-error);
    }

    .toggle {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      padding: 0;
      border: 1px solid var(--input-border-default);
      border-inline-start: none;
      border-radius: 0 var(--input-radius) var(--input-radius) 0;
      background: var(--input-bg);
      color: var(--text-secondary);
      cursor: pointer;
      transition: background-color 0.2s;
    }

    .toggle:hover:enabled,
    .field--open .toggle {
      background: color-mix(in srgb, var(--text-primary) 8%, var(--input-bg));
    }

    .toggle:disabled {
      opacity: var(--input-disabled-opacity);
      cursor: not-allowed;
    }

    .toggle:focus-visible {
      outline: 2px solid var(--brand-strong);
      outline-offset: 2px;
    }

    .panel,
    .inline {
      padding: var(--space-3);
    }

    .inline {
      display: inline-block;
      max-width: 100%;
      overflow-x: auto;
      border: 1px solid var(--border-default);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
    }
  `,
})
export class DateInputComponent extends FieldControlDirective<string> {
  /** Fecha `YYYY-MM-DD`, o `''` si no hay. */
  readonly value = model<string>('');
  protected readonly empty = '';

  readonly label = input<string>('');
  readonly id = input<string>('date');
  readonly required = input<boolean>(false);
  /** El calendario siempre a la vista, sin el campo para escribir. */
  readonly inline = input<boolean>(false);
  /** Impide tipear: solo se elige en el calendario. */
  readonly readonlyInput = input<boolean>(false);
  /** Límites `YYYY-MM-DD`, inclusivos. */
  readonly min = input<string>('');
  readonly max = input<string>('');
  readonly placeholder = input<string>('dd/mm/aaaa');
  /** Borde de error, para lo que decida el formulario. Una fecha imposible la avisa el campo solo. */
  readonly invalid = input<boolean>(false);
  /** El `id` del mensaje de error o de ayuda. */
  readonly describedBy = input<string | null>(null);

  protected readonly open = signal(false);
  /** Lo escrito que todavía no es una fecha, y el valor con el que convive: si cambia, ya no vale. */
  private readonly draft = signal<{ text: string; value: string } | null>(null);
  private readonly left = signal(false);

  protected readonly text = computed(() => {
    const draft = this.draft();
    return draft && draft.value === this.value() ? draft.text : dateToText(this.value());
  });
  /** Por qué lo escrito no sirve. Recién al salir del campo: antes está a medio escribir. */
  protected readonly problem = computed(() => {
    if (!this.left() || this.value() !== '' || this.text() === '') return '';
    const date = parseDateText(this.text());
    if (!date) return 'Esa fecha no existe. Escríbela como dd/mm/aaaa.';
    return date < this.min()
      ? `Tiene que ser desde el ${dateToText(this.min())}.`
      : `Tiene que ser hasta el ${dateToText(this.max())}.`;
  });

  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private readonly toggle = viewChild<ElementRef<HTMLElement>>('toggle');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly calendar = viewChild(CalendarComponent);
  /** Abierto desde el botón o el teclado, el foco pasa al calendario; desde el campo, se sigue escribiendo. */
  private moveFocus = false;

  override writeValue(value: string | null): void {
    this.draft.set(null);
    super.writeValue(value);
  }

  protected show(moveFocus: boolean): void {
    if (this.isDisabled()) return;
    this.moveFocus = moveFocus;
    if (this.open() && moveFocus) this.calendar()?.focus();
    this.open.set(true);
  }

  protected onShown(): void {
    if (this.moveFocus) this.calendar()?.focus();
  }

  protected close(): void {
    // El panel se va con el foco adentro: sin esto, el teclado quedaría en el principio de la página.
    if (this.panel()?.nativeElement.contains(document.activeElement)) {
      this.toggle()?.nativeElement.focus({ preventScroll: true });
    }
    this.open.set(false);
  }

  protected pick(date: string): void {
    this.draft.set(null);
    this.commit(date);
    this.close();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      return this.show(true);
    }
    if (this.readonlyInput() || event.ctrlKey || event.metaKey || event.altKey) return;
    const box = this.box()!.nativeElement;
    const start = box.selectionStart ?? box.value.length;
    const next = nextDateMaskInput(box.value, start, box.selectionEnd ?? start, event.key);
    if (next === 'allow') return;
    event.preventDefault();
    if (next === 'block') return;
    box.value = next.value;
    box.setSelectionRange(next.caret, next.caret);
    this.read(next.value);
  }

  protected onInput(event: Event): void {
    const box = this.box()!.nativeElement;
    const inserted = (event as InputEvent).inputType?.startsWith('insert') ?? false;
    // En el medio no se toca: movería el cursor mientras corrige.
    if (inserted && box.selectionStart === box.value.length) box.value = maskDateText(box.value);
    this.read(box.value);
  }

  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if ((event.currentTarget as HTMLElement).contains(next)) return;
    // `null`: cambió de ventana, o tocó algo que no recibe foco. Lo segundo lo cierra el panel.
    if (next) this.open.set(false);
    this.left.set(true);
    this.onTouched();
  }

  /** Cada letra: el formulario se entera al completarla, no al salir. */
  private read(text: string): void {
    const date = parseDateText(text);
    const allowed = date !== null && !(this.min() && date < this.min()) && !(this.max() && date > this.max());
    this.left.set(false);
    this.commit(allowed ? date : '');
    this.draft.set({ text, value: this.value() });
  }
}
