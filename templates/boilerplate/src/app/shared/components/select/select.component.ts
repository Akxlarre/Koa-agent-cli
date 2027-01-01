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
import type { SelectOption } from '@core/models/select.model';
import { FieldControlDirective } from '@core/directives/field-control.directive';
import { FloatingPanelDirective } from '@core/directives/floating-panel.directive';
import { filterBySearch, normalizeSearchText } from '@core/utils/search-filter.utils';
import { IconComponent } from '@shared/components/icon/icon.component';

/** Con el buscador, cuántas se dibujan a la vez: con miles, abrir la lista se trabaría. */
const MAX_VISIBLE = 100;
/** Cuánto esperar la próxima letra antes de empezar otra palabra, al escribir sin buscador. */
const TYPING_PAUSE = 500;

let nextId = 0;

/**
 * SelectComponent — elegir una opción de una lista.
 *
 * Sirve en un formulario (`formControlName`, `ngModel`) o suelto, con `[value]` y `(valueChange)`.
 * `id` va al campo, para el `for` de su `<label>`; sin etiqueta a la vista, `ariaLabel`.
 *
 * Con el teclado: flechas, Inicio, Fin y Enter; escribir salta a la que empieza así. Con más opciones
 * de las que se leen de un vistazo, `searchable` pone un buscador.
 *
 * @example
 * <label class="field-label" for="cliente">Cliente</label>
 * <app-select id="cliente" formControlName="clienteId" [options]="clientes()" [searchable]="true" placeholder="Elige un cliente" />
 */
@Component({
  selector: 'app-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FloatingPanelDirective, IconComponent],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectComponent), multi: true },
  ],
  // Sin esto, id="…" queda también en este elemento, y la etiqueta apunta acá en vez de al campo.
  host: { '[attr.id]': 'null' },
  template: `
    <button
      #trigger
      type="button"
      role="combobox"
      class="field-input trigger"
      [class.field-input--invalid]="invalid()"
      [class.trigger--open]="open()"
      [id]="id()"
      [disabled]="isDisabled()"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="open() ? listId : null"
      [attr.aria-activedescendant]="activeId()"
      [attr.aria-label]="ariaLabel()"
      [attr.aria-required]="required() || null"
      [attr.aria-invalid]="invalid() || null"
      [attr.aria-describedby]="describedBy()"
      (click)="toggle()"
      (keydown)="onKeydown($event)"
      (blur)="onBlur()"
    >
      <span class="min-w-0 flex-1 truncate" [class.trigger__placeholder]="!selected()">{{
        selected()?.label ?? (placeholder() || '\u00a0')
      }}</span>
      <span class="trigger__arrow" [class.trigger__arrow--clearable]="canClear()">
        <app-icon name="chevron-down" [size]="20" [ariaHidden]="true" />
      </span>
    </button>
    @if (canClear()) {
      <button
        type="button"
        class="clear tap-area"
        [attr.aria-label]="'Quitar ' + selected()!.label"
        data-llm-action="clear-selection"
        (click)="clear()"
      >
        <app-icon name="x" [size]="20" [ariaHidden]="true" />
      </button>
    }

    @if (open()) {
      <div
        class="panel"
        [style.min-width.px]="trigger.offsetWidth"
        [appFloatingPanel]="trigger"
        animate.leave="is-leaving"
        (shown)="onShown()"
        (dismissed)="close()"
      >
        @if (searchable()) {
          <div class="p-1 pb-0">
            <input
              #search
              type="text"
              role="combobox"
              class="field-input"
              placeholder="Buscar"
              autocomplete="off"
              [value]="query()"
              aria-label="Buscar"
              aria-expanded="true"
              aria-autocomplete="list"
              [attr.aria-controls]="listId"
              [attr.aria-activedescendant]="activeId()"
              data-llm-description="filters the options of this dropdown"
              (input)="onSearch($any($event.target).value)"
              (keydown)="onKeydown($event)"
            />
          </div>
        }
        <div #list class="list" role="listbox" [id]="listId" [attr.aria-label]="ariaLabel() ?? 'Opciones'">
          @for (option of visible(); track $index) {
            <div
              role="option"
              class="option"
              [id]="optionId($index)"
              [class.option--active]="$index === active()"
              [attr.aria-selected]="option === selected()"
              [attr.aria-disabled]="option.disabled ? 'true' : null"
              (mousedown)="$event.preventDefault()"
              (click)="choose(option)"
            >
              <span class="block truncate">{{ option.label }}</span>
              @if (option.hint) {
                <span class="block truncate text-xs text-text-muted">{{ option.hint }}</span>
              }
            </div>
          }
        </div>
        @if (note(); as text) {
          <p class="m-0 px-4 pb-3 pt-1 text-sm text-text-muted" role="status">{{ text }}</p>
        }
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      min-width: 0;
    }

    .trigger {
      display: flex;
      align-items: center;
      height: 100%;
      padding-inline-end: 0;
      text-align: start;
      cursor: pointer;
      user-select: none;
    }

    .trigger:hover:enabled {
      border-color: var(--border-strong);
    }

    .trigger:focus:enabled,
    .trigger--open:enabled,
    .trigger--open:hover:enabled {
      border-color: var(--input-border-focus);
      box-shadow: var(--input-shadow-focus-neutral);
    }

    .trigger.field-input--invalid:enabled {
      border-color: var(--input-border-error);
    }

    .trigger__placeholder {
      color: var(--input-placeholder);
    }

    .trigger__arrow {
      display: flex;
      flex-shrink: 0;
      justify-content: center;
      width: 2.5rem;
      color: var(--text-muted);
    }

    .trigger__arrow--clearable {
      margin-inline-start: 1.75rem;
    }

    .clear {
      position: absolute;
      inset-block: 0;
      inset-inline-end: 2.5rem;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 1.5rem;
      height: 1.5rem;
      margin-block: auto;
      padding: 0;
      border: none;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;
    }

    .clear:hover {
      color: var(--text-primary);
    }

    .panel {
      max-width: calc(100vw - 2 * var(--space-4));
      font-size: var(--input-font-size);
    }

    .list {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 2px;
      max-height: 15rem;
      padding: var(--space-1);
      overflow-y: auto;
    }

    .option {
      flex-shrink: 0;
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-sm);
      cursor: pointer;
      user-select: none;
    }

    /* En alto contraste no hay fondos: ahí este borde marca dónde está el teclado. */
    .option--active {
      outline: 2px solid transparent;
      outline-offset: -2px;
    }

    .option--active,
    .option:not([aria-disabled]):hover {
      background: var(--bg-subtle);
    }

    .option[aria-selected='true'] {
      background: var(--color-primary-muted);
      color: var(--brand-strong);
    }

    .option[aria-disabled] {
      opacity: 0.6;
      cursor: default;
    }
  `,
})
export class SelectComponent<T = string> extends FieldControlDirective<T | null> {
  readonly value = model<T | null>(null);
  protected readonly empty = null;

  readonly options = input.required<readonly SelectOption<T>[]>();
  readonly id = input<string | null>(null);
  readonly placeholder = input<string>('');
  /** Para un lector de pantalla, cuando no hay un `<label>` a la vista. */
  readonly ariaLabel = input<string | null>(null);
  /** Un buscador arriba de la lista. */
  readonly searchable = input<boolean>(false);
  /** Una X para volver a dejarlo vacío. */
  readonly clearable = input<boolean>(false);
  readonly required = input<boolean>(false);
  /** Borde de error. El mensaje va debajo, como en los demás campos. */
  readonly invalid = input<boolean>(false);
  /** El `id` del mensaje de error o de ayuda. */
  readonly describedBy = input<string | null>(null);

  protected readonly open = signal(false);
  /** La marcada con el teclado, en `visible()`. */
  protected readonly active = signal(-1);
  protected readonly query = signal('');

  protected readonly listId = `select-${nextId++}`;

  protected readonly selected = computed(
    () => this.options().find((option) => option.value === this.value()) ?? null,
  );
  protected readonly canClear = computed(
    () => this.clearable() && !this.isDisabled() && this.selected() !== null && this.value() !== null,
  );

  private readonly matches = computed(() =>
    filterBySearch([...this.options()], this.query(), (option) => [option.label, option.hint]),
  );
  protected readonly visible = computed(() =>
    this.searchable() ? this.matches().slice(0, MAX_VISIBLE) : this.matches(),
  );
  /** Lo que la lista no puede mostrar sola. */
  protected readonly note = computed(() => {
    const hidden = this.matches().length - this.visible().length;
    if (hidden > 0) return `Hay ${hidden} más. Escribe para encontrarla.`;
    if (this.matches().length > 0) return '';
    return this.query() ? 'Sin resultados' : 'No hay opciones';
  });

  protected readonly activeId = computed(() =>
    this.open() && this.active() >= 0 ? this.optionId(this.active()) : null,
  );

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');

  private typed = { text: '', at: 0 };

  // ── Abrir, elegir, cerrar ─────────────────────────────────────────────────

  protected optionId(index: number): string {
    return `${this.listId}-${index}`;
  }

  protected toggle(): void {
    if (this.open()) this.close();
    else this.show();
  }

  protected onShown(): void {
    this.search()?.nativeElement.focus({ preventScroll: true });
    this.reveal();
  }

  protected close(): void {
    this.open.set(false);
    this.onTouched();
  }

  /** Abierto, el foco puede haber pasado al buscador: recién al cerrar salió del campo. */
  protected onBlur(): void {
    if (!this.open()) this.onTouched();
  }

  protected choose(option: SelectOption<T>): void {
    if (option.disabled) return;
    this.trigger().nativeElement.focus({ preventScroll: true });
    if (option.value !== this.value()) this.commit(option.value);
    this.close();
  }

  protected clear(): void {
    this.trigger().nativeElement.focus({ preventScroll: true });
    this.commit(null);
  }

  protected onSearch(text: string): void {
    this.query.set(text);
    this.active.set(this.next(-1, 1));
    this.reveal();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const typing = event.target === this.search()?.nativeElement;
    const isLetter = event.key.length === 1 && !(event.key === ' ' && !this.typingWord());
    if (isLetter && !typing) return this.jumpTo(event);
    if (!this.open()) {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      return this.show();
    }

    const last = this.visible().length;
    switch (event.key) {
      case 'ArrowDown':
        this.move(this.next(this.active(), 1));
        break;
      case 'ArrowUp':
        this.move(this.next(this.active() < 0 ? last : this.active(), -1));
        break;
      case 'Home':
      case 'End':
        // En el buscador mueven el cursor.
        if (typing) return;
        this.move(event.key === 'Home' ? this.next(-1, 1) : this.next(last, -1));
        break;
      case ' ':
        if (typing) return;
        this.chooseActive();
        break;
      case 'Enter':
        this.chooseActive();
        break;
      case 'Tab':
        // Sin preventDefault: el foco ya volvió al campo, y Tab sigue desde ahí.
        this.trigger().nativeElement.focus({ preventScroll: true });
        return this.close();
      default:
        return;
    }
    event.preventDefault();
  }

  // ── Por dentro ────────────────────────────────────────────────────────────

  private show(): void {
    this.query.set('');
    // La elegida puede no estar entre las que se dibujan.
    this.active.set(this.visible().indexOf(this.selected()!));
    this.open.set(true);
  }

  private chooseActive(): void {
    const option = this.visible()[this.active()];
    if (option) this.choose(option);
  }

  private next(from: number, step: 1 | -1): number {
    return nextEnabled(this.visible(), from, step);
  }

  private move(index: number): void {
    this.active.set(index);
    this.reveal();
  }

  private typingWord(): boolean {
    return this.typed.text !== '' && Date.now() - this.typed.at < TYPING_PAUSE;
  }

  /** Escribir en el campo lleva a la primera que empieza así; con buscador, la letra va al buscador. */
  private jumpTo(event: KeyboardEvent): void {
    event.preventDefault();
    if (this.searchable()) {
      if (!this.open()) this.show();
      return this.onSearch(this.query() + event.key);
    }
    const text = (this.typingWord() ? this.typed.text : '') + event.key;
    this.typed = { text, at: Date.now() };
    if (!this.open()) this.show();
    const prefix = normalizeSearchText(text);
    const index = this.visible().findIndex(
      (option) => !option.disabled && normalizeSearchText(option.label).startsWith(prefix),
    );
    if (index >= 0) this.move(index);
  }

  private reveal(): void {
    revealChild(this.list()?.nativeElement, this.active());
  }
}

/** La próxima que se puede elegir en ese sentido. En la punta, se queda. */
function nextEnabled(options: readonly { disabled?: boolean }[], from: number, step: 1 | -1): number {
  for (let i = from + step; i >= 0 && i < options.length; i += step) {
    if (!options[i].disabled) return i;
  }
  return options[from] ? from : -1;
}

/** Deja a la vista un elemento moviendo solo la lista: `scrollIntoView` también movería la página. */
function revealChild(list: HTMLElement | undefined, index: number): void {
  const child = list?.children[index] as HTMLElement | undefined;
  if (!list || !child) return;
  const bottom = child.offsetTop + child.offsetHeight;
  if (child.offsetTop < list.scrollTop) list.scrollTop = child.offsetTop;
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
}
