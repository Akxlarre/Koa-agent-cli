import { ChangeDetectionStrategy, Component, computed, inject, input, LOCALE_ID, output } from '@angular/core';
import { formatCount } from '@core/utils/number-format.utils';
import { clampPage, pageCount, pageSteps } from '@core/utils/pagination.utils';
import { IconComponent } from '@shared/components/icon/icon.component';

/**
 * PaginatorComponent — pasar de página en una tabla. Con una sola página no muestra nada.
 *
 * Sirve igual si las filas ya están en la pantalla (`pageRows()` de `pagination.utils`) o si las trae
 * el servidor de a una página. Las páginas empiezan en 1.
 *
 * @example
 * <app-paginator [total]="visibles().length" [page]="pagina()" (pageChange)="pagina.set($event)" />
 */
@Component({
  selector: 'app-paginator',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    @if (count() > 1) {
      <nav class="flex items-center justify-between gap-4 px-4 py-2 text-sm text-text-muted" aria-label="Páginas">
        <p class="m-0 tabular-nums" role="status">{{ summary() }}</p>
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="page"
            aria-label="Página anterior"
            [attr.aria-disabled]="current() === 1 || null"
            data-llm-action="previous-page"
            (click)="go(current() - 1)"
          >
            <app-icon name="chevron-left" [size]="18" [ariaHidden]="true" />
          </button>
          @for (step of steps(); track $index) {
            @if (step === null) {
              <span class="page hidden sm:flex" aria-hidden="true">…</span>
            } @else {
              <button
                type="button"
                class="page hidden sm:flex"
                [attr.aria-label]="'Página ' + step"
                [attr.aria-current]="step === current() ? 'page' : null"
                (click)="go(step)"
              >
                {{ step }}
              </button>
            }
          }
          <button
            type="button"
            class="page"
            aria-label="Página siguiente"
            [attr.aria-disabled]="current() === count() || null"
            data-llm-action="next-page"
            (click)="go(current() + 1)"
          >
            <app-icon name="chevron-right" [size]="18" [ariaHidden]="true" />
          </button>
        </div>
      </nav>
    }
  `,
  styles: `
    .page {
      align-items: center;
      justify-content: center;
      min-width: 2.5rem;
      height: 2.5rem;
      padding: 0 var(--space-1);
      border: none;
      border-radius: var(--radius-full);
      background: transparent;
      color: inherit;
      font: inherit;
      font-variant-numeric: tabular-nums;
    }

    .page:not(.hidden) {
      display: flex;
    }

    button.page {
      cursor: pointer;
      transition: background-color 0.2s;
    }

    button.page:not([aria-disabled], [aria-current]):hover {
      background: var(--bg-subtle);
      color: var(--text-primary);
    }

    .page[aria-current] {
      background: var(--color-primary-muted);
      color: var(--brand-strong);
    }

    .page[aria-disabled] {
      opacity: 0.5;
      cursor: default;
    }

    .page:focus-visible {
      outline: 2px solid var(--brand-strong);
      outline-offset: -2px;
    }
  `,
})
export class PaginatorComponent {
  private readonly locale = inject(LOCALE_ID);

  /** Cuántas filas hay en total, no en esta página. */
  readonly total = input.required<number>();
  readonly page = input.required<number>();
  readonly pageSize = input<number>(20);
  readonly pageChange = output<number>();

  protected readonly count = computed(() => pageCount(this.total(), this.pageSize()));
  protected readonly current = computed(() => clampPage(this.page(), this.total(), this.pageSize()));
  protected readonly steps = computed(() => pageSteps(this.current(), this.count()));
  protected readonly summary = computed(() => {
    const from = (this.current() - 1) * this.pageSize() + 1;
    const to = Math.min(this.current() * this.pageSize(), this.total());
    const [a, b, total] = [from, to, this.total()].map((n) => formatCount(n, this.locale));
    return `${a}–${b} de ${total}`;
  });

  /** En las puntas el botón queda con el foco y no hace nada: deshabilitarlo lo perdería. */
  protected go(page: number): void {
    if (page < 1 || page > this.count() || page === this.current()) return;
    this.pageChange.emit(page);
  }
}
