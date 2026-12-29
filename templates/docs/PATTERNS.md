# Patrones (de dónde partir)

> Las reglas de `.claude/rules/` dicen qué está permitido. `indices/ANTI-PATTERNS.md` dice qué
> evitar. Este catálogo dice **de dónde partir**: para cada cosa que se construye seguido, cuál
> es la implementación de referencia, qué regla la gobierna y qué guard la exige.
>
> **Antes de planificar una feature**, identifica qué arquetipos de esta tabla instancia y parte
> de su referencia. Si ninguno calza, dilo en el plan: puede ser un patrón nuevo, y al cerrar la
> tarea se agrega acá.
>
> Las referencias de partida son del boilerplate de Koa. A medida que el proyecto tenga una
> implementación propia mejor (una pantalla real, un Facade real), **reemplázala acá**: el
> catálogo vale por las referencias de este proyecto, no por las de un ejemplo.
>
> Una fila sin referencia limpia lo dice en vez de apuntar a un archivo que no conviene copiar.
> `npm run lint:arch` (ARCH-45) falla si una ruta citada acá deja de existir.

## Pantallas

| Arquetipo | Cuándo | Referencia | Regla | Guard |
|---|---|---|---|---|
| Pantalla app-like | Toda página enrutable: la cabecera con sus KPIs y un panel que crece y scrollea por dentro | `src/app/features/dashboard/dashboard.component.ts` | `screen-contract.md`, `visual-patterns.md` | ARCH-23; ARCH-47 con el preset `b2b-app` |
| Lista y ficha de una entidad | Los registros de una tabla, y la página de uno | Las crea `npx create-koa-agent generate feature <dominio>`, con `--type detail` la ficha. Reemplaza esta celda por la primera del proyecto | `screen-contract.md`, `indices/LAYOUTS.md` | ARCH-23; ARCH-47 con el preset `b2b-app` |
| Vitrina bento | Un panel de bienvenida o de muestra, con celdas de tamaños distintos y scroll de página | Sin referencia en el boilerplate: las celdas están en `src/styles/layout/_bento-grid.README.md` | `visual-system.md` | ARCH-21 (con el preset `b2b-app` va declarada en `appLike.exceptions`) |
| Estado de error de carga | Toda pantalla que lee datos: se retira lo visible y se ofrece reintentar, o se mantiene con aviso | `src/app/shared/components/error-state/error-state.component.ts` | `swr-pattern.md` | Ninguno |
| Estado de carga | Skeleton dentro del mismo componente, con la forma del contenido final | `src/app/shared/components/skeleton-block/skeleton-block.component.ts` | `visual-system.md` | ARCH-07 (sin `@keyframes` de componente) |
| Formulario de pantalla completa | Autenticación, o la revisión contra un documento que tiene que verse al lado | `src/app/features/auth/login/login.component.ts` | Skill `form-ux` | ARCH-24 (clusters de input ad-hoc) |

## Componentes

| Arquetipo | Cuándo | Referencia | Regla | Guard |
|---|---|---|---|---|
| Componente presentacional (Dumb) | Cualquier caller podría usarlo pasándole datos planos por `input()` | `src/app/shared/components/kpi-card/kpi-card.component.ts` | `architecture.md` §Smart vs Dumb | ARCH-44 |
| Drawer o modal de dominio (organismo) | Se abre con `LayoutDrawerFacadeService.open()` y no puede recibir `input()` | Sin referencia en el boilerplate: Koa no trae dominio. El primero se declara en `scripts/lib/shared-organisms.allowlist.json` con su motivo | `architecture.md` §Smart vs Dumb | ARCH-44 |
| Formulario en drawer | Todo formulario: el alta y la edición, sin salir de la pantalla | `src/app/layout/account-drawer.component.ts` (la pestaña «Contraseña»). Uno nuevo, con sus tests: `npx create-koa-agent generate feature <dominio> --type form` | Skill `form-ux` | ARCH-24 (clusters de input ad-hoc) |
| Botón con operación asíncrona | Guardar, enviar: deshabilitado y anunciado mientras corre | `src/app/shared/components/async-btn/async-btn.component.ts` | `a11y-spec.md` | A11Y-03 |

## Datos

| Arquetipo | Cuándo | Referencia | Regla | Guard |
|---|---|---|---|---|
| Facade SWR | Datos que persisten entre navegaciones: skeleton la primera vez, refresco silencioso después | `src/app/core/facades/base.facade.ts` | `swr-pattern.md`, `facades.md` | ARCH-43 |
| Respuestas fuera de orden | Un fetch que aplica resultados a signals y puede dispararse varias veces (filtros, cambio de alcance) | `src/app/core/utils/request-guard.utils.ts` | `facades.md` | ARCH-42 (con `facades.scopeSignals` declarado) |
| Lectura y escritura a la base | Toda llamada a Supabase revisa su error y lo traduce a un mensaje seguro | `src/app/core/utils/db-error.utils.ts` | `facades.md`, `database.md` | Ninguno |
| Listados grandes | Más filas que el límite de una respuesta de PostgREST | `src/app/core/utils/paged-fetch.utils.ts` | `database.md` | Ninguno |
| Fechas del negocio | Todo lo que convierte entre instante y día | `src/app/core/utils/app-time.utils.ts` | `dates.md` | ARCH-32, ARCH-33 |

## Backend

| Arquetipo | Cuándo | Referencia | Regla | Guard |
|---|---|---|---|---|
| Tabla con RLS | Toda tabla nueva: permisos (`GRANT`), RLS activada y sus políticas en la misma migración | `supabase/migrations/20240101000001_auth_rls_role_protection.sql` | `database.md` | SEC-RLS-01/02/03/04 |
| Cambio de permisos | Política nueva o función `SECURITY DEFINER`: lleva un test SQL que nombra la migración | Los permisos de profiles, en la carpeta supabase/tests/database (pgTAP) | `database.md` | ARCH-39 |
| Cambio destructivo de esquema | Borrar o renombrar: expand/contract en dos releases | Sin referencia: nace con el primer caso | `database.md` | ARCH-41 |
| Edge function | Toda función comprueba quién la llama, con withSupabase del paquete oficial o con un guard de supabase/functions/_shared (un módulo *auth*, *authz* o *guard*), y que lo pedido sea de quien lo pide | El modelo de la skill `supabase-data-model` | `database.md` | ARCH-38, ARCH-54, ARCH-55 |
