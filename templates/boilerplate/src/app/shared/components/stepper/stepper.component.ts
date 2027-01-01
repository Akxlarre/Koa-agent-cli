import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, untracked } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { IconComponent } from '@shared/components/icon/icon.component';

/**
 * StepperComponent — en qué paso va un asistente corto. Solo lo muestra: el contenido de cada paso y los
 * botones son de la pantalla.
 *
 * Si no entran todos los nombres, queda el del paso actual. Al cambiar de paso, el botón que se apretó suele
 * desaparecer: el foco pasa acá, y un lector de pantalla dice en qué paso quedó.
 *
 * @example
 * <app-stepper [steps]="['Tu negocio', 'Tu equipo', 'Listo']" [current]="paso()" />
 */
@Component({
  selector: 'app-stepper',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <ol tabindex="-1" [attr.aria-label]="label()">
      @for (step of steps(); track $index; let i = $index) {
        <li [class.done]="i + 1 < current()" [attr.aria-current]="i + 1 === current() ? 'step' : null">
          <span class="number" aria-hidden="true">
            @if (i + 1 < current()) {
              <app-icon name="check" [size]="16" [ariaHidden]="true" />
            } @else {
              {{ i + 1 }}
            }
          </span>
          <span class="name">{{ step }}</span>
          @if (i + 1 < current()) {
            <span class="sr-only">, hecho</span>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    ol {
      display: flex;
      gap: var(--space-3);
      border-radius: var(--radius-md);
      font-size: var(--text-sm);
    }

    ol:focus {
      outline: none;
    }

    ol:focus-visible {
      outline: 2px solid var(--brand-strong);
      outline-offset: 4px;
    }

    li {
      position: relative;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
      color: var(--text-muted);
      font-weight: var(--font-medium);
    }

    li:not(:last-child) {
      flex: 1;
    }

    li:not(:last-child)::after {
      content: '';
      flex: 1;
      min-width: var(--space-4);
      height: 2px;
      background: var(--border-default);
    }

    .number {
      display: grid;
      flex-shrink: 0;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border: 2px solid var(--border-default);
      border-radius: var(--radius-full);
    }

    [aria-current] {
      color: var(--text-primary);
    }

    [aria-current] .number {
      border-color: var(--brand-strong);
      color: var(--brand-strong);
    }

    .done .number {
      border-color: var(--btn-primary-bg);
      background: var(--btn-primary-bg);
      color: var(--btn-primary-text);
    }

    .done:not(:last-child)::after {
      background: var(--btn-primary-bg);
    }

    @container (max-width: 32rem) {
      li:not([aria-current]) .name {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
    }
  `,
})
export class StepperComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);

  /** El nombre de cada paso, en orden. */
  readonly steps = input.required<readonly string[]>();
  /** El paso actual. El primero es 1. */
  readonly current = input.required<number>();

  protected readonly label = computed(
    () => `Paso ${this.current()} de ${this.steps().length}: ${this.steps()[this.current() - 1] ?? ''}`,
  );

  private previous: number | null = null;

  constructor() {
    effect(() => {
      const current = this.current();
      const moved = this.previous !== null && this.previous !== current;
      this.previous = current;
      // Después de dibujar: recién ahí se sabe si el botón que tenía el foco se fue.
      if (moved) untracked(() => setTimeout(() => this.keepFocus()));
    });
  }

  /** Solo si el foco se perdió: si la pantalla ya lo puso en el primer campo, queda ahí. */
  private keepFocus(): void {
    const active = this.document.activeElement;
    if (active && active !== this.document.body) return;
    this.host.nativeElement.querySelector('ol')?.focus();
  }
}
