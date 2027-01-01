import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import type { MenuOption } from '@core/models/menu.model';
import type { SectionHeroAction, SectionHeroKpi } from '@core/models/section-hero.model';
import type { SelectOption } from '@core/models/select.model';
import { pageRows } from '@core/utils/pagination.utils';
import { ariaSortOf, nextSort, sortRows, type TableSort } from '@core/utils/table-sort.utils';
import type { PasswordRequirement } from '@core/utils/password-policy.utils';
import { AlertCardComponent } from '@shared/components/alert-card/alert-card.component';
import { AsyncBtnComponent } from '@shared/components/async-btn/async-btn.component';
import { AvatarComponent } from '@shared/components/avatar/avatar.component';
import { BadgeComponent } from '@shared/components/badge/badge.component';
import { CalendarComponent } from '@shared/components/calendar/calendar.component';
import { ClearFiltersButtonComponent } from '@shared/components/clear-filters-button/clear-filters-button.component';
import { DateInputComponent } from '@shared/components/date-input/date-input.component';
import { DrawerFormComponent } from '@shared/components/drawer-form/drawer-form.component';
import { EmailInputComponent } from '@shared/components/email-input/email-input.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { KpiCardComponent } from '@shared/components/kpi-card/kpi-card.component';
import { MenuComponent } from '@shared/components/menu/menu.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { PasswordRequirementsComponent } from '@shared/components/password-requirements/password-requirements.component';
import { PhoneInputComponent } from '@shared/components/phone-input/phone-input.component';
import { PopoverComponent } from '@shared/components/popover/popover.component';
import { SectionHeroComponent } from '@shared/components/section-hero/section-hero.component';
import { SegmentedComponent } from '@shared/components/segmented/segmented.component';
import { SelectComponent } from '@shared/components/select/select.component';
import { SkeletonBlockComponent } from '@shared/components/skeleton-block/skeleton-block.component';
import { SortControlComponent } from '@shared/components/sort-control/sort-control.component';
import { SortHeaderComponent } from '@shared/components/sort-header/sort-header.component';
import { StepperComponent } from '@shared/components/stepper/stepper.component';
import { TabsComponent, type TabOption } from '@shared/components/tabs/tabs.component';

/**
 * Todas las piezas de `shared/components/` con sus estados, cada una en un `data-pieza`.
 * Solo usa piezas `app-*`: así no cambia cuando cambia la librería que tienen adentro.
 */
@Component({
  selector: 'app-galeria-piezas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertCardComponent,
    AsyncBtnComponent,
    AvatarComponent,
    BadgeComponent,
    CalendarComponent,
    ClearFiltersButtonComponent,
    DateInputComponent,
    DrawerFormComponent,
    EmailInputComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    KpiCardComponent,
    MenuComponent,
    PaginatorComponent,
    StepperComponent,
    PasswordRequirementsComponent,
    PhoneInputComponent,
    PopoverComponent,
    SectionHeroComponent,
    SegmentedComponent,
    SelectComponent,
    SkeletonBlockComponent,
    SortControlComponent,
    SortHeaderComponent,
    TabsComponent,
  ],
  styles: `
    section {
      padding: 1rem;
      background: var(--bg-base);
      display: grid;
      gap: 1rem;
    }
    .fila {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      align-items: center;
    }
    .campos {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
    }
  `,
  template: `
    <main>
      <h1 class="sr-only">Galería de piezas</h1>

      <section data-pieza="alert-card">
        @for (s of severidades; track s) {
          <app-alert-card [severity]="s" [title]="'Aviso ' + s" actionLabel="Ver" [dismissible]="true">
            Un texto que explica qué pasó y qué se puede hacer.
          </app-alert-card>
        }
      </section>

      <section data-pieza="async-btn">
        <div class="fila">
          <app-async-btn label="Guardar" icon="save" />
          <app-async-btn label="Guardar" [small]="true" />
          <app-async-btn label="Guardar" [disabled]="true" />
          <app-async-btn label="Guardar" [loading]="true" />
        </div>
      </section>

      <section data-pieza="badge">
        <div class="fila">
          @for (v of variantes; track v) {
            <app-badge [variant]="v">{{ v }}</app-badge>
          }
        </div>
      </section>

      <section data-pieza="clear-filters-button">
        <div class="fila">
          <app-clear-filters-button [active]="true" />
          <app-clear-filters-button [active]="false" />
        </div>
      </section>

      <section data-pieza="date-input">
        <div class="campos">
          <app-date-input id="fecha" label="Fecha" [value]="fecha()" (valueChange)="fecha.set($event)" />
          <app-date-input id="fecha-vacia" label="Sin fecha" [required]="true" value="" />
          <app-date-input id="fecha-apagada" label="Deshabilitada" [disabled]="true" value="2026-03-10" />
        </div>
      </section>

      <section data-pieza="date-input-calendario">
        <app-date-input
          id="fecha-calendario"
          label="Calendario con límites"
          [inline]="true"
          [value]="limitada()"
          (valueChange)="limitada.set($event)"
          min="2026-03-05"
          max="2026-03-25"
        />
        <output class="sr-only">{{ limitada() }}</output>
      </section>

      <section data-pieza="drawer-form">
        <app-drawer-form>
          <h2 class="section-title">Datos</h2>
          <p class="text-text-secondary">El formulario va acá.</p>
          <ng-container ngProjectAs="[drawer-form-footer]">
            <button type="button" class="btn-secondary">Cancelar</button>
            <button type="button" class="btn-primary">Guardar</button>
          </ng-container>
        </app-drawer-form>
      </section>

      <section data-pieza="email-input">
        <div class="campos">
          <app-email-input id="correo" value="ana@ejemplo.com" [required]="true" />
          <app-email-input id="correo-mal" value="ana@" [forceDirty]="true" />
        </div>
      </section>

      <section data-pieza="empty-state">
        <app-empty-state
          message="Todavía no hay clientes"
          subtitle="Cuando agregues el primero, aparece acá."
          icon="users"
          actionLabel="Nuevo cliente"
        />
      </section>

      <section data-pieza="error-state">
        <app-error-state message="No se pudo conectar. Revisa tu conexión." />
      </section>

      <section data-pieza="icon">
        <div class="fila">
          <app-icon name="home" />
          <app-icon name="star" [size]="24" color="var(--state-warning)" />
          <app-icon name="settings" [size]="32" />
        </div>
      </section>

      <section data-pieza="kpi-card">
        <div class="campos">
          <app-kpi-card [value]="1204" label="Ventas" prefix="$" [trend]="12.4" trendLabel="vs. mes anterior" />
          <app-kpi-card [value]="87" label="Ocupación" suffix="%" [trend]="-3" [accent]="true" />
          <app-kpi-card [value]="0" label="Cargando" [loading]="true" />
        </div>
      </section>

      <section data-pieza="password-requirements">
        <app-password-requirements [requirements]="requisitos" strength="fair" />
      </section>

      <section data-pieza="phone-input">
        <div class="campos">
          <app-phone-input id="telefono" value="" />
          <app-phone-input id="telefono-mal" value="12" [required]="true" [forceDirty]="true" />
        </div>
      </section>

      <section data-pieza="section-hero-slim">
        <app-section-hero
          density="slim"
          icon="users"
          title="Clientes"
          subtitle="Los que compraron este año"
          [chips]="[{ label: 'Activos', style: 'success' }]"
          [actions]="acciones"
          [kpis]="kpis"
          [animateOnInit]="false"
        />
      </section>

      <section data-pieza="section-hero-full">
        <app-section-hero
          title="Panel general"
          contextLine="Lunes 2 de marzo"
          subtitle="Lo importante de hoy"
          [backClickable]="true"
          [actions]="acciones"
          [animateOnInit]="false"
        />
      </section>

      <section data-pieza="section-hero-cargando">
        <app-section-hero density="slim" title="Clientes" [loading]="true" [loadingKpiCount]="3" />
      </section>

      <section data-pieza="skeleton-block">
        <app-skeleton-block variant="text" width="60%" />
        <app-skeleton-block height="48px" />
        <app-skeleton-block variant="circle" width="48px" height="48px" />
      </section>

      <section data-pieza="sort-control">
        <app-sort-control [options]="orden" [sort]="null" />
        <app-sort-control [options]="orden" [sort]="{ field: 'nombre', direction: 'asc' }" />
      </section>

      <section data-pieza="sort-header">
        <table>
          <thead>
            <tr>
              <th scope="col"><app-sort-header label="Nombre" field="nombre" [sort]="{ field: 'nombre', direction: 'desc' }" /></th>
              <th scope="col"><app-sort-header label="Fecha" field="fecha" /></th>
            </tr>
          </thead>
        </table>
      </section>

      @for (v of ['line', 'segmented', 'pill']; track v) {
        <section [attr.data-pieza]="'tabs-' + v">
          <app-tabs
            [variant]="$any(v)"
            [idPrefix]="v"
            [ariaLabel]="'Pestañas ' + v"
            [tabs]="pestanas"
            [activeId]="activa()"
            (activeIdChange)="activa.set($event)"
          />
          @for (p of pestanas; track p.id) {
            <div role="tabpanel" [id]="v + '-panel-' + p.id" [attr.aria-labelledby]="v + '-tab-' + p.id" [hidden]="p.id !== activa()">
              {{ p.label }}
            </div>
          }
        </section>
      }

      <section data-pieza="tabs-angostas">
        <div style="width: 200px">
          <app-tabs ariaLabel="Sección" [tabs]="muchas" activeId="0" />
        </div>
      </section>

      <section data-pieza="avatar">
        <div class="fila">
          <app-avatar initials="AR" />
          <app-avatar initials="AR" size="lg" />
          <app-avatar initials="AR" size="xl" />
          <app-avatar [image]="foto" size="lg" />
        </div>
      </section>

      <section data-pieza="menu">
        <div class="fila">
          <button type="button" class="btn-secondary" aria-haspopup="menu" [attr.aria-expanded]="fila.isOpen()" (click)="fila.toggle($event)">
            Opciones de la fila
          </button>
          <app-menu #fila ariaLabel="Opciones de la fila" [options]="opciones" />
        </div>
      </section>

      <section data-pieza="popover">
        <div class="fila">
          <button type="button" class="btn-secondary" aria-haspopup="dialog" [attr.aria-expanded]="ayuda.isOpen()" (click)="ayuda.toggle($event)">
            Qué es esto
          </button>
          <app-popover #ayuda ariaLabel="Qué es esto">
            <p class="m-0 text-sm text-text-secondary">El total incluye los impuestos.</p>
          </app-popover>
        </div>
      </section>

      <section data-pieza="select">
        <div class="flex max-w-xs flex-col gap-2">
          <label class="field-label" for="lista-estado">Estado</label>
          <app-select id="lista-estado" [options]="estados" value="pagada" />
          <label class="field-label" for="lista-cliente">Cliente</label>
          <app-select id="lista-cliente" [options]="clientes" [searchable]="true" [clearable]="true" placeholder="Elige un cliente" [(value)]="cliente" />
          <label class="field-label" for="lista-error">Con error</label>
          <app-select id="lista-error" [options]="estados" [invalid]="true" placeholder="Elige un estado" />
          <label class="field-label" for="lista-apagada">Deshabilitada</label>
          <app-select id="lista-apagada" [options]="estados" [disabled]="true" value="pagada" />
          <label class="field-label" for="lista-comparar">Un campo común, para comparar</label>
          <input id="lista-comparar" class="field-input" value="Pagada" />
        </div>
      </section>

      <section data-pieza="calendar">
        <div style="width: 300px">
          <app-calendar [value]="dia()" (valueChange)="dia.set($event)" />
        </div>
      </section>

      <section data-pieza="tabla">
        <div class="card overflow-hidden p-0">
          <div class="overflow-x-auto">
            <table class="data-table" aria-label="Facturas">
              <thead>
                <tr>
                  <th scope="col" [attr.aria-sort]="ariaSortOf(ordenTabla(), 'cliente')">
                    <app-sort-header label="Cliente" field="cliente" [sort]="ordenTabla()" (sortClick)="ordenarPor('cliente')" />
                  </th>
                  <th scope="col">Estado</th>
                  <th scope="col" class="text-right" [attr.aria-sort]="ariaSortOf(ordenTabla(), 'monto')">
                    <app-sort-header label="Monto" field="monto" [sort]="ordenTabla()" (sortClick)="ordenarPor('monto')" />
                  </th>
                  <th scope="col"><span class="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                @for (fila of facturas(); track fila.id) {
                  <tr>
                    <td><span class="item-title">{{ fila.cliente }}</span></td>
                    <td><app-badge variant="success">Pagada</app-badge></td>
                    <td class="text-right tabular-nums">{{ fila.monto }}</td>
                    <td class="text-right">
                      <button type="button" class="btn-icon" [attr.aria-label]="'Editar la factura de ' + fila.cliente">
                        <app-icon name="edit" [size]="16" />
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-paginator [total]="45" [pageSize]="4" [page]="pagina()" (pageChange)="pagina.set($event)" />
        </div>
      </section>

      <section data-pieza="stepper" class="flex flex-col gap-4">
        <app-stepper [steps]="pasos" [current]="1" />
        <app-stepper [steps]="pasos" [current]="2" />
      </section>

      <section data-pieza="casillas" class="flex flex-wrap items-center gap-6 text-sm">
        <label class="flex items-center gap-2"><input type="checkbox" class="checkbox" checked /> Activo</label>
        <label class="flex items-center gap-2"><input type="checkbox" class="checkbox" /> Archivado</label>
        <label class="flex items-center gap-2"><input type="radio" class="checkbox" name="turno" checked /> Mañana</label>
        <label class="flex items-center gap-2"><input type="checkbox" role="switch" class="switch" checked /> Avisos</label>
        <label class="flex items-center gap-2"><input type="checkbox" role="switch" class="switch" /> Resumen</label>
        <label class="flex items-center gap-2"><input type="checkbox" role="switch" class="switch" checked disabled /> Fijo</label>
      </section>

      <section data-pieza="segmented">
        <div class="fila">
          <app-segmented ariaLabel="Período" [options]="periodos" value="mes" />
        </div>
      </section>
    </main>
  `,
})
export class GaleriaPiezasComponent {
  protected readonly severidades = ['info', 'success', 'warning', 'error'] as const;
  protected readonly variantes = ['success', 'warning', 'error', 'info', 'neutral', 'brand'] as const;
  protected readonly fecha = signal('2026-03-10');
  protected readonly limitada = signal('2026-03-10');
  protected readonly activa = signal('todo');

  protected readonly orden = [
    { label: 'Nombre', value: 'nombre' },
    { label: 'Fecha', value: 'fecha' },
  ];
  protected readonly pestanas: TabOption[] = [
    { id: 'todo', label: 'Todo', count: 5 },
    { id: 'pagos', label: 'Pagos', icon: 'file-text' },
    { id: 'vieja', label: 'Archivo', disabled: true },
    { id: 'equipo', label: 'Equipo' },
  ];
  /** Con nombres largos y sin íconos no entran: se vuelven una lista desplegable. */
  protected readonly muchas: TabOption[] = ['Información general', 'Movimientos', 'Documentos', 'Historial'].map(
    (label, i) => ({ id: String(i), label }),
  );
  protected readonly requisitos = [
    { id: 'length', label: 'Al menos 8 caracteres', met: true },
    { id: 'number', label: 'Un número', met: false },
  ] as PasswordRequirement[];
  protected readonly pasos = ['Tu negocio', 'Tu equipo', 'Listo'];
  protected readonly dia = signal('2026-03-10');
  protected readonly pagina = signal(1);
  protected readonly ordenTabla = signal<TableSort<'cliente' | 'monto'> | null>({ field: 'cliente', direction: 'asc' });
  protected readonly ariaSortOf = ariaSortOf;
  private readonly todas = Array.from({ length: 45 }, (_, i) => ({
    id: i,
    cliente: `Cliente ${i + 1}`,
    monto: (i * 7919) % 1000,
  }));
  protected readonly facturas = computed(() =>
    pageRows(sortRows(this.todas, this.ordenTabla(), (fila, campo) => fila[campo]), this.pagina(), 4),
  );
  protected readonly cliente = signal<string | null>(null);
  protected readonly estados: SelectOption[] = [
    { value: 'pagada', label: 'Pagada' },
    { value: 'pendiente', label: 'Pendiente' },
    { value: 'anulada', label: 'Anulada', disabled: true },
    { value: 'vencida', label: 'Vencida' },
  ];
  protected readonly clientes: SelectOption[] = [
    { value: '1', label: 'Ana Pérez', hint: '12.345.678-5' },
    { value: '2', label: 'José Núñez', hint: '9.876.543-2' },
    ...Array.from({ length: 200 }, (_, i) => ({ value: `c${i}`, label: `Cliente ${i + 1}` })),
  ];
  protected readonly periodos: SelectOption[] = [
    { value: 'semana', label: 'Semana' },
    { value: 'mes', label: 'Mes' },
    { value: 'anio', label: 'Año', disabled: true },
  ];
  protected readonly foto =
    'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1"%3E%3Cpath fill="%230d9488" d="M0 0h1v1H0z"/%3E%3Cpath fill="%23f59e0b" d="M1 0h1v1H1z"/%3E%3C/svg%3E';
  protected readonly opciones: MenuOption[] = [
    { id: 'editar', label: 'Editar', icon: 'edit' },
    { id: 'duplicar', label: 'Duplicar', icon: 'copy' },
    { id: 'borrar', label: 'Eliminar', icon: 'trash-2', danger: true, separator: true },
  ];
  protected readonly acciones: SectionHeroAction[] = [
    { id: 'nuevo', label: 'Nuevo cliente', icon: 'plus', primary: true },
    {
      id: 'mas',
      label: 'Más',
      menu: [
        { id: 'grupo', label: 'Exportar', header: true },
        { id: 'pdf', label: 'PDF', icon: 'file-text' },
        { id: 'excel', label: 'Excel', icon: 'download', disabled: true, hint: 'Sin permiso' },
      ],
    },
  ];
  protected readonly kpis: SectionHeroKpi[] = [
    { id: 'a', label: 'Activos', value: '1.204', trend: 8, trendSuffix: '%', sparkline: [0.1, 0.4, 0.3, 0.7, 0.6, 1] },
    { id: 'b', label: 'Deuda', value: '320', prefix: '$', trend: -2, color: 'error' },
    { id: 'c', label: 'Nuevos', value: 12, clickable: true },
  ];

  protected ordenarPor(campo: 'cliente' | 'monto'): void {
    this.ordenTabla.set(nextSort(this.ordenTabla(), campo));
  }
}
