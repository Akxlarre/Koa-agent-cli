<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Servicios

> Antes de crear un servicio o una util, busca aquí si ya existe. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano.

## 1. Core & Utility Services
Servicios estructurales compartidos que proveen funcionalidades base, autenticación o UI interactions globales.

| Servicio | Responsabilidad Principal | Ubicación (File Path) | Dependencias | Estado |
|----------|---------------------------|-----------------------|--------------|--------|
| `SupabaseService` | Cliente Supabase singleton — NO inyectar en UI, solo en Facades/Services | `core/services/supabase.service.ts` | @supabase/supabase-js | ✅ Estable |
| `ToastService` | Wrapper sobre PrimeNG `MessageService` con `success()`, `error()`, `warning()`, `info()` y duraciones pre-configuradas. NUNCA inyectar MessageService directamente. | `core/services/toast.service.ts` | MessageService (PrimeNG) | ✅ Estable |
| `ThemeService` | Modo claro/oscuro/sistema con `[data-mode='dark']` en documentElement; persiste en localStorage | `core/services/theme.service.ts` | GsapAnimationsService, ToastService | ✅ Estable |
| `GsapAnimationsService` | Centraliza TODAS las animaciones GSAP: bento, counters, hover, page enter, reduced-motion | `core/services/gsap-animations.service.ts` | gsap, ScrollTrigger | ✅ Estable |
| `LayoutService` | Estado responsive del sidebar drawer en mobile (`sidebarOpen` signal) | `core/services/layout.service.ts` | — | ✅ Estable |
| `MenuConfigService` | Items de navegación del sidebar (`NavItem[]` — interfaz propia). `icon` es nombre Lucide kebab-case. Personalizar por proyecto agregando `NavItem` a la lista. | `core/services/menu-config.service.ts` | — | ✅ Estable |
| `NotificationsService` | Estado signal de notificaciones en-app con filtros y `unreadCount` computed | `core/services/notifications.service.ts` | — | ✅ Estable |
| `SearchPanelService` | Estado signal del panel de búsqueda global (open/close/toggle) para `[appSearchShortcut]` | `core/services/search-panel.service.ts` | — | ✅ Estable |
| `BreadcrumbService` | Breadcrumb reactivo; soporta menús planos y jerárquicos; deriva el trail desde `MenuConfigService` | `core/services/breadcrumb.service.ts` | Router, MenuConfigService | ✅ Estable |
| `ConfirmModalService` | Modal de confirmación imperativo con patrón `confirm() → Promise<boolean>`; `confirmWithReason() → Promise<string \| null>` con motivo obligatorio (`reason`, `setReason()`, `reasonValid`); sin dependencia de PrimeNG | `core/services/confirm-modal.service.ts` | — | ✅ Estable |
| `LayoutDrawerService` / `LayoutDrawerFacadeService` | Panel lateral del shell: `open(component, title, icon?, actions?, inputs?, width?)` con pila (`back()`), `setCloseGuard()` + `requestClose()` (la X, el backdrop y Escape preguntan antes de descartar), `close()` sin pregunta. La UI usa la facade | `core/services/layout-drawer.service.ts`, `layout-drawer.facade.service.ts` | — | ✅ Estable |
| `PageService` | La página del navegador: `openFresh(url)` carga una pantalla desde cero (sin nada en memoria), `absoluteUrl(url)`, `openedFromAuthLink` | `core/services/page.service.ts` | — | ✅ Estable |
| `ModalOverlayService` | Teleporta modales al overlay container (z-index > topbar) | `core/services/modal-overlay.service.ts` | — | ✅ Estable |

## 2. Facades & Feature-Specific State
Servicios que median entre la UI (`features/`) y las APIs de datos (`SupabaseService`/`HttpClient`). Manejan el estado del dominio (`toSignal()`).

| Facade | Manejo de Dominio | Ubicación (File Path) | Dependencias | Estado |
|--------|-------------------|-----------------------|--------------|--------|
| `AuthFacade` | La sesión: `currentUser`, `isAuthenticated`, `sessionError`, `passwordRecovery`, `whenReady`, `login()`, `signUp()`, `logout()`, `resetPasswordForEmail()`, `completePasswordRecovery()`. Salir recarga la página: los demás Facades no necesitan limpiarse | `core/services/auth.facade.ts` | SupabaseService, ProfilesRepository, PageService, Router | ✅ Estable |

## 3. Pure Utilities
Funciones puras sin estado ni dependencias Angular. Importar desde `@core/utils`.

| Utility | Funciones | Ubicación | Estado |
|---------|-----------|-----------|--------|
| `app-time.utils` | Día de negocio en `APP_TIME_ZONE`: `todayIso()`, `toAppDate()`, `appDayRange()`, `appMonthRange()`, `wallTimeToInstant()`, `formatAppDate()`, `formatAppTime()`, `formatAppPattern()`; aritmética pura `addDaysIso()`, `addMonthsIso()`, `diffDaysIso()`, `mondayOfIso()`; selector `calendarDateToIso()`. **Único lugar** donde un instante se vuelve día (ARCH-32) | `core/utils/app-time.utils.ts` | ✅ Estable |
| `db-error.utils` | `assertReadOk()`, `assertWriteOk({ requireRows })`, `toSafeDbMessage()`, `DbError`, `NoRowsAffectedError` — supabase-js no lanza: envolver toda query | `core/utils/db-error.utils.ts` | ✅ Estable |
| `paged-fetch.utils` | `fetchAllPages()` — PostgREST trunca en 1.000 filas sin avisar | `core/utils/paged-fetch.utils.ts` | ✅ Estable |
| `layout-drawer-size.utils` | `isLayoutDrawerMobile()`, `layoutDrawerDesktopWidth(viewport, override?)` — 45 % con piso de 400 px, pantalla completa bajo 768 | `core/utils/layout-drawer-size.utils.ts` | ✅ Estable |
| `table-sort.utils` | `sortRows()`, `nextSort()` (asc → desc → por defecto), `toggleSortDirection()`, `ariaSortOf()`, `sortIconOf()`, `textSortKey()`, `dateSortKey()` — sin dato al final, empates estables, collator de `APP_LOCALE` | `core/utils/table-sort.utils.ts` | ✅ Estable |
| `focus-trap.utils` | `focusableWithin()`, `initialFocusTarget()`, `trapTabTarget()` — los usa `[appModalFocus]` | `core/utils/focus-trap.utils.ts` | ✅ Estable |
| `password-policy.utils` | `evaluatePassword(password, { name, email, identifiers })` → `{ requirements, valid, strength }`, `passwordStrengthLabel()`, `PASSWORD_MIN_LENGTH` (10, igual que `supabase/config.toml`) | `core/utils/password-policy.utils.ts` | ✅ Estable |
| `auth-errors.utils` | `mapAuthError()` — el mensaje para la persona ante un error de Supabase Auth. `AuthFacade` ya lo aplica | `core/utils/auth-errors.utils.ts` | ✅ Estable |
| `auth-notices.utils` | `authLinkNotice()`, `authNoticeText()` — por qué alguien llegó al login sin pedirlo (`?aviso=`) | `core/utils/auth-notices.utils.ts` | ✅ Estable |
| `date.utils` | `capitalize()` | `core/utils/date.utils.ts` | ✅ Estable |
| `validation.utils` | `validateEmail()` | `core/utils/validation.utils.ts` | ✅ Estable |
| Barrel | `export *` de todos los utils | `core/utils/index.ts` | ✅ Estable |

<!-- DETAIL:BEGIN -->
## Auto-Index — Servicios detectados por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin servicios auto-detectados aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
