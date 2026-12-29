import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';

import type { ActivityKind, ActivityTone } from '@core/models/ui/dashboard.model';
import type { SectionHeroChip } from '@core/models/section-hero.model';
import { BentoGridLayoutDirective } from '@core/directives/bento-grid-layout.directive';
import { BentoRevealDirective } from '@core/directives/bento-reveal.directive';
import { DashboardFacade } from '@core/facades/dashboard.facade';
import { AuthFacade } from '@core/services/auth.facade';
import { formatAppDate } from '@core/utils/app-time.utils';
import { AlertCardComponent } from '@shared/components/alert-card/alert-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { SectionHeroComponent } from '@shared/components/section-hero/section-hero.component';
import { SkeletonBlockComponent } from '@shared/components/skeleton-block/skeleton-block.component';
import { TabsComponent, type TabOption } from '@shared/components/tabs/tabs.component';
import { RelativeTimePipe } from '@shared/pipes/relative-time.pipe';

type Filter = 'all' | ActivityKind;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'team', label: 'Equipo' },
  { id: 'billing', label: 'Pagos' },
  { id: 'system', label: 'Sistema' },
];

const TONES: Record<ActivityTone, string> = {
  neutral: 'bg-subtle text-text-secondary',
  brand: 'bg-brand-muted text-brand',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  error: 'bg-error-subtle text-error',
};

/**
 * DashboardComponent — la pantalla de inicio, y la referencia de cómo se arma una pantalla:
 *
 * - En escritorio llena la ventana y lo que scrollea es la lista, no la página.
 * - Arriba, una cabecera baja con las cifras; abajo, un solo panel con sus filtros y sus filas.
 * - La primera carga, el error, el refresco que falla y la lista vacía se ven cada uno distinto.
 *
 * Las cifras y la actividad son de ejemplo: se cambian en `DashboardFacade`.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BentoGridLayoutDirective,
    BentoRevealDirective,
    AlertCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    SectionHeroComponent,
    SkeletonBlockComponent,
    TabsComponent,
    RelativeTimePipe,
  ],
  template: `
    <section
      class="bento-grid bento-grid--fill-screen"
      aria-label="Inicio"
      appBentoReveal
      appBentoGridLayout
    >
      <app-section-hero
        density="slim"
        icon="layout-dashboard"
        [contextLine]="today"
        [title]="'Hola, ' + userName()"
        [chips]="chips"
        [kpis]="facade.data()?.kpis ?? []"
        [loading]="facade.isLoading()"
        [loadingKpiCount]="4"
      />

      <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0">
        <div
          class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3"
        >
          <h2 class="item-title">Actividad reciente</h2>
          <app-tabs
            variant="segmented"
            idPrefix="activity"
            ariaLabel="Filtrar la actividad"
            [tabs]="tabs()"
            [activeId]="filter()"
            (activeIdChange)="filter.set($any($event))"
          />
        </div>

        @if (facade.refreshFailed()) {
          <app-alert-card
            class="m-4 shrink-0"
            severity="warning"
            title="Estos datos pueden estar desactualizados"
            actionLabel="Reintentar"
            (action)="facade.initialize()"
          >
            No se pudo cargar la última versión.
          </app-alert-card>
        }

        <!-- tabindex: la lista no tiene nada enfocable, y sin él no se podría scrollear con el teclado. -->
        <div
          role="tabpanel"
          tabindex="0"
          class="flex min-h-0 flex-1 flex-col overflow-y-auto"
          [id]="'activity-panel-' + filter()"
          [attr.aria-labelledby]="'activity-tab-' + filter()"
          [attr.aria-busy]="facade.isLoading() ? 'true' : null"
        >
          @if (facade.error(); as message) {
            <app-error-state class="m-4" [message]="message" (retry)="facade.retryLoad()" />
          } @else if (!facade.hasData()) {
            @for (i of skeletonRows; track i) {
              <div class="flex items-center gap-3 border-b border-border-subtle px-4 py-3">
                <app-skeleton-block width="36px" height="36px" />
                <div class="flex flex-1 flex-col gap-1.5">
                  <app-skeleton-block variant="text" width="35%" />
                  <app-skeleton-block variant="text" width="55%" />
                </div>
              </div>
            }
          } @else {
            <ul>
              @for (item of visible(); track item.id) {
                <li class="flex items-center gap-3 border-b border-border-subtle px-4 py-3">
                  <span
                    class="flex size-9 shrink-0 items-center justify-center rounded-lg"
                    [class]="tones[item.tone]"
                  >
                    <app-icon [name]="item.icon" [size]="16" />
                  </span>
                  <div
                    class="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 @2xl:flex-row @2xl:items-center @2xl:justify-between"
                  >
                    <div class="min-w-0">
                      <p class="item-title">{{ item.title }}</p>
                      <p class="text-sm wrap-anywhere text-text-muted">{{ item.description }}</p>
                    </div>
                    <time class="shrink-0 text-xs text-text-muted" [attr.datetime]="item.at">
                      {{ item.at | relativeTime }}
                    </time>
                  </div>
                </li>
              }
            </ul>
            @if (visible().length === 0) {
              <app-empty-state
                class="flex-1"
                icon="activity"
                message="Todavía no hay actividad"
                subtitle="Aquí vas a ver lo último que pase en tu cuenta."
              />
            }
          }
        </div>
      </div>
    </section>
  `,
})
export class DashboardComponent implements OnInit {
  protected readonly facade = inject(DashboardFacade);
  private readonly auth = inject(AuthFacade);

  // Quítala cuando `DashboardFacade` traiga tus datos.
  protected readonly chips: SectionHeroChip[] = [{ label: 'Datos de ejemplo', icon: 'info' }];

  protected readonly today = formatAppDate(new Date(), { dateStyle: 'full' });
  protected readonly userName = computed(
    () => this.auth.currentUser()?.name?.split(' ')[0] ?? 'Equipo',
  );

  protected readonly filter = signal<Filter>('all');

  protected readonly tabs = computed<TabOption[]>(() =>
    FILTERS.map((option) => ({ ...option, count: this.activityOf(option.id).length })),
  );
  protected readonly visible = computed(() => this.activityOf(this.filter()));

  protected readonly tones = TONES;
  protected readonly skeletonRows = [1, 2, 3, 4, 5];

  ngOnInit(): void {
    this.facade.initialize();
  }

  private activityOf(filter: Filter) {
    const activity = this.facade.data()?.activity ?? [];
    return filter === 'all' ? activity : activity.filter((item) => item.kind === filter);
  }
}
