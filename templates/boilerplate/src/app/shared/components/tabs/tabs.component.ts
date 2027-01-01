import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IconComponent } from '@shared/components/icon/icon.component';
import { SelectComponent } from '@shared/components/select/select.component';
import { fitsEqualColumns, pickSubnavTier, type SubnavTier } from '@core/utils/subnav-tier.utils';

export interface TabOption {
  id: string;
  label: string;
  /** Etiqueta abreviada para cuando la completa no entra (solo `variant="line"`). */
  shortLabel?: string;
  count?: number | null;
  icon?: string;
  disabled?: boolean;
}

export type TabVariant = 'line' | 'segmented' | 'pill';

const LOOK: Record<TabVariant, { row: string; tab: string; active: string; idle: string }> = {
  line: {
    row: 'flex border-b border-border-default',
    tab: 'flex-1 border-b-[3px] px-4 py-3.5 text-sm font-medium',
    active: 'tab-line-active border-brand text-brand',
    idle: 'border-transparent text-text-muted hover:text-text-primary',
  },
  segmented: {
    row: 'segmented-row flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-subtle p-1',
    tab: 'tap-area shrink-0 rounded-md px-4 py-1.5 text-sm font-medium',
    active: 'bg-surface text-text-primary shadow-sm',
    idle: 'text-text-muted hover:text-text-primary',
  },
  pill: {
    row: 'flex flex-wrap gap-2',
    tab: 'tap-area max-w-full rounded-xl border px-5 py-2.5 text-sm font-bold',
    active: 'border-brand/20 bg-brand-muted text-brand shadow-sm',
    idle: 'border-border-subtle bg-surface text-text-muted hover:text-text-primary',
  },
};

/**
 * TabsComponent — pestañas. Se recorren con las flechas, Inicio y Fin.
 *
 * Con `variant="line"`, si las etiquetas no entran se abrevian, después quedan solo los íconos (si
 * todas tienen) y al final pasan a ser un desplegable.
 *
 * @example Con `idPrefix`, cada pestaña queda unida a su panel para un lector de pantalla:
 * <app-tabs idPrefix="ficha" ariaLabel="Secciones" [tabs]="tabs" [activeId]="tab()" (activeIdChange)="tab.set($event)" />
 * <div role="tabpanel" [id]="'ficha-panel-' + tab()" [attr.aria-labelledby]="'ficha-tab-' + tab()">…</div>
 */
@Component({
  selector: 'app-tabs',
  standalone: true,
  imports: [NgTemplateOutlet, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // `line` reparte todo el ancho; las otras ocupan el suyo, y así entran al lado de un título.
  host: { class: 'block min-w-0 max-w-full', '[class.w-full]': 'variant() === "line"' },
  template: `
    <!-- Lo que se ve dentro de una pestaña. Lo usa también la medición: así mide lo mismo. -->
    <ng-template #content let-tab let-tier="tier">
      @if (tab.icon) {
        <app-icon [name]="tab.icon" [size]="16" />
      }
      @if (tier !== 'icon') {
        <span
          class="truncate"
          [class.uppercase]="uppercase()"
          [class.text-xs]="uppercase()"
          [class.tracking-wider]="uppercase()"
          >{{ tier === 'short' ? tab.shortLabel || tab.label : tab.label }}</span
        >
      }
      @if (tab.count) {
        <span class="tab-count">{{ tab.count }}</span>
      }
    </ng-template>

    @if (variant() === 'line') {
      <div #host class="relative">
        <div #measure class="measure" aria-hidden="true">
          @for (tier of measured; track tier) {
            <div class="flex w-max">
              @for (tab of tabs(); track tab.id) {
                <span class="flex items-center gap-1.5 px-4 text-sm font-medium">
                  <ng-container
                    [ngTemplateOutlet]="content"
                    [ngTemplateOutletContext]="{ $implicit: tab, tier }"
                  />
                </span>
              }
            </div>
          }
        </div>
      </div>
    }

    @if (tier() === 'select') {
      <app-select
        [options]="asOptions()"
        [value]="activeId()"
        (valueChange)="activeIdChange.emit($event!)"
        [ariaLabel]="ariaLabel() ?? 'Sección'"
        data-llm-description="dropdown para elegir la tab activa"
      />
    } @else {
      <div [class]="look().row" role="tablist" [attr.aria-label]="ariaLabel()" (keydown)="onKeydown($event)">
        @for (tab of tabs(); track tab.id) {
          <button
            #button
            type="button"
            role="tab"
            class="flex cursor-pointer items-center justify-center gap-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            [class]="look().tab + ' ' + (tab.id === activeId() ? look().active : look().idle)"
            [attr.id]="elementId('tab', tab.id)"
            [attr.aria-controls]="elementId('panel', tab.id)"
            [attr.aria-selected]="tab.id === activeId()"
            [attr.aria-label]="tier() === 'icon' ? tab.label : null"
            [attr.title]="tier() === 'full' ? null : tab.label"
            [attr.tabindex]="tab.id === tabStop() ? 0 : -1"
            [disabled]="tab.disabled"
            (click)="activeIdChange.emit(tab.id)"
            [attr.data-llm-action]="'seleccionar-tab-' + tab.id"
          >
            <ng-container
              [ngTemplateOutlet]="content"
              [ngTemplateOutletContext]="{ $implicit: tab, tier: tier() }"
            />
          </button>
        }
      </div>
    }
  `,
  styles: [
    `
      .measure {
        position: absolute;
        left: -9999px;
        visibility: hidden;
      }
      .segmented-row {
        scrollbar-width: none;
      }
      /* Una fila que hace scroll recorta el área táctil de 44 px (tap-area) contra su borde: hay que
         darle ese alto a la fila. */
      @media (any-pointer: coarse) {
        .segmented-row {
          padding-block: 6px;
        }
      }
      .tab-line-active {
        background: radial-gradient(
            50% 20px at bottom center,
            color-mix(in srgb, var(--ds-brand) 15%, transparent) 0%,
            transparent 100%
          )
          no-repeat bottom center;
      }
    `,
  ],
})
export class TabsComponent {
  readonly tabs = input.required<TabOption[]>();
  readonly activeId = input.required<string>();
  readonly variant = input<TabVariant>('line');
  readonly uppercase = input<boolean>(false);
  /** Nombre del grupo para un lector de pantalla, ej. "Secciones de la ficha". */
  readonly ariaLabel = input<string | null>(null);
  /** Da `id` a cada pestaña (`<prefijo>-tab-<id>`) y la une a su panel (`<prefijo>-panel-<id>`). */
  readonly idPrefix = input<string | null>(null);

  readonly activeIdChange = output<string>();

  protected readonly measured = ['full', 'short', 'icon'] as const;
  protected readonly look = computed(() => LOOK[this.variant()]);

  /** Lo que entra en el ancho real. Solo cambia con `variant="line"`. */
  private readonly lineTier = signal<SubnavTier>('full');
  protected readonly tier = computed(() => (this.variant() === 'line' ? this.lineTier() : 'full'));

  protected readonly asOptions = computed(() =>
    this.tabs().map(({ id, label, disabled }) => ({ value: id, label, disabled })),
  );

  /** A la que llega Tab: la activa, o la primera que se pueda usar. Las demás, con las flechas. */
  protected readonly tabStop = computed(() => {
    const enabled = this.tabs().filter((tab) => !tab.disabled);
    return (enabled.find((tab) => tab.id === this.activeId()) ?? enabled[0])?.id;
  });

  private readonly host = viewChild<ElementRef<HTMLElement>>('host');
  private readonly measure = viewChild<ElementRef<HTMLElement>>('measure');
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('button');

  constructor() {
    afterRenderEffect(() => {
      this.tabs();
      this.fit();
    });
    // La medición también se observa: su ancho cambia cuando termina de cargar la fuente.
    afterRenderEffect((onCleanup) => {
      const host = this.host()?.nativeElement;
      const measure = this.measure()?.nativeElement;
      if (!host || !measure || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.fit());
      observer.observe(host);
      observer.observe(measure);
      onCleanup(() => observer.disconnect());
    });
  }

  protected elementId(part: 'tab' | 'panel', tabId: string): string | null {
    const prefix = this.idPrefix();
    return prefix ? `${prefix}-${part}-${tabId}` : null;
  }

  protected onKeydown(event: KeyboardEvent): void {
    const enabled = this.tabs().filter((tab) => !tab.disabled);
    // Desde la que tiene el foco, no desde la activa: con la tecla apretada llegan varias pulsaciones
    // antes de que `activeId` cambie.
    const focused = this.buttons().findIndex((button) => button.nativeElement === event.target);
    const from = enabled.indexOf(this.tabs()[focused]);
    const moves: Record<string, number> = {
      ArrowRight: from + 1,
      ArrowLeft: from - 1,
      Home: 0,
      End: enabled.length - 1,
    };
    const next = enabled[(moves[event.key] + enabled.length) % enabled.length];
    if (!next) return;
    event.preventDefault();
    this.activeIdChange.emit(next.id);
    this.buttons()[this.tabs().indexOf(next)]?.nativeElement.focus();
  }

  private fit(): void {
    const available = this.host()?.nativeElement.clientWidth;
    const rows = [...(this.measure()?.nativeElement.children ?? [])];
    if (available === undefined || rows.length === 0) return;
    this.lineTier.set(
      pickSubnavTier((tier) => {
        // Sin íconos, «solo ícono» siempre entra: son pestañas vacías.
        if (tier === 'icon' && !this.tabs().every((tab) => tab.icon)) return false;
        const row = rows[this.measured.indexOf(tier)];
        return fitsEqualColumns([...row.children].map((cell) => cell.scrollWidth), available);
      }),
    );
  }
}
