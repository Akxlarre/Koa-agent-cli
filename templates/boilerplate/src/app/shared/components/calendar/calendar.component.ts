import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  addDaysIso,
  addMonthsIso,
  endOfMonthIso,
  formatAppPattern,
  formatAppDate,
  mondayOfIso,
  startOfMonthIso,
  todayIso,
} from '@core/utils/app-time.utils';
import { IconComponent } from '@shared/components/icon/icon.component';

type View = 'days' | 'months' | 'years';

/** Una casilla de las vistas de meses y de años. */
interface Period {
  /** El primer día del mes o del año. */
  iso: string;
  label: string;
  disabled: boolean;
}

const PREVIOUS: Record<View, string> = { days: 'Mes anterior', months: 'Año anterior', years: 'Década anterior' };
const NEXT: Record<View, string> = { days: 'Mes siguiente', months: 'Año siguiente', years: 'Década siguiente' };
/** Meses que avanzan los botones de los costados, en cada vista. */
const PAGE: Record<View, number> = { days: 1, months: 12, years: 120 };
/** Meses que mueve cada flecha en las vistas de meses y de años. */
const ARROWS = {
  months: { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 },
  years: { ArrowLeft: -12, ArrowRight: 12, ArrowUp: -24, ArrowDown: 24 },
} as const;
const DAY_ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * CalendarComponent — elegir un día. Para un formulario está `app-date-input`, que además deja escribirlo.
 *
 * Las fechas son `YYYY-MM-DD`, sin hora ni zona. Con el teclado: flechas, Inicio y Fin para la semana,
 * Re Pág y Av Pág para el mes (con Mayús, el año).
 *
 * @example
 * <app-calendar [value]="dia()" (valueChange)="dia.set($event)" [min]="hoy" />
 */
@Component({
  selector: 'app-calendar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { '(keydown)': 'onKeydown($event)' },
  template: `
    <header>
      <button type="button" class="arrow" [attr.aria-label]="previousLabel()" (click)="turn(-1)">
        <app-icon name="chevron-left" [size]="20" [ariaHidden]="true" />
      </button>
      <div class="title">
        @switch (view()) {
          @case ('days') {
            <button type="button" [attr.aria-label]="monthName() + ', elegir otro mes'" (click)="show('months')">
              {{ monthName() }}
            </button>
            <button type="button" [attr.aria-label]="year() + ', elegir otro año'" (click)="show('years')">
              {{ year() }}
            </button>
          }
          @case ('months') {
            <button type="button" [attr.aria-label]="year() + ', elegir otro año'" (click)="show('years')">
              {{ year() }}
            </button>
          }
          @case ('years') {
            <span>{{ decade() }} – {{ decade() + 9 }}</span>
          }
        }
      </div>
      <button type="button" class="arrow" [attr.aria-label]="nextLabel()" (click)="turn(1)">
        <app-icon name="chevron-right" [size]="20" [ariaHidden]="true" />
      </button>
    </header>
    <span class="sr-only" aria-live="polite">{{ view() === 'days' ? monthName() + ' ' + year() : '' }}</span>

    @if (view() === 'days') {
      <table [attr.aria-label]="monthName() + ' ' + year()">
        <thead>
          <tr>
            @for (day of weekdays; track day.name) {
              <th scope="col">
                <span aria-hidden="true">{{ day.initial }}</span>
                <span class="sr-only">{{ day.name }}</span>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (week of weeks(); track week[0].iso) {
            <tr>
              @for (day of week; track day.iso) {
                <td>
                  @if (day.outside) {
                    <span class="day day--outside" aria-hidden="true">{{ day.number }}</span>
                  } @else {
                    <button
                      type="button"
                      class="day"
                      [class.day--today]="day.iso === today"
                      [class.day--selected]="day.iso === value()"
                      [attr.aria-label]="day.label"
                      [attr.aria-pressed]="day.iso === value()"
                      [attr.aria-current]="day.iso === today ? 'date' : null"
                      [attr.aria-disabled]="day.disabled || null"
                      [attr.tabindex]="day.iso === cursor() ? 0 : -1"
                      (click)="choose(day.iso)"
                    >
                      {{ day.number }}
                    </button>
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    } @else {
      <div
        class="periods"
        [class.periods--years]="view() === 'years'"
        role="group"
        [attr.aria-label]="view() === 'years' ? 'Años' : 'Meses de ' + year()"
      >
        @for (period of periods(); track period.iso) {
          <button
            type="button"
            [class.period--selected]="isCurrent(period)"
            [attr.aria-pressed]="isCurrent(period)"
            [attr.aria-disabled]="period.disabled || null"
            [attr.tabindex]="isUnderCursor(period) ? 0 : -1"
            (click)="choosePeriod(period)"
          >
            {{ period.label }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      min-width: 280px;
      color: var(--text-primary);
      font-size: 1rem;
    }

    button {
      border: none;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
      transition: background-color 0.2s;
    }

    button:not([aria-disabled]):hover {
      background: var(--bg-subtle);
    }

    button:focus-visible {
      outline: 2px solid var(--brand-strong);
      outline-offset: 2px;
    }

    [aria-disabled] {
      color: var(--text-muted);
      cursor: default;
    }

    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: var(--space-2);
      border-bottom: 1px solid var(--border-default);
    }

    .arrow {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      padding: 0;
      border-radius: 50%;
      color: var(--text-secondary);
    }

    .title {
      display: flex;
      gap: var(--space-2);
      font-weight: var(--font-medium);
    }

    .title button {
      padding: var(--space-1) var(--space-2);
      border-radius: var(--radius-md);
    }

    table {
      width: 100%;
      margin-top: var(--space-2);
      border-collapse: collapse;
    }

    th,
    td {
      position: relative;
      padding: var(--space-1);
      text-align: center;
    }

    th {
      font-weight: var(--font-medium);
    }

    .day {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 2rem;
      height: 2rem;
      margin: 0 auto;
      padding: 0;
      border-radius: 50%;
    }

    .day--outside {
      color: var(--text-muted);
    }

    .day--today {
      background: color-mix(in srgb, var(--text-primary) 12%, transparent);
    }

    .day.day--selected,
    .day.day--selected:hover,
    .periods .period--selected,
    .periods .period--selected:hover {
      background: var(--btn-primary-bg);
      color: var(--btn-primary-text);
    }

    .periods {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      margin-top: var(--space-2);
    }

    .periods--years {
      grid-template-columns: repeat(2, 1fr);
    }

    .periods button {
      display: block;
      padding: 0.375rem;
      border-radius: var(--radius-md);
    }
  `,
})
export class CalendarComponent {
  /** El día elegido, `YYYY-MM-DD`, o `''` si no hay. */
  readonly value = input<string>('');
  /** Límites `YYYY-MM-DD`, inclusivos. */
  readonly min = input<string>('');
  readonly max = input<string>('');
  /** El día que tocó la persona, aunque sea el que ya estaba. */
  readonly valueChange = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly today = todayIso();
  protected readonly view = signal<View>('days');

  /** El día donde está el teclado. Su mes es el que se ve. Sin día elegido, se queda donde estaba. */
  protected readonly cursor = linkedSignal<string, string>({
    source: this.value,
    computation: (value, previous) => value || previous?.value || this.withinLimits(this.today),
  });

  protected readonly monthName = computed(() => this.capitalize(formatAppPattern(this.cursor(), 'MMMM') ?? ''));
  protected readonly year = computed(() => Number(this.cursor().slice(0, 4)));
  protected readonly decade = computed(() => this.year() - (this.year() % 10));
  protected readonly previousLabel = computed(() => PREVIOUS[this.view()]);
  protected readonly nextLabel = computed(() => NEXT[this.view()]);

  protected readonly weekdays = Array.from({ length: 7 }, (_, i) => {
    const day = addDaysIso(mondayOfIso(this.today), i);
    return { name: formatAppPattern(day, 'EEEE') ?? '', initial: formatAppDate(day, { weekday: 'narrow' }) };
  });

  /** Siempre seis semanas: así el calendario no cambia de alto al pasar de mes. */
  protected readonly weeks = computed(() => {
    const month = this.cursor().slice(0, 7);
    const first = mondayOfIso(startOfMonthIso(this.cursor()));
    return Array.from({ length: 6 }, (_, week) =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = addDaysIso(first, week * 7 + i);
        return {
          iso,
          number: Number(iso.slice(8)),
          label: formatAppPattern(iso, "EEEE d 'de' MMMM 'de' yyyy"),
          outside: !iso.startsWith(month),
          disabled: this.isOutOfRange(iso, iso),
        };
      }),
    );
  });

  protected readonly periods = computed<Period[]>(() => {
    if (this.view() === 'years') {
      return Array.from({ length: 10 }, (_, i) => {
        const year = String(this.decade() + i).padStart(4, '0');
        return { iso: `${year}-01-01`, label: year, disabled: this.isOutOfRange(`${year}-01-01`, `${year}-12-31`) };
      });
    }
    return Array.from({ length: 12 }, (_, i) => {
      const iso = `${this.cursor().slice(0, 4)}-${String(i + 1).padStart(2, '0')}-01`;
      const label = this.capitalize(formatAppPattern(iso, 'MMM') ?? '');
      return { iso, label, disabled: this.isOutOfRange(iso, endOfMonthIso(iso)) };
    });
  });

  /** Lleva el teclado al día elegido o, si no hay, a hoy. */
  focus(): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  protected show(view: View): void {
    this.view.set(view);
    this.focus();
  }

  protected turn(direction: 1 | -1): void {
    this.cursor.set(addMonthsIso(this.cursor(), direction * PAGE[this.view()]));
  }

  protected choose(iso: string): void {
    if (this.isOutOfRange(iso, iso)) return;
    this.cursor.set(iso);
    this.valueChange.emit(iso);
  }

  /** De la década al año, y del año al mes. */
  protected choosePeriod(period: Period): void {
    if (period.disabled) return;
    const months = this.view() === 'months';
    const offset = months ? monthsBetween(this.cursor(), period.iso) : 12 * (Number(period.label) - this.year());
    this.cursor.set(this.withinLimits(addMonthsIso(this.cursor(), offset)));
    this.show(months ? 'days' : 'months');
  }

  protected isUnderCursor(period: Period): boolean {
    return samePeriod(this.view(), period.iso, this.cursor());
  }

  protected isCurrent(period: Period): boolean {
    return samePeriod(this.view(), period.iso, this.value());
  }

  protected onKeydown(event: KeyboardEvent): void {
    // Solo desde una casilla: en los botones de arriba, las flechas no hacen nada.
    if (!(event.target as HTMLElement).hasAttribute('tabindex')) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = this.destination(event.key, event.shiftKey);
    if (!next) return;
    event.preventDefault();
    this.cursor.set(next);
    this.focus();
  }

  private destination(key: string, shift: boolean): string | null {
    const from = this.cursor();
    const view = this.view();
    if (key === 'PageUp' || key === 'PageDown') {
      const pages = view === 'days' && shift ? 12 : PAGE[view];
      return addMonthsIso(from, key === 'PageUp' ? -pages : pages);
    }
    if (view !== 'days') {
      const months = (ARROWS[view] as Record<string, number>)[key];
      return months ? addMonthsIso(from, months) : null;
    }
    if (key === 'Home') return mondayOfIso(from);
    if (key === 'End') return addDaysIso(mondayOfIso(from), 6);
    return DAY_ARROWS[key] ? addDaysIso(from, DAY_ARROWS[key]) : null;
  }

  private isOutOfRange(first: string, last: string): boolean {
    return (this.min() !== '' && last < this.min()) || (this.max() !== '' && first > this.max());
  }

  private withinLimits(iso: string): string {
    if (this.min() && iso < this.min()) return this.min();
    if (this.max() && iso > this.max()) return this.max();
    return iso;
  }

  private capitalize(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
}

function monthsBetween(from: string, to: string): number {
  return Number(to.slice(5, 7)) - Number(from.slice(5, 7));
}

function samePeriod(view: View, a: string, b: string): boolean {
  const length = view === 'years' ? 4 : 7;
  return a.slice(0, length) === b.slice(0, length);
}
