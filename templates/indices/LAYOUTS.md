# Registro de Layout Blueprints

> **Regla de uso:** elige el arquetipo de la pantalla con `.claude/rules/layout-blueprints.md` y parte
> de la referencia que dice acá. No inventes estructura si un arquetipo aplica.

## Quick Reference

| Arquetipo | Trigger | De dónde partir |
|-----------|---------|-----------------|
| `dashboard` | Inicio, overview, resumen | `src/app/features/dashboard/dashboard.component.ts` |
| `list` | Índice de entidades | `npx create-koa-agent generate feature <dominio>`. Para comparar columnas, cambia las filas por la tabla de abajo |
| `detail` | Ficha de 1 registro | `npx create-koa-agent generate feature <dominio> --type detail`. Con datos al costado, el esqueleto de abajo |
| `form` | Crear / editar | `npx create-koa-agent generate feature <dominio> --type form` |
| `analytics` | Reportes, métricas | Esqueleto de abajo |
| `settings` | Configuración de la app | Esqueleto de abajo. Los ajustes de cada persona son filas de `src/app/layout/account-drawer.component.ts` |
| `onboarding` | Primer uso, asistente por pasos | Esqueleto de abajo |
| `auth` | Login, registro, recuperar contraseña | `src/app/features/auth/login/login.component.ts` |

## Layouts de este proyecto

> Una pantalla que se arma distinto y se va a repetir se anota acá: cuándo usarla y qué archivo copiar.

| Layout | Cuándo | Referencia |
|--------|--------|------------|
| — | — | — |

<!-- DETAIL:BEGIN -->

## Esqueletos HTML por arquetipo

Todos comparten el marco: el grid llena la ventana, la primera fila es la cabecera y la segunda, el
panel que scrollea por dentro (`.claude/rules/visual-patterns.md`).

### `list` con tabla

Va en el panel del listado generado, en lugar del `<ul>`: el buscador, los filtros y los estados de
carga, error y vacío quedan como están.

```html
<p-table
  class="min-h-0 flex-1"
  [value]="visibles()"
  dataKey="id"
  sortField="fecha"
  [sortOrder]="-1"
  [scrollable]="true"
  scrollHeight="flex"
  [paginator]="visibles().length > 20"
  [rows]="20"
>
  <ng-template #header>
    <tr>
      <th pSortableColumn="cliente">Cliente <p-sortIcon field="cliente" /></th>
      <th pSortableColumn="fecha">Fecha <p-sortIcon field="fecha" /></th>
      <th pSortableColumn="monto" class="text-right">Monto <p-sortIcon field="monto" /></th>
      <th><span class="sr-only">Acciones</span></th>
    </tr>
  </ng-template>
  <ng-template #body let-item>
    <tr>
      <td><span class="item-title">{{ item.cliente }}</span></td>
      <td>{{ item.fecha | appDate }}</td>
      <td class="text-right tabular-nums">{{ item.monto | number }}</td>
      <td class="text-right">
        <button
          type="button"
          class="btn-icon"
          [attr.aria-label]="'Editar la factura de ' + item.cliente"
          data-llm-action="editar-factura"
          (click)="editar(item)"
        >
          <app-icon name="edit" />
        </button>
      </td>
    </tr>
  </ng-template>
</p-table>
```

### `detail` con datos al costado

Dos paneles en la misma fila: en el celular quedan uno debajo del otro.

```html
<section class="bento-grid bento-grid--fill-screen" aria-label="Cliente" appBentoReveal appBentoGridLayout>
  <app-section-hero
    density="slim"
    backRoute="../"
    backLabel="Clientes"
    contextLine="Cliente"
    [title]="facade.data()?.nombre ?? ''"
    [loading]="facade.isLoading()"
    [actions]="[{ id: 'editar', label: 'Editar', icon: 'edit' }]"
    (actionClick)="editar()"
  />

  <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0" data-col-span="8">
    <h2 class="item-title shrink-0 border-b border-border-subtle px-4 py-3">Compras</h2>
    <ul class="min-h-0 flex-1 overflow-y-auto">
      @for (compra of facade.data()?.compras; track compra.id) {
        <li class="flex items-center justify-between gap-4 border-b border-border-subtle px-4 py-3">
          <span class="item-title">{{ compra.producto }}</span>
          <span class="text-sm tabular-nums text-text-secondary">{{ compra.monto | number }}</span>
        </li>
      }
    </ul>
  </div>

  <aside class="bento-banner bento-fill card flex flex-col overflow-hidden p-0" data-col-span="4">
    <h2 class="item-title shrink-0 border-b border-border-subtle px-4 py-3">Datos</h2>
    <dl class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <div>
        <dt class="micro-label">Correo</dt>
        <dd class="text-sm">{{ facade.data()?.correo }}</dd>
      </div>
    </dl>
  </aside>
</section>
```

### `analytics`

Las cifras van en la cabecera y cada gráfico en su pestaña: apilados, en un portátil no entra ninguno
completo. El período se elige al lado del título.

```html
<section class="bento-grid bento-grid--fill-screen" aria-label="Ventas" appBentoReveal appBentoGridLayout>
  <app-section-hero
    density="slim"
    icon="bar-chart-2"
    title="Ventas"
    [kpis]="facade.kpis()"
    [loading]="facade.isLoading()"
    [loadingKpiCount]="4"
  >
    <label for="ventas-periodo" class="sr-only">Período</label>
    <p-select
      inputId="ventas-periodo"
      [options]="periodos"
      [ngModel]="periodo()"
      (ngModelChange)="periodo.set($event)"
    />
  </app-section-hero>

  <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0">
    <div class="shrink-0 border-b border-border-subtle px-4 py-3">
      <app-tabs
        variant="segmented"
        idPrefix="ventas"
        ariaLabel="Qué ver de las ventas"
        [tabs]="vistas"
        [activeId]="vista()"
        (activeIdChange)="vista.set($event)"
      />
    </div>
    <div
      role="tabpanel"
      tabindex="0"
      class="flex min-h-64 flex-1 flex-col overflow-y-auto p-4"
      [id]="'ventas-panel-' + vista()"
      [attr.aria-labelledby]="'ventas-tab-' + vista()"
    >
      @switch (vista()) {
        @case ('evolucion') {
          <!-- El gráfico, con h-full -->
        }
        @case ('detalle') {
          <!-- La misma información en una tabla: un gráfico solo no se puede leer con un lector de pantalla -->
        }
      }
    </div>
  </div>
</section>
```

### `settings`

Una pestaña por tema. Cada ajuste es una fila con su control a la derecha, y se guarda al cambiarlo; si
hay que escribir, un formulario en el panel lateral.

```html
<section class="bento-grid bento-grid--fill-screen" aria-label="Configuración" appBentoReveal appBentoGridLayout>
  <app-section-hero density="slim" icon="settings" title="Configuración" />

  <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0">
    <app-tabs
      class="shrink-0"
      idPrefix="config"
      ariaLabel="Temas de la configuración"
      [tabs]="temas"
      [activeId]="tema()"
      (activeIdChange)="tema.set($event)"
    />
    <div
      role="tabpanel"
      tabindex="0"
      class="min-h-0 flex-1 overflow-y-auto"
      [id]="'config-panel-' + tema()"
      [attr.aria-labelledby]="'config-tab-' + tema()"
    >
      @switch (tema()) {
        @case ('general') {
          <div class="flex items-center justify-between gap-4 border-b border-border-subtle px-4 py-3">
            <div>
              <label for="config-avisos" class="item-title">Avisos por correo</label>
              <p class="text-sm text-text-muted">Uno por día, con lo que quedó pendiente.</p>
            </div>
            <p-toggleswitch
              inputId="config-avisos"
              [ngModel]="facade.avisos()"
              (ngModelChange)="facade.cambiarAvisos($event)"
            />
          </div>
        }
      }
    </div>
  </div>
</section>
```

### `onboarding`

Un asistente corto, una pregunta por paso. Es de las pocas pantallas que usa la portada grande.

```html
<div class="page-narrow flex flex-col gap-4">
  <app-section-hero
    class="min-h-56"
    icon="layers"
    contextLine="Bienvenida"
    title="Configura tu cuenta"
    subtitle="Son tres pasos. Puedes cambiar todo después."
  />

  <div class="card p-4">
    <p-stepper [value]="1" [linear]="true">
      <p-step-list>
        <p-step [value]="1">Tu negocio</p-step>
        <p-step [value]="2">Tu equipo</p-step>
        <p-step [value]="3">Listo</p-step>
      </p-step-list>

      <!-- Cada panel va en su ng-template #content: sin él no muestra nada -->
      <p-step-panels>
        <p-step-panel [value]="1">
          <ng-template #content let-activateCallback="activateCallback">
            <div class="flex flex-col gap-4">
              <!-- campos del paso 1 -->
              <button type="button" class="btn-primary self-end" (click)="activateCallback(2)">
                Siguiente
                <app-icon name="arrow-right" />
              </button>
            </div>
          </ng-template>
        </p-step-panel>

        <p-step-panel [value]="2">
          <ng-template #content let-activateCallback="activateCallback">
            <!-- paso 2 -->
          </ng-template>
        </p-step-panel>

        <p-step-panel [value]="3">
          <ng-template #content>
            <app-empty-state
              icon="check-circle"
              message="Todo listo"
              actionLabel="Ir al inicio"
              actionIcon="arrow-right"
              (action)="terminar()"
            />
          </ng-template>
        </p-step-panel>
      </p-step-panels>
    </p-stepper>
  </div>
</div>
```
