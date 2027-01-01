<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Servicios

> Antes de crear un servicio o una util, busca aquí si ya existe. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano.

## 1. Core & Utility Services
Servicios estructurales compartidos que proveen funcionalidades base, autenticación o UI interactions globales.

| Servicio | Responsabilidad Principal | Ubicación (File Path) | Dependencias | Estado |
|----------|---------------------------|-----------------------|--------------|--------|
| `SupabaseService` | Cliente Supabase singleton — NO inyectar en UI, solo en Facades/Services | `core/services/supabase.service.ts` | @supabase/supabase-js | ✅ Estable |
| `ToastService` | Avisos que se van solos: `success()`, `error()`, `warning()`, `info()`, cada uno con su duración. Los dibuja `app-toasts`, ya puesto en la raíz. NUNCA `MessageService` de PrimeNG: no se vería | `core/services/toast.service.ts` | — | ✅ Estable |
| `ThemeService` | Modo claro/oscuro/sistema con `[data-mode='dark']` en documentElement; persiste en localStorage. `toggleColorMode()`, `setColorMode()`, `darkMode`, `mode` | `core/services/theme.service.ts` | — | ✅ Estable |
| `MotionService` | Las animaciones de la app, con las del navegador. Primero las directivas; un método nuevo, cuando no alcanzan | `core/services/motion.service.ts` | — | ✅ Estable |
| `LayoutService` | Si el menú lateral está abierto (`sidebarOpen`) y cuánto lugar tiene la página (`tier`: `mobile`/`tablet`/`desktop`, medido en `<main>` y no en la ventana) | `core/services/layout.service.ts` | — | ✅ Estable |
| `MenuConfigService` | Las opciones del menú lateral (`NavItem[]`). Al agregar una pantalla, primero su ruta y después su `NavItem` acá; con `section`, las opciones se agrupan bajo un título | `core/services/menu-config.service.ts` | — | ✅ Estable |
| `NotificationsService` | Las notificaciones de la campana, con filtros y `unreadCount`. Nace vacía: se carga con `setNotifications()` | `core/services/notifications.service.ts` | — | ✅ Estable |
| `SearchPanelService` | Estado signal del panel de búsqueda global (`isOpen`, open/close/toggle) para `[appSearchShortcut]`. El panel lo hace el proyecto | `core/services/search-panel.service.ts` | — | ✅ Estable |
| `ErrorSanitizerService` | Lo usa `GlobalErrorHandler` para el error que nadie atrapó. En un `catch` propio va `toSafeDbMessage()` | `core/services/error-sanitizer.service.ts` | — | ✅ Estable |
| `BreadcrumbService` | Breadcrumb reactivo; soporta menús planos y jerárquicos; deriva el trail desde `MenuConfigService` | `core/services/breadcrumb.service.ts` | Router, MenuConfigService | ✅ Estable |
| `ConfirmModalService` | Preguntar antes de borrar o descartar: `await confirm({ title, message, severity, confirmLabel })` → `true`/`false`; `confirmWithReason()` pide además un motivo. El diálogo ya está puesto en la app | `core/services/confirm-modal.service.ts` | — | ✅ Estable |
| `LayoutDrawerService` / `LayoutDrawerFacadeService` | Panel lateral del shell: `open(component, title, icon?, actions?, inputs?, width?)`; un segundo `open()` se apila y `back()` vuelve. En un formulario, `guardUnsavedChanges(() => this.form.dirty)`: cerrar, abrir otro o cambiar de pantalla pregunta antes de descartar; `close()` no pregunta. `setBadge()` pone una etiqueta junto al título. Se cierra al cambiar de ruta: ábrelo después de navegar. La UI usa la facade | `core/services/layout-drawer.service.ts`, `layout-drawer.facade.service.ts` | — | ✅ Estable |
| `PageService` | La página del navegador: `openFresh(url)` carga una pantalla desde cero (sin nada en memoria), `absoluteUrl(url)`, `openedFromAuthLink` | `core/services/page.service.ts` | — | ✅ Estable |
| `ModalOverlayService` | El contenedor donde `[appModalOverlay]` pone los modales; no hace falta usarlo directo | `core/services/modal-overlay.service.ts` | — | ✅ Estable |

## 2. Facades & Feature-Specific State
Servicios que median entre la UI (`features/`) y las APIs de datos (`SupabaseService`/`HttpClient`). Manejan el estado del dominio (`toSignal()`).

| Facade | Manejo de Dominio | Ubicación (File Path) | Dependencias | Estado |
|--------|-------------------|-----------------------|--------------|--------|
| `AuthFacade` | La sesión: `currentUser`, `isAuthenticated`, `sessionError`, `passwordRecovery`, `whenReady`, `login()`, `signUp()`, `logout()`, `resetPasswordForEmail()`, `completePasswordRecovery()`, `changePassword()`. Salir recarga la página: los demás Facades no necesitan limpiarse | `core/services/auth.facade.ts` | SupabaseService, ProfilesRepository, PageService, Router | ✅ Estable |

## 3. Pure Utilities
Funciones puras sin estado ni dependencias Angular. Importar desde `@core/utils`.

| Utility | Funciones | Ubicación | Estado |
|---------|-----------|-----------|--------|
| `app-time.utils` | Día de negocio en `APP_TIME_ZONE`: `todayIso()`, `toAppDate()`, `appDayRange()`, `appMonthRange()`, `wallTimeToInstant()`, `formatAppDate()`, `formatAppTime()`, `formatAppPattern()`; aritmética pura `addDaysIso()`, `addMonthsIso()`, `diffDaysIso()`, `mondayOfIso()`; selector `calendarDateToIso()`. **Único lugar** donde un instante se vuelve día (ARCH-32) | `core/utils/app-time.utils.ts` | ✅ Estable |
| `pagination.utils` | `pageRows(filas, página, porPágina)`, `pageCount()`, `clampPage()`, `pageSteps()` — páginas desde 1; si al filtrar la página ya no existe, da la última | `core/utils/pagination.utils.ts` | ✅ Estable |
| `db-error.utils` | `assertReadOk()`, `assertWriteOk({ requireRows })`, `toSafeDbMessage()`, `DbError`, `NoRowsAffectedError`, `StaleRecordError` (otra persona guardó antes) — supabase-js no lanza: envolver toda query | `core/utils/db-error.utils.ts` | ✅ Estable |
| `paged-fetch.utils` | `fetchAllPages()` — PostgREST trunca en 1.000 filas sin avisar | `core/utils/paged-fetch.utils.ts` | ✅ Estable |
| `layout-drawer-size.utils` | `isLayoutDrawerMobile()`, `layoutDrawerDesktopWidth(viewport, override?)` — 45 % con piso de 400 px, pantalla completa bajo 768 | `core/utils/layout-drawer-size.utils.ts` | ✅ Estable |
| `request-guard.utils` | `createRequestGuard()` — descarta la respuesta vieja cuando se pidió otra después. `BaseFacade` ya lo hace solo | `core/utils/request-guard.utils.ts` | ✅ Estable |
| `search-filter.utils` | `filterBySearch(items, query, getFields)`, `matchesSearch()`, `normalizeSearchText()` — buscar «jose» encuentra «José» | `core/utils/search-filter.utils.ts` | ✅ Estable |
| `historial.utils` | `nombreVisible()`, `valorVisible()`, `camposCambiados()`, `resumenDelCambio()` — tablas, columnas y valores de `historial` escritos para leerse. Un nombre que queda raro o lleva tilde se agrega en `NOMBRES` | `core/utils/historial.utils.ts` | ✅ Estable |
| `table-sort.utils` | `sortRows()`, `nextSort()` (asc → desc → por defecto), `toggleSortDirection()`, `ariaSortOf()`, `sortIconOf()`, `textSortKey()`, `dateSortKey()` — sin dato al final, empates estables, collator de `APP_LOCALE` | `core/utils/table-sort.utils.ts` | ✅ Estable |
| `focus-trap.utils` | `focusableWithin()`, `initialFocusTarget()`, `trapTabTarget()` — los usa `[appModalFocus]` | `core/utils/focus-trap.utils.ts` | ✅ Estable |
| `password-policy.utils` | `evaluatePassword(password, { name, email, identifiers })` → `{ requirements, valid, strength }`, `passwordStrengthLabel()`, `PASSWORD_MIN_LENGTH` (10, igual que `supabase/config.toml`) | `core/utils/password-policy.utils.ts` | ✅ Estable |
| `auth-errors.utils` | `mapAuthError()` — el mensaje para la persona ante un error de Supabase Auth. `AuthFacade` ya lo aplica | `core/utils/auth-errors.utils.ts` | ✅ Estable |
| `auth-notices.utils` | `authLinkNotice()`, `authNoticeText()` — por qué alguien llegó al login sin pedirlo (`?aviso=`) | `core/utils/auth-notices.utils.ts` | ✅ Estable |
| `name.utils` | `validateName()`, `stripInvalidNameChars()` | `core/utils/name.utils.ts` | ✅ Estable |
| `phone.utils` | `DIAL_CODES`, `validatePhone()`, `normalizePhone()` (E.164) — los usa `app-phone-input` | `core/utils/phone.utils.ts` | ✅ Estable |
| `number-format.utils` | `formatCount(value, locale)` — 24819 → «24.819» | `core/utils/number-format.utils.ts` | ✅ Estable |
| `percentage.utils` | `roundPercentagesTo100()` — porcentajes enteros que suman 100 | `core/utils/percentage.utils.ts` | ✅ Estable |
| `sparkline.utils` | `getSparklinePoints(data, w?, h?)` — los puntos de un `<polyline>` | `core/utils/sparkline.utils.ts` | ✅ Estable |
| `layout-tier.utils` | `widthToTier()`, `sliceByBudget()`, `visibleWithLoadMore()` — cuántas filas mostrar según el ancho | `core/utils/layout-tier.utils.ts` | ✅ Estable |
| `subnav-tier.utils` | `pickSubnavTier()`, `fitsEqualColumns()` — lo que decide `app-tabs` cuando no entra | `core/utils/subnav-tier.utils.ts` | ✅ Estable |
| `color-mode.utils` | `readColorMode()`, `storeColorMode()`, `paintColorMode()` — para la UI está `ThemeService` | `core/utils/color-mode.utils.ts` | ✅ Estable |
| `date.utils` | `capitalize()` | `core/utils/date.utils.ts` | ✅ Estable |
| `validation.utils` | `validateEmail()` | `core/utils/validation.utils.ts` | ✅ Estable |
| Barrel | `export *` de todos los utils | `core/utils/index.ts` | ✅ Estable |

<!-- DETAIL:BEGIN -->
## Auto-Index — Servicios detectados por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin servicios auto-detectados aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
