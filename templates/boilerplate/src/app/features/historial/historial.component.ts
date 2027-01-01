import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { BentoGridLayoutDirective } from '@core/directives/bento-grid-layout.directive';
import { BentoRevealDirective } from '@core/directives/bento-reveal.directive';
import { HistorialFacade } from '@core/facades/historial.facade';
import type { AccionHistorial, Cambio } from '@core/models/ui/historial.model';
import { LayoutDrawerFacadeService } from '@core/services/layout-drawer.facade.service';
import { AlertCardComponent } from '@shared/components/alert-card/alert-card.component';
import { ClearFiltersButtonComponent } from '@shared/components/clear-filters-button/clear-filters-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { SectionHeroComponent } from '@shared/components/section-hero/section-hero.component';
import { SelectComponent } from '@shared/components/select/select.component';
import { SkeletonBlockComponent } from '@shared/components/skeleton-block/skeleton-block.component';
import { AppDatePipe } from '@shared/pipes/app-date.pipe';
import { HistorialDetalleComponent } from './historial-detalle.component';

const LOOK: Record<AccionHistorial, { icon: string; tono: string }> = {
  INSERT: { icon: 'plus', tono: 'bg-success-subtle text-success' },
  UPDATE: { icon: 'edit', tono: 'bg-subtle text-text-secondary' },
  DELETE: { icon: 'trash-2', tono: 'bg-error-subtle text-error' },
};

/**
 * HistorialComponent — quién hizo cada cosa. Solo entra un admin.
 *
 * Aparece lo de las tablas que tienen el trigger `private.guardar_historial()`, desde que lo tienen.
 */
@Component({
  selector: 'app-historial',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BentoGridLayoutDirective,
    BentoRevealDirective,
    AlertCardComponent,
    ClearFiltersButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    SectionHeroComponent,
    SelectComponent,
    SkeletonBlockComponent,
    AppDatePipe,
  ],
  template: `
    <section
      class="bento-grid bento-grid--fill-screen"
      aria-label="Historial"
      appBentoReveal
      appBentoGridLayout
    >
      <app-section-hero
        density="slim"
        icon="history"
        title="Historial"
        subtitle="Quién creó, cambió o borró cada registro"
      />

      <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0">
        <div
          class="grid shrink-0 grid-cols-2 items-center gap-3 border-b border-border-subtle px-4 py-3 @2xl:flex @2xl:flex-wrap"
        >
          <app-select
            class="@2xl:w-44"
            ariaLabel="Acción"
            placeholder="Acción"
            [clearable]="true"
            [options]="acciones"
            [value]="facade.filtros().accion"
            (valueChange)="facade.filtrar({ accion: $any($event) })"
          />
          <app-select
            class="@2xl:w-48"
            ariaLabel="Registro"
            placeholder="Registro"
            [clearable]="true"
            [searchable]="true"
            [options]="facade.data()?.tablas ?? []"
            [value]="facade.filtros().tabla"
            (valueChange)="facade.filtrar({ tabla: $any($event) })"
          />
          <app-select
            class="@2xl:w-48"
            ariaLabel="Persona"
            placeholder="Persona"
            [clearable]="true"
            [searchable]="true"
            [options]="facade.data()?.personas ?? []"
            [value]="facade.filtros().persona"
            (valueChange)="facade.filtrar({ persona: $any($event) })"
          />
          <app-select
            class="@2xl:w-44"
            ariaLabel="Período"
            placeholder="Período"
            [clearable]="true"
            [options]="periodos"
            [value]="facade.filtros().dias"
            (valueChange)="facade.filtrar({ dias: $any($event) })"
          />
          <app-clear-filters-button
            llmSubject="historial"
            [active]="facade.hayFiltros()"
            (clear)="facade.limpiarFiltros()"
          />
        </div>

        @if (facade.filtros().fila !== null) {
          <p
            class="shrink-0 border-b border-border-subtle px-4 py-2.5 text-sm text-text-secondary"
            role="status"
          >
            Solo lo que le pasó a este registro.
          </p>
        }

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

        <div
          class="flex min-h-0 flex-1 flex-col overflow-y-auto"
          [attr.aria-busy]="facade.isLoading() ? 'true' : null"
        >
          @if (facade.error(); as mensaje) {
            <app-error-state class="m-4" [message]="mensaje" (retry)="facade.retryLoad()" />
          } @else if (!facade.hasData()) {
            @for (i of filasDeCarga; track i) {
              <div class="flex items-center gap-3 border-b border-border-subtle px-4 py-3">
                <app-skeleton-block width="36px" height="36px" />
                <div class="flex flex-1 flex-col gap-1.5">
                  <app-skeleton-block variant="text" width="30%" />
                  <app-skeleton-block variant="text" width="55%" />
                </div>
              </div>
            }
          } @else if (cambios().length > 0) {
            <ul>
              @for (cambio of cambios(); track cambio.id) {
                <li class="border-b border-border-subtle">
                  <button
                    type="button"
                    class="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-elevated"
                    data-llm-action="ver-cambio"
                    (click)="abrir(cambio)"
                  >
                    <span
                      class="flex size-9 shrink-0 items-center justify-center rounded-lg"
                      [class]="look[cambio.accion].tono"
                    >
                      <app-icon [name]="look[cambio.accion].icon" [size]="16" [ariaHidden]="true" />
                    </span>
                    <span
                      class="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 @2xl:flex-row @2xl:items-center @2xl:justify-between"
                    >
                      <span class="min-w-0">
                        <span class="item-title block wrap-anywhere">{{ cambio.registro }}</span>
                        <span class="block text-sm wrap-anywhere text-text-muted">
                          {{ cambio.quien }} {{ cambio.resumen }}
                        </span>
                      </span>
                      <time
                        class="shrink-0 text-xs text-text-muted"
                        [attr.datetime]="cambio.cuando"
                      >
                        {{ cambio.cuando | appDate: 'dd/MM/yyyy HH:mm' }}
                      </time>
                    </span>
                  </button>
                </li>
              }
            </ul>
            @if (facade.data()?.hayMas) {
              <button
                type="button"
                class="btn-secondary m-4 shrink-0 self-center"
                data-llm-action="mostrar-mas-historial"
                [disabled]="facade.cargandoMas()"
                (click)="facade.cargarMas()"
              >
                {{ facade.cargandoMas() ? 'Cargando…' : 'Mostrar más' }}
              </button>
            }
          } @else if (facade.hayFiltros()) {
            <app-empty-state
              class="flex-1"
              icon="search"
              message="Nada con estos filtros"
              subtitle="Prueba con otra persona o un período más largo."
              actionLabel="Limpiar filtros"
              actionIcon="x"
              (action)="facade.limpiarFiltros()"
            />
          } @else {
            <app-empty-state
              class="flex-1"
              icon="history"
              message="Todavía no hay nada anotado"
              subtitle="Lo que alguien cree, cambie o borre va a aparecer aquí."
            />
          }
        </div>
      </div>
    </section>
  `,
})
export class HistorialComponent implements OnInit {
  protected readonly facade = inject(HistorialFacade);
  private readonly drawer = inject(LayoutDrawerFacadeService);

  protected readonly look = LOOK;
  protected readonly filasDeCarga = [1, 2, 3, 4, 5];
  protected readonly acciones = [
    { label: 'Lo creado', value: 'INSERT' },
    { label: 'Lo cambiado', value: 'UPDATE' },
    { label: 'Lo borrado', value: 'DELETE' },
  ];
  protected readonly periodos = [
    { label: 'Hoy', value: 1 },
    { label: '7 días', value: 7 },
    { label: '30 días', value: 30 },
  ];

  protected readonly cambios = computed(() => this.facade.data()?.cambios ?? []);

  ngOnInit(): void {
    this.facade.initialize();
  }

  protected abrir(cambio: Cambio): void {
    this.drawer.open(
      HistorialDetalleComponent,
      cambio.registro,
      LOOK[cambio.accion].icon,
      undefined,
      { cambio },
    );
  }
}
