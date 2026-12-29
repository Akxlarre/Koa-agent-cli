# Auditoría de prompts — diciembre de 2026

Qué revisé: los textos que Koa le entrega al modelo en un proyecto generado. Qué hay acá: el informe y cuatro parches. **El 01 y el 02 ya están aplicados**; el 03 y el 04 esperan en `docs/auditoria/parches/`. El texto describe lo que había antes de aplicarlos.

## Lo más importante

**`/review` deja pasar archivos nuevos sin mostrárselos a los jueces.** Usa `git diff HEAD`, que ignora lo que todavía no se agregó a git. En la prueba, una migración nueva abierta a cualquiera no apareció ni en el diff ni en la lista con la que se decide si llamar al juez de seguridad. Lo arregló el parche 01.

**Las reglas de datos enseñan código que no compila y que otra regla bloquea.** Los ejemplos de `facades.md`, `swr-pattern.md` y `models.md` usan `supabase.client`, que no existe, y consultan la base desde el Facade, que es lo que `ARCH-12` prohíbe. El patrón de rollback, además, lanza un error propio en el `catch`.

**Hay 16 puntos donde dos textos ordenan cosas opuestas.** El modelo obedece a uno u otro según cuál tenga cargado. El ejemplo más claro es el skeleton: una regla exige crear un archivo que otra prohíbe.

## Cómo aplicar los parches

En orden y desde la raíz del repo; el 04 necesita el 03:

```bash
git apply docs/auditoria/parches/03-contradicciones.patch
git apply docs/auditoria/parches/04-texto-fechado.patch
```

| Parche | Qué cambia | Tamaño | Estado |
|---|---|---|---|
| `01-guards-y-review` | Tres guards, y `/review` arma el diff con un script. 16 pruebas nuevas | 14 archivos | aplicado |
| `02-ejemplos-que-no-funcionan` | Ejemplos, rutas y nombres que el repo contradice | 33 archivos | aplicado |
| `03-contradicciones` | Una sola versión donde había dos | 35 archivos | sin aplicar |
| `04-texto-fechado` | Mayúsculas, solemnidad e historia de incidentes | 36 archivos | sin aplicar |

El 03 y el 04 se rehicieron el 26 de diciembre, porque el repo cambió mucho debajo. Salió del 03 lo que otros cambios ya habían resuelto: el generador, Realtime en `database.md` y cuándo rige app-like. Entró el ejemplo de Facade de `AGENTS.md`, que enseñaba `toSignal()` y `catchError` en lugar de `BaseFacade`.

Las cuatro suites pasan después de cada parche: CLI 216, hooks 1275, guardrails 362 y las 56 reglas provocadas. Con los dos aplicados, los 83 ejemplos de la documentación compilan.

Esta auditoría no corrió tus prompts, así que no midió qué efecto tiene ningún cambio en tu proyecto. Prueba cada cambio antes de confiar en él. Lo que sí hice fue compilar los ejemplos corregidos con `ngc` y ejecutar los guards.

Si después de aplicar el 04 el agente razona menos de lo que quieres, sube `effort` en lugar de volver a las mayúsculas.

## Supuestos

- **Alcance:** `templates/.claude/` y lo que esos textos cargan o citan: `templates/indices/`, `docs/BRAND_GUIDELINES.md`, `docs/TECH-STACK-RULES.md` y el comentario de `base.facade.ts`. Para dos contradicciones miré también `AGENTS.md`, los adaptadores de Cursor y Windsurf, y el generador.
- **Modelo:** el Opus vigente para lo general, el Haiku vigente para los agentes que fijan `haiku` y Opus para los jueces.
- **Dirección de las contradicciones:** la elegí yo. Gana el texto más nuevo si el historial lo dice; si no, el que coincide con el código. El historial disponible empieza el 30 de agosto de 2026, así que la mayoría se decidió por el código.
- **Líneas:** son las del commit `62f3cef`.
- **Sin revisar:** los archivos `.env`, las credenciales, las claves privadas y los ajustes y archivos MCP del agente quedan fuera, así que un prompt o un modelo guardado ahí puede no estar revisado.

## Cuenta

48 hallazgos: 33 de confianza alta, 5 media y 10 sin edición propuesta.

| Grupo | Hallazgos |
|---|---|
| 1 · Texto escrito para modelos anteriores | 3 |
| 2 · Instrucciones que el repo contradice o que se contradicen | 44 |
| 3 · Descripciones | 1 |
| 4 · Configuración de llamadas a la API | No aplica: Koa no llama a la API |

## Confianza alta

### 1 · `/review` no les muestra a los jueces los archivos nuevos

- `templates/.claude/skills/review/SKILL.md` — línea 48: «git diff HEAD > tmp/review-diff.patch»; línea 58: «git diff --name-only HEAD»

Git deja fuera de `git diff HEAD` lo que nunca se agregó. Lo ejecuté en un proyecto generado con una migración nueva que decía `using (true)`: no salió en el patch **ni en la lista con la que se clasifica el riesgo**, así que nada le indica al agente que haga falta `security-judge`.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 01).

### 2 · `ARCH-12` se esquiva con un salto de línea

- `templates/.claude/hooks/pre-write-guard.js` — línea 265: «/\bclient\.from\s*\(/.test(newContent)»
- `templates/.claude/rules/architecture.md` — línea 48: «usar un Repository (`ARCH-12`)»

La regla dice que lo bloquea el guard, pero la expresión exige `.db.from(` en una sola línea y Prettier la parte. `this.supabase.db⏎.from(…)` en un Facade pasa, y el linter tampoco lo mira.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 01).

### 3 · `A11Y-01` propone dos salidas que no sirven

- `templates/.claude/hooks/pre-write-guard.js` — línea 312: «aniade [attr.aria-label]="Descripcion"»; línea 313: «usa ariaHidden="true"»
- `templates/docs/TECH-STACK-RULES.md` — línea 101: «`ariaHidden="true"`»

La primera, copiada tal cual, no compila (`TS2339`: falta la comilla interna). La segunda tampoco (`TS2322`) y además no desbloquea: el guard solo busca `aria-label`.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 01).

### 4 · El commit no exige registrar las facades de dominio

- `templates/.claude/hooks/spec-diff-check.js` — línea 89: «!norm.includes('core/services/')»
- `templates/.claude/CLAUDE.md` — línea 48: «el commit exige que ya figure»

`CLAUDE.md` lo promete para «un componente o facade nuevo», pero el hook solo mira `core/services/` y `generate feature` las crea en `core/facades/`.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 01).

### 5 · Los ejemplos de acceso a datos no compilan, y muestran lo que la regla prohíbe

- `templates/.claude/rules/facades.md` — líneas 61, 221: «await this.supabase.client»
- `templates/.claude/rules/swr-pattern.md` — líneas 24, 95, 127, 147, 189, 212, 234: «this.supabase.client»
- `templates/.claude/rules/models.md` — línea 61: «await this.supabase.client»
- `templates/.claude/skills/supabase-data-model/SKILL.md` — líneas 64, 76, 86: «this.supabase.client»
- `templates/boilerplate/src/app/core/facades/base.facade.ts` — línea 15: «private repo = inject(SupabaseService)»

`SupabaseService` expone `db`, no `client` (`TS2339`). Y las consultas van dentro del Facade, justo lo que `ARCH-12` bloquea: el agente copia el ejemplo de la regla y la misma regla lo frena.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 6 · El patrón de rollback lanza un error propio

- `templates/.claude/rules/swr-pattern.md` — líneas 197, 219, 240, 252: «inject(ToastService)»

`inject()` dentro del `catch` de un método async corre fuera del contexto de inyección. Lo ejecuté: lanza `NG0203`, así que el toast de error no aparece y el error original se pierde.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 7 · `swr-pattern.md` enseña a escribir a mano lo que prohíbe

- `templates/.claude/rules/swr-pattern.md` — línea 52: «### 2. Initialize con guard SWR»; línea 262: «implementar SWR manualmente»

Sesenta líneas muestran cómo implementar SWR en cada Facade y el mismo archivo dice que nunca se haga: eso ya lo trae `BaseFacade`.

Grupo 2, instrucciones que se contradicen. Confianza alta. `remove` → aplicado (parche 02).

### 8 · Nombres de PrimeNG que ya no existen

- `templates/.claude/rules/component-selection.md` — línea 33: «`p-dropdown`, `p-multiSelect`»; línea 34: «`p-calendar`, `p-datePicker`»; línea 38: «`p-tabView`»
- `templates/.claude/skills/angular-primeng/SKILL.md` — línea 5: «p-dropdown, p-dialog, p-calendar»
- `templates/indices/LAYOUTS.md` — línea 332: «<p-calendar»

El proyecto instala PrimeNG 21, donde son `p-select`, `p-datepicker` y `p-tabs`.

Grupo 2, dato volátil sin verificar. Confianza alta. `rewrite` → aplicado (parche 02).

### 9 · Las skills usan inputs, iconos y signals inexistentes

- `templates/.claude/skills/design-system/SKILL.md` — línea 71: «<app-kpi-card [data]="kpi" />»; línea 163: «facade.loading()»; línea 68: «[appBentoGridLayout] aria-label»
- `templates/.claude/skills/form-ux/SKILL.md` — líneas 59, 240, 462: «name="circle-alert"»; líneas 278, 329, 358: «name="loader-2"»
- `templates/indices/FACADES.md` — línea 12: «`isAuthenticated`, `isLoading`»

Comparado con los componentes reales: `app-kpi-card` pide `label` y `value`, `BaseFacade` expone `isLoading`, y esos dos iconos no están registrados en `app.config.ts`.

Grupo 2, dato volátil sin verificar. Confianza alta. `rewrite` → aplicado (parche 02).

### 10 · Cambiar la marca según la receta deja los botones celestes

- `templates/.claude/rules/visual-tokens.md` — línea 132: «Sobreescribir **solo Layer 3 (Brand)**»

Apliqué la receta con verde: el fondo del botón, su hover y `--brand-strong` siguen en el celeste de fábrica, y el linter no avisa.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 11 · Todas las specs nuevas reciben el ID `0001`

- `templates/.claude/commands/spec-new.md` — línea 54: «Lista las carpetas existentes en `specs/`»

Busca el último ID en `specs/`, pero crea las specs en `specs/specs/`, así que nunca encuentra ninguna.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 12 · Cuatro comandos SDD apuntan a una ruta que no existe

- `templates/.claude/commands/spec-activate.md` — línea 49: «`specs/<id>/spec.md`»
- `templates/.claude/commands/spec-plan.md` — líneas 125, 131: «specs/<active>/plan.md»
- `templates/.claude/commands/spec-tasks.md` — línea 112: «specs/<active>/tasks.md»

La ruta real es `specs/specs/<id>/`. También en `spec-verify.md`.

Grupo 2, dato volátil sin verificar. Confianza alta. `rewrite` → aplicado (parche 02).

### 13 · El aviso de choque entre asignaciones no puede saltar

- `templates/.claude/commands/assign-claim.md` — línea 99: «grep -l "status: reclamada"»

La plantilla escribe `**status:** reclamada`. Probé las dos búsquedas sobre el mismo archivo: la actual no encuentra nada.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 14 · `/verify` afirma cosas falsas de su entorno

- `templates/.claude/skills/verify/SKILL.md` — línea 28: «bloquea `curl`/`wget`»; línea 36: «RESUELTO en `.mcp.json`»

Ningún hook menciona `curl` ni `wget`, y Koa no configura ningún servidor de Playwright (de `.mcp.json` miré solo la lista de nombres). El agente cree tener una herramienta que no está.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 15 · `arch-auditor` no ve los errores de tipos de los tests

- `templates/.claude/agents/arch-auditor.md` — línea 17: «npx tsc --noEmit -p tsconfig.app.json»

Ese `tsconfig` excluye los `.spec.ts`. El proyecto ya trae `npm run typecheck`, que revisa los dos.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 16 · `CLAUDE.md` importa un archivo que no encuentra

- `templates/.claude/CLAUDE.md` — línea 32: «@docs/HOOKS-SYSTEM.md»

Los `@` se resuelven desde la carpeta del archivo, o sea `.claude/docs/…`. Lo dejé como referencia y no como import corregido: cargarlo sumaría el documento entero a cada sesión.

Grupo 2, dato volátil sin verificar. Confianza alta. `rewrite` → aplicado (parche 02).

### 17 · `CLAUDE.md` describe mal qué reglas y comandos hay

- `templates/.claude/CLAUDE.md` — línea 150: «| Archivos editados | Reglas activas |»; línea 56: «| `/angular-component` |»; línea 57: «| `/angular-signals` |»
- `templates/.claude/skills/plan/SKILL.md` — línea 54: «VISUAL-03»
- `templates/.claude/rules/visual-tokens.md` — línea 116: «Las diez —y ARCH-23»

La tabla de reglas por ruta no coincide con los `paths:` reales; esas dos skills tienen `user-invocable: false`, así que no son comandos; `VISUAL-03` no existe.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 18 · Instrucción de GSAP que falla al copiarla

- `templates/.claude/hooks/pre-write-guard.js` — línea 497: «inject(GsapAnimationsService) en ngAfterViewInit»
- `templates/.claude/skills/design-system/BRAND_GUIDELINES.md` — línea 131: «Inyectar `GsapAnimationsService` en `ngAfterViewInit`»

Mismo `NG0203`: se inyecta como campo y se llama desde `ngAfterViewInit`.

Grupo 2, hecho que el repositorio contradice. Confianza alta. `rewrite` → aplicado (parche 02).

### 19 · Texto de otro proyecto dentro de la plantilla

- `templates/.claude/rules/screen-contract.md` — línea 16: «`/app/_ds`»; línea 35: «revisión de una boleta»; línea 40: «En la bandeja»
- `templates/.claude/skills/sdd/templates/plan.md` — línea 84: «branchId()»
- `templates/.claude/skills/form-ux/SKILL.md` — línea 360: «Crear Vehículo»

Un proyecto nuevo no tiene boletas, bandeja, sucursales ni esa ruta de referencia.

Grupo 2, dato volátil sin verificar. Confianza alta. `rewrite` → parche 02 y 04.

### 20 · Skeleton aparte o interno

- `templates/.claude/rules/architecture.md` — línea 101: «**Skeleton colocated**»
- `templates/.claude/hooks/pre-write-guard.js` — línea 509: «skeleton.component.ts colocated»
- `templates/AGENTS.md` — línea 151: «skeleton.component.ts»
- `templates/.claude/rules/visual-patterns.md` — línea 139: «crear componentes separados tipo `*-skeleton.component.ts`»

Una regla exige crear el archivo que otra prohíbe. Gana la prohibición: es la más nueva y es lo que hace `app-kpi-card`. `generate feature`, que creaba el archivo prohibido, ya se reescribió aparte.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 21 · Qué mirar primero: PrimeNG o `shared/`

- `templates/.claude/rules/component-selection.md` — línea 14: «1. ¿PrimeNG tiene este componente?»
- `templates/.claude/rules/visual-system.md` — línea 20: «¿Existe algo reutilizable del Design System local?»

`visual-system.md`, `AGENTS.md` y `TECH-STACK-RULES.md` dicen «primero lo que ya existe en `shared/`»; este dice lo contrario. Asumo que manda la mayoría.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 22 · App-like: obligatorio o según el preset

- `templates/.claude/rules/visual-patterns.md` — línea 117: «App-like es el default de toda página»
- `templates/.claude/rules/screen-contract.md` — línea 58: «## El contrato App-like»

El README y el linter (`ARCH-47`) lo exigen solo con el preset `b2b-app`; la regla, siempre.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → resuelto fuera de los parches: es el default de toda página, y con el preset además lo exige el linter.

### 23 · Cuándo extraer una función repetida

- `templates/.claude/rules/facades.md` — línea 111: «se repite en 3+ páginas»
- `templates/.claude/rules/architecture.md` — línea 65: «que se repite en **2+ Smart Components**»

Dos o tres páginas, según el archivo. Asumo dos.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 24 · Componentes Dumb que inyectan

- `templates/.claude/rules/state-management.md` — línea 83: «nunca inyectan»
- `templates/.claude/rules/architecture.md` — línea 99: «LayoutDrawerFa»

Una regla no menciona la excepción del drawer que la otra y `ARCH-44` permiten.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 25 · Async y Realtime: dos patrones

- `templates/.claude/rules/database.md` — línea 85: «usar RxJS `Observable`»
- `templates/.claude/rules/architecture.md` — línea 89: «`RxJS` → flujos asíncronos en Servicios»
- `templates/docs/TECH-STACK-RULES.md` — línea 150: «utiliza `catchError`»
- `templates/AGENTS.md` — línea 105: «expose data to templates with `toSignal()`»

Piden Observable + `toSignal()`; el código real usa promesas en el Repository y signals en `BaseFacade`. Decide el código. Lo de `database.md` ya se corrigió aparte.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 26 · Crear `specs/` enciende un bloqueo sin avisar

- `templates/.claude/commands/spec-new.md` — línea 50: «Si `specs/` no existe, créalo»
- `templates/.claude/commands/backlog.md` — línea 43: «spec-gate»

`/backlog` avisa antes de crearla porque desde ahí el `spec-gate` bloquea código. `/spec-new` la crea sin decir nada.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 27 · La capa de Asignaciones: opcional, o siempre activa

- `templates/.claude/skills/sdd/templates/AUTHORS.md` — línea 5: «siguen funcionando sin filtrar por autor»
- `templates/.claude/commands/assign-new.md` — línea 30: «bootstrap silencioso»
- `templates/.claude/commands/assign-list.md` — línea 22: «sigue igual mostrando todo»
- `templates/.claude/skills/sdd/templates/ASSIGNMENTS.md` — línea 54: «es **manual**»

`sdd/SKILL.md` dice que se enciende con `AUTHORS.md`; los comandos la activan igual. Y «Completada es manual» contradice a `assignments-sync.js`, que la deriva sola.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 28 · Plantillas de fix y hotfix duplicadas y distintas

- `templates/.claude/commands/fix-new.md` — línea 79: «## Template de fix.md»
- `templates/.claude/commands/hotfix.md` — línea 65: «## Template de hotfix.md»

La versión del comando y la de `sdd/templates/` ya no dicen lo mismo. Queda la segunda.

Grupo 2, información duplicada que divergió. Confianza alta. `move` → parche 03.

### 29 · Quién escribe `ANTI-PATTERNS.md`

- `templates/.claude/skills/review/SKILL.md` — línea 97: «agregalo a»
- `templates/.claude/agents/index-syncer.md` — línea 8: «unico que escribe `indices/` a mano»

`/review` se lo pide al agente principal; `CLAUDE.md` dice que solo lo hace `index-syncer`.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 30 · «El juez usa un modelo más capaz que el que genera»

- `templates/.claude/CLAUDE.md` — línea 84: «un modelo más capaz que el que genera el código»
- `templates/.claude/skills/review/SKILL.md` — línea 64: «modelo mas capaz que el generador»

Los jueces fijan `opus`; si la sesión ya corre en ese modelo o en uno superior, la frase es falsa. Lo que sí se cumple siempre es que arrancan sin el razonamiento del generador.

Grupo 2, modelo fijado en prosa. Confianza alta. `rewrite` → parche 03.

### 31 · Delegar siempre, o cuando hace falta

- `templates/.claude/agents/discovery-scout.md` — línea 3: «Usar SIEMPRE al inicio del paso DESCUBRIR»
- `templates/.claude/skills/plan/SKILL.md` — línea 30: «Delega el descubrimiento en el subagente»
- `templates/.claude/CLAUDE.md` — línea 98: «### Cuándo NO delegar»

Los modelos actuales delegan con facilidad: el «SIEMPRE» paga una llamada completa aunque Session Start ya haya cargado los índices.

Grupo 1, mandato permanente de delegación. Confianza alta. `rewrite` → parche 03.

### 32 · Skills que enseñan lo que otra regla prohíbe

- `templates/.claude/skills/angular-signals/SKILL.md` — línea 86: «/api/login»
- `templates/.claude/skills/form-ux/SKILL.md` — línea 406: «### Error global»
- `templates/.claude/skills/design-system/SKILL.md` — línea 297: «KPIs con `.kpi-value` + `.micro-label`»

Datos por `HttpClient` en vez de Repository; alertas y KPIs armados a mano donde `design-system` obliga a usar `app-alert-card` y `app-kpi-card`.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

### 33 · Atajos y cierres de spec

- `templates/.claude/commands/spec-activate.md` — línea 36: «Pensado para hotfixes»
- `templates/.claude/commands/spec-verify.md` — línea 109: «NO modifiques `spec.md`»

El bypass se ofrece para lo que ya cubre `/hotfix`, y el cierre pide cambiar el `status` del archivo que la regla prohíbe tocar.

Grupo 2, instrucciones que se contradicen. Confianza alta. `rewrite` → parche 03.

## Confianza media

### 34 · Énfasis en mayúsculas en 30 archivos

- `templates/.claude/rules/visual-patterns.md` — línea 139: «**PROHIBIDO** crear componentes»
- `templates/.claude/rules/facades.md` — línea 39: «**NUNCA** inyectes»
- `templates/.claude/rules/testing-tdd.md` — línea 17: «**OBLIGATORIO** | Estado reactivo»
- `templates/.claude/hooks/pre-write-guard.js` — línea 513: «SIEMPRE. PROHIBIDO emojis»

Con 139 marcadores (`NUNCA`, `SIEMPRE`, `PROHIBIDO`…), ninguno destaca. Los modelos actuales siguen la regla escrita en volumen normal, y el exceso los vuelve rígidos. El parche saca 105. Cada regla queda, con su razón; no toqué las de RLS, SQL ni credenciales.

Grupo 1, lenguaje de presión. Confianza media. `rewrite` → parche 04.

### 35 · Solemnidad en vez de razones

- `templates/.claude/rules/testing-tdd.md` — línea 11: «estás obligado a operar»
- `templates/.claude/rules/facades.md` — línea 11: «la ley arquitectónica»
- `templates/.claude/rules/ai-readability.md` — línea 101: «0% de alucinación visual»

No dicen qué hacer ni por qué; una de ellas promete algo que nadie midió.

Grupo 1, lenguaje de presión. Confianza media. `rewrite` → parche 04.

### 36 · Historia de incidentes que el proyecto generado no vivió

- `templates/.claude/skills/sync-indices/SKILL.md` — línea 27: «La versión anterior de esta skill»
- `templates/.claude/commands/fix-new.md` — línea 115: «(INC-025)»
- `templates/.claude/commands/hotfix.md` — línea 92: «(INC-007)»
- `templates/.claude/commands/hotfix-close.md` — línea 14: «Antes corría en `Stop`»
- `templates/.claude/commands/assign-claim.md` — línea 158: «fix-065-b-»
- `templates/.claude/skills/verify/SKILL.md` — línea 213: «fix-030»
- `templates/.claude/rules/visual-tokens.md` — línea 40: «221 micro-labels»
- `templates/.claude/skills/writing-great-skills/GLOSSARY.md` — línea 4: «restored on 2026-07-05»

La autoridad de una regla es lo que pide, no el tropiezo que la originó. Conservé la regla y su motivo; `DUP-003` e `INC-026` se quedan donde un test los exige.

Grupo 2, relato histórico. Confianza media. `rewrite` → parche 04.

### 37 · Reglas de comportamiento en la descripción de dos skills

- `templates/.claude/skills/design-system/SKILL.md` — línea 7: «NUNCA usar text-pink-500»
- `templates/.claude/skills/supabase-data-model/SKILL.md` — línea 8: «Respetar RLS en TODAS»

La descripción viaja en cada sesión y sirve para decidir cuándo cargar la skill. Las reglas ya están en el cuerpo.

Grupo 3, comportamiento dentro de la descripción. Confianza media. `remove` → parche 04.

### 38 · Nombre viejo de una herramienta

- `templates/.claude/skills/eval-jueces/SKILL.md` — línea 74: «`Task` tool»

En Claude Code hoy se llama `Agent`.

Grupo 2, dato volátil sin verificar. Confianza media. `rewrite` → parche 04.

## Sin edición propuesta

### 39 · ¿Dónde vive un formulario?

- `templates/.claude/rules/screen-contract.md` — línea 32: «Los formularios viven en drawers, no en páginas»
- `templates/.claude/rules/layout-blueprints.md` — línea 41: «| `form` |»
- `templates/.claude/skills/form-ux/SKILL.md` — línea 26: «**Página completa**»

Una regla los prohíbe en páginas; otra define el arquetipo, y `generate feature --type form` crea una. Es una decisión de producto.

Grupo 2, instrucciones que se contradicen. Confianza baja o sin dirección clara. `flag` → resuelto hacia `screen-contract.md`: el formulario va en el panel lateral (`INC-030`).

### 40 · Modelos en la raíz de `core/models/`

- `templates/.claude/rules/models.md` — línea 14: «modelos sueltos en la raíz»

El boilerplate trae cuatro ahí (`layout`, `notification`, `section-hero`, `user`). O se mueven, o la regla los exceptúa.

Grupo 2, hecho que el repositorio contradice. Confianza baja o sin dirección clara. `flag`: lo decide la persona.

### 41 · ¿Un componente puede leer un DTO?

- `templates/.claude/rules/models.md` — línea 49: «`*.component.ts` (Smart) | **Nunca**»; línea 84: «el Facade puede exponerlo tal cual»
- `templates/.claude/rules/facades.md` — línea 162: «**Expone el DTO directamente cuando:**»

Si el Facade expone el DTO, el componente tiene que importar su tipo.

Grupo 2, instrucciones que se contradicen. Confianza baja o sin dirección clara. `flag`: lo decide la persona.

### 42 · `/assign-claim` commitea y sube sin preguntar

- `templates/.claude/commands/assign-claim.md` — línea 174: «el usuario ya autorizó este flujo»

En un proyecto nuevo nadie autorizó nada: esa frase viene de otro equipo. Mi sugerencia es preguntar la primera vez y guardar la respuesta.

Grupo 2, regla de aprobación. Confianza baja o sin dirección clara. `flag`: lo decide la persona.

### 43 · `supabase-schema` tiene Bash y solo lee

- `templates/.claude/agents/supabase-schema.md` — línea 4: «tools: Read, Grep, Glob, Bash»

Los jueces no lo tienen justamente para que «no arregla nada» sea un hecho.

Grupo 2, permisos. Confianza baja o sin dirección clara. `flag`: lo decide la persona.

### 44 · La regla de base de datos no carga al editar un Facade de dominio

- `templates/.claude/rules/database.md` — línea 6: «src/app/core/services/*facade*»

Los Facades de dominio viven en `core/facades/`. Agregarla suma texto a cada edición: conviene medirlo.

Grupo 2, hecho que el repositorio contradice. Confianza baja o sin dirección clara. `flag`: lo decide la persona.

### 45 · `A11Y-01` frena el patrón correcto

- `templates/.claude/hooks/pre-write-guard.js` — línea 308: «const iconTagRe»

El icono es decorativo por defecto, así que `<button aria-label="…"><app-icon … /></button>` ya es accesible, y aun así se bloquea. El parche 01 arregla las salidas; aflojar el guard lo decide la persona.

Grupo 2, hecho que el repositorio contradice. Confianza baja o sin dirección clara. `flag`: lo decide la persona.

### 46 · Tailwind: ¿solo layout o el 90% del estilo?

- `templates/.claude/skills/design-system/SKILL.md` — línea 29: «solo para spacing/layout base»
- `templates/docs/TECH-STACK-RULES.md` — línea 174: «para el 90% del styling»

El código del boilerplate está más cerca de lo segundo.

Grupo 2, instrucciones que se contradicen. Confianza baja o sin dirección clara. `flag`: lo decide la persona.

### 47 · Datos que envejecen solos

- `templates/.claude/skills/verify/SKILL.md` — línea 61: «firmas REALES»
- `templates/.claude/skills/sync-indices/SKILL.md` — línea 9: «allowed-tools: Read, Glob, Grep, Task»

Las firmas del MCP de Playwright dependen de su versión y no las comprobé. `Task` es una clave de permisos: esa la cambia una persona.

Grupo 2, dato volátil sin verificar. Confianza baja o sin dirección clara. `flag`: lo decide la persona.

### 48 · ¿Cómo es una página de lista?

- `templates/.claude/rules/screen-contract.md` — línea 30: «Una pantalla = un hero + un panel»; línea 60: «la pantalla llena el viewport»
- `templates/.claude/rules/layout-blueprints.md` — línea 39: «| `list` |»
- `templates/indices/LAYOUTS.md` — línea 12: «| `list` |»

La primera regla pide hero y panel a pantalla completa en toda sección. La segunda, y el índice, piden para una lista título plano, columna simple y nada de `bento-grid`. Apareció en la [medición de capas](MEDICION-CAPAS-2026-12.md): el mismo pedido dio una página o la otra según cuál de las dos reglas estaba.

Grupo 2, instrucciones que se contradicen. Confianza baja o sin dirección clara. `flag` → resuelto hacia `screen-contract.md`: cabecera y un panel que llena la ventana (`INC-030`).
