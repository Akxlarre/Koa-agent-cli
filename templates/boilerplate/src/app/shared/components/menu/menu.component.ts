import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { MenuOption } from '@core/models/menu.model';
import { FloatingPanelDirective } from '@core/directives/floating-panel.directive';
import { IconComponent } from '@shared/components/icon/icon.component';

interface MenuGroup {
  /** Vacío en las que van antes del primer título. */
  label: string;
  options: MenuOption[];
}

/**
 * MenuComponent — una lista de acciones que se abre desde un botón.
 *
 * Con el teclado: flechas, Inicio y Fin para moverse, Enter para elegir, Escape para salir. Una opción
 * deshabilitada también recibe el foco, para que se escuche su motivo (`hint`), pero no se elige.
 *
 * Lo que se le ponga adentro queda arriba de las opciones (ej: de quién es la cuenta).
 *
 * @example
 * <button type="button" aria-haspopup="menu" [attr.aria-expanded]="menu.isOpen()" (click)="menu.toggle($event)">
 *   Exportar
 * </button>
 * <app-menu #menu ariaLabel="Exportar" [options]="formats" (selected)="export($event)" />
 */
@Component({
  selector: 'app-menu',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FloatingPanelDirective, IconComponent],
  // No ocupa lugar: el panel se dibuja aparte.
  host: { style: 'display: contents' },
  template: `
    @if (anchor(); as button) {
      <div
        class="w-64"
        [appFloatingPanel]="button"
        animate.leave="is-leaving"
        (shown)="focusList()"
        (dismissed)="close()"
      >
        <ng-content />
        <div
          #list
          class="list"
          role="menu"
          tabindex="-1"
          [attr.aria-label]="ariaLabel()"
          (keydown)="onKeydown($event)"
        >
          @for (group of groups(); track $index) {
            <div class="group" [attr.role]="group.label ? 'group' : null" [attr.aria-label]="group.label || null">
              @if (group.label) {
                <div class="title" aria-hidden="true">{{ group.label }}</div>
              }
              @for (option of group.options; track option.id) {
                @if (option.separator) {
                  <div class="line" role="separator"></div>
                }
                <button
                  type="button"
                  role="menuitem"
                  tabindex="-1"
                  class="option"
                  [class.danger]="option.danger"
                  [attr.aria-disabled]="option.disabled ? 'true' : null"
                  [attr.aria-label]="option.hint ? option.label + '. ' + option.hint : null"
                  [attr.data-llm-action]="option.id"
                  (click)="choose(option)"
                >
                  @if (option.icon) {
                    <app-icon [name]="option.icon" [size]="16" [ariaHidden]="true" />
                  }
                  <span class="min-w-0 flex-1">
                    <span class="block truncate">{{ option.label }}</span>
                    @if (option.hint) {
                      <span class="block text-xs text-text-muted">{{ option.hint }}</span>
                    }
                  </span>
                  @if (option.disabled) {
                    <app-icon name="lock" [size]="12" [ariaHidden]="true" />
                  }
                </button>
              }
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .list,
    .group {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .list {
      padding: var(--space-1);
      outline: none;
      font-size: var(--text-sm);
    }

    .title {
      padding: var(--space-2) var(--space-3);
      color: var(--text-muted);
      font-weight: var(--font-semibold);
    }

    .line {
      border-block-start: 1px solid var(--border-default);
    }

    .option {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      padding: var(--space-2) var(--space-3);
      border: none;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-primary);
      font: inherit;
      text-align: start;
      cursor: pointer;
      user-select: none;
      transition: background-color 0.2s;
      /* El fondo marca dónde está el foco. En alto contraste no hay fondos: ahí aparece este borde. */
      outline: 2px solid transparent;
      outline-offset: -2px;
    }

    .option:focus,
    .option:not([aria-disabled]):hover {
      background: var(--bg-subtle);
    }

    .option[aria-disabled] {
      opacity: 0.6;
      cursor: default;
    }

    .danger {
      color: var(--state-error);
    }
  `,
})
export class MenuComponent {
  readonly options = input.required<readonly MenuOption[]>();

  /** Cómo se llama el menú para un lector de pantalla. */
  readonly ariaLabel = input.required<string>();

  /** El `id` de la opción elegida. */
  readonly selected = output<string>();

  protected readonly anchor = signal<HTMLElement | null>(null);

  protected readonly groups = computed(() => {
    const groups: MenuGroup[] = [{ label: '', options: [] }];
    for (const option of this.options()) {
      if (option.header) groups.push({ label: option.label, options: [] });
      else groups.at(-1)!.options.push(option);
    }
    return groups.filter((group) => group.options.length > 0);
  });

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  isOpen(): boolean {
    return this.anchor() !== null;
  }

  /** Va en el `(click)` del botón que lo abre. */
  toggle(event: Event): void {
    this.anchor.set(this.isOpen() ? null : (event.currentTarget as HTMLElement));
  }

  close(): void {
    this.anchor.set(null);
  }

  protected focusList(): void {
    this.list()?.nativeElement.focus({ preventScroll: true });
  }

  protected choose(option: MenuOption): void {
    if (option.disabled) return;
    this.leave();
    this.selected.emit(option.id);
  }

  protected onKeydown(event: KeyboardEvent): void {
    // Sin preventDefault: el foco ya volvió al botón, y Tab sigue desde ahí.
    if (event.key === 'Tab') return this.leave();

    const options = [...this.list()!.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const current = options.indexOf(event.target as HTMLElement);
    const last = options.length - 1;
    const targets: Record<string, number> = {
      ArrowDown: current === last ? 0 : current + 1,
      ArrowUp: current <= 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    options[targets[event.key]]?.focus();
  }

  /** El foco vuelve al botón ya, no al cerrarse: lo que se abra con la elección recuerda a dónde volver. */
  private leave(): void {
    this.anchor()?.focus({ preventScroll: true });
    this.close();
  }
}
