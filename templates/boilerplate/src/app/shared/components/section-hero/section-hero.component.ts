import { NgTemplateOutlet } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  LOCALE_ID,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Menu } from 'primeng/menu';

import type {
  SectionHeroAction,
  SectionHeroChip,
  SectionHeroKpi,
} from '@core/models/section-hero.model';
import { GsapAnimationsService } from '@core/services/gsap-animations.service';
import { BadgeComponent } from '@shared/components/badge/badge.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { SkeletonBlockComponent } from '@shared/components/skeleton-block/skeleton-block.component';
import { heroMenuModel } from './section-hero.menu';
import {
  chipVariant,
  getSparklinePoints,
  kpiBgTint,
  kpiDisplay,
  kpiValueColor,
  sparklineColor,
  trendColor,
  trendDisplay,
} from './section-hero.tokens';

/**
 * SectionHeroComponent — la cabecera de una pantalla: dónde estás, qué puedes hacer y las cifras que
 * importan.
 *
 * - `density="slim"`: la de casi todas las pantallas. Una tarjeta baja con el título, las acciones y
 *   una banda de KPIs (`kpis`). Deja el alto para el contenido.
 * - `density="full"`: una portada con fondo de marca. Para una bienvenida, no para trabajar.
 *
 * Se acomoda al ancho que tiene, no al de la ventana: con el panel lateral abierto pasa a dos líneas.
 *
 * Lo que pongas adentro (un filtro, un selector de período) queda a la derecha, antes de las acciones.
 *
 * Con `loading`, lo que ya se sabe queda a la vista: el título y las acciones si hay `title`, y el
 * nombre de cada KPI si ya vienen en `kpis`. En una ficha, deja `title` vacío hasta tener el dato.
 *
 * @example
 * <app-section-hero
 *   density="slim"
 *   icon="users"
 *   title="Clientes"
 *   subtitle="Los que compraron en los últimos 12 meses"
 *   [actions]="[{ id: 'nuevo', label: 'Nuevo cliente', icon: 'plus', primary: true }]"
 *   [kpis]="kpis()"
 *   (actionClick)="onAction($event)"
 * />
 */
@Component({
  selector: 'app-section-hero',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    Menu,
    BadgeComponent,
    IconComponent,
    SkeletonBlockComponent,
  ],
  host: {
    // El host es la celda del grid y lo que se mide: los `@2xl:` de abajo son su propio ancho.
    class: '@container min-h-0',
    '[class.bento-banner]': 'density() === "slim"',
    '[class.block]': 'density() === "slim"',
    '[class.bento-hero]': 'density() === "full"',
    // `grid`: la portada llena la celda, y también el alto que le ponga la pantalla (`min-h-*`).
    '[class.grid]': 'density() === "full"',
    // Sin esto, title="…" también sería el globito del navegador sobre toda la cabecera.
    '[attr.title]': 'null',
  },
  template: `
    <ng-template #back>
      @if (backRoute(); as route) {
        <a
          [routerLink]="route"
          class="tap-area inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-text-secondary no-underline transition-colors hover:text-text-primary"
          [attr.aria-label]="backAriaLabel()"
          data-llm-nav="back"
        >
          <app-icon name="arrow-left" [size]="14" [ariaHidden]="true" />
          {{ backLabel() }}
        </a>
      } @else if (backClickable()) {
        <button
          type="button"
          class="tap-area inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
          [attr.aria-label]="backAriaLabel()"
          data-llm-nav="back"
          (click)="backClicked.emit()"
        >
          <app-icon name="arrow-left" [size]="14" [ariaHidden]="true" />
          {{ backLabel() }}
        </button>
      }
    </ng-template>

    <!-- Lo que la pantalla ponga adentro. Está una sola vez: con dos <ng-content> iguales, Angular lo
         manda siempre al último. -->
    <ng-template #extra><ng-content /></ng-template>

    <ng-template #badges>
      @for (chip of chips(); track chip.label) {
        <app-badge [variant]="chipVariant(chip)">
          @if (chip.icon) {
            <app-icon [name]="chip.icon" [size]="12" [ariaHidden]="true" />
          }
          {{ chip.label }}
        </app-badge>
      }
    </ng-template>

    <ng-template #actionLabel let-action>
      @if (action.loading) {
        <app-icon name="loader-circle" [size]="16" [ariaHidden]="true" class="animate-spin" />
      } @else if (action.icon) {
        <app-icon [name]="action.icon" [size]="16" [ariaHidden]="true" />
      }
      {{ action.label }}
    </ng-template>

    <ng-template #actionButtons>
      @for (action of actions(); track action.id) {
        @if (action.menu) {
          <button
            type="button"
            class="whitespace-nowrap"
            [class]="actionClass(action)"
            [disabled]="action.disabled || action.loading"
            [attr.data-llm-action]="action.id"
            aria-haspopup="menu"
            [attr.aria-expanded]="openMenuId() === action.id"
            (click)="menu.toggle($event)"
          >
            <ng-container
              [ngTemplateOutlet]="actionLabel"
              [ngTemplateOutletContext]="{ $implicit: action }"
            />
            <app-icon
              name="chevron-down"
              [size]="14"
              [ariaHidden]="true"
              class="transition-transform"
              [class.rotate-180]="openMenuId() === action.id"
            />
          </button>
          <p-menu
            #menu
            [model]="menus().get(action.id)"
            [popup]="true"
            [ariaLabel]="action.label"
            class="absolute"
            styleClass="w-64"
            (onShow)="openMenuId.set(action.id)"
            (onHide)="onMenuHidden(action.id)"
          >
            <ng-template #item let-entry>
              <a class="p-menu-item-link" [attr.data-llm-action]="entry.actionId">
                @if (entry.icon) {
                  <app-icon [name]="entry.icon" [size]="16" [ariaHidden]="true" />
                }
                <span class="min-w-0 flex-1">
                  <span class="block truncate">{{ entry.text }}</span>
                  @if (entry.hint) {
                    <span class="block text-xs text-text-muted">{{ entry.hint }}</span>
                  }
                </span>
                @if (entry.disabled) {
                  <app-icon name="lock" [size]="12" [ariaHidden]="true" />
                }
              </a>
            </ng-template>
          </p-menu>
        } @else if (action.route && !action.disabled) {
          <a
            [routerLink]="action.route"
            class="whitespace-nowrap no-underline"
            [class]="actionClass(action)"
            [attr.data-llm-nav]="action.id"
          >
            <ng-container
              [ngTemplateOutlet]="actionLabel"
              [ngTemplateOutletContext]="{ $implicit: action }"
            />
          </a>
        } @else {
          <button
            type="button"
            class="whitespace-nowrap"
            [class]="actionClass(action)"
            [disabled]="action.disabled || action.loading"
            [attr.data-llm-action]="action.id"
            (click)="actionClick.emit(action.id)"
          >
            <ng-container
              [ngTemplateOutlet]="actionLabel"
              [ngTemplateOutletContext]="{ $implicit: action }"
            />
          </button>
        }
      }
    </ng-template>

    <ng-template #kpiBody let-kpi>
      <span class="min-w-0 flex-1">
        <span class="micro-label block">{{ kpi.label }}</span>
        @if (loading()) {
          <app-skeleton-block class="mt-1.5 block" width="56px" height="18px" />
        } @else {
          <span class="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span
              class="text-lg font-semibold leading-none tabular-nums"
              [style.color]="kpiValueColor(kpi)"
              >{{ kpi.prefix ?? '' }}{{ kpiDisplay(kpi) }}{{ kpi.suffix ?? '' }}</span
            >
            @if (kpi.trend) {
              <span
                class="inline-flex items-center gap-1 text-2xs font-medium leading-none"
                [style.color]="trendColor(kpi.trend)"
              >
                <app-icon
                  [name]="kpi.trend > 0 ? 'trending-up' : 'trending-down'"
                  [size]="12"
                  [ariaHidden]="false"
                  [ariaLabel]="kpi.trend > 0 ? 'Subió' : 'Bajó'"
                />
                {{ trendDisplay(kpi.trend) }}{{ kpi.trendSuffix ?? '' }} {{ kpi.trendLabel ?? '' }}
              </span>
            }
            @if (kpi.subValue) {
              <span class="text-2xs leading-none text-text-muted">{{ kpi.subValue }}</span>
            }
          </span>
        }
      </span>
      @if (kpi.sparkline?.length && !loading()) {
        <svg
          width="40"
          height="20"
          viewBox="0 0 40 20"
          class="hidden shrink-0 self-center @[15rem]:block"
          aria-hidden="true"
        >
          <polyline
            [attr.points]="getSparklinePoints(kpi.sparkline)"
            fill="none"
            [attr.stroke]="sparklineColor(kpi)"
            stroke-width="1.5"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        </svg>
      }
      @if (kpi.clickable) {
        <app-icon
          name="chevron-right"
          [size]="14"
          [ariaHidden]="true"
          class="self-center text-text-muted transition-transform group-hover:translate-x-0.5"
        />
      }
    </ng-template>

    @if (density() === 'slim') {
      <div class="card overflow-hidden p-0" role="region" [attr.aria-label]="title()">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 @2xl:min-h-16">
          @if (loading() && !title()) {
            <div class="flex flex-1 items-center gap-3" role="status" aria-label="Cargando">
              <app-skeleton-block variant="circle" width="32px" height="32px" />
              <div class="flex flex-col gap-1.5">
                <app-skeleton-block variant="text" width="100px" />
                <app-skeleton-block variant="text" width="180px" />
              </div>
            </div>
          } @else {
            <!-- Lo de la derecha baja a otra línea solo si el título no entra al lado. -->
            <div class="flex min-w-0 flex-auto items-center gap-3 @2xl:flex-1 @2xl:basis-72">
              <ng-container [ngTemplateOutlet]="back" />
              @if (backRoute() || backClickable()) {
                <span class="h-5 w-px shrink-0 bg-border-default" aria-hidden="true"></span>
              }
              @if (icon(); as name) {
                <span
                  class="flex size-8 shrink-0 items-center justify-center rounded-lg border border-brand/20 bg-brand-muted text-brand"
                >
                  <app-icon [name]="name" [size]="16" [ariaHidden]="true" />
                </span>
              }
              <div class="min-w-0 flex-1">
                @if (contextLine()) {
                  <p class="micro-label truncate">{{ contextLine() }}</p>
                }
                <h1 class="item-title line-clamp-2">{{ title() }}</h1>
                @if (subtitle() && !contextLine()) {
                  <p class="truncate text-xs text-text-muted">{{ subtitle() }}</p>
                }
              </div>
            </div>

            <div class="flex min-w-0 flex-wrap items-center gap-2 empty:hidden">
              <ng-container [ngTemplateOutlet]="extra" />
              <ng-container [ngTemplateOutlet]="badges" />
              <ng-container [ngTemplateOutlet]="actionButtons" />
            </div>
          }
        </div>

        @if (kpis().length) {
          <!-- Dos por fila; con lugar, todos en una. El último sin pareja ocupa la fila entera. -->
          <div
            class="grid grid-cols-2 border-t border-border-subtle @2xl:auto-cols-fr @2xl:grid-flow-col @2xl:grid-cols-none"
          >
            @for (kpi of kpis(); track kpi.id) {
              @if (kpi.clickable) {
                <button
                  type="button"
                  class="kpi group @container flex cursor-pointer items-start gap-3 px-4 py-2.5 text-left transition-colors last:odd:col-span-2 hover:bg-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand @2xl:last:odd:col-span-1"
                  [style.background]="kpiBgTint(kpi)"
                  [attr.data-llm-action]="'kpi-' + kpi.id"
                  (click)="kpiClick.emit(kpi.id)"
                >
                  <ng-container
                    [ngTemplateOutlet]="kpiBody"
                    [ngTemplateOutletContext]="{ $implicit: kpi }"
                  />
                </button>
              } @else {
                <div
                  class="kpi @container flex items-start gap-3 px-4 py-2.5 last:odd:col-span-2 @2xl:last:odd:col-span-1"
                  [style.background]="kpiBgTint(kpi)"
                >
                  <ng-container
                    [ngTemplateOutlet]="kpiBody"
                    [ngTemplateOutletContext]="{ $implicit: kpi }"
                  />
                </div>
              }
            }
          </div>
        } @else if (loading() && loadingKpiCount() > 0) {
          <div
            class="grid grid-cols-2 border-t border-border-subtle @2xl:auto-cols-fr @2xl:grid-flow-col @2xl:grid-cols-none"
          >
            @for (i of skeletonKpis(); track i) {
              <div class="kpi flex flex-col gap-1.5 px-4 py-2.5">
                <app-skeleton-block variant="text" width="70px" />
                <app-skeleton-block width="56px" height="18px" />
              </div>
            }
          </div>
        }
      </div>
    } @else {
      <div
        #cover
        class="surface-hero hero-card flex flex-col gap-3 rounded-lg p-5 @2xl:px-6 @2xl:py-8"
        role="region"
        [attr.aria-label]="title()"
      >
        <div class="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div class="flex min-w-0 flex-1 flex-wrap items-center gap-4">
            <ng-container [ngTemplateOutlet]="back" />
            <ng-container [ngTemplateOutlet]="extra" />
          </div>
          <div class="flex flex-wrap items-start gap-2 @2xl:justify-end">
            <ng-container [ngTemplateOutlet]="actionButtons" />
          </div>
        </div>

        <div class="relative z-10 mt-auto flex flex-col gap-3">
          @if (icon(); as name) {
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 @2xl:size-12"
            >
              <app-icon [name]="name" [size]="22" [ariaHidden]="true" />
            </span>
          }
          <div class="flex flex-col gap-2">
            @if (contextLine()) {
              <p class="section-eyebrow">{{ contextLine() }}</p>
            }
            <h1 class="font-display text-2xl font-bold leading-tight tracking-tight @2xl:text-4xl">
              {{ title() }}
            </h1>
            @if (subtitle()) {
              <p class="max-w-2xl text-sm leading-relaxed">{{ subtitle() }}</p>
            }
          </div>
          @if (chips().length) {
            <!-- El fondo de un badge es translúcido en el tema oscuro: acá va sobre una superficie. -->
            <div class="flex flex-wrap gap-2 *:rounded-full *:bg-surface">
              <ng-container [ngTemplateOutlet]="badges" />
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    /* Una línea a la derecha y otra abajo de cada KPI. Las del borde caen fuera de la tarjeta, que
       recorta: no quedan líneas sueltas con cualquier cantidad de KPIs. */
    .kpi {
      box-shadow:
        1px 0 0 var(--border-subtle),
        0 1px 0 var(--border-subtle);
    }

    .hero-card {
      background: var(--hero-bg);
      box-shadow: var(--shadow-md);
    }
  `,
})
export class SectionHeroComponent implements AfterViewInit, OnDestroy {
  private readonly gsap = inject(GsapAnimationsService);
  private readonly locale = inject(LOCALE_ID);

  readonly title = input.required<string>();
  readonly contextLine = input<string>('');
  /** En `slim` se ve solo si no hay `contextLine`. */
  readonly subtitle = input<string>('');
  /** Ícono Lucide en kebab-case. Tiene que estar registrado en `app.config.ts`. */
  readonly icon = input<string | null>(null);
  readonly chips = input<SectionHeroChip[]>([]);
  readonly actions = input<SectionHeroAction[]>([]);
  /** Con una ruta, «Volver» es un link. */
  readonly backRoute = input<string | null>(null);
  readonly backLabel = input<string>('Volver');
  /** «Volver» sin ruta: emite `backClicked`. Para una vista que se cambia dentro de la misma pantalla. */
  readonly backClickable = input<boolean>(false);
  /** La entrada animada de `full`. Con `false`, la anima quien la contiene (`[appBentoReveal]`). */
  readonly animateOnInit = input<boolean>(true);
  readonly density = input<'full' | 'slim'>('full');
  /** La banda de cifras. Solo en `slim`. */
  readonly kpis = input<SectionHeroKpi[]>([]);
  readonly loading = input<boolean>(false);
  /** Cuántos KPIs esperar mientras `kpis` está vacío. */
  readonly loadingKpiCount = input<number>(0);

  readonly actionClick = output<string>();
  readonly backClicked = output<void>();
  readonly kpiClick = output<string>();

  /** La acción que tiene su menú abierto. */
  protected readonly openMenuId = signal<string | null>(null);

  protected readonly menus = computed(
    () =>
      new Map(
        this.actions().map((action) => [
          action.id,
          heroMenuModel(action.menu ?? [], (id) => this.actionClick.emit(id)),
        ]),
      ),
  );

  protected readonly backAriaLabel = computed(() =>
    this.backLabel() === 'Volver' ? 'Volver' : `Volver a ${this.backLabel()}`,
  );

  protected readonly skeletonKpis = computed(() =>
    Array.from({ length: this.loadingKpiCount() }, (_, i) => i),
  );

  private readonly cover = viewChild<ElementRef<HTMLElement>>('cover');

  ngAfterViewInit(): void {
    if (this.animateOnInit()) this.gsap.animateHero(this.cover()?.nativeElement);
  }

  ngOnDestroy(): void {
    // La entrada dura 0.7s: sin esto, al navegar antes sigue corriendo sobre un nodo que ya no está.
    this.gsap.killTweensOf(this.cover()?.nativeElement);
  }

  protected actionClass(action: SectionHeroAction): string {
    const look = action.danger
      ? 'btn-danger-ghost'
      : action.primary
        ? 'btn-primary'
        : 'btn-secondary';
    return action.hiddenOnMobile ? `${look} hidden @2xl:inline-flex` : look;
  }

  protected onMenuHidden(id: string): void {
    // El de otra acción puede haberse abierto antes de que este termine de cerrarse.
    this.openMenuId.update((open) => (open === id ? null : open));
  }

  // ── Puentes al template ─────────────────────────────────────────────────────
  // La lógica está en `section-hero.tokens.ts`: un template solo puede llamar miembros de la clase.
  protected readonly chipVariant = chipVariant;
  protected readonly trendColor = trendColor;
  protected readonly sparklineColor = sparklineColor;
  protected readonly getSparklinePoints = getSparklinePoints;
  protected readonly kpiValueColor = kpiValueColor;
  protected readonly kpiBgTint = kpiBgTint;
  protected readonly kpiDisplay = (kpi: SectionHeroKpi) => kpiDisplay(kpi, this.locale);
  protected readonly trendDisplay = (trend: number) => trendDisplay(trend, this.locale);
}
