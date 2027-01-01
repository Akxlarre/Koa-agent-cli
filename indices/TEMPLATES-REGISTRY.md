# Templates Registry — Mapa del Payload

> Documenta qué hay en `templates/` y para qué sirve cada pieza.
> Actualiza esta tabla al agregar, modificar o eliminar contenido de templates/.

## Payload principal (siempre copiado)

| Ruta en templates/ | Destino en proyecto | Propósito |
|---|---|---|
| `templates/CLAUDE.md` | `CLAUDE.md` | Entry point para Claude Code. Stub que apunta a `.claude/CLAUDE.md`. Indica que otros AI tools deben usar `AGENTS.md`. Contiene `{{PROJECT_NAME}}` y `{{BLUEPRINT_VERSION}}`. |
| `templates/AGENTS.md` | `AGENTS.md` | **Master universal** self-contained para todos los AI tools (OpenCode, Copilot, Codex…). Workflow de 5 pasos, reglas arquitectónicas, anti-patterns, los 15 índices (eran 10 hasta `HUE-030`; `contracts.test.js` compara ahora esa lista contra `templates/indices/`). Contiene `{{PROJECT_NAME}}` y `{{BLUEPRINT_VERSION}}`. |
| `templates/gitignore.template` | `.gitignore` | Inject Only en una carpeta sin `.gitignore`: se copia entero. Proyecto nuevo: `ng new` ya trajo el suyo, y se le agrega desde la marca `# >>> koa` (`.env`, Playwright). `indices/` y `.mcp.json` se commitean. |
| `templates/.claude/gitignore.template` | `.claude/.gitignore` | Estado local del harness (`temp/`, `logs/`, `author.local.json`). Llega en los dos modos y al actualizar, sin tocar el `.gitignore` del proyecto. |
| `templates/docs/` | `docs/` | Guías de usuario: HOOKS-SYSTEM.md, TECH-STACK-RULES.md, BRAND_GUIDELINES.md, PRODUCT-VISION.md, CLAUDE-USER-GUIDE.md, CHEQUEOS-QUE-NO-CHEQUEAN.md, **PATTERNS.md** (de qué implementación partir por arquetipo; ARCH-45 vigila sus rutas), **HARNESS-SCOPE.md** (alcance blueprint/mixto/proyecto de cada regla, antipatrón y skill; ARCH-46) —estos dos los siembra el CLI y después son del proyecto: Inject Only no los pisa (`PROJECT_OWNED_FILES`)— y **CONTRATOS.md** (los 22 artefactos compartidos: qué pieza los escribe, quién los lee, cuándo se borran — generado desde `contracts.js`, `ACO-013`). |
| `templates/indices/` | `indices/` | 15 índices. **13 se auto-generan** con `npm run indices:sync` (COMPONENTS, SERVICES, FACADES, MODELS, DIRECTIVES, GUARDS, UTILS, PIPES, STYLES, STORES, DATABASE, ROUTES, USAGE-MAP): el contenido va entre marcadores `<!-- AUTO-GENERATED:BEGIN/END -->` y se sobrescribe. Los 2 restantes (ANTI-PATTERNS, LAYOUTS) son manuales. **ANTI-PATTERNS.md no viene vacío**: 12 anti-patrones en dos grupos — AP-001→006 los bloquea el Architect Guard, AP-007→012 son de diseño y solo los ve `code-judge` o una persona. |
| `templates/context/gitignore.template` | `context/.gitignore` | Qué de `context/` se comparte: `learnings.md` y `decisions/`. Lo demás, también un archivo nuevo, es local (`HUE-093`). |
| `templates/context/domain.md` | `context/domain.md` | Entidades del negocio, reglas de dominio, terminología específica, stakeholders. Local. |
| `templates/context/brief.md` | `context/brief.md` | Objetivo de la sesión actual (campo `last_updated`). Se actualiza al inicio de cada sesión. Local. |
| `templates/context/constraints.md` | `context/constraints.md` | Restricciones del proyecto: integraciones externas, deuda técnica aceptada, entorno, límites del cliente. Local. |
| `templates/context/learnings.md` | `context/learnings.md` | Insights validados por el humano: terminología, quirks de APIs, decisiones con motivo. Va a git: la revisan `COMMIT-04` y `ARCH-36`. |
| `templates/context/decisions/TEMPLATE.md` | `context/decisions/TEMPLATE.md` | Plantilla ADR-style para decisiones arquitectónicas. Copiar como ADR-NNN-nombre.md. Va a git, con la misma revisión. |
| `templates/supabase/config.toml` | `supabase/config.toml` | Config de la base **local**: solo lo que cambia respecto de los valores de la CLI 3 (Postgres 17, contraseñas de 10 con letras y números, redirect a localhost:4200, tablas nuevas sin permisos). `supabase config push` la subiría entera al proyecto alojado, y por eso lo dice arriba. |
| `templates/supabase/gitignore.template` | `supabase/.gitignore` | Lo que la CLI escribe y no se commitea (`.temp`, `.branches`, `.env*`) |
| `templates/supabase/migrations/` | `supabase/migrations/` | Migraciones iniciales: `profiles` con sus permisos, el rol protegido, y `historial`, que anota quién creó, cambió o borró cada fila de las tablas que lo activan (`HUE-094`), con los índices y la función que usa su pantalla. Las reglas SEC-RLS las usan de modelo |
| `templates/supabase/tests/database/` | `supabase/tests/database/` | Tests pgTAP (`npm run supabase:test`): los permisos de `profiles`, que son el modelo para cada tabla nueva, que `historial` anota y nadie lo falsifica, y que solo un admin sabe de qué tablas hay cambios |

## Harness agéntico (siempre copiado)

| Ruta en templates/.claude/ | Destino | Propósito |
|---|---|---|
| `templates/.claude/CLAUDE.md` | `.claude/CLAUDE.md` | Instrucciones del agente para el proyecto Angular. Llega aunque Claude Code esté abierto fuera de la raíz, donde no corre ningún hook: por eso es el que lo avisa (`HUE-078`). Contiene `{{PROJECT_NAME}}` y `{{BLUEPRINT_VERSION}}`. |
| `templates/.claude/settings.json` | `.claude/settings.json` | Cableado de hooks. **9 eventos**: SessionStart (con matcher `startup\|resume\|clear\|fork`), UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, PostCompact, SessionEnd, SubagentStop, Stop. **19 hooks cableados**. `settings.test.js` verifica que cada comando apunte a un archivo que existe y que el evento sea real, y `raiz.test.js` los corre todos desde una subcarpeta. |
| `templates/.claude/settings.local.json` | `.claude/settings.local.json` | Permisos de desarrollo pre-configurados. Se siembra una vez: ahí guarda Claude Code lo que aprueba cada persona, e Inject Only no lo pisa. |
| `templates/.claude/author.local.json.example` | `.claude/author.local.json.example` | Plantilla del código de autor (una letra) para la capa multi-dev del SDD. Se copia a `author.local.json`, que va gitignored. |
| `templates/.claude/commands/` | `.claude/commands/` | 13 slash commands del SDD: `/backlog` (historias de una línea, sin spec), `/spec-*` (5), `/fix-*` (2), `/hotfix`, `/hotfix-close`, `/assign-*` (3). |
| `templates/.claude/hooks/` | `.claude/hooks/` | 21 archivos: 19 cableados en settings.json (incl. `sdd/`, `harness-gate.js` y `commit-guard.js`; el 20º comando cableado es `.claude/scripts/post-edit.js`), `context-enrichment-guard.js` opt-in (no cableado), y `validators/validate-file-contains.js` invocado por skills (ver tabla de hooks abajo). |
| `templates/.claude/hooks/lib/` | `.claude/hooks/lib/` | Núcleo compartido (ADR-001), 18 módulos CommonJS: `payload` (stdin, la única fuente contractual), `raiz` (dónde está el proyecto aunque el agente haya hecho `cd` — `HUE-042`), `shell` (qué comandos corre una línea de Bash y en qué carpeta cada uno — `HUE-043`), `session` (estado por sesión e hilo — `CLAUDE_SESSION_ID` no existe), `paths` (clasificación de rutas), `budget` (recorte, dedup por contenido y avisos), `contracts` (los artefactos del harness como datos, con test contra el filesystem), `blueprint` (validación de `blueprint.json`), `guard-rules` (las 23 reglas que emite el Architect Guard), `colores` (la paleta de Tailwind para ARCH-08: la misma definición que `scripts/lib/hardcoded-colors.js`, y un test exige que coincidan — `HUE-064`), `guard-sql` (qué exige a una migración: nombre, permisos, RLS, funciones y vistas), `approval-gate` (qué comandos de base de datos corre una persona, también dentro de un script de npm), `lessons` (el formato de `LESSONS_LEARNED.md`), `fecha` (el día de la persona, no el de UTC), `indices` (qué está declarado en un índice: se pregunta por la FILA, no por el texto — `HUE-014`) y `sdd-forma` (la forma del SDD: una historia por spec, tareas por slice, backlog de una línea — la comparten `spec-gate` y `lint:specs`) y `datos-sensibles` (claves y datos de personas en las notas de `context/` que van a git — la comparten `commit-guard` y `architect.js`). |
| `templates/.claude/agents/` | `.claude/agents/` | 6 subagentes con ventana de contexto propia. Dos son jueces: `code-judge` (diseño) y `security-judge` (escalada de privilegios, RLS evadible, fuga de datos). Ver tabla abajo. |
| `templates/.claude/rules/` | `.claude/rules/` | 17 reglas arquitectónicas path-scoped. Cada una declara en su frontmatter si la respalda un mecanismo (`enforcement: mecanizada  # ARCH-01…`) o si es un acuerdo del proyecto (`enforcement: social`) — son **12 y 5**, y un test lo deriva de quién emite cada código (`HUE-027`). |
| `templates/.claude/skills/` | `.claude/skills/` | 16 skills, incl. `harness-feedback` y `eval-jueces` (ver tabla de skills abajo). |
| `templates/.claude/evals/` | `.claude/evals/` | Corpus para medir a los jueces: 12 fixtures con verdad de campo en el frontmatter (7 con un error plantado, 5 controles limpios; 2 son de `code-judge`) + `baseline.json` de criterios sin fixture. Lo consume la skill `eval-jueces`. Es la otra mitad de `HUE-023`: no verifica la calidad del resumen —eso sigue sin ser verificable— pero mide si el juez **detecta** lo que su rúbrica promete. |
| `templates/.claude/scripts/` | `.claude/scripts/` | post-edit.js (Prettier automático), `contracts-doc.js` (genera `docs/CONTRATOS.md` desde el registro; `--check` falla si quedó desfasado; si el proyecto ya tenía uno suyo con ese nombre, no lo toca — `HUE-070`), `review-diff.js` (el diff que leen los jueces de `/review`, con los archivos nuevos y sin tocar el stage), más `package.json`. Son CommonJS, y ese archivo, como el de `hooks/`, no declara `type`: así corren aunque el proyecto sea `"module"`, y también lo que el proyecto ya tenía ahí, en ESM o en CommonJS (`HUE-074`). |
| `templates/.claude/tests/` | `.claude/tests/` | 44 archivos de tests de contrato, 1501 tests (`node --test`, `npm run claude:test-hooks`). Incluye `doc-links.test.js`, que verifica que toda referencia `archivo.md#ancla` del payload resuelva y que toda regla emitida esté documentada, `harness-gate.test.js` (32 tests: el Generalization Gate, la localidad de `GATE-A1`, el Capability Guard `GATE-C1` y el Region Guard `GATE-D1`), `contracts.test.js`, que contrasta los **22 artefactos** del registro contra el filesystem y verifica que `docs/CONTRATOS.md` siga sincronizado, `task-spec.test.js`, que prueba las convenciones que atan a `/plan` con sus consumidores (incluida la tabla de `## Artefactos afectados` que coteja `spec-reflection`), `commit-guard.test.js`, que arma repos git de verdad para fijar qué commit se frena y cuál no, e `indices-authority.test.js`, que fija el reparto de `DUP-003`. |

## Adapters de AI tools (condicional)

> Copiados desde `templates/adapters/`. GitHub Copilot siempre se genera. Cursor, Windsurf y Antigravity solo con flag `--with-cursor` / `--with-windsurf` / `--with-antigravity` o selección en el prompt interactivo. Al actualizar, Antigravity llega sin el flag si el proyecto ya lo tenía (`HUE-076`).

| Ruta en templates/adapters/ | Destino en proyecto | Cuándo | Propósito |
|---|---|---|---|
| `github/copilot-instructions.md` | `.github/copilot-instructions.md` | Siempre | Thin wrapper para GitHub Copilot. Apunta a `AGENTS.md` + reglas críticas inlineadas. |
| `cursor/rules/workflow.mdc` | `.cursor/rules/workflow.mdc` | `--with-cursor` | Workflow de 5 pasos en formato `.mdc` con `alwaysApply: true`. |
| `cursor/rules/architecture.mdc` | `.cursor/rules/architecture.mdc` | `--with-cursor` | Reglas de arquitectura y sistema visual. Path-scoped a `src/**/*.ts`, `.html`, `.scss`. |
| `windsurf/rules/project.md` | `.windsurf/rules/project.md` | `--with-windsurf` | Reglas condensadas en un archivo único (respeta límite 6k chars de Windsurf). |
| `antigravity/hooks.json` | `.agents/hooks.json` | `--with-antigravity` | Enchufa `PreToolUse` / `PostToolUse` / `Stop` de Antigravity al puente, en el grupo `koa-guardrails`: los que el proyecto tenga con otro nombre quedan. Comandos relativos a `.agents/`. |
| `antigravity/scripts/antigravity-bridge.cjs` | `.agents/scripts/antigravity-bridge.cjs` | `--with-antigravity` | Traduce el payload de Antigravity al de Claude Code y corre **los hooks que declara `.claude/settings.json`** — sin lista propia, no hay segunda fuente. Lee cada hook como Claude Code, también los del proyecto (`HUE-076`); para el `if` separa la línea con `.claude/hooks/lib/shell.js`. Falla abierto si el puente mismo se rompe. Tests: `test/antigravity-bridge.test.mjs`. |
| *(espejo, no vive en adapters/)* | `.agents/rules/`, `.agents/skills/` | `--with-antigravity` | Se generan desde `.claude/` al scaffoldear. Las skills se copian; las reglas llevan `trigger:` en vez de `paths:` (`toAntigravityRule` en `scripts/lib/agents-mirror.js`), porque Antigravity descarta la que no lo trae. ARCH-35 las vigila; `npm run agents:sync` las repara. Lo propio del proyecto se declara con `!` en `managedPaths` y no se toca (`HUE-075`). |

## Boilerplate Angular (solo Full Scaffold; `scripts/` llega siempre)

| Ruta en templates/ | Destino | Propósito | Condición |
|---|---|---|---|
| `templates/boilerplate/src/app/core/facades/base.facade.ts` | `src/app/core/facades/base.facade.ts` | Clase base abstracta con SWR built-in: descarta respuestas fuera de orden, retira lo visible cuando cambia `queryKey()` y avisa con `refreshFailed` si falla un refresco. Todos los Facades de dominio la extienden. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/facades/base.facade.spec.ts` | `src/app/core/facades/base.facade.spec.ts` | Tests de BaseFacade: primera carga, SWR re-entry, fallas, respuestas fuera de orden, `queryKey()`, uso dentro de un `effect()`, reset, dispose. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/repositories/profiles.repository.ts` | `src/app/core/repositories/profiles.repository.ts` | Repository de ejemplo: único lugar con `.db.from('profiles')`. Patrón para nuevos repositories. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/repositories/profiles.repository.spec.ts` | `src/app/core/repositories/profiles.repository.spec.ts` | Tests de ProfilesRepository: query chain, findById encontrado/null/error. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/utils/db-error.utils.ts` | `src/app/core/utils/db-error.utils.ts` | supabase-js no lanza: `assertReadOk` / `assertWriteOk({ requireRows })` convierten `{ error }` y el UPDATE de 0 filas que RLS filtró en excepciones (`DbError`, `NoRowsAffectedError`); `toSafeDbMessage` es el único sanitizador de mensajes, y `BaseFacade.sanitizeError` delega acá. Ver `facades.md` §11. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/utils/paged-fetch.utils.ts` | `src/app/core/utils/paged-fetch.utils.ts` | `fetchAllPages`: pagina con `range()` hasta la última página. PostgREST trunca en `max_rows` (1.000) sin avisar. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/utils/app-time.utils.ts` | `src/app/core/utils/app-time.utils.ts` | Día de negocio en `APP_TIME_ZONE` (se configura por proyecto; `'UTC'` es un marcador). Único lugar donde un instante se vuelve día. `createAppTime(zona)` para tests con cambio de horario. ARCH-32 bloquea el resto. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/shared/pipes/app-date.pipe.ts` | `src/app/shared/pipes/app-date.pipe.ts` | Pipe `appDate`: reemplaza al `date` de Angular (zona del navegador) y a `slice: 0 : 10`. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/shared/components/error-state/error-state.component.ts` | `src/app/shared/components/error-state/error-state.component.ts` | Estado de error unificado para Facades. Envuelve `app-alert-card severity="error"` con output `(retry)`. Conectar a `facade.retryLoad()`. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/shared/components/error-state/error-state.component.spec.ts` | `src/app/shared/components/error-state/error-state.component.spec.ts` | Tests: creación, renderizado de message, título default, emit retry al clic. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/shared/components/section-hero/section-hero.component.ts` | `src/app/shared/components/section-hero/section-hero.component.ts` | **Cabecera de toda pantalla.** `slim` para trabajar (título, acciones, cifras y lo que se ponga adentro en una fila) y `full` para una portada. Al lado, puros y con sus tests: `section-hero.tokens.ts` (dato → token del DS, `INC-008`) y `section-hero.menu.ts` (las acciones, en el formato de `p-menu`). | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/shared/components/tabs/tabs.component.ts` | `src/app/shared/components/tabs/tabs.component.ts` | Tabs con 3 variantes (line/segmented/pill). Las `line` pasan a una lista desplegable cuando no caben (`subnav-tier.utils`). | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/shared/components/badge/badge.component.ts` | `src/app/shared/components/badge/badge.component.ts` | Píldora de estado. Clases `badge-*` literales, nunca concatenadas: el scanner de Tailwind v4 poda por contenido. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/layout/layout-drawer.component.ts` | `src/app/layout/layout-drawer.component.ts` | Panel lateral del marco, donde se abre todo formulario. En escritorio empuja el contenido y en el celular lo tapa. Lo maneja `LayoutDrawerFacadeService`, que pregunta antes de descartar cambios (`guardUnsavedChanges`). | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/layout/` (resto) | `src/app/layout/` | El marco: `app-shell` (pone el margen y el alto de la página), `sidebar`, `topbar`, `notifications-panel` y `account-drawer` (perfil, apariencia y contraseña). | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/features/historial/`, `core/facades/historial.facade.ts`, `core/repositories/historial.repository.ts`, `core/utils/historial.utils.ts`, `core/models/ui/historial.model.ts` | mismas rutas en `src/app/` | La pantalla que lee `historial`, solo para `admin`. Filtra y pagina en la base. Los nombres de tablas y columnas se corrigen en `NOMBRES`, de `historial.utils.ts` | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/features/dashboard/`, `core/facades/dashboard.facade.ts`, `core/models/ui/dashboard.model.ts` | mismas rutas en `src/app/` | La pantalla de la que se parte: cabecera, un panel que llena, carga, error y vacío. Sus textos los usa `evals/capas/`. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/utils/request-guard.utils.ts` | `src/app/core/utils/request-guard.utils.ts` | `createRequestGuard()`: descarta respuestas de red fuera de orden en los métodos que aplican resultados por fuera de `BaseFacade` (una búsqueda, un KPI aparte). Ver `facades.md` §9. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/utils/layout-tier.utils.ts` | `src/app/core/utils/layout-tier.utils.ts` | Functional Core del patrón App-like: `widthToTier`, `sliceByBudget`, `visibleWithLoadMore`. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/utils/` (resto) | `src/app/core/utils/` | Funciones puras con sus specs: `validation` (email, con TLD obligatorio), `phone`, `name`, `percentage`, `search-filter` (normaliza acentos), `auth-errors` (mapea errores de Supabase a mensajes de UI), `auth-notices` (por qué alguien llegó al login sin pedirlo), `password-policy`, `table-sort`, `number-format`, `sparkline`, `focus-trap`, `color-mode` (el tema elegido, antes de que Angular arranque), `layout-drawer-size`, `subnav-tier`, `date`. Todas exportadas por el barrel `index.ts`. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/pipes/safe.pipe.ts` | `src/app/core/pipes/safe.pipe.ts` | Pipe `safe`: la dirección de un documento en un `<iframe>`, solo si es de la app o de Supabase. Cualquier otra queda en blanco. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/directives/` | `src/app/core/directives/` | 14 directivas: `animate-in`, `bento-grid-layout`, `bento-reveal` (pre-hide + reveal sin flash), `card-hover`, `click-outside`, `has-role`, `modal-focus`, `modal-overlay`, `page-scroll` (la hoja del contenido vuelve arriba al cambiar de página, y donde estaba con «Atrás»), `press-feedback`, `scroll-container`, `scroll-reveal`, `search-shortcut`, `stable-width`. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/models/layout.model.ts` | `src/app/core/models/layout.model.ts` | Tipo `LayoutTier` (`mobile \| tablet \| desktop`), resuelto por ancho de contenedor. | Siempre en Full Scaffold |
| `templates/boilerplate/src/` | `src/` | Código Angular inicial: layout, auth, dashboard, shared components | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/services/` | `src/app/core/services/` | Todos los servicios viven **planos** aquí. No hay subcarpetas: `core/services/ui/` existió por una copia mal hecha y se eliminó en 6.7. | Siempre en Full Scaffold |
| `templates/boilerplate/scripts/` | `scripts/` | `indices-sync.js` (auto-indexer AST con caché incremental: genera 13 índices), `architect.js` (linter arquitectónico, 55 reglas — incl. `SEC-RLS-01…07` sobre `supabase/migrations/`), `check-bento-classes.js` (ARCH-21, también suelto con `npm run check:bento`), `check-agents-mirror.mjs` (runner de ARCH-35; `--fix` es `npm run agents:sync`), `lint-arch-wrapper.js`, `set-env.js`, `assignments-sync.js` y `assignments-audit.js` (capa de asignaciones, encendida por `specs/AUTHORS.md` vía `lib/assignments-switch.js` — apagada salen en 0), más `package.json` que declara la carpeta como ESM. | Siempre, también en Inject Only |
| `templates/boilerplate/scripts/lib/` | `scripts/lib/` | Guardrails con tests propios (`npm run lint:arch:test`): `scan-scope` (qué código queda fuera de lo que recorre el linter, `HUE-080`), `sql-schema` (migraciones → DATABASE.md, y el estado acumulado de permisos, funciones, vistas y Realtime), `sql-permissions` (SEC-RLS-04…07 y ARCH-49 sobre ese estado), `theme-tokens` (ARCH-11/18), `icon-registry` (ICON-01), `a11y-guardrails` (A11Y-03), `tailwind-bare-utilities` (ARCH-22 y ARCH-26, también suelto con `node scripts/lib/tailwind-bare-utilities.js`), `bento-fill-rows` (ARCH-23), `class-discipline` (ARCH-15/16/17/19/24/53, ratchet), `hardcoded-colors` (ARCH-08 y ARCH-50: la paleta y los colores fijos; se compara con el Tailwind instalado), `unsafe-html` (ARCH-48: lo que se salta el sanitizador, con excepciones), `content-projection` (ARCH-52: dos `<ng-content>` iguales), `contrast-check` (ARCH-25: contraste AA en los dos temas, ratchet propio), `nav-integrity` (NAV-01: toda entrada del menú resuelve a una ruta declarada), `transition-shorthand-tokens` (ARCH-34: `transition-(--token)` con un token shorthand, que cae a `transition-property: all`), `versioned-credentials` (ARCH-36: credencial escrita en un archivo versionado, trinquete), `edge-functions` (ARCH-38: edge function que no comprueba a quien la llama; ARCH-54: token leído sin verificar su firma; ARCH-55: ruta de Storage sacada del pedido), `test-discipline` (ARCH-37 tests desactivados/focalizados/esperas fijas, ARCH-39 migración de permisos sin test SQL, ARCH-40 versiones de migración duplicadas, ARCH-41 DDL destructivo sin expand/contract), `pattern-guards` (ARCH-42 guard de orden ante señales de alcance declaradas, ARCH-43 SWR en `initialize()` propio, ARCH-47 página sin pantalla completa con el preset `b2b-app`), `shared-roles` (ARCH-44 Dumb vs organismo, con `shared-organisms.allowlist.json`), `harness-scope` (ARCH-45/46: los catálogos de `docs/`) —excepciones en `qa-guardrails.allowlist.json`, trinquetes en `qa-guardrails.baseline.json` (no se entrega; `--update-qa-baseline`)—, `agents-mirror` (ARCH-35: `.agents/rules` y `.agents/skills` de Antigravity desfasados de `.claude/`, salvo lo que `blueprint.json` declara del proyecto; el runner con `--fix` es `scripts/check-agents-mirror.mjs`, `npm run agents:sync`, y el CLI instala con la misma comparación), `date-discipline` (ARCH-32: código y templates que derivan un día sin `APP_TIME_ZONE`; ARCH-33: migraciones con `CURRENT_DATE`, `now()::date` o `timestamp` sin zona — excepciones en `date-discipline.allowlist.json`, con justificación), `rule-wiring` (audita el linter a sí mismo: toda regla registrada tiene que poder fallar), `typescript-guard` (el compilador se carga con un mensaje accionable en sus dos modos de fallo — falta el paquete, o la API cambió — `HUE-018`), `rules-budget` (lo que cada ruta paga en reglas path-scoped, con tope por ruta), `provocacion` (los fixtures: las **54** reglas puestas delante de su propia violación, baseline vacío) y `arch09-cuerpo` (que ARCH-09 mida la clase y no el template inline). **Koa se entrega sin baselines** —ni `class-discipline.baseline.json` ni `contrast.baseline.json`—: tolerancia cero. Se generan con `npm run lint:arch -- --update-ds-baseline` / `--update-contrast-baseline` si el proyecto adopta deuda a propósito. | Siempre, también en Inject Only |
| `templates/boilerplate/src/styles/` | `src/styles/` | `tokens/_variables.scss` (4 capas + vocabulario semántico: `.kpi-value`, `.micro-label`, `.item-title`, `.section-eyebrow`, `.badge-count`), `components/_form-fields.scss` (`.field-*` y `.section-title`, globales), `layout/` (bento con modificadores App-like + page-shell), `motion/`, `fonts/` (Bricolage Grotesque, con su licencia), `vendors/_primeng-overrides.scss` (tablas, pasos y menús de PrimeNG con el aspecto de la app), `_animations.scss` (fallback CSS sin JS). Todo `.scss` bajo `styles/` **debe** estar alcanzable desde `src/styles.scss` vía `@use` — un parcial huérfano es código muerto que nadie nota. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/services/{auth.facade,page.service}.ts`, `core/guards/`, `core/interceptors/`, `core/auth/`, `features/auth/` | mismas rutas en `src/app/` | La sesión. Todo cambio entra por `onAuthStateChange`; salir o cambiar de cuenta carga la página de nuevo (`PageService.openFresh`); el token de `HttpClient` va solo a la app, a Supabase y a `tokenOrigins`. Los 22 casos del registro (`HUE-049`) se recorren en un navegador: en jsdom no se ven ni la memoria de «Atrás» ni los eventos entre pestañas. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/services/error-sanitizer.service.ts` | `src/app/core/services/error-sanitizer.service.ts` | Convierte errores crudos (SQLSTATE de Postgres, HTTP, Auth de Supabase) en mensajes de usuario. Nunca expone `details`/`hint`, que filtran tablas y policies RLS. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/config/` | `src/app/core/config/` | PrimeNG para toda la app: tema, modo oscuro, capas de CSS y textos en español. Su test encuentra variables `--p-*` mal escritas. | Siempre en Full Scaffold |
| `templates/boilerplate/src/app/core/errors/global-error-handler.ts` | `src/app/core/errors/global-error-handler.ts` | `ErrorHandler` global: atrapa excepciones no manejadas y las muestra saneadas en un toast. Registrado en `app.config.ts`. | Siempre en Full Scaffold |
| `templates/boilerplate/vitest.config.ts` | `vitest.config.ts` | Config de Vitest (reemplaza Karma) | Siempre en Full Scaffold |
| `templates/boilerplate/postcss.config.json` | `postcss.config.json` | PostCSS para Tailwind v4 (.json obligatorio — Angular ignora .js/.mjs) | Siempre en Full Scaffold |
| `templates/boilerplate-e2e/` | `e2e/` + `playwright.config.ts` + `playwright.calidad.config.ts` | Tests E2E con Playwright, y `e2e/calidad/`: capturas y accesibilidad de cada pantalla con Supabase simulado (`qa:visual`). `soporte/` lo usa también `test/visual/` de este repo | `--with-e2e` |
| `templates/boilerplate-ngrx/src/` | `src/app/core/state/` | Signal Store boilerplate con ExampleStore | `--with-ngrx-signals` |

## Hooks en templates/.claude/hooks/

| Hook | Evento Claude Code | Propósito | Dependencias |
|---|---|---|---|
| `session-start.js` | SessionStart | Inyecta índices core (y nombra lo que no entra), objetivo del brief y pendientes del último task-spec. Audita frescura del brief. **Escribe el discovery flag** | indices/, context/brief.md, task-spec |
| `prompt-context.js` | UserPromptSubmit | Reinyecta el `## Out of scope` del brief y las casillas abiertas del spec. Dedup por contenido, refresco cada 8 prompts | context/brief.md, task-spec |
| `sdd/spec-gate.js` | PreToolUse (Edit/Write) | Bloquea escrituras en código de producto si no hay spec activa con plan (el placeholder de `/spec-new` no cuenta), o si la spec no tiene la forma: más de una historia, `tasks.md` por capas o un slice sin `verify` y `/review`. **Fail-open**: sin carpeta `specs/` no bloquea nada | `specs/.active`, `lib/sdd-forma.js` |
| `pre-write-guard.js` | PreToolUse (Edit/Write) | 3 capas: Discovery Gate, Architect Guard (ARCH-01→12, A11Y, LLM, SEC, **SEC-RLS-01→05 y 07** en `lib/guard-sql.js`), Context Injection. Incluye **Circuit Breaker** (3 bloqueos idénticos → escalar al humano) | discovery flag, blueprint.json |
| `harness-gate.js` | PreToolUse (Edit/Write) | Generalization Gate + Placement Guard sobre el harness mismo (rules/, learnings.md, ANTI-PATTERNS.md, CLAUDE.md, scripts/) — ver HOOKS-SYSTEM.md §8 | — |
| `sdd/plan-injector.js` | PreToolUse (Edit/Write) | Inyecta la spec + plan activos como contexto en cada edición | `specs/.active` |
| `bash-guard.js` | PreToolUse (Bash, y MCP de Supabase y del navegador) | Bloquea creación de fuentes via Bash (`>`, `tee`, `touch`, `cp`, `mv`, `install`, `ng generate`), destructivos sobre dirs críticos, y **Approval Gate** de operaciones DB irreversibles (`lib/approval-gate.js`). Resuelve cada archivo contra la carpeta donde corre su comando, y el `filename` del navegador contra la raíz (`HUE-077`) | `lib/shell.js`, `lib/approval-gate.js`, los scripts de `package.json`, los `.sql` y `.sh` que corre el comando |
| `spec-diff-check.js` | PreToolUse (Bash → git commit) | Bloquea el commit si hay componentes/facades nuevos sin registrar en índices | session-writes.json |
| `commit-guard.js` | PreToolUse (Bash → git commit) | `COMMIT-01`: bloquea el commit que cambia aserciones de un test existente (o le agrega `.skip`/`.only`) junto con código de producto. `COMMIT-02`: bloquea más de 400 líneas de código de producto. `COMMIT-03`: pregunta si el commit deja pasar algo que el anterior no dejaba (`lib/controles.js`). `COMMIT-04`: una credencial en las notas de `context/` bloquea; un correo, un teléfono o un RUT pregunta (`lib/datos-sensibles.js`). Calcula qué entra antes de que el comando corra (`git add` del mismo comando, `-a`). No frena commits de solo tests, el primer commit, merges ni al humano | git |
| `discovery-tracker.js` | PostToolUse (Read) | Crea/appendea el flag cuando se leen `indices/` o `context/` | — |
| `write-tracker.js` | PostToolUse (Edit/Write) | Registra archivos fuente modificados en session-writes.json | — |
| `failure-tracker.js` | PostToolUseFailure | Registra errores en LESSONS_LEARNED.md con dedup y rotación (max 20). Al tercer fallo igual, y cada diez, se lo dice a Claude | — |
| `compact-recovery.js` | PostCompact | Re-inyecta índices (selectivo + cortado en `DETAIL:BEGIN`) y **solo las casillas pendientes** del spec | discovery flag, task-spec |
| `subagent-cleanup.js` | SubagentStop | Cierra el ámbito de hilo del subagente que termina; el estado de sesión sobrevive | `thread-<agent_id>/` |
| `lib/lessons.js` | — | El formato de `LESSONS_LEARNED.md`: tabla entre marcadores `AUTO-GENERATED`, `\|` escapado. Sus dos productores viven en árboles distintos y no pueden importarse entre sí | `.claude/temp/LESSONS_LEARNED.md` |
| `lib/guard-rules.js` | — | Registro de las 23 reglas que emite `pre-write-guard`: qué detecta cada una, su doc y el fixture que la provoca | `docs/TECH-STACK-RULES.md` |
| `sdd/hotfix-autoclose.js` | SessionEnd | Red de seguridad del cierre de `hotfix-*`; el camino normal es `/hotfix-close` | `specs/.active` |
| `spec-reflection.js` | Stop | Verifica el "Criterio de done" del task-spec activo, y la **deriva de alcance**: lo escrito desde que el spec existe que `## Artefactos afectados` no declara. Anti-bucle por estado del spec | task-spec, session-writes.json, spec-scope-base.json |
| `sync-check.js` | Stop | Corre `scripts/indices-sync.js` si la sesión escribió código después de la última corrida. Solo habla si algún índice cambió (al humano) o si el script no pudo correr (al agente, una vez por causa) | session-writes.json, indices-cache.json |
| `aviso-controles.js` | Stop | Le dice a la persona (`systemMessage`) si un chequeo quedó más flojo, o si cambió lo que vigila al agente. Una vez por resultado | `lib/controles.js`, git |
| `context-guardian.js` | Stop | Audita si `context/learnings.md` lleva >14d sin crecer. (La frescura del brief se auditó ya en SessionStart) | — |
| `context-enrichment-guard.js` | — (**OPT-IN**, no cableado) | Day 0 Context Guard: bloquea escribir código si `context/domain.md` o `indices/DATABASE.md` siguen vacíos. No viene activo porque bloquearía un proyecto recién generado | `context/domain.md` |
| `validators/validate-file-contains.js` | Invocado desde frontmatter | Validador genérico: `--directory`, `--pattern`, `--contains`, `--max-age`, `--require-file`, `--recursive`. Lo usan `/plan`, `/spec-new` y `/fix-new`. `--recursive` (HUE-028) es lo que lo hace utilizable con los tracks SDD, que viven en `specs/**/<id>/` — un nombre que no existe hasta que el comando corre | — |
| `post-edit.js` (scripts/) | PostToolUse (Edit/Write) | Corre Prettier automáticamente tras cada escritura | — |

## Skills en templates/.claude/skills/

| Skill | Propósito |
|---|---|
| `angular-component` | Crear/refactorizar componentes standalone v20+ |
| `angular-signals` | Estado reactivo con Signals |
| `angular-forms` | Formularios (Signal Forms / Reactive Forms) |
| `angular-primeng` | Uso correcto de componentes PrimeNG |
| `design-system` | Tokens, Frosted Cards, Bento Grid, dark mode |
| `supabase-data-model` | Tablas, migraciones, RLS |
| `sync-indices` | Sincronizar índices al cerrar sesión |
| `sdd` | **Spec-Driven Development** por historias y slices: backlog de una línea → spec (una historia) → plan → slices usables → acceptance, + capa de Asignaciones. Stack-agnóstico |
| `verify` | Verificación visual real vía Playwright MCP (login, consola, red, detección de mocks). Sus llamadas están probadas con la versión fija en `templates/.mcp.json`: se suben juntas |
| `form-ux` | Patrones de UX en formularios |
| `grill_me` | Interroga una propuesta antes de volverla spec (Critic Loop) |
| `harness-feedback` | Capturar fricción del harness para mejorarlo |
| `writing-great-skills` | Meta-skill: cómo escribir skills |
| `plan` | Genera el task-spec antes de implementar (contrato de 5 encabezados `##`). Pasos por slice; `Artefactos afectados` se coteja con lo escrito |
| `review` | Juzga un cambio antes de commitear, un slice a la vez. Dispara por riesgo 🟢/🟡/🔴 y lanza uno o dos jueces |
| `eval-jueces` | Mide si los jueces detectan lo que su rúbrica promete: recall, falsos positivos y precisión de criterio contra `.claude/evals/` |

## Reglas en templates/.claude/rules/

| Regla | Globs activos | Propósito |
|---|---|---|
| `architecture.md` | `src/app/**/*.ts`, `.html` | Patrón Facade, OnPush, Signals vs RxJS |
| `facades.md` | `core/facades/**`, `core/services/**` | Estructura SWR, signals privados/públicos |
| `models.md` | `core/models/**` | Interfaces globales, tipados strict |
| `visual-system.md` | `src/app/**/*.html`, `styles/**` | Prioridad de UI y la regla 3-2-1 — lo que ningún chequeo verifica |
| `visual-tokens.md` | `src/app/**/*.html`, `styles/**`, `features/**/*.ts`, `shared/**/*.ts` | Color, iconos, tipografía, temas, y lo que el linter ya detecta sobre clases del DS |
| `visual-patterns.md` | `features/**`, `layout/**` | App-like, skeletons, bento, cards, animaciones — la composición de pantalla |
| `ai-readability.md` | `src/app/**/*.html` | data-llm-* atributos semánticos |
| `component-selection.md` | `src/app/shared/**`, `features/**` | Cuándo usar PrimeNG vs custom |
| `testing-tdd.md` | `**/*.spec.ts` | Vitest, equivalencias Jasmine→Vitest |
| `state-management.md` | `src/app/**/*.ts` | Facade vs Signal Store |
| `swr-pattern.md` | `core/services/**` | Stale-While-Revalidate en Facades |
| `notifications.md` | `features/**`, `layout/**` | ToastService, nunca MessageService directo |
| `database.md` | `supabase/**`, `core/services/**`, `core/repositories/**` | El modelo de una tabla nueva: permisos, RLS, policies y test |
| `layout-blueprints.md` | `src/app/features/**` | Los 8 arquetipos de página: qué cabecera y qué panel lleva cada uno |
| `a11y-spec.md` | `src/app/**/*.html` | Reglas de accesibilidad: aria-label en iconos de acción, caption en tablas |

## Subagentes en templates/.claude/agents/

> Corren en su propia ventana de contexto y devuelven un resumen, no volcados de archivos.
> El campo `model:` del frontmatter implementa escalation/fallback: rápido para lo
> mecánico, razonador para juzgar.

| Subagente | Devuelve | Modelo | Tools |
|---|---|---|---|
| `discovery-scout.md` | Qué reutilizar / qué crear / qué evitar | haiku | Read, Grep, Glob |
| `arch-auditor.md` | `lint:arch` + `tsc` comprimidos a violaciones accionables | haiku | Bash, Read, Grep |
| `index-syncer.md` | Qué escribió en `LAYOUTS.md` / `ANTI-PATTERNS.md`, lo que el AST no deduce | haiku | Bash, Read, Edit, Write, Grep, Glob |
| `supabase-schema.md` | Tablas, FKs y políticas RLS reales según migraciones | haiku | Read, Grep, Glob, Bash |
| `code-judge.md` | Veredicto por criterio contra la rúbrica | opus | Read, Grep, Glob |
| `security-judge.md` | Veredicto por criterio de seguridad (S1–S9), cada rechazo con camino de explotación | opus | Read, Grep, Glob |

`code-judge` y `security-judge` **no tienen `Bash`** a propósito: reciben el diff como
archivo (`tmp/review-diff.patch`, que deja `/review`). Con shell podrían escribir
con `>` y la regla "el juez no arregla nada" dependería de su buen comportamiento.

Los dos jueces cubren **ejes distintos** y `/review` los lanza en paralelo cuando el diff
toca `supabase/migrations/`, auth o guards. `security-judge` no repite `SEC-RLS-01…07`
—esos ya los emite el linter— sino la policy presente, acotada y aun así explotable:
un `USING` más amplio que la escritura, ownership comparado contra una columna que el
cliente escribe, un RPC que devuelve filas ajenas a cualquiera con sesión, UI escondida por
rol sin policy detrás. Manda el peor veredicto de los dos.

## Contratos entre piezas

**La fuente es `templates/.claude/hooks/lib/contracts.js`**, que declara los 22 artefactos
compartidos —qué pieza escribe cada uno, quién lo lee, cuándo se borra— y que
`contracts.test.js` contrasta contra el filesystem. `docs/CONTRATOS.md` es la copia que
viaja al proyecto generado y se genera con `npm run contracts:doc` (`ACO-013`). Lo de
abajo es un resumen para orientarse; si difiere, **gana el registro**.

**Task-spec** — lo comparten cinco piezas: la skill `/plan`, el hook de su frontmatter,
`spec-reflection.js`, `prompt-context.js` y `compact-recovery.js`.
- Nombre `task-spec-YYYYMMDD-HHMMSS.md` (los hooks toman el último por orden alfabético,
  que solo coincide con el cronológico si el formato se respeta)
- Casillas `- [ ]` / `- [x]`
- Rutas entre backticks en `## Artefactos afectados`: `spec-reflection` las coteja con lo escrito
- Encabezados `##` exactos: `Objetivo`, `Artefactos afectados`, `Reglas que aplican`,
  `Pasos de ejecucion`, `Criterio de done`

**Discovery flag** — `.claude/temp/session/{sessionId}/discovery.flag`. Vivía en `$TMPDIR`
bajo la clave `'default'` porque `CLAUDE_SESSION_ID` **no existe** (`HUE-002`): una lectura
en un proyecto levantaba el Gate de otro. El `sessionId` sale hoy del payload de stdin,
vía `lib/session.js`.

Lo escriben `discovery-tracker.js` y `session-start.js`; lo leen el Discovery Gate de
`pre-write-guard.js` y `compact-recovery.js`. **Los tres cortan la línea distinto**
(`INC-006`) y conviene saberlo antes de tocar el formato:

| Pieza | Qué hace con la línea |
|---|---|
| `discovery-tracker.js` | La escribe ante `indices/` **y** ante `context/` |
| `pre-write-guard.js` | Exige una que contenga `indices/`. Leer sólo `context/` **no** abre el Gate |
| `compact-recovery.js` | Parsea `indices/NOMBRE.md` para re-inyectar sólo los índices ya leídos |

**Salida del linter** — `architect.js` escribe `[CÓDIGO]` entre corchetes cuando esa regla
reportó algo, y **no** lo escribe cuando no reportó nada: por eso el resumen «Reglas
validadas» lista los códigos pelados. De ahí cuelga `provocar-reglas.mjs` (`ACO-009`).

**Nombres de los scripts de `package.json`** — `COMPROBACIONES`, en
`boilerplate/scripts/lib/smoke-scripts.js`, indexa por nombre exacto, y esos nombres los
escribe `lib/scaffolder.js` del otro lado de la dualidad. `test/smoke-comprobaciones.test.mjs`
es el único lugar donde los dos contextos se miran (`ACO-010`).

## Núcleo compartido — `templates/.claude/hooks/lib/`

CommonJS, sin estado, importado por los hooks. Cada módulo tiene su `.test.js` en
`.claude/tests/`.

| Módulo | Qué posee |
|---|---|
| `payload.js` | Leer el stdin del hook. Único punto donde se parsea la entrada (`ACO-012`). `cwd` es la raíz del proyecto; `carpeta`, donde está parado el agente |
| `raiz.js` | La raíz del proyecto, subiendo desde la carpeta actual. Todo hook empieza con `entrar()`: sin eso, un `cd` del agente lo apaga (`HUE-042`) |
| `shell.js` | Leer una línea de Bash: `leer()` da sus comandos, qué escribe cada uno y en qué carpeta corre; `resolver()`, la ruta absoluta de una palabra. También lo usa el puente de Antigravity |
| `session.js` | De dónde sale el `sessionId` y dónde vive el estado por sesión y por hilo (`HUE-002`, `DUP-004`) |
| `paths.js` | Qué ruta pertenece a qué índice — incluidas las migraciones `supabase/migrations/**.sql` |
| `indices.js` | Qué está declarado en un índice: `declarados()`, `normalizar()`, `registrado()` |
| `contracts.js` | Los 22 artefactos compartidos. Fuente de `docs/CONTRATOS.md` |
| `guard-rules.js` | Las reglas que emite `pre-write-guard`: qué detecta cada una, su doc y su fixture |
| `guard-sql.js` | Lo que el guard exige a una migración al escribirla. Con el archivo entero a la vista aunque la edición sea parcial |
| `approval-gate.js` | Qué comandos de base de datos los corre una persona, por cuáles se le pregunta, y por qué |
| `controles.js` | Qué deja pasar un cambio que el último commit no dejaba. Lo usan `aviso-controles` y `COMMIT-03` |
| `datos-sensibles.js` | Qué no puede viajar en las notas de `context/` que se comparten. Da la línea y el tipo, nunca el valor. Lo usan `COMMIT-04` y `ARCH-36` (`HUE-093`) |
| `fecha.js` | `hoy()`: el día en la zona horaria del equipo. `toISOString()` da el de UTC, que en América es mañana desde la tarde (`HUE-063`) |
| `lessons.js` | El formato de `LESSONS_LEARNED.md`. Sus dos productores viven en árboles distintos |
| `budget.js` | Presupuesto de contexto de lo que se inyecta |
| `blueprint.js` | Lectura del `blueprint.json` del proyecto |
| `sdd-forma.js` | La forma del SDD: una historia por spec, `tasks.md` por slices que terminan en `verify` y `/review`, el backlog de una línea. Lo cargan `spec-gate` y, con `createRequire`, `scripts/verificar-specs.mjs` |

## Guardrails del proyecto generado — `templates/boilerplate/scripts/`

Tres entradas y una capa de lógica pura. Los `.test.mjs` de `scripts/lib/` corren con
`npm run lint:arch:test`; necesitan resolver `typescript`, así que corren en el layout de
un proyecto generado, no desde este repo.

| Entrada | Pregunta que responde |
|---|---|
| `architect.js` | ¿el código cumple las 56 reglas? (`npm run lint:arch`) |
| `provocar-reglas.mjs` | ¿cada regla **dispara** ante su propia violación? (`lint:arch:provocar`) |
| `smoke-scripts.mjs` | ¿cada script de `package.json` **puede fallar**? (`smoke:scripts`) |
| `indices-sync.js`, `assignments-sync.js`, `assignments-audit.js`, `verificar-specs.mjs`, `check-bento-classes.js` | Sincronización y auditoría de índices, asignaciones y specs. `verificar-specs.mjs` (`lint:specs`) audita además la forma del SDD con `.claude/hooks/lib/sdd-forma.js` |
| `zonas-repetidas.mjs` | ¿dónde se repiten los fixes y hotfixes cerrados? (`specs:zonas`). Informa, no falla; lo corren `/fix-close` y `/hotfix-close` |

`scripts/lib/` es la lógica pura que esas entradas orquestan —un módulo por familia de
reglas (`a11y-guardrails`, `class-discipline`, `contrast-check`, `nav-integrity`,
`sql-schema`, `theme-tokens`, `bento-fill-rows`, `icon-registry`, `spec-links`), más
`rule-wiring` (¿toda regla registrada está cableada?), `provocacion` (fixtures y
colateral), `smoke-scripts` (clasificación y veredictos), `rules-budget` (trinquete de
tamaño de las reglas) y `typescript-guard` (los dos modos de fallar de `require('typescript')`).

## Suite de contrato de los hooks — `templates/.claude/tests/`

`node --test .claude/tests/*.test.js`, también como `npm run claude:test-hooks`. **Todo
hook nuevo lleva su archivo de test**: `compact-recovery.js` estuvo con un error de
sintaxis durante varias versiones, fallando en silencio en cada compactación, porque
ningún test lo ejecutaba.

Un test por hook y por módulo de `lib/`, más los transversales, que son los que fijan
propiedades del harness entero en vez de una pieza. Los que miran `settings.json` comparten `conectados.js`, que dice
qué hooks son de Koa: a uno del proyecto solo se le pide que su archivo esté y se encuentre (`HUE-073`).

| Test transversal | Qué fija |
|---|---|
| `hook-wiring.test.js` | Que el sistema **ejecute** lo que la suite prueba: los hooks de Koa cableados, entradas vivas, validadores que existen (`HUE-025`) |
| `agent-contracts.test.js` | Lo verificable de un subagente: formato declarado, permisos, y que la prosa del harness no afirme garantías que el frontmatter no da (`HUE-023`, `INC-026`) |
| `rules-enforcement.test.js` | Qué regla bloquea y cuál sólo pide, derivado de quién emite cada código (`HUE-027`, `HUE-029`) |
| `indices-authority.test.js` | Quién puede escribir en `indices/` |
| `contracts.test.js` | Los 22 artefactos declarados contra el filesystem |
| `doc-links.test.js` | Regla emitida ↔ regla documentada, en las dos direcciones (`HUE-026`) |
| `budget.test.js` | El presupuesto de contexto de lo que se inyecta |
