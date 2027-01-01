# Mapa de Funcionalidades — Koa Agent CLI + Harness del Template

> Vista panorámica de **qué hace cada pieza** y **cómo se conectan entre sí**.
> Para el detalle módulo a módulo: `indices/CLI-MODULES.md` (generador) y
> `indices/TEMPLATES-REGISTRY.md` (payload).
>
> Este repo tiene dos productos que nunca deben confundirse:
> **el vehículo** (`bin/`, `lib/`) y **el producto** (`templates/`).

---

## 0. La foto de 10.000 pies

```
┌──────────────────────────────────────────────────────────────────────────┐
│  CONTEXTO A — EL GENERADOR  (corre una vez, en la máquina del usuario)   │
│                                                                          │
│   npx create-koa-agent                                                   │
│        │                                                                 │
│        ├─ resolveStack ─ preflight ─ prompts ─ ng new ─ npm install      │
│        └─ copia templates/ ──────────────────────────┐                   │
│                                                      │                   │
│   npx create-koa-agent generate feature <dominio>    │  (post-scaffold)  │
│        └─ escribe 5-7 archivos ya cableados ─────────┤                   │
└──────────────────────────────────────────────────────┼───────────────────┘
                                                       ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  CONTEXTO B — EL PAYLOAD  (vive para siempre en el proyecto generado)    │
│                                                                          │
│   Proyecto Angular 21 + Tailwind v4 + PrimeNG + Supabase + GSAP          │
│   + HARNESS AGÉNTICO:                                                    │
│        memoria (indices/, context/, docs/)                               │
│        reglas path-scoped (.claude/rules/)                               │
│        guardrails (.claude/hooks/)      ← lo que hace que las reglas     │
│        skills + commands + subagentes      no se puedan ignorar          │
│        scripts deterministas (scripts/)                                  │
└──────────────────────────────────────────────────────────────────────────┘
```

**La tesis del producto**: sin hooks, las reglas de un proyecto son un contrato social
que el agente puede ignorar. Con hooks, son constraints del sistema. Todo el harness
existe para convertir *guidelines* en *guardrails*.

---

# PARTE 1 — El generador (Contexto A)

## 1.1 Superficie de comandos

| Invocación | Qué hace | Requisitos |
|---|---|---|
| `npx create-koa-agent [nombre] [opciones]` | Modo interactivo: **Full Scaffold** o **Inject-only** | Node 20+, npm, npx |
| `npx create-koa-agent generate feature [nombre] [--type list\|detail\|form] [--singular Nombre]` | Genera el andamio de un feature, todas sus capas, dentro de un proyecto ya creado | `blueprint.json` + `src/app/` |
| `TEST_MODE=inject node bin/index.js` | Prueba el CLI sin scaffolding completo | — |

### Flags de stack

| Flag | Efecto | Default |
|---|---|---|
| `--no-supabase` | No instala `@supabase/supabase-js` ni la CLI de Supabase. Solo en Inject Only | activo |
| `--no-primeng` | No instala PrimeNG. Solo en Inject Only | activo |
| `--with-gsap` | GSAP para transiciones de página (en vez de View Transitions) | off |
| `--with-ngrx-signals` | `@ngrx/signals` + boilerplate `core/state/` | off |
| `--with-e2e` | `@playwright/test` + `@axe-core/playwright` + `e2e/` + `playwright.config.ts` + `playwright.calidad.config.ts` (`qa:visual`) | off |
| `--with-cursor` / `--with-windsurf` | Adapters de reglas para esos editores | off |
| `--preset b2b-app` | App de gestión: toda página de `features/` llena la ventana (ARCH-47). También se pregunta en el prompt; se guarda en `blueprint.json` → `presets` | off |
| `--with-antigravity` | `.agents/`: los mismos hooks de `.claude/settings.json` vía puente, más espejo de rules/skills (ARCH-35). Lo que el proyecto ya tenía ahí queda (`HUE-075`), y al actualizar llega sin repetirla (`HUE-076`) | off |

> En un proyecto nuevo `--no-supabase` y `--no-primeng` se rechazan: el boilerplate importa las dos
> librerías (`HUE-053`). Una opción que el CLI no conoce lo detiene; `--help` las lista.
>
> Los flags se combinan con `koa-config.json` del cwd (`resolveStack()`).
> Los booleanos de *desactivación* usan AND, los de *activación* usan OR.
> Solo se leen claves de una allowlist — nunca se hace spread del objeto crudo.

## 1.2 Los 10 módulos y su responsabilidad única

```
bin/index.js ─────────────── orquesta. Sin lógica de negocio.
   │
   ├─▶ lib/config.js ─────── resolveStack · validateProjectName · validateBlueprintJson
   │                         BLUEPRINT_VERSION (7.0.0) · ANGULAR_MAJOR (21, pineado)
   ├─▶ lib/preflight.js ──── Node/npm/npx (fatales) · git/docker (warnings)
   ├─▶ lib/installer.js ──── SOLO npm/npx: ng new + install (con la CLI de Supabase)
   │        └─▶ lib/runner.js ── spawn puro (NPM/NPX, shell=true solo en Windows)
   ├─▶ lib/scaffolder.js ─── SOLO filesystem: copiar, parchear, blueprint.json
   │        └─▶ lib/entregado.js ── al actualizar: qué cambió el proyecto, y unirlo
   ├─▶ lib/generator.js ──── subcomando `generate feature`
   │        └─▶ lib/feature-templates.js ── 10 plantillas de código (strings puros)
   ├─▶ lib/prompts.js ────── SOLO inquirer y los modos de TEST_MODE. Sin FS ni spawn.
   └─▶ lib/ui.js ─────────── SOLO chalk. Banner + próximos pasos.
```

**Reglas de frontera** (`.claude/rules/cli-architecture.md`): scaffolder nunca ejecuta npm;
installer nunca copia archivos; ui nunca toca el FS; preflight nunca instala nada. Y
`bin/index.js` tiene techo de ~150 líneas: `INC-011` sacó los prompts a `lib/prompts.js`
(169 → 122) y un test lo sostiene, porque un techo que nadie mide se pasa solo.

## 1.3 El flujo de un Full Scaffold

```
1. resolveStack()          flags CLI + koa-config.json
2. preflight()             Node 20+ · npm · npx · git? · docker? · valida blueprint.json si existe
3. printBanner()
4. inquirer                acción · nombre de proyecto · AI tools extra
5. mkdir koa-tmp-<random>  ← directorio PADRE temporal (crypto.randomBytes, no Math.random)
6. createAngularProject()  ng new <nombre> --standalone --routing --style=scss
7. installDependencies()   tailwind · postcss · @angular/animations(pineado) · lucide
                           · primeng(condicional) · gsap(SIEMPRE) · supabase(condicional)
                           · vitest + @analogjs (dev) · playwright/ngrx (condicionales)
8. copyTemplates()         todo templates/ excepto boilerplate*/ y adapters/
9. injectBoilerplate()     src/ + scripts/ + 8 parches de configuración
10. rename tmp → final     ← el scaffold es ATÓMICO: se renombra recién al final
11. writeBlueprintJson()   MERGE, no reemplazo
12. printSuccess()
```

Si algo falla en los pasos 6-11, el `koa-tmp-*` se borra completo y no queda basura.

### Los 8 parches de `injectBoilerplate()`

| # | Archivo | Qué se parchea | Por qué |
|---|---|---|---|
| 1 | `src/app/` | Borra el root de `ng new` (`app.ts/html/scss`) y apunta `main.ts` a `AppComponent` | Angular 21 genera un root propio; sin esto la app arranca con la demo de Angular |
| 2 | `tsconfig.json` | Path aliases `@core/*`, `@shared/*`, `@features/*`, `@layout/*` | — |
| 3 | `angular.json` | `src/tailwind.css` en styles · `inlineCritical: false` · target `test` con Vitest · `fileReplacements` de producción · tope de tamaño | Sin `fileReplacements`, un build prod sale con creds de dev |
| 4 | `src/index.html` | `lang="es"` · meta CSP + preconnect de Google Fonts | Incluye `localhost:54321` porque el proyecto nace apuntando a Supabase local |
| 5 | `playwright.config.ts` + `playwright.calidad.config.ts` + `e2e/` | Solo si `--with-e2e` | — |
| 6 | `core/state/` | NgRx Signal Store, solo si `--with-ngrx-signals` | — |
| 7 | `app.config.ts` | `withViewTransitions()`, solo si **no** hay GSAP | Las dos vías de transición son mutuamente excluyentes |
| 8 | `package.json` | ~25 scripts (`prebuild`, `test:*`, `typecheck`, `lint:arch*`, `claude:*`, `supabase:*`, `indices:sync`) | Es la superficie que consumen los hooks y los subagentes |

## 1.4 Quién es dueño de qué (re-runs y upgrades)

Correr el CLI dentro de una carpeta que ya existe **no pisa el trabajo ajeno**:

| Zona | Comportamiento | Motivo |
|---|---|---|
| `.claude/`, `docs/`, `CLAUDE.md`, `AGENTS.md` (`CLI_OWNED`) | **Se actualiza**: lo que el proyecto cambió se une, y lo que sacó no vuelve. Sin el historial de Koa se reemplaza, y se nombra. **La primera vez** lo que ya existía queda, y el de Koa va a `tmp/koa-<versión>/`; solo se une `settings.json` (`HUE-070`) | Es el harness: lo que el CLI mantiene |
| `scripts/` y sus comandos en `package.json` | **Se instala si falta y se actualiza si está.** Un archivo o un comando del proyecto con el mismo nombre queda | Los corren los hooks, las reglas y las skills (`HUE-069`) |
| `docs/PATTERNS.md`, `docs/HARNESS-SCOPE.md` y las excepciones del linter (`PROJECT_OWNED_FILES`) | **Se siembra una vez**; después solo se une, nunca se reemplaza | El proyecto les agrega sus filas |
| `context/`, `indices/`, `supabase/`, `.gitignore` | **Se preserva si ya existe** | Es contenido del proyecto; puede venir de Wikiflow o del auto-indexer. En un proyecto nuevo, al `.gitignore` que crea `ng new` se le agrega el bloque de Koa |
| `blueprint.json` | **Merge por campos** | Contrato de dos productores (ver abajo) |

### `blueprint.json` — contrato compartido

```jsonc
{
  // ── escribe el CLI ──
  "name": "koa-agent-blueprint", "version": "7.0.0", "generatedAt": "...",
  "scaffoldMode": "full-scaffold" | "inject-only",
  "managedPaths": [".claude/**", "docs/**", "CLAUDE.md", "AGENTS.md",
                   "scripts/**", ".mcp.json",
                   "!docs/PATTERNS.md", "!scripts/set-env.js"], // con «!», del proyecto
  "stack": { "angular": true, "primeng": true, "supabase": true, ... },

  // ── escribe Wikiflow (opcional, el CLI nunca lo pisa) ──
  "tier": "solo" | "starter" | "agency",
  "team": { "size": 3, "horizon6mo": "growing" },
  "product": { "complexity": "domain-heavy", "lifespan": "long-lived" }
}
```

En `inject-only` el CLI **no** reclama autoridad sobre `stack` (no instaló nada).
`managedPaths` se deriva de `CLI_OWNED` para que lo declarado y lo ejecutado no diverjan. Los archivos que el
proyecto ya tenía con el nombre de uno de Koa quedan anotados ahí con `!`: la corrida siguiente no los toca. Si la
primera instalación fue desde un clon completo, solo se anotan los de `scripts/`: los demás se comparan cada vez. Las
reglas y skills que tenía en `.agents/` se anotan siempre, porque el linter del proyecto lee esa lista (ARCH-35).

## 1.5 `generate feature` — el andamio de un feature

Tres arquetipos, misma arquitectura canónica **UI → Facade → Repository → SupabaseService**.
Escribe todas las capas de una vez, así que es el esqueleto por capas, no un slice de
entrega: sobre él se construye una historia a la vez, cada una usable y revisada antes de
la siguiente (skill `sdd`).

| `--type` | Archivos | Qué genera |
|---|---|---|
| `list` (default) | 6 | repository + facade + página con buscador + formulario + 2 specs |
| `detail` | 6 | repository + facade de un registro + ficha con su ruta + formulario + 2 specs |
| `form` | 5 | repository + facade + formulario, para abrirlo desde otra pantalla + 2 specs |

La lista y la ficha de un dominio conviven: la ficha lleva su propio Facade y formulario
(`<dominio>-detail`), y la segunda que se genera usa el Repository que ya está, sin tocarlo.

Las dos páginas siguen `screen-contract.md`: `app-section-hero` y un panel que llena la ventana,
con carga, error y vacío resueltos. El formulario se abre en el panel lateral, que pregunta antes
de descartar lo que no se guardó.

Nomenclatura derivada de un solo input: `mis-productos` → `{{domain}}=mis-productos`,
`{{Domain}}=MisProducto`, `{{Domains}}=MisProductos`, `{{table}}=mis_productos`, y para los
textos `{{plural}}=mis productos` y `{{singular}}=mis producto` (se corrige con `--singular`).
Verifica conflictos **antes** de escribir nada — o escribe todo, o no escribe ninguno. Por eso
`list` y `detail` del mismo dominio no se pueden generar juntos: comparten tres nombres de archivo.

---

# PARTE 2 — El harness del template (Contexto B)

Lo que recibe el proyecto generado. Seis capas que se refuerzan entre sí.

```
┌─ CAPA 1 · MEMORIA ────────────────────────────────────────────────┐
│  indices/ (15)  ·  context/ (5)  ·  docs/ (6)  ·  CLAUDE.md/AGENTS.md│
│  "qué existe ya" + "de qué se trata el negocio"                    │
└────────────────────────────────────────────────────────────────────┘
┌─ CAPA 2 · REGLAS path-scoped (15) ────────────────────────────────┐
│  .claude/rules/*.md — se inyectan SOLO si el archivo editado matchea│
└────────────────────────────────────────────────────────────────────┘
┌─ CAPA 3 · GUARDRAILS (20 hooks, 9 eventos) ───────────────────────┐
│  El único mecanismo que puede DECIR QUE NO. exit 2 = bloqueado.    │
└────────────────────────────────────────────────────────────────────┘
┌─ CAPA 4 · PROCEDIMIENTO (16 skills · 13 commands · 6 subagentes) ─┐
│  Cómo se hace cada cosa, y a quién se delega para no gastar contexto│
└────────────────────────────────────────────────────────────────────┘
┌─ CAPA 5 · VERIFICACIÓN DETERMINISTA (scripts/) ───────────────────┐
│  architect.js (AST, 26 reglas) · indices-sync.js · smoke · provocar│
└────────────────────────────────────────────────────────────────────┘
┌─ CAPA 6 · RUNTIME (boilerplate Angular + .mcp.json) ──────────────┐
│  BaseFacade/SWR · repositories · design system · MCP TS/Angular/SB │
└────────────────────────────────────────────────────────────────────┘
```

## 2.1 Capa 1 — Memoria

### `indices/` — 15 archivos, la memoria del **código**

13 se auto-generan con `npm run indices:sync` entre marcadores
`<!-- AUTO-GENERATED:BEGIN/END -->` (COMPONENTS, SERVICES, FACADES, MODELS, DIRECTIVES,
GUARDS, UTILS, PIPES, STYLES, STORES, DATABASE, ROUTES, USAGE-MAP). Dos son manuales:
**LAYOUTS.md** (skeletons de arquetipos de página) y **ANTI-PATTERNS.md** (12 anti-patrones:
AP-001→006 los bloquea el Architect Guard, AP-007→012 solo los ve `code-judge` o una persona).

### `context/` — 5 archivos, la memoria del **negocio**

`context/.gitignore` deja pasar `learnings.md` y `decisions/`, que revisan `COMMIT-04` y `ARCH-36`. Los otros tres son locales (`HUE-093`).

| Archivo | Contenido | Quién lo consume |
|---|---|---|
| `brief.md` | Objetivo de la sesión + `## Out of scope` | `session-start.js`, `prompt-context.js` |
| `domain.md` | Entidades, reglas de dominio, terminología | `discovery-scout`, `code-judge` |
| `constraints.md` | Deuda aceptada, límites del cliente, integraciones | lectura bajo demanda |
| `learnings.md` | Insights validados por el humano | `discovery-scout` (antes de planificar), `compact-recovery.js`; `context-guardian.js` avisa a los 14 días |
| `decisions/` | ADRs (`TEMPLATE.md` para copiar) | lectura bajo demanda |

## 2.2 Capa 2 — Las 17 reglas path-scoped

Se inyectan automáticamente **solo cuando el archivo editado coincide** con su frontmatter
`paths:`. No cargan todas al inicio — eso es lo que las hace baratas.

**Y no todas frenan igual.** Cada una lo declara en su frontmatter (`enforcement:`), y la
partición medida es **12 y 5**:

| | Qué significa |
|---|---|
| `mecanizada` | Un hook o el linter la bloquea. El frontmatter nombra los códigos (`ARCH-01`, `A11Y-03`…), así que quien sea bloqueado con uno puede llegar a la regla que lo explica |
| `social` | **Nada la bloquea.** Es un acuerdo: si se rompe, no hay guardrail que avise |

Saberlo importa en las dos direcciones (`HUE-027`): creer que algo te frena cuando no te
frena nada cuesta tanto como no encontrar la explicación de lo que sí te frenó. Dos de
las «sociales» estaban en realidad mecanizadas y no lo decían — `architecture.md`
describía `ARCH-01`, `ARCH-02` y `ARCH-12` en prosa sin nombrarlos. Un test deriva la
verdad de quién emite cada código, así que la etiqueta no puede mentir.

| Al editar… | Reglas que se activan |
|---|---|
| `src/app/**/*.ts` + `.html` | `architecture`, `facades`, `swr-pattern`, `testing-tdd`, `state-management` |
| `core/models/**`, `core/facades/**` | `models`, `facades` |
| `shared/**`, `features/**` | `component-selection`, `screen-contract` |
| `features/**`, `layout/**` (patrones) | `visual-patterns` |
| `**/*.html`, `styles/**` | `visual-system`, `visual-tokens`, `ai-readability`, `a11y-spec` |
| `features/**`, `layout/**` | `notifications`, `layout-blueprints` |
| `core/utils/**`, `shared/pipes/**` | `dates` |
| `supabase/**`, `core/services/**` | `database` |

## 2.3 Capa 3 — Los hooks (el corazón del producto)

**18 archivos**: 15 cableados en `.claude/settings.json` (+ `post-edit.js` desde `.claude/scripts/`),
1 opt-in (`context-enrichment-guard.js`) y 1 validador genérico invocado desde skills.

Corren solo con Claude Code abierto en la raíz del proyecto, que es de donde lee `settings.json`. Desde otra carpeta
no corre ninguno, y el agente tiene que avisarlo (`HUE-078`).

### Línea de tiempo de una sesión

```
▼ SessionStart
  session-start.js ········ inyecta índices core + objetivo del brief + pendientes del task-spec
                            y ESCRIBE el discovery flag (si ya tenés los índices, el Gate no aplica)

▼ UserPromptSubmit  (antes de que el agente vea el prompt)
  prompt-context.js ······· re-inyecta SOLO lo que se degrada: "Out of scope" + casillas pendientes
                            con dedup (nunca en cada turno: un recordatorio constante deja de leerse)

▼ PreToolUse · Edit|Write|MultiEdit   ← los 4 en cadena
  1. sdd/spec-gate.js ····· ¿hay specs/ y no hay spec activa con plan? → BLOQUEA
                            ¿la spec trae más de una historia, o tareas por capas? → BLOQUEA
  2. pre-write-guard.js ··· 3 capas: Discovery Gate · Architect Guard · Context Injection
                            (+ CIRCUIT BREAKER a los 3 bloqueos iguales)
  3. harness-gate.js ······ Generalization Gate sobre rules/, learnings, ANTI-PATTERNS, CLAUDE.md
  4. sdd/plan-injector.js · inyecta spec + plan + tasks vivos como contexto

▼ PreToolUse · Bash
  bash-guard.js ··········· prohíbe crear .ts/.html/.scss por Bash · rm destructivos
                            · Approval Gate de Supabase (lib/approval-gate.js), que también mira
                              sus herramientas MCP (▼ PreToolUse · mcp__.*[Ss]upabase.*)
                            · lo que guarda el navegador (▼ PreToolUse · mcp__.*__browser_.*)
  spec-diff-check.js ······ intercepta `git commit`: ¿componentes/facades nuevos sin índice? → BLOQUEA
  commit-guard.js ········· intercepta `git commit`: ¿cambia aserciones de tests existentes junto
                            con código? (COMMIT-01) ¿más de 400 líneas de producto? (COMMIT-02) → BLOQUEA
                            ¿deja pasar algo que el anterior no dejaba? (COMMIT-03) → PREGUNTA
                            ¿una nota de context/ trae una clave? (COMMIT-04) → BLOQUEA; ¿un correo? → PREGUNTA

▼ PostToolUse · Read
  discovery-tracker.js ···· detectó Read("indices/*.md") → escribe el discovery flag

▼ PostToolUse · Edit|Write|MultiEdit
  write-tracker.js ········ apunta el archivo en .claude/temp/session-writes.json
  scripts/post-edit.js ···· Prettier automático

▼ PostToolUseFailure
  failure-tracker.js ······ registra el fallo en LESSONS_LEARNED.md (dedup, máx 20, rotación); avisa si se repite

▼ PostCompact
  compact-recovery.js ····· re-inyecta los índices que el agente YA había leído (lee el flag),
                            y solo hasta <!-- DETAIL:BEGIN --> (Quick Reference, no ejemplos)

▼ Stop  (los 5 en cadena)
  sdd/hotfix-autoclose.js · SessionEnd: red de seguridad; cierra el hotfix que quedo abierto
  spec-reflection.js ······ devuelve las casillas `- [ ]` del task-spec que siguen abiertas
                            y lo escrito que `## Artefactos afectados` no declara (deriva de alcance)
  sync-check.js ··········· ¿la sesión escribió código desde la última sincronización? → corre
                            scripts/indices-sync.js; al agente no le pide nada
  context-guardian.js ····· "¿aprendiste algo hoy?" si learnings.md lleva >14 días quieto
  aviso-controles.js ······ ¿un chequeo quedó más flojo? → se lo dice a la persona
```

### Las 3 capas de `pre-write-guard.js`

| Capa | Qué hace |
|---|---|
| **Discovery Gate** | Sin el flag de índices en contexto, no se escribe en `src/app/` |
| **Architect Guard** | Validación en tiempo real del contenido nuevo: `*ngIf`, `@Input()`, colores Tailwind hardcodeados, import de Supabase en UI, `@angular/animations`, `@keyframes`, permisos y RLS (`SEC-RLS-01…05` y `07`, en `lib/guard-sql.js`), a11y (`A11Y-01`) |
| **Context Injection** | Inyecta el contexto relevante al tipo de archivo, con dedup por sesión (1 vez por categoría) |
| **Circuit Breaker** | Si el mismo `{archivo, motivo}` se bloquea 3 veces, deja de explicar y ordena escalar al humano |

### El `harness-gate.js` — el hook que vigila al harness

Inspirado en HarnessCompass (arXiv:2608.01918). Dos familias:
- **A. Generalization Gate** — una "lección" que cita `fix-042` sin criterio de aplicabilidad es
  una receta, no una regla. Bloquea también los snippets de despacho por keyword-matching.
- **B. Placement** — la lógica determinista vive en código (scripts/hooks), nunca como prosa
  disfrazada de mecanismo, ni al revés (consejo sin mecanismo colado en un script).

`specs/**` queda deliberadamente **fuera** de este gate: ahí los track IDs *son* el contenido legítimo.

### Contratos compartidos entre hooks (romper uno rompe varios)

| Contrato | Formato | Quién escribe | Quién lee |
|---|---|---|---|
| **Discovery flag** | `.claude/temp/session/{sessionId}/discovery.flag`, líneas con `indices/NOMBRE.md` | `discovery-tracker.js`, `session-start.js` | `pre-write-guard.js`, `compact-recovery.js` |
| **session-writes** | `.claude/temp/session-writes.json` | `write-tracker.js` | `sync-check.js`, `spec-diff-check.js`, `spec-reflection.js`, `index-syncer` |
| **task-spec** | `task-spec-YYYYMMDD-HHMMSS.md`, casillas `- [ ]`, headers `##` exactos, rutas de `## Artefactos afectados` | skill `/plan` | `spec-reflection.js`, `prompt-context.js`, `compact-recovery.js`, el validador del frontmatter de `/plan` |
| **AUTO-GENERATED** | `<!-- AUTO-GENERATED:BEGIN/END -->` | `indices-sync.js`, `assignments-sync.js` | todo el que edite un índice a mano |

> Los hooks tienen **39 archivos de tests de contrato** (`npm run claude:test-hooks`).
> No son opcionales: `compact-recovery.js` estuvo roto durante versiones enteras
> precisamente porque ningún test lo ejecutaba nunca.

## 2.4 Capa 4 — Skills, comandos y subagentes

### Los 6 subagentes (ventana de contexto propia)

| Subagente | Para qué existe | Modelo | Tools |
|---|---|---|---|
| `discovery-scout` | "¿qué ya existe que pueda reutilizar?" → **veredicto corto**, nunca volcados de archivos | haiku | Read, Grep, Glob |
| `arch-auditor` | `lint:arch` + `tsc` comprimidos a las 10 líneas que importan de miles | haiku | Bash, Read, Grep |
| `index-syncer` | Escribe a mano lo que el AST no deduce: `LAYOUTS.md` y `ANTI-PATTERNS.md` (los otros 13 los sincroniza `sync-check`) | haiku | Bash, Read, Edit, Write, Grep, Glob |
| `supabase-schema` | Reconstruye el esquema real leyendo las migraciones en orden | haiku | Read, Grep, Glob, Bash |
| `code-judge` | Veredicto de **diseño** contra la rúbrica — lo que ningún regex ve | **opus** | Read, Grep, Glob |
| `security-judge` | Escalada de privilegios, RLS evadible, fuga de datos — el fallo que pasa limpio por los checks `SEC-RLS` | **opus** | Read, Grep, Glob |

Los dos jueces usan a propósito un modelo **más capaz** que el que genera el código: un
evaluador que razona igual que el generador no ve sus errores. Y ninguno tiene `Bash` —
con `Bash` podrían escribir con `>` y "el juez no arregla nada" pasaría de hecho a promesa.

`/review` dispara por **riesgo**, no por conteo de archivos: 🟢 solo estilos o docs no corre
ninguno; 🟡 lógica de componente, facade o servicio corre `code-judge`; 🔴 `supabase/migrations/`,
`supabase/functions/`, auth o guards corre **los dos en paralelo, y manda el peor veredicto**. Un `RECHAZADO` de
seguridad no lo compensa un `APROBADO` de arquitectura: que las capas estén bien no hace
segura una policy abierta. Un diff 🔴 corre los dos aunque toque un solo archivo.

**Y a los jueces se los mide.** `.claude/evals/` trae 12 fixtures con la verdad de campo en
su frontmatter —7 con un error plantado, 5 limpios; solo 2 son de `code-judge`— y la skill `/eval-jueces` reporta recall,
falsos positivos y precisión de criterio. Es la mitad de `HUE-023` que sí se puede mecanizar:
la calidad de un resumen no es verificable, pero **si el juez detecta lo que su rúbrica
promete** sí lo es. Corre después de tocar el prompt de un juez, antes de confiar en él.

### Las 16 skills

| Grupo | Skills | Rol |
|---|---|---|
| **Proceso** | `plan`, `review`, `sync-indices`, `harness-feedback`, `verify`, `grill_me` | El ciclo de trabajo. `/plan` tiene un **hook en su frontmatter** que valida el formato del task-spec: si falta una sección, la sesión no termina |
| **Angular** | `angular-component`, `angular-signals`, `angular-forms`, `angular-primeng` | Model-invoked por `paths:` — se activan al tocar el archivo correspondiente |
| **Diseño** | `design-system`, `form-ux` | Tokens, Frosted Cards, Bento Grid, dark mode |
| **Datos** | `supabase-data-model` | Migraciones, RLS, queries |
| **SDD** | `sdd` | Motor Spec-Driven Development por historias y slices (13 comandos) |
| **Meta** | `writing-great-skills` | Cómo escribir skills (referencia, user-invoked) |

### El motor SDD — incluido pero **dormido**

Sin carpeta `specs/`, `spec-gate.js` deja pasar todo. Es fail-open a propósito: se puede
embarcar por defecto sin romper a quien no lo usa.

```
CAPA DE EQUIPO (opcional)          CICLO SDD                        CIERRE
/assign-new  "hay que hacer X"     /backlog     → H-NNN, una línea ┐
/assign-list "¿qué me toca?"       /spec-new H-NNN → spec.md   │  un slice a la vez:
/assign-claim ASG-A-003            /spec-activate → .active    │  test en rojo → verde
      └─ genera el track con        /spec-plan   → plan.md      ├─ → verify → /review
         TU código de autor         /spec-tasks  → slices       │  → commit (hooks
                                    /spec-verify → acceptance.md ┘   validan cada paso)

Tracks livianos:  /fix-new + /fix-close   (bug con root cause + test de regresión)
                  /hotfix                  (el "cómo" es obvio — cierra con /hotfix-close)
```

Numeración **por autor** (`spec-0004-A-slug`, `fix-012-B-slug`), no global: un contador global
hace que dos devs en ramas distintas saquen el mismo ID y git haga merge sin conflicto.
`assignments-sync.js` regenera las tablas del tablero; `assignments-audit.js` audita
naming, colisiones, refs colgantes y filas stale — sin escribir nada.

## 2.5 Capa 5 — Verificación determinista

| Script | Qué comprueba | Cuándo |
|---|---|---|
| `architect.js` | Reglas `ARCH-*` sobre el AST real de TypeScript (no regex sobre código): UI sin Supabase, componentes sin Services inyectados, facades/services con su `.spec.ts`, `OnPush` obligatorio, sin `@angular/animations`, sin `*ngIf`/`[ngClass]`, sin `@keyframes`, sin colores Tailwind hardcodeados, sin `effect()` en un Facade, sin saltarse el sanitizador, disciplina de clases del DS con ratchet, contraste AA, sprawl del bento | `npm run lint:arch` · `arch-auditor` |
| `lint-arch-wrapper.js` | Memoria de fallos: guarda el fallo en `arch-last-failure.json`, y cuando pasa escribe la lección en `LESSONS_LEARNED.md` | envuelve al anterior |
| `indices-sync.js` | Auto-indexer AST con caché incremental por mtime | hook `sync-check` · `npm run indices:sync` · `index-syncer` |
| `check-bento-classes.js` | Freno al sprawl del bento contra un allowlist (cableado como ARCH-21) | `npm run check:bento` |
| `provocar-reglas.mjs` | **Pregunta si cada regla PUEDE fallar**: arma un sandbox que la viola y exige que el linter la nombre. Una regla que no dispara ante su propia violación es decoración | al cerrar sesión |
| `smoke-scripts.mjs` | Lo mismo para los scripts de `package.json`: mete un defecto a propósito y exige que el script se dé cuenta. Restaura siempre en el `finally` | al cerrar sesión |
| `verificar-specs.mjs` | Integridad de enlaces entre specs (las dos puntas existen) | `npm run lint:specs` |
| `zonas-repetidas.mjs` | Qué zonas del código juntan tres fixes o hotfixes cerrados, o más. Informa, no falla | `npm run specs:zonas` · `/fix-close` · `/hotfix-close` |
| `set-env.js` | Inyecta la URL y la clave pública en `environment.prod.ts` desde el entorno; falla si faltan o si le pasan la clave del servidor | CI/CD |
| `contracts-doc.js` | Genera `docs/CONTRATOS.md` desde `hooks/lib/contracts.js`. Con `--check` falla si quedó viejo | `npm run contracts:doc` |

> **El namespace de códigos está repartido en dos superficies.** Medido: el linter emite
> **56** códigos sobre el AST (`ARCH-01…11`, `15…19`, `21…26`, `32`…`55`, más `A11Y-03`, `ICON-01`,
> `NAV-01` y `SEC-RLS-01…07`); `pre-write-guard.js` emite **23** por regex en cada
> escritura (`ARCH-12`, `ARCH-13`, `ARCH-27`, `ARCH-28`, `A11Y-01/02`, `LLM-01/02`,
> `SEC-ENV-01`, `SQL-01`, y los que comparte con el linter). `lib/guard-rules.js` es el
> registro del guard, y `doc-links.test.js` cruza los códigos emitidos contra los
> documentados **en las dos direcciones** — la inversa es la que faltaba y por eso vivió
> `ARCH-14`, documentado y emitido por nadie. Hoy no queda ninguno: al agregar la segunda
> dirección apareció además `A11Y-04`, un fantasma que la auditoría no tenía
> (`INC-001`, `HUE-026`).

> `provocar-reglas.mjs` y `smoke-scripts.mjs` son la respuesta a
> `docs/CHEQUEOS-QUE-NO-CHEQUEAN.md`: el problema de los chequeos verdes que nunca
> podrían haber salido rojos. `ARCH-24` y `ARCH-26` estuvieron muertas hasta que esto existió.
> Hoy la provocación cubre **56 de 56** reglas y el baseline quedó vacío.

### Las cuatro suites, y por qué son cuatro

Correr sólo las dos primeras es cómo el trinquete de presupuesto de reglas estuvo en rojo
tres tandas sin que nadie lo viera (`HUE-033`). Las dos últimas necesitan resolver
`typescript`, así que corren en el layout de un proyecto generado, no desde este repo:

```
cd templates/.claude/tests && node --test *.test.js   # contrato de los hooks
npm test                                              # el generador
node --test scripts/lib/*.test.mjs                    # guardrails del linter
node scripts/provocar-reglas.mjs                      # provocación de reglas
```

### Lo que se verifica del harness sobre sí mismo

Tres mecanismos que no miran el código del usuario sino al propio harness:

| Mecanismo | Qué sostiene |
|---|---|
| `hooks/lib/contracts.js` → `docs/CONTRATOS.md` | Los **22 artefactos compartidos**: qué pieza escribe cada uno, quién lo lee, cuándo se borra. Agregar un consumidor sin declararlo rompe el test. La copia viaja al proyecto generado, que antes no tenía cómo enterarse de que `sync-check` borra el archivo del que depende `spec-diff-check` (`ACO-013`) |
| `hook-wiring.test.js` | Que el sistema **ejecute** lo que la suite prueba: hook de Koa en disco sin cablear, entrada muerta en `settings.json`, validador referenciado desde un frontmatter que no existe. Es `ARCH-26` aplicado a los hooks en vez de al linter (`HUE-025`) |
| `agent-contracts.test.js` | Lo verificable de un subagente: el formato que promete, sus permisos, y que la prosa del harness no afirme garantías que el frontmatter no da (`HUE-023`, `INC-026`) |

**Y hay una frontera declarada**: la calidad del resumen de un subagente no la verifica
nada, ni la va a verificar. Lo que sí se sostiene es todo lo demás que se afirma de él.

## 2.6 Capa 6 — Runtime del proyecto generado

### La arquitectura de datos (la ley que todo el harness protege)

```
Smart Component (features/)          ← inyecta SOLO Facades. OnPush obligatorio.
       │                               Llama facade.initialize() en ngOnInit y nada más.
       ▼
   Facade (core/facades/)            ← extiende BaseFacade<T>: patrón SWR completo
       │                               · 1ª carga → skeleton
       ▼                               · re-visita → cache inmediato + refresco silencioso
  Repository (core/repositories/)    ← ÚNICO lugar que llama .from('tabla')
       │
       ▼
  SupabaseService (core/services/)   ← ÚNICO lugar que conoce @supabase/supabase-js

Dumb Component (shared/components/)  ← signal inputs/outputs, cero inyección de datos
```

Cada eslabón de esa cadena tiene un guardrail que lo defiende: ARCH-01 (UI sin Supabase),
ARCH-02 (componentes sin Services), ARCH-03 (spec compañero), ARCH-04 (OnPush).

### Boilerplate incluido

- **Layout**: `app-shell`, `topbar`, `sidebar`, `layout-drawer`
- **Shared**: `kpi-card`, `alert-card`, `empty-state`, `error-state`, `skeleton-block`, `badge`, `tabs`, `drawer`, `icon`, `section-hero`
- **Directivas**: `animate-in`, `card-hover`, `press-feedback`, `bento-grid-layout`, `bento-reveal`, `scroll-reveal`, `modal-overlay`, `click-outside`, `has-role`, `search-shortcut`, `stable-width`, `scroll-container`
- **Core services**: auth facade, theme, layout, breadcrumb, notifications, toast, confirm-modal, modal-overlay, search-panel, gsap-animations, error-sanitizer
- **Seguridad**: guards (`auth`, `guest`, `role`), interceptor de auth, `global-error-handler`, migraciones de `profiles` + RLS de protección de roles, y `historial`: quién creó, cambió o borró cada fila
- **Estilos**: tokens, bento-grid, page-shell, view-transitions, overrides de PrimeNG

### `.mcp.json` — cuatro servidores MCP

| Servidor | Para qué | Nota de seguridad |
|---|---|---|
| `typescript` (`ts-lsp-mcp`) | Navegación de tipos real | — |
| `angular` (`@angular/cli mcp`) | Conocimiento del framework | — |
| `playwright` (`@playwright/mcp`) | El navegador de `/verify`. Es el único que se suma a un `.mcp.json` que ya existía (`HUE-077`) | Versión fija y `--isolated`: un perfil vacío, sin las cuentas de la persona. `browser_run_code_unsafe` viene apagada, y `bash-guard` mira dónde guarda archivos |
| `supabase` | Inspección del esquema | **`--read-only` + `--project-ref`** — mínimo privilegio. El token va por env var, nunca inline. Las escrituras van por migraciones versionadas que **corre un humano** |

---

# PARTE 3 — Cómo interactúa todo: el flujo de 5 pasos

```
1 · DESCUBRIR   SessionStart ya inyectó los índices core y el objetivo.
                ¿Necesitás descubrimiento dirigido? → discovery-scout (veredicto, no volcado).
                ⛔ El Discovery Gate te bloquea si escribís sin índices en contexto.

2 · PLANIFICAR  /plan → task-spec.
                ⛔ Su formato lo valida un hook del propio frontmatter de la skill:
                   si falta "## Criterio de done", la sesión no termina.
                Marcá las casillas [x] al avanzar: 3 hooks dependen de ellas.

3 · EJECUTAR    Un slice a la vez: test en rojo commiteado solo → verde → usarlo → commit.
                → las reglas path-scoped se inyectan solas según el archivo
                → spec-gate / pre-write-guard / harness-gate / plan-injector corren en cadena
                → write-tracker anota, post-edit formatea
                ⛔ 3 bloqueos idénticos = circuit breaker: parás y escalás al humano.
                ⛔ commit-guard: el test no se toca junto con el código, y un commit entra en un /review.

4 · VALIDAR     arch-auditor → lint:arch + tsc comprimidos.
                /review → code-judge juzga el DISEÑO contra la rúbrica.
                /verify → Playwright MCP confirma que renderiza de verdad, no que compila.

5 · SINCRONIZAR sync-check corre el auto-indexer al cerrar; index-syncer escribe lo que
                el AST no deduce (LAYOUTS, ANTI-PATTERNS).
                ⛔ spec-diff-check bloquea el `git commit` si hay componentes o facades
                   nuevos sin registrar en su índice.
                Stop hooks: pendientes del spec · lo escrito sin declarar · "¿aprendiste algo?"
```

## El bucle de mejora del propio harness

Lo que distingue a este blueprint de un scaffold normal: **el harness se audita a sí mismo**.

```
failure-tracker  ──▶ LESSONS_LEARNED.md ──┐
lint-arch-wrapper ──▶ (lecciones de lint) ─┤
harness-feedback ──▶ fricción reportada ───┼──▶ context/learnings.md
context-guardian ──▶ "¿aprendiste algo?" ──┘         │
                                                     ▼
                                            harness-gate.js
                                    (¿es un principio reutilizable
                                     o una receta para un track?)
                                                     │
                                                     ▼
                                     .claude/rules/ · indices/ANTI-PATTERNS.md
```

Y en paralelo, la pregunta que ningún CI hace: `provocar-reglas.mjs` y `smoke-scripts.mjs`
verifican que los chequeos **puedan fallar**, no que pasen.

---

## Referencias

| Quiero entender… | Leer |
|---|---|
| Los módulos del generador uno por uno | `indices/CLI-MODULES.md` |
| Qué hay en `templates/` y a dónde va | `indices/TEMPLATES-REGISTRY.md` |
| El sistema de hooks en detalle | `templates/docs/HOOKS-SYSTEM.md` |
| Por qué existen `provocar` y `smoke` | `templates/docs/CHEQUEOS-QUE-NO-CHEQUEAN.md` |
| Las fronteras entre módulos del CLI | `.claude/rules/cli-architecture.md` |
| El contrato de `templates/` | `.claude/rules/templates-contract.md` |
| El ciclo SDD completo | `templates/.claude/skills/sdd/SKILL.md` |
