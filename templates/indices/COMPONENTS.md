<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Componentes (Atomic Design)

> **Antes de crear un componente de UI, busca aquí si ya existe uno que resuelva el problema.** Un duplicado
> se nota tarde: dos versiones de lo mismo que se arreglan por separado. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano.

## Átomos (Atoms)
*Elementos UI básicos e indivisibles (botones, inputs, badges).*

| Componente | API (inputs / outputs) | Descripción | Ubicación | Estado |
|------------|------------------------|-------------|-----------|--------|
| `app-skeleton-block` | `variant:('rect'\|'circle'\|'text')` `width?:string` `height?:string` | Bloque placeholder para estados de carga | `shared/components/skeleton-block/skeleton-block.component.ts` | ✅ Estable |
| `app-icon` | `name:string` (req, kebab-case) `size?:number` (def 16) `color?:string` `ariaHidden?:boolean` | Wrapper Lucide — SIEMPRE con `[attr.aria-label]` si es icono de acción | `shared/components/icon/icon.component.ts` | ✅ Estable |
| `app-badge` | `variant?:('success'\|'warning'\|'error'\|'info'\|'neutral'\|'brand')`; el texto va adentro | Etiqueta de estado, con el contraste ya resuelto. Una armada a mano la frena ARCH-15 | `shared/components/badge/badge.component.ts` | ✅ Estable |
| `app-avatar` | `initials?:string` `image?:string` `size?:('md'\|'lg'\|'xl')` | La foto de una persona, o sus iniciales si no tiene. Es decorativo: el nombre va al lado o en el `aria-label` del botón | `shared/components/avatar/avatar.component.ts` | ✅ Estable |

## Moléculas (Molecules)
*Agrupación de átomos que forman una unidad funcional simple.*

| Componente | API (inputs / outputs) | Descripción | Ubicación | Estado |
|------------|------------------------|-------------|-----------|--------|
| `app-kpi-card` | `value:number` (req) `label:string` (req) `suffix?:string` `prefix?:string` `trend?:number` `trendLabel?:string` `accent?:boolean` `loading?:boolean` | Una cifra dentro de un panel, con contador animado, tendencia y skeleton interno (`loading`). Las cifras de una pantalla van en `kpis` de `app-section-hero` | `shared/components/kpi-card/kpi-card.component.ts` | ✅ Estable |
| `app-section-hero` | `title:string` (req) `density?:('full'\|'slim')` `actions?` `kpis?` `chips?` `icon?` `subtitle?` `contextLine?` `backRoute?` `backLabel?` `loading?` → `actionClick:string` `kpiClick:string` `backClicked` | La cabecera de toda pantalla: título, acciones, chips y KPIs. `density="slim"` donde se trabaja; sin `density`, la portada de una bienvenida. Lo que se le ponga adentro va a la derecha, antes de las acciones | `shared/components/section-hero/section-hero.component.ts` | ✅ Estable |
| `app-tabs` | `tabs:TabOption[]` (req) `activeId:string` (req) `variant?:('line'\|'segmented'\|'pill')` `ariaLabel?` `idPrefix?` `uppercase?` → `activeIdChange:string` | Pestañas. Si no entran se abrevian, y al final son un desplegable. Con `idPrefix="pedidos"`, el panel lleva `id="pedidos-panel-<id>"` | `shared/components/tabs/tabs.component.ts` | ✅ Estable |

## Moléculas — Feedback
*Comunicación de estados del sistema al usuario.*

| Componente | API (inputs / outputs) | Descripción | Ubicación | Estado |
|------------|------------------------|-------------|-----------|--------|
| `app-empty-state` | `message:string` (req) `subtitle?:string` `icon?:string` `actionLabel?:string` `actionIcon?:string` → `action:OutputEmitterRef<void>` | Estado vacío con acción opcional | `shared/components/empty-state/empty-state.component.ts` | ✅ Estable |
| `app-alert-card` | `title:string` (req) `severity?:('error'\|'warning'\|'info'\|'success')` `actionLabel?:string` `dismissible?:boolean` → `action:OutputEmitterRef<void>` `dismissed:OutputEmitterRef<void>` | Alerta contextual con acción y dismiss | `shared/components/alert-card/alert-card.component.ts` | ✅ Estable |
| `app-error-state` | `message:string` (req) `title?:string` `retryLabel?:string` → `retry` | La carga falló y no hay datos que mostrar; con botón para reintentar | `shared/components/error-state/error-state.component.ts` | ✅ Estable |

## Moléculas — Acciones y listas

| Componente | API (inputs / outputs) | Descripción | Ubicación | Estado |
|------------|------------------------|-------------|-----------|--------|
| `app-async-btn` | `label:string` (req) `icon?` `loading?` `success?` `error?` `disabled?` `small?` `loadingLabel?` `successLabel?` `errorLabel?` `llmAction?` | Botón con estados loading → success/error que vuelven solos a idle (btn-primary / btn-success-soft / btn-danger-solid, ancho estable, `aria-busy` y anuncio `aria-live`) | `shared/components/async-btn/async-btn.component.ts` | ✅ Estable |
| `app-sort-header` | `label:string` (req) `field:string` (req) `sort?:TableSort` `llmSubject?` → `sortClick` | Título de columna ordenable; el `aria-sort` del `<th>` lo pone la lista con `ariaSortOf()` | `shared/components/sort-header/sort-header.component.ts` | ✅ Estable |
| `app-sort-control` | `options:{label,value}[]` (req) `sort?:TableSort` `llmSubject?` → `fieldChange:string\|null` `directionToggle` | "Ordenar por" + sentido, para vistas de tarjetas sin cabecera | `shared/components/sort-control/sort-control.component.ts` | ✅ Estable |
| `app-paginator` | `total:number` (req) `page:number` (req, desde 1) `pageSize?:number` (def 20) → `pageChange:number` | Pasar de página en una tabla, con las filas en la pantalla (`pageRows()`) o pedidas al servidor. Con una sola página no aparece | `shared/components/paginator/paginator.component.ts` | ✅ Estable |
| `app-clear-filters-button` | `active:boolean` (req) `llmSubject?` → `clear` | "Limpiar filtros": solo aparece con algún filtro activo; `display: contents` para no dejar hueco | `shared/components/clear-filters-button/clear-filters-button.component.ts` | ✅ Estable |
| `app-menu` | `options:MenuOption[]` (req) `ariaLabel:string` (req) → `selected:string` (el `id`). El botón llama a `menu.toggle($event)` y lee `menu.isOpen()` | Lista de acciones que se abre desde un botón, con títulos, separadores, deshabilitadas con motivo y teclado completo. Lo que se le ponga adentro queda arriba | `shared/components/menu/menu.component.ts` | ✅ Estable |
| `app-popover` | `ariaLabel:string` (req) → `opened`. Mismos `toggle($event)` e `isOpen()`, más `close()` | Panel chico que se abre desde un botón, con cualquier contenido | `shared/components/popover/popover.component.ts` | ✅ Estable |

## Moléculas — Campos de formulario

*Todos usan las clases `.field-*` de `_form-fields.scss` y muestran el feedback recién al salir del campo (o con `forceDirty`).*

| Componente | API (inputs / outputs) | Descripción | Ubicación | Estado |
|------------|------------------------|-------------|-----------|--------|
| `app-date-input` | `value?:string` (`YYYY-MM-DD`) `label?` `id?` `required?` `disabled?` `inline?` `readonlyInput?` `min?` `max?` `placeholder?` `invalid?` `describedBy?` → `valueChange:string`. También con `formControlName` | Fecha escrita como dd/mm/aaaa o elegida en el calendario. Una que no existe o está fuera de los límites vale `''` y se avisa al salir. Para un rango, dos, con `[min]` en el segundo | `shared/components/date-input/date-input.component.ts` | ✅ Estable |
| `app-calendar` | `value?:string` (`YYYY-MM-DD`) `min?` `max?` → `valueChange:string` | El calendario solo, para una pantalla que elige un día. En un formulario, `app-date-input` | `shared/components/calendar/calendar.component.ts` | ✅ Estable |
| `app-email-input` | `value:string` (req) `id?` `label?` `required?` `placeholder?` `forceDirty?` → `valueChange:string` | Correo con validación de formato; al salir emite el valor normalizado | `shared/components/email-input/email-input.component.ts` | ✅ Estable |
| `app-phone-input` | `value?:string` (E.164) `id?` `label?` `required?` `defaultDialCode?` `forceDirty?` → `valueChange:string` | Teléfono con selector de prefijo (`DIAL_CODES`); emite E.164 o vacío | `shared/components/phone-input/phone-input.component.ts` | ✅ Estable |
| `app-select` | `options:SelectOption[]` (req) `value?` `id?` `placeholder?` `ariaLabel?` `searchable?` `clearable?` `required?` `disabled?` `invalid?` `describedBy?` → `valueChange`. También con `formControlName`; el `<label for>` apunta a `id` | Lista desplegable. Con `searchable`, buscador sin acentos que también mira el `hint`, y dibuja las primeras 100 | `shared/components/select/select.component.ts` | ✅ Estable |
| `app-segmented` | `options:SelectOption[]` (req) `value?` `ariaLabel?` `ariaLabelledBy?` `disabled?` → `valueChange`. También con `formControlName` | Elegir una de pocas opciones cortas, todas a la vista | `shared/components/segmented/segmented.component.ts` | ✅ Estable |
| `app-stepper` | `steps:string[]` (req) `current:number` (req, desde 1) | En qué paso va un asistente corto. El contenido y los botones son de la pantalla; al avanzar recibe el foco y dice el paso | `shared/components/stepper/stepper.component.ts` | ✅ Estable |
| `app-password-requirements` | `requirements:PasswordRequirement[]` (req) `strength:PasswordStrength` (req) | Checklist y barra de fortaleza a partir de `evaluatePassword()`; el estado se dice en texto, no solo en color | `shared/components/password-requirements/password-requirements.component.ts` | ✅ Estable |

## Moléculas — Contenedores

| Componente | API (inputs / outputs) | Descripción | Ubicación | Estado |
|------------|------------------------|-------------|-----------|--------|
| `app-drawer` | `isOpen:boolean` (req) `title:string` (req) `icon?:string` `hasFooter?:boolean` → `closed:OutputEmitterRef<void>`. Body via `ng-content`, footer via `[drawer-footer]` | Panel lateral que declara la propia página, por encima de la barra superior. Para editar o ver un registro desde cualquier parte está el del layout (`LayoutDrawerFacadeService`) | `shared/components/drawer/drawer.component.ts` | ✅ Estable |
| `app-modal` | `isOpen:boolean` (req) `title:string` (req) `size?:('sm'\|'md'\|'lg')` `hasFooter?:boolean` → `closed`. Body via `ng-content`, footer via `[modal-footer]` | Cuadro en el centro de la pantalla, para mostrar algo. Un formulario va en `app-drawer-form`, y un «¿seguro?» en `ConfirmModalService` | `shared/components/modal/modal.component.ts` | ✅ Estable |
| `app-drawer-form` | `hasFooter?:boolean` `maxWidthRem?:number` | El cuerpo de todo formulario: va en el panel lateral, con superficie, scroll propio y footer fijo vía `ngProjectAs="[drawer-form-footer]"`. Uno completo lo crea `create-koa-agent generate feature <dominio> --type form` | `shared/components/drawer-form/drawer-form.component.ts` | ✅ Estable |

## Organismos (Organisms)
*Las tablas son una `<table class="data-table">`, sin componente: el ejemplo está en `LAYOUTS.md`.*

| Componente | Tipo | Propósito | Ubicación | Estado |
|------------|------|-----------|-----------|--------|
| — | — | — | — | — |

## Layout (Shell)
*Componentes estructurales del shell — no son páginas enrutables.*

| Componente | Tipo | Propósito | Ubicación | Estado |
|------------|------|-----------|-----------|--------|
| `AppShellComponent` | Smart | El marco: menú, barra, la hoja del contenido y el panel lateral. Pone el margen de todas las páginas: una pantalla no agrega el suyo | `layout/app-shell.component.ts` | ✅ Estable |
| `SidebarComponent` | Smart | Menú lateral. Sus opciones salen de `MenuConfigService` | `layout/sidebar.component.ts` | ✅ Estable |
| `TopbarComponent` | Smart | Barra superior: dónde estás, el tema, las notificaciones y tu cuenta | `layout/topbar.component.ts` | ✅ Estable |
| `NotificationsPanelComponent` | Dumb | Lo que se ve al tocar la campana. Los datos se los pasa la barra | `layout/notifications-panel.component.ts` | ✅ Estable |
| `ToastsComponent` | Smart | Los avisos de `ToastService`, abajo a la derecha. Ya está en `app.component.ts`: para mostrar uno, `ToastService` | `layout/toasts.component.ts` | ✅ Estable |
| `AccountDrawerComponent` | Smart | «Mi cuenta», en el panel lateral: perfil, contraseña y ajustes de la persona. Un ajuste nuevo es una fila más | `layout/account-drawer.component.ts` | ✅ Estable |
| `LayoutDrawerComponent` | Smart | El panel lateral del shell. Se maneja con `LayoutDrawerFacadeService`; no hace falta tocarlo | `layout/layout-drawer.component.ts` | ✅ Estable |
| `ConfirmModalComponent` | Smart | El diálogo de `ConfirmModalService`. Ya está en `app.component.ts`: no lo agregues a una página | `layout/confirm-modal.component.ts` | ✅ Estable |

## Páginas / Vistas (Pages)
*Smart components enrutables que consumen Facades.*

| Ruta / Componente | Facades | Ubicación | Estado |
|-------------------|---------|-----------|----|
| `/app/historial` — `HistorialComponent` | `HistorialFacade`, `LayoutDrawerFacadeService` | `features/historial/historial.component.ts` | ✅ Estable. Solo `admin`. Filtra y pagina en la base: de acá se parte para una lista con más filas de las que conviene traer |
| `/app/dashboard` — `DashboardComponent` | `DashboardFacade`, `AuthFacade` | `features/dashboard/dashboard.component.ts` | ✅ Estable. Es la pantalla de referencia: de acá se parte para hacer otra |
| `/login` — `LoginComponent` | `AuthFacade` | `features/auth/login/login.component.ts` | ✅ Estable |
| `/reset-password` — `ResetPasswordComponent` | `AuthFacade` | `features/auth/reset-password/reset-password.component.ts` | ✅ Estable |
| `/**` — `NotFoundComponent` | — | `features/not-found/not-found.component.ts` | ✅ Estable |

<!-- DETAIL:BEGIN -->
## Ejemplos de uso

### app-skeleton-block / app-icon

```html
<app-skeleton-block variant="rect" width="100%" height="120px" />
<app-skeleton-block variant="circle" width="48px" height="48px" />
<app-skeleton-block variant="text" width="60%" />

<app-icon name="trending-up" [size]="14" />
<app-icon name="users" [size]="24" style="color: var(--color-primary)" />
```

### app-kpi-card

```html
<!-- KPI monetario con tendencia positiva -->
<app-kpi-card
  [value]="84320"
  label="Ingresos del mes"
  prefix="$"
  [trend]="12.5"
  trendLabel="vs. mes anterior"
  [accent]="true"
/>

<!-- KPI porcentaje con tendencia negativa -->
<app-kpi-card
  [value]="4.7"
  label="Tasa de conversión"
  suffix="%"
  [trend]="-3.1"
  trendLabel="últimas 24 h"
/>

<!-- Skeleton mientras carga — interno, sin componente aparte -->
<app-kpi-card [value]="0" label="Ingresos" [loading]="true" />
```

### app-empty-state

```html
<app-empty-state message="No hay transacciones todavía." />

<app-empty-state
  icon="search"
  message="Sin resultados"
  subtitle="Intenta con otros términos de búsqueda."
  actionLabel="Limpiar filtros"
  actionIcon="x"
  (action)="resetFilters()"
/>

<app-empty-state
  icon="users"
  message="No tienes usuarios todavía"
  subtitle="Invita a tu equipo para empezar a colaborar."
  actionLabel="Invitar usuario"
  (action)="openInviteModal()"
/>
```

### app-alert-card

```html
<app-alert-card title="Actualización disponible">
  Se publicó la versión 2.1 con mejoras de rendimiento.
</app-alert-card>

<app-alert-card
  severity="error"
  title="No se pudo guardar"
  actionLabel="Reintentar"
  (action)="saveData()"
>
  Hubo un problema al conectarse con el servidor.
</app-alert-card>

<app-alert-card
  severity="success"
  title="Cambios guardados"
  [dismissible]="true"
  (dismissed)="showAlert.set(false)"
/>
```

### app-drawer

```html
<app-drawer
  [isOpen]="showDrawer()"
  title="Detalle del usuario"
  icon="user"
  [hasFooter]="true"
  (closed)="showDrawer.set(false)"
>
  <div class="flex flex-col gap-4">
    <p>Contenido del drawer...</p>
  </div>

  <div drawer-footer class="flex justify-end gap-2">
    <button class="btn-ghost" (click)="showDrawer.set(false)">Cancelar</button>
    <button class="btn-primary" (click)="save()">Guardar</button>
  </div>
</app-drawer>
```

## Auto-Index — Componentes detectados por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin componentes auto-detectados aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
