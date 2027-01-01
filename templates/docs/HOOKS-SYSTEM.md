# Sistema de Hooks — Guardrails Automáticos (Koa Blueprint v6.9)

> Este documento explica cómo el sistema de hooks convierte las reglas arquitectónicas
> en **constraints** reales que Claude no puede ignorar.

## El Problema que Resuelve

Sin hooks, las reglas del proyecto son un **contrato social**: Claude las lee en CLAUDE.md
pero puede ignorarlas. El humano tiene que recordarle en cada prompt que siga las reglas.

Con hooks, las reglas son **constraints del sistema**: Claude es bloqueado automáticamente
si intenta violar una regla, sin intervención humana.

## Abre Claude Code en la raíz del proyecto

Claude Code lee `.claude/settings.json` solo de la carpeta donde está abierto. Desde `src/`, o desde una
carpeta que contiene al proyecto, no corre ningún hook ni valen los permisos. Y desde una subcarpeta los
servidores de `.mcp.json` sí se cargan, sin esos controles.

- **Cómo te enteras**: a esas carpetas sí llega `.claude/CLAUDE.md`, que le pide al agente avisarte antes
  de cambiar nada. Además, la primera vez que lo abres en una subcarpeta, la terminal te pregunta si permites
  «external CLAUDE.md file imports».
- **Cómo se arregla**: ábrelo en la raíz, o escribe `/cd` y esa ruta. Al revés también pasa: un `/cd src`
  a mitad de la sesión los apaga.

## Arquitectura del Sistema

```
Claude recibe un prompt del humano
    │
    ├─ Intenta Read("indices/COMPONENTS.md")
    │   └─ PostToolUse → discovery-tracker.js → crea flag de sesión ✓
    │
    ├─ Intenta Edit("src/app/features/dashboard.component.ts")
    │   └─ PreToolUse → pre-write-guard.js
    │       ├─ ¿Flag de discovery existe? → NO → BLOQUEADO "Lee los índices primero"
    │       ├─ ¿Flag existe? → SÍ → continúa
    │       ├─ ¿Tiene *ngIf? → SÍ → BLOQUEADO "Usa @if"
    │       ├─ ¿Tiene OnPush? → NO → BLOQUEADO "Agrega OnPush"
    │       └─ Todo OK → PERMITIDO + inyecta reglas relevantes como contexto
    │                    (architecture.md, visual-system.md, database.md, skills)
    │
    ├─ PostToolUse → post-edit.js → Prettier formatea automáticamente
    │
    ├─ Intenta Bash("echo > src/app/nuevo.ts")
    │   └─ PreToolUse → bash-guard.js → BLOQUEADO "Usa Edit/Write"
    │
    ├─ Intenta Bash("git commit -m ...")
    │   └─ PreToolUse → spec-diff-check.js + commit-guard.js
    │       ├─ ¿Componente nuevo sin registrar en indices/? → BLOQUEADO
    │       ├─ ¿Cambia aserciones de un test existente junto con código? → BLOQUEADO [COMMIT-01]
    │       ├─ ¿Más de 400 líneas de código de producto? → BLOQUEADO [COMMIT-02]
    │       ├─ ¿Deja pasar algo que el anterior no dejaba? → TE PREGUNTA, con la lista [COMMIT-03]
    │       └─ ¿Una nota de context/ trae una clave? → BLOQUEADO. ¿Un correo, un teléfono, un RUT? → TE PREGUNTA [COMMIT-04]
    │
    ├─ Intenta Edit(".claude/hooks/bash-guard.js") o Edit(".claude/settings.json")
    │   └─ `permissions.ask` de settings.json → TE PREGUNTA
    │
    ├─ Intenta Edit(".claude/rules/visual-system.md")
    │   └─ PreToolUse → harness-gate.js
    │       ├─ ¿Cita un fix-NNN sin criterio de aplicabilidad? → BLOQUEADO "Reescribe como regla"
    │       └─ Todo OK → PERMITIDO (esto es guía, no código de la app: pre-write-guard.js no aplica)
    │
    ├─ Claude termina de responder
    │   └─ Stop → spec-reflection.js → ¿criterio de done abierto? ¿escribió algo no declarado?
    │   └─ Stop → sync-check.js → ¿escribió código desde la última sincronización? → corre indices:sync
    │   └─ Stop → aviso-controles.js → ¿un chequeo deja pasar algo nuevo? → TE AVISA
    │
    ├─ Un tool falla
    │   └─ PostToolUseFailure → failure-tracker.js → registra en LESSONS_LEARNED.md
    │
    └─ Contexto se compacta
        └─ PostCompact → compact-recovery.js → re-inyecta índices
```

## Orden que importa

El orden de los hooks dentro de un evento **no es cosmético en todos los casos**, y
reordenar `settings.json` no rompe ningún build: rompe el harness en silencio. Estas
son las dependencias reales, y `settings.test.js` las verifica.

| Dependencia | Qué se rompe al invertirla |
|---|---|
| `sdd/spec-gate.js` **antes** que `sdd/plan-injector.js` (PreToolUse) | El injector inyectaría el contrato SDD sobre una escritura que el gate iba a bloquear: contexto pagado por un `Edit` que no va a ocurrir |
| `write-tracker.js` **antes** que `post-edit.js` (PostToolUse) | `post-edit` corre prettier y puede tardar; el tracker registra la escritura primero |

Y una dependencia **entre** eventos, que `settings.json` no puede expresar:

| Dependencia | Por qué |
|---|---|
| `discovery-tracker.js` (PostToolUse `Read`) antes de cualquier `Edit` | El Discovery Gate lee el flag que ese hook escribe. Si el `Read` del índice y el `Edit` ocurren en el mismo turno, el orden lo decide el runtime, no el harness — por eso `session-start` siembra el flag al arrancar en vez de confiar en que el agente lea primero |

Una dependencia que la auditoría encontró y que **ya no existe**: `sync-check` iba después
de `spec-reflection` porque borraba `session-writes.json`. Desde que dejó de borrarlo
(`ACO-001`) el orden entre esos dos da igual. Un contrato que deja de ser necesario se
saca, no se hereda.

## Hooks Activos

### 0. Session Start (`session-start.js`) y Prompt Context (`prompt-context.js`)

Los dos primeros hooks del ciclo. Existen para volver **proactivo** lo que antes
era reactivo.

Antes: el agente arrancaba a ciegas, intentaba escribir, el Discovery Gate lo
bloqueaba y recién ahí leía los índices. El bloqueo funcionaba, pero costaba una
ronda entera y llegaba después de que el agente ya había decidido qué hacer.

| Hook | Evento | Qué inyecta |
|---|---|---|
| `session-start.js` | SessionStart | Índices core (Quick Reference; de lo que no entra, el nombre), objetivo de `context/brief.md`, pendientes del último task-spec |
| `prompt-context.js` | UserPromptSubmit | El "Out of scope" del brief y las casillas abiertas del spec |

**Session Start levanta el Discovery Gate.** Escribe el mismo flag que
`discovery-tracker.js`, marcado como `SESSION-START`. Es deliberado: si el agente
ya tiene los índices en contexto, bloquearlo por "no haberlos leído" sería falso —
la condición que el Gate protege está satisfecha. Si no hay índices que inyectar,
el flag no se escribe y el Gate sigue activo como red de seguridad.

**Prompt Context no repite lo de Session Start.** Corre en *cada* prompt, así que
reinyectar 2 KB de índices por turno sería la forma más cara posible de no aportar
nada. Solo lleva lo que se degrada dentro de una misma sesión: la restricción de
alcance (lo primero que el agente olvida, porque nada en la conversación se la
repite) y dónde iba el trabajo.

Con dedup: un bloque se reinyecta solo si su contenido cambió, o cada 8 prompts.
Un recordatorio que aparece en todos los turnos deja de leerse.

**Frescura del brief:** se audita en Session Start, no en el Stop hook. Avisar al
cerrar que el brief estaba viejo llega después de que el agente ya codeó contra el
objetivo equivocado.

### 1. Pre-Write Guard (`pre-write-guard.js`)
- **Evento**: PreToolUse
- **Matcher**: `Edit|Write|MultiEdit`
- **Función**: Triple capa antes de cada escritura

| Capa | Qué hace | Resultado si falla |
|------|----------|--------------------|
| Discovery Gate | Verifica que se leyeron los índices | BLOQUEADO: lee indices/ primero |
| Architect Guard | Valida reglas en el contenido nuevo | BLOQUEADO: violación específica |
| Context Injection | Inyecta rules y skills relevantes según tipo de archivo | Contexto adicional para Claude |

**Reglas validadas por el Architect Guard:**

| Regla | Archivos | Qué detecta |
|-------|----------|-------------|
| No `*ngIf` / `*ngFor` | .ts, .html | Directivas deprecadas de Angular |
| No `[ngClass]` / `[ngStyle]` | .ts, .html | Bindings deprecados |
| No `@Input()` / `@Output()` | .ts | Decoradores legacy (usar signal API) |
| No `@supabase/supabase-js` | .ts (UI) | Import directo en capa de presentación |
| No `@angular/animations` | .ts | Usar `animate.enter` o `MotionService` |
| OnPush obligatorio | .component.ts | Solo en Write (archivo completo) |
| No colores de la paleta | .ts, .html, .scss | `text-gray-500`, `bg-blue-200`, etc.: no siguen al tema (`ARCH-08`) |
| No `@keyframes` en componentes | .scss, .css de `src/app/` | Van en `src/styles/` |
| No Facade en Dumb comp. | shared/.component.ts | Dumb components no inyectan Facades |
| Naming de migraciones | supabase/migrations/ | Formato: YYYYMMDDHHMMSS_dominio_tipo_desc.sql |
| RLS obligatorio | .sql con CREATE TABLE | Toda tabla nueva debe tener RLS activado |
| `SEC-RLS-01` | .sql con CREATE TABLE | RLS activado sin ninguna `CREATE POLICY` — la tabla queda inaccesible |
| `SEC-RLS-02` | .sql con CREATE POLICY | `USING (true)` / `WITH CHECK (true)` en ALL/INSERT/UPDATE/DELETE. Permitido en FOR SELECT |
| `SEC-RLS-04` | .sql con CREATE TABLE | Tabla sin `GRANT` ni `REVOKE`: queda inaccesible o abierta según el proyecto de Supabase |
| `SEC-RLS-05` | .sql con CREATE FUNCTION | `SECURITY DEFINER` sin `SET search_path` |
| `SEC-RLS-07` | .sql con CREATE VIEW | Vista sin `security_invoker = true`: se salta la RLS de sus tablas |

### Hooks del harness y del SDD

| Hook | Evento | Función |
|------|--------|---------|
| `sdd/spec-gate.js` | PreToolUse (Edit/Write) | Bloquea escribir código de producto sin una spec activa, aprobada (`approved` o `in_progress`) y con su plan (el placeholder que deja `/spec-new` no cuenta como plan). También si la spec activa no tiene la forma del SDD (`lib/sdd-forma.js`): más de una historia, o un `tasks.md` cortado por capas o con un slice que no termina usado (`verify`) y revisado (`/review`). **Fail-open**: sin carpeta `specs/` no bloquea nada. |
| `sdd/plan-injector.js` | PreToolUse (Edit/Write) | Inyecta spec, plan y tareas activos una vez, y de nuevo si cambian. Comparten 9.500 caracteres: Claude Code corta un hook en 10.000. Lo recortado dice qué archivo leer. |
| `lib/guard-rules.js` | — | No es un hook: es el registro de las reglas que emite `pre-write-guard`. Cada una con su ID, su doc y el fixture que la provoca. |
| `subagent-cleanup.js` | SubagentStop | Borra el estado de hilo del subagente que termina (dedup, anti-bucle, breaker). El estado de sesión —discovery flag, `session-writes.json`— sobrevive. |
| `sdd/hotfix-autoclose.js` | SessionEnd | Red de seguridad: cierra el track `hotfix-*` que quedó abierto. El cierre normal es `/hotfix-close`. |
| `context-enrichment-guard.js` | — (**OPT-IN**) | Day 0 Context Guard: impide escribir código mientras `context/domain.md` e `indices/DATABASE.md` sigan vacíos. **No viene cableado**: un proyecto recién generado los trae como plantilla, así que activarlo por defecto bloquearía todo desde el minuto cero. |

**Contexto inyectado por tipo de archivo (Context Injection):**

Cuando una escritura pasa todas las validaciones, el hook inyecta reglas relevantes
directamente en el contexto de Claude vía `additionalContext`. Esto hace que Claude
tenga las rules y skills presentes **sin tener que leerlas manualmente**.

| Archivo editado | Rules inyectadas | Skills referenciadas |
|----------------|-----------------|---------------------|
| `features/*.component.ts` | architecture.md (Smart), visual-tokens.md, visual-patterns.md (bento, animaciones) | angular-component, design-system, angular-signals |
| `shared/*.component.ts` | architecture.md (Dumb: solo input/output), visual-tokens.md | angular-component, design-system |
| `layout/*.component.ts` | architecture.md (Layout), visual-tokens.md (dark mode), visual-patterns.md | — |
| `core/services/*.facade.ts` | architecture.md (Facade pattern, toSignal) | angular-signals |
| `core/services/*.service.ts` | architecture.md (Core service, no UI injection) | angular-signals |
| `core/directives/*.ts` | architecture.md (directivas) | angular-component |
| `supabase/migrations/*.sql` | database.md (naming, RLS, idempotencia) | supabase-data-model |
| `*.html` (templates) | architecture.md (@if/@for), visual-tokens.md, ai-readability.md (data-llm-*) | design-system |
| `*.scss` / `*.css` | visual-tokens.md (tokens, temas) | design-system |

### 2. Discovery Tracker (`discovery-tracker.js`)
- **Evento**: PostToolUse
- **Matcher**: `Read`
- **Función**: Cuando Claude lee un archivo de `indices/`, crea un flag temporal
  que desbloquea el Discovery Gate para el resto de la sesión.

### 3. Bash Guard (`bash-guard.js`)
- **Evento**: PreToolUse
- **Matcher**: `Bash`, `mcp__.*[Ss]upabase.*` para el Approval Gate y `mcp__.*__browser_.*` para el navegador
- **Función**: Tres capas:
  - **Creación de archivos fuente** — `.ts/.html/.scss/.sql` via Bash queda bloqueado
    (debe usar Edit/Write). Cubre redirecciones (`>`, `cat`, `tee`), creación directa
    (`touch`, `cp`, `mv`) y generadores (`ng generate`). Todos esos caminos escriben
    código a disco **sin que el Architect Guard llegue a ver el contenido**.
  - **Operaciones destructivas** — `rm -rf` sobre directorios críticos.
  - **Approval Gate de base de datos** — ver abajo.
- **Decide sobre la ruta completa**: las dos primeras capas resuelven cada archivo contra la carpeta
  donde corre su comando (`lib/shell.js` sigue los `cd`). `cd src/app && cat > core/x.ts` se bloquea y
  `cd e2e && cat > x.spec.ts` no. Lo que no sabe leer, como `bash -c "…"`, lo busca en el texto: ahí
  solo ve la ruta si está escrita entera.

- **El navegador también escribe**: con `filename`, sus herramientas guardan el resultado en cualquier archivo
  del proyecto. Crear código o cambiar `settings.json` y los hooks por ahí se bloquea; una captura en `tmp/` pasa.

`browser_run_code_unsafe`, que corre comandos en la máquina, está apagada en `permissions.deny`.

#### Approval Gate (dentro de bash-guard)

Las capas anteriores protegen el filesystem, que es recuperable con git.
Una migración aplicada contra una base remota no lo es. Lo que toca la base remota o el proyecto alojado
se bloquea. Lo que borra datos en la base **local** (`db reset`, `migration down`, SQL destructivo) se te
pregunta: es tu copia, y resetearla es parte de probar una migración.

Se juzga lo que se ejecuta, no lo que se nombra: `--help`, un `grep` o un mensaje de commit que hablan de
`db reset` pasan. Y se abre lo que el comando corre: `psql -f limpiar.sql` y `bash subir.sh` valen lo que
diga el archivo.

| Comando | Por qué necesita un humano |
|---|---|
| `supabase db push` | Ejecuta DDL sin rollback automático. Hasta la CLI 2 iba a la base remota; desde la 3 va a la local salvo `--remote`, y el hook no sabe cuál tiene el proyecto: se bloquea siempre |
| `supabase db reset`, `migration down` | Borran todos los datos. En la base local se te pregunta |
| `supabase migration repair` | Reescribe el historial de migraciones |
| `supabase migration up`/`squash` con `--remote`, `--linked` o `--db-url` | Lo mismo que `db push`, contra la base remota |
| `supabase link` | Define contra qué base apuntan los comandos siguientes |
| `psql` o `supabase db query` con DROP/TRUNCATE/DELETE/ALTER, escrito o en un archivo | Cambios de esquema fuera de migraciones versionadas |
| `dropdb`, `pg_restore -d` | Borran una base o escriben encima. En la local, `dropdb` y `--clean` se te preguntan |
| `supabase db query` contra la base remota sin `--read-only` | Puede escribir en datos reales |
| `supabase config push`, `secrets set`/`unset`, `backups restore`, `projects`/`branches`/`functions delete`, `storage rm`/`mv` sin `--local`, y un `curl` a `api.supabase.com` que no sea para leer | Cambian el proyecto alojado, no tu copia |
| Las herramientas MCP de Supabase que cambian algo: `apply_migration`, borrar o unir ramas, `execute_sql` si no es solo leer, y `run_notebook` | Lo mismo por otra vía. El servidor de `.mcp.json` corre con `--read-only` y no puede escribir. Sin eso, o con el conector de Claude, aprobar `execute_sql` una vez para leer la deja aprobada para borrar. De `run_notebook` el hook no ve el SQL: para leer está `execute_sql` |

Un script de npm se juzga por lo que corre: por `npm run supabase:reset` se te pregunta porque
`package.json` dice que es `supabase db reset`, y la pregunta muestra ese comando.

El agente **sí** escribe la migración en `supabase/migrations/` y **sí** la prueba en la
base local: `npx supabase migration up` aplica las pendientes sin borrar datos y
`npm run supabase:test` corre los tests SQL. Lo que no hace es aplicarla al proyecto
alojado: informa el comando exacto y espera. `supabase start`, `migration new`, `db diff` y
`gen types` tampoco se ven afectados. Las reglas están en `hooks/lib/approval-gate.js`.

**No es un muro.** Siempre hay otra forma de escribir un comando, y esto cubre las de todos los días. Lo que
protege la base remota es que la terminal del agente no tenga su contraseña ni un token que pueda escribir.

### 4. Compact Recovery (`compact-recovery.js`)
- **Evento**: PostCompact
- **Matcher**: ninguno (se ejecuta en cada compactación)
- **Función**: Cuando Claude Code compacta la conversación, re-inyecta el contexto
  que el agente estaba usando. Tres decisiones de diseño:
  - **Selectiva** — solo los índices que el agente había leído (más los 3 core),
    según el flag de discovery. No los 15.
  - **Sin lista propia** — los índices candidatos salen de `indices/` en el disco.
    Antes eran un mapa a mano de diez entradas contra los quince del template, y
    `GUARDS`, `LAYOUTS`, `ROUTES`, `USAGE-MAP` y `UTILS` no volvían nunca aunque el
    agente los hubiera leído (`HUE-003`). Si agregas `indices/NUEVO.md`, se re-inyecta
    solo: no hay nada que actualizar acá.
  - **Parcial** — corta cada índice en `<!-- DETAIL:BEGIN -->`: vuelve la Quick
    Reference, no los ejemplos de código.
  - **Solo lo pendiente** — del task-spec activo re-inyecta únicamente las casillas
    `- [ ]`. Lo ya completado se descarta a propósito (Context Offloading): el agente
    necesita saber qué le falta, no qué ya hizo.

### 5. Failure Tracker (`failure-tracker.js`)
- **Evento**: PostToolUseFailure
- **Matcher**: ninguno (captura todos los fallos de tools)
- **Función**: Registra errores de ejecución de tools en `.claude/temp/LESSONS_LEARNED.md`
  con guardrails automáticos:
  - **Max 20 entradas** — sale la que hace más que no aparece
  - **Deduplicación** — errores repetidos incrementan un contador en vez de duplicarse
  - **Contexto** — registra el tool, error y archivo/comando involucrado
  - **Aviso** — al tercer fallo igual, y después cada diez, se lo dice a Claude: que busque
    la causa y, si es del harness, que proponga `/harness-feedback`. Los demás no los
    comenta (`HUE-090`)

### 6. Sync Check (`sync-check.js`)
- **Evento**: Stop
- **Matcher**: ninguno (se ejecuta en cada respuesta)
- **Tipo**: `command`. Todos los hooks del harness lo son; ninguno lo evalúa un modelo
  (`settings.test.js` lo verifica). Este chequeo fue antes un hook `prompt` evaluado por
  Haiku; `sync-check.js` lo reemplazó y este documento siguió describiendo el viejo.
- **Función**: si la sesión escribió (o borró) algo de `session-writes.json` después de la
  última sincronización, corre `scripts/indices-sync.js` y deja cerrar. Si algún índice
  cambió, se lo dice al humano. La referencia es la fecha de `indices-cache.json`, que el
  script guarda en cada corrida, y no la de los índices: un índice que no cambió no se
  reescribe, y comparar contra él dejaba el aviso encendido para siempre (`HUE-035`).
- **Si el script no puede correr** (falta TypeScript, no está `scripts/`): se lo dice al
  agente una vez por causa, y nunca encadena continuaciones (`stop_hook_active`).
- **Qué no cubre**: `LAYOUTS.md` y `ANTI-PATTERNS.md`, que no salen del código. Esos los
  escribe `index-syncer`.

### 7. Circuit Breaker (dentro de `pre-write-guard.js`)
- **Evento**: PreToolUse (Edit|Write|MultiEdit)
- **Función**: Un `exit 2` es un "no" sin memoria — el agente puede reintentar la
  misma escritura indefinidamente. El breaker cuenta bloqueos por `{archivo, violación}`
  en un estado de sesión (`$TMPDIR/koa-breaker-{sessionId}.json`):

  | Intento | Qué recibe el agente |
  |---|---|
  | 1º | Violación + cómo corregirla |
  | 2º | Lo mismo + aviso de que va 2/3 |
  | 3º | **STOP**: deja de explicar el arreglo y le ordena escalar al humano |

  El mensaje del 3º intento cierra explícitamente las vías de escape (Bash, renombrar
  el archivo, trocear el cambio) porque son los rodeos que un agente bloqueado intenta.

  Cuenta por la **primera** violación, no por la lista completa: el agente suele
  arreglar una y dejar otra, con lo que el conjunto cambia en cada intento aunque el
  problema de fondo sea el mismo.

### 8. Spec Reflection (`spec-reflection.js`)
- **Evento**: Stop
- **Función**: `/plan` genera un task-spec con un "Criterio de done" en casillas
  markdown. Hasta v6.4 nadie las verificaba nunca — el spec era write-only. Este hook
  lee el spec activo al terminar la respuesta y devuelve los puntos sin cerrar.

  **No re-evalúa el código** — eso es `/review` + `code-judge`. Solo comprueba que lo
  que el agente declaró que iba a hacer, lo hizo.

  **Anti-bucle**: el mismo estado del spec no se reporta dos veces. Sin eso el agente
  responde, el hook lo frena, vuelve a responder y el hook lo frena otra vez con lo
  mismo. Si el spec avanza (o retrocede), el aviso vuelve a salir.

  **Ninguna casilla marcada son dos situaciones** (`HUE-004`): un spec recién generado
  por `/plan` —ahí calla— y archivos escritos con el criterio de done intacto —ahí avisa,
  porque es donde más falta—. Lo que las separa son las escrituras de la sesión.

  **Deriva de alcance.** El task-spec declara en `## Artefactos afectados` qué va a
  tocar, y `session-writes.json` dice qué tocó. Lo escrito y no declarado vuelve al
  agente: o es trabajo que nadie pidió, y se revierte, o era parte de la tarea, y se
  declara y se le avisa al humano. Es la alarma de «agregó cosas que no le pedí»,
  convertida en un chequeo. Una carpeta declarada (`src/app/features/x/`) cubre lo que
  tiene adentro, un glob lo que matchea, y un componente declarado cubre su `.html` y
  su `.scss`.

  La comparación es contra lo escrito **desde que el spec existe**: la primera vez que
  el hook ve un spec guarda una foto de `session-writes.json` en `spec-scope-base.json`.
  Una sesión puede tener varios task-specs, y lo de la tarea anterior no es deriva de
  esta. No se usa el timestamp del nombre: el agente puede escribirlo en UTC o en hora
  local, y en una zona detrás de UTC la tarea entera quedaría «antes» del spec y el
  chequeo callaría siempre.

### 9. Prettier (post-edit.js)
- **Evento**: PostToolUse
- **Matcher**: `Edit|Write|MultiEdit`
- **Función**: Formatea automáticamente con Prettier cada archivo editado.

### 10. Harness Gate (`harness-gate.js`)
- **Evento**: PreToolUse
- **Matcher**: `Edit|Write|MultiEdit`
- **Función**: Gobierna las ediciones al harness mismo (no al código de la app). Se activa
  solo sobre dos familias de superficies:

  | Superficie | Archivos | Rol |
  |---|---|---|
  | Guía | `.claude/rules/*.md`, `context/learnings.md`, `indices/ANTI-PATTERNS.md`, `CLAUDE.md` | Memoria/prosa que el agente lee |
  | Capacidad | `scripts/*.js`, `.claude/scripts/*.js` (excepto `scripts/architect.js`, ya protegido) | Código que corre y decide |

  Aplica dos disciplinas, inspiradas en el paper *HarnessCompass* (arXiv:2608.01918)
  sobre evolución automática de harnesses de agentes:

  | Chequeo | Superficie | Qué bloquea |
  |---|---|---|
  | GATE-A1 | Guía | Cita un track (`fix-NNN`/`spec-NNN`/`hotfix-NNN`/`task-NNN`) sin ningún criterio de aplicabilidad **en el mismo párrafo** — receta memorizada en vez de regla reusable |
  | GATE-A2 | Guía | Snippet de despacho por keyword-matching literal (`if ("token" in text)`) — ni siquiera como prosa/pseudo-código |
  | GATE-B1 | Guía | Lógica ejecutable real (`require`/`process.exit`/`fs.*`) colada en un archivo que debería ser solo prosa |
  | GATE-B2 | Capacidad | `console.log`/`console.warn` con tono de consejo y sin ningún `process.exit(2)` que lo respalde — guía disfrazada de script |
  | GATE-C1 | Capacidad declarada | No bloquea, te pregunta: tocar `tools:`, `hooks:`, `model:` o `permission-mode:` en `.claude/agents/`, `.claude/skills/` o `.claude/commands/`. El texto de esos archivos es del agente; esas claves deciden qué puede hacer y las apruebas tú (`HUE-031`). Con `bypassPermissions` Claude Code no pregunta: te lo dice el aviso del final |
  | GATE-E1 | `specs/` | No bloquea, te pregunta: aprobar una spec o escribir `--bypass` en `specs/.active`. Con `bypassPermissions` frena, y lo escribes tú (`HUE-098`) |
  | GATE-D1 | Cualquier archivo con marcadores | Escribir DENTRO de una región `AUTO-GENERATED`. No falla ahora: desaparece en la próxima corrida del generador, sin rastro (`HUE-007`) |

  `GATE-A1` es un chequeo **léxico**, y su alcance es el párrafo a propósito: antes
  miraba el archivo entero, y como «cuando» y «nunca» son de las palabras más comunes
  de la prosa técnica en español, una sola lección bien escrita arriba de
  `learnings.md` absolvía a todas las recetas agregadas después (`DEC-002`). El
  guardrail se apagaba solo, y el disparador era usarlo bien una vez. No pretende
  distinguir un principio de una receta —un regex no puede—: pretende que el criterio
  esté escrito **donde está el track**.

  La intuición: una lección que sobrevive a una sesión debe quedar escrita como un
  **principio + criterio de cuándo aplica**, nunca como la respuesta memorizada a un
  track puntual; y la separación capacidad/guía evita que el harness acumule "consejo"
  en lugares donde nadie lo hace cumplir, o código real donde nadie lo lee como tal.
  Ver también el skill `/harness-feedback`, que alimenta estas superficies de guía con
  fricción real reportada por el propio agente al cerrar sesión.

<a id="commit-guard"></a>

### 11. Commit Guard (`commit-guard.js`)
- **Evento**: PreToolUse
- **Matcher**: `Bash` — solo actúa sobre `git commit`
- **Función**: decide lo que un commit del agente puede llevar. Sale de las dos formas
  más baratas de perder el control cuando una IA programa en pasos grandes.

  | Regla | Qué bloquea | Por qué |
  |---|---|---|
  | `COMMIT-01` | Un commit que cambia código de producto **y además** quita o cambia aserciones de un test que ya estaba en HEAD (`expect`, `assert`, `.toBe…`, `it(`), le agrega `.skip`/`.only`/`.ignore`, o lo borra | Es la trampa para llegar a verde: tocar el test en el mismo commit que el código, donde el diff no lo deja ver |
  | `COMMIT-02` | Un commit con más de 400 líneas de código de producto | Un diff así no se revisa: se acepta. Se entrega por slices, y un slice entra en un `/review` |
  | `COMMIT-04` | Una credencial en `context/learnings.md`, `context/decisions/` u otra nota de `context/` que se comparta. Por un correo, un teléfono o un RUT no bloquea: te pregunta | Esas notas van a git, y del historial no se sale borrando la línea. Da la línea y el tipo, no el valor. El nombre de una persona o del cliente no lo reconoce: eso lo cuidas tú |

  `COMMIT-03` no bloquea, te pregunta: el commit deja pasar algo que el anterior no dejaba. Corre el
  linter del último commit sobre tu código de ahora y compara, así que da lo mismo con qué se escribió el
  cambio. Ver el punto 12.

  Lo que **no** frena, a propósito: un commit que solo toca tests (cambiar un test a la
  vista es legítimo, y es justo el commit del test en rojo de cada slice); agregar tests
  nuevos o casos nuevos a un spec existente; el primer commit del repo, salvo una clave en `context/`; y los merges,
  rebases y cherry-picks, que traen trabajo ya hecho. Para el tamaño no cuentan tests,
  docs, índices, config ni los tipos que genera `supabase gen types`. Un `generate feature`
  entra entero, salvo el listado (~450 líneas sin sus specs): va en dos commits, los datos y la
  pantalla, y el generador lo dice al terminar.

  Qué entra en el commit se calcula **antes** de que el comando corra: en
  `git add -A && git commit` todavía no hay nada stageado cuando el hook mira. Por eso
  lee los `git add` del mismo comando y el `-a` del commit.

  **La salida para un caso legítimo es el humano.** Un hook intercepta las herramientas
  del agente, no la terminal de la persona. Un renombre mecánico de 600 líneas, o un
  refactor que cambia una API y su test con ella, lo commitea el humano. Es la misma
  salida que el Approval Gate le da a `supabase db push`.

  `claude:tdd` —el script que corre los tests y corrige hasta verde sin supervisión—
  tiene además los permisos cerrados: `--disallowedTools "Edit(**/*.spec.ts)"`, Bash
  limitado a `npm run test:ci` y `--max-turns 25`. Ahí no se puede editar un test, y no
  porque el prompt lo pida.

<a id="aviso-controles"></a>

### 12. Aviso de controles (`aviso-controles.js`)
- **Evento**: Stop
- **Función**: te dice, sin pasar por el agente, si la tarea dejó un chequeo más flojo.

Las excepciones, las líneas base y el linter se cambian con libertad: un proyecto los ajusta de verdad. Lo
que no puede pasar es que un chequeo se ponga verde sin que te enteres. El aviso trae dos listas:

- **Lo que ahora pasa y antes no.** Un hallazgo que el linter ya no marca, `strict` apagado, un test que
  dejó de correr, un tope de tamaño que subió, `npm run lint:arch` que ya no corre el linter.
- **Lo que cambió en lo que vigila al agente**, o en lo que puede hacer: hooks, `settings.json`, los dos
  jueces y los permisos de agentes y skills.

Sale una vez por resultado, y si nada se aflojó no dice nada. La comparación está en
`hooks/lib/controles.js` y puedes correrla a mano: `node .claude/hooks/lib/controles.js`.

## Linter Arquitectónico Completo (`architect.js` v2.0)

El linter AST se ejecuta con `npm run lint:arch` y valida **56 reglas**.

Analiza los `.ts`, los `.scss` y **los templates `template:` inline**, no solo los
`.html`: el boilerplate no tiene un solo archivo `.html`, así que sin eso las reglas
de markup no auditarían nada.

**Arquitectura (AST + regex):**

<a id="arch-52"></a>

| Regla | Qué detecta | Método |
|---|---|---|
| ARCH-01 | `@supabase/supabase-js` en UI | AST (import declaration) |
| ARCH-02 | `inject(*Service)` en componentes de `features/` y `shared/`, salvo `ToastService`, `ConfirmModalService` y `MotionService` | AST (call expression) |
| ARCH-03 | Falta `.spec.ts` para facades/services de `core/` | File existence |
| ARCH-04 | Falta OnPush | AST (decorator) |
| ARCH-05 | `@angular/animations` | AST (import declaration) |
| ARCH-06 | `*ngIf` / `*ngFor` / `[ngClass]` / `[ngStyle]` | Regex en markup |
| ARCH-07 | `@keyframes` en estilos de componente | Regex en .scss/.css |
| ARCH-08 | Color de la paleta de Tailwind, también los grises: `text-gray-500`, `border-t-red-500` | Regex en `.ts`, `.html` y estilos de `src/app` |
| ARCH-09 / ARCH-10 | Complejidad (componentes shared, facades) | AST (line span) |
| ARCH-51 | `effect()` dentro de un Facade: vive toda la sesión y no se apaga nunca | AST (call expression) |
| ARCH-52 | Dos `<ng-content>` iguales en un template, por ejemplo uno en cada rama de un `@if`. Angular manda el contenido al último: la otra rama queda vacía, sin error | Regex en markup |

**Design system:**

| Regla | Qué detecta |
|---|---|
| ARCH-11 | Clases de token muertas: no existen en `@theme`, Tailwind no genera CSS y la clase no hace nada |
| ARCH-18 | Alias prohibidos dentro del propio `@theme` |
| ARCH-21 | Clase `.bento-*` definida sin aprobar en `scripts/lib/bento-classes.allowlist.json`. Freno contra el sprawl del grid — ver el árbol de decisión en `indices/STYLES.md` |
| ARCH-22 | Una clase del DS con el nombre de una utilidad "pelada" de Tailwind. Tailwind genera SU regla homónima en `@layer utilities` y **se suma** a la tuya en vez de reemplazarla |
| ARCH-23 | Celda hija de un grid `.bento-grid--fill-screen*` que ocupa 2 filas (`.bento-hero`/`.bento-feature`/`.bento-tall` o `data-row-span="2"`). Desborda el `grid-template-rows` explícito: las filas implícitas se superponen sin lanzar ningún error — ver el patrón App-like en `.claude/rules/visual-patterns.md` |
| ARCH-25 | Par texto/fondo por debajo de WCAG AA, **en cualquiera de los dos temas**. Compone los fondos semi-transparentes antes de medir. Ratcheado con `scripts/lib/contrast.baseline.json` |
| ARCH-26 | Token del `@theme` con el nombre de un valor de escala nativa. `--color-base` genera `text-base` como utilidad de **color**, que le gana a la de tamaño: es el bug que dejó los inputs del login en 1.15:1, invisibles en producción |

**Disciplina de clases (con ratchet):**

| Regla | Qué detecta |
|---|---|
| ARCH-15 | Pill/badge ad-hoc (`rounded-full` + micro-texto + `px-`) en vez de `.badge-count` |
| ARCH-16 | Utilities de tamaño pisando un `.btn-*` |
| ARCH-17 | Tamaño de fuente arbitrario `text-[NNpx]` fuera de la escala |
| ARCH-19 | Cluster tipográfico ad-hoc en vez de `.micro-label` / `.item-title` / `.section-eyebrow` |
| ARCH-24 | Cluster de input ad-hoc (borde + fondo + padding + radio sobre un campo) en vez de `.field-input` / `.field-label` |
| ARCH-50 | Color fijo: blanco o negro opaco (`bg-white`, `text-white`) o un valor crudo (`bg-[#ff0000]`). En modo oscuro deja texto claro sobre blanco. No cuentan un velo (`bg-black/50`) ni lo que solo se imprime (`print:bg-white`) |
| ARCH-53 | Card armada a mano (`bg-surface` + borde + radio) en vez de `.card`. No cuentan un menú flotante, un campo compuesto, un borde punteado ni el marco de un icono |

Estas siete usan un **ratchet**: `scripts/lib/class-discipline.baseline.json` registra la
deuda tolerada por archivo y solo se reporta una **regresión** (un archivo supera su cuota).
El proyecto solo puede mejorar. Tras limpiar deuda, fijá la mejora con
`npm run lint:arch -- --update-ds-baseline`. Koa arranca **sin baseline**, es decir con
tolerancia cero.

**Accesibilidad e iconos:**

| Regla | Qué detecta |
|---|---|
| A11Y-03 | Botón cuyo único contenido es un icono y no tiene nombre accesible |
| ICON-01 | Icono usado en un template pero **no registrado** en el `LucideAngularModule.pick()` de `app.config.ts`. No rompe el build: lucide lanza en **runtime** |
| NAV-01 | Entrada del menú que no resuelve a ninguna ruta de `app.routes.ts`. El usuario hace clic y cae en el not-found, y nada en el build lo delata. Koa mismo nacía con una: `/app/settings` estaba en el menú sin existir como ruta |

**Adaptadores de otros agentes:**

<a id="arch-35"></a>

| Regla | Qué detecta |
|---|---|
| ARCH-35 | `.agents/rules` o `.agents/skills` (el adaptador de Antigravity) desfasado respecto de `.claude/rules` / `.claude/skills`: falta un archivo, quedó viejo o sobra un huérfano. Antigravity lee **su versión**, así que una regla corregida en `.claude/` y no sincronizada sigue rota para ese agente. `npm run agents:sync` escribe lo que falta y lo viejo; los huérfanos se resuelven a mano. No mira lo que `blueprint.json` marca como tuyo con `!`, ni nada si no está el adaptador. Ver [Antigravity](#antigravity-agents) |

**Fuera de `src/app` y en los catálogos (QA):**

<a id="arch-36"></a><a id="arch-37"></a><a id="arch-38"></a><a id="arch-39"></a><a id="arch-40"></a><a id="arch-41"></a>
<a id="arch-42"></a><a id="arch-43"></a><a id="arch-44"></a><a id="arch-45"></a><a id="arch-46"></a><a id="arch-47"></a>
<a id="arch-48"></a><a id="arch-49"></a><a id="arch-54"></a><a id="arch-55"></a>

| Regla | Qué detecta | Cómo se controla |
|---|---|---|
| ARCH-36 | Una línea que nombra una contraseña y trae un valor con forma de credencial, o que trae una clave de servidor de Supabase (`sb_secret_…`, `service_role`), en cualquier archivo versionado (guías, skills, specs, e2e). El detector de secretos del guard solo ve asignaciones largas en código | Trinquete por archivo. Los `.spec.ts` unitarios y los `*.test.ts` de edge functions quedan fuera: sus cuentas no existen. En las notas de context/ que van a git mira además lo de COMMIT-04, sin trinquete: una credencial es error; un correo, un teléfono o un RUT, aviso |
| ARCH-37 | Tests desactivados (`describe.skip`, `it.skip`, `test.todo`, `xit`), specs excluidos de Vitest, `waitForTimeout` y `test.skip`/`test.fixme` en e2e. Y `.only`/`fit`/`fdescribe`, siempre: apagan el resto del archivo con el runner en verde | Trinquete global; los focalizados no tienen línea base |
| ARCH-38 | Edge function cuyo `index.ts` no comprueba a quien la llama: ni con `withSupabase({ auth: 'user' }, …)` de `npm:@supabase/server` (`'secret'` para un cron o un servidor propio) ni con un guard de `supabase/functions/_shared/` (un módulo `*auth*`, `*authz*` o `*guard*`). `'none'` y `'publishable'` no cuentan: dejan entrar a cualquiera. Con la clave de servicio se salta la RLS | Excepción con motivo en `edgeFunctions.withoutSharedGuard`; una excepción vencida también falla |
| ARCH-39 | Migración nueva con `CREATE/ALTER/DROP POLICY` o `SECURITY DEFINER` y ningún test de `supabase/tests/` que nombre su timestamp | Rige después de `permissionMigrations.after` |
| ARCH-40 | Dos migraciones con la misma versión: la CLI de Supabase aplica una y salta la otra creyéndola aplicada | Siempre |
| ARCH-41 | Migración nueva con `DROP COLUMN`, `DROP TABLE`, `RENAME` o `ALTER COLUMN … TYPE`. Volver atrás un deploy revierte el front, no la base: expand/contract | Rige después de `destructiveMigrations.after`; la fase contract se declara en `exempt` |
| ARCH-42 | Facade que lee una señal de alcance (la organización o el espacio activo) y no declara `queryKey()`: al cambiar, lo del alcance anterior queda en pantalla como si fuera del nuevo | Las señales las declara el proyecto en `facades.scopeSignals`; sin lista, no mira nada |
| ARCH-43 | Facade con `initialize()` propio sin `_initialized` ni `refreshSilently()`: cada re-visita vuelve al skeleton. Los que extienden `BaseFacade` ya los heredan, también si lo amplían con `super.initialize()` | Excepción en `facades.withoutSwr` |
| ARCH-44 | Componente de `shared/` que inyecta un Facade de dominio sin estar declarado como organismo, u organismo que inyecta uno transversal (`AuthFacade`). `LayoutDrawerFacadeService` es plomería de UI y no cuenta | `scripts/lib/shared-organisms.allowlist.json`, que también lee el guard de escritura |
| ARCH-45 | `docs/PATTERNS.md` cita un archivo que no existe | Siempre |
| ARCH-47 | **Solo con el preset `b2b-app`** (`blueprint.json` → `presets`). Página de `features/` con una `.bento-grid` sin `--fill-screen*`: en una app de gestión, app-like es el default de toda pantalla. Sin el preset no mira nada, porque una app editorial o de consumo quiere scroll normal | Excepción con motivo en `appLike.exceptions` (el dashboard vitrina del boilerplate ya viene declarado); una excepción vencida también falla |
| ARCH-48 | Código que se salta el sanitizador de Angular: `bypassSecurityTrust*`, `el.innerHTML = …`, `insertAdjacentHTML`, `document.write`. Lo que guardó una persona correría como código en la sesión de otra. `srcdoc` en un `<iframe sandbox>` sin `allow-scripts` pasa | Excepción con motivo en `sanitizer.exempt` (el pipe `safe` ya viene declarado); una excepción vencida también falla |
| ARCH-49 | Código que escucha cambios de una tabla (`postgres_changes`) que ninguna migración agrega a la publicación `supabase_realtime`. No avisa: el canal queda `SUBSCRIBED` y no llega nada, tampoco de las otras tablas de ese canal | Siempre. Si se publicó a mano en el panel, se escribe igual en una migración que se pueda repetir: sin eso, en una base nueva no funciona |
| ARCH-54 | Código de `supabase/functions/` que lee lo que dice un token (`atob(token.split('.')[1])`, `decodeJwt`) sin verificar su firma. Cualquiera arma uno con `role: 'service_role'`. Que `verify_jwt` ya lo haya mirado no alcanza: Supabase pide apagarlo en una función que se llama con la clave secreta | Excepción con motivo en `edgeFunctions.unverifiedToken`; una excepción vencida también falla |
| ARCH-55 | Edge function que, con la clave de servicio, usa como ruta de Storage un dato del pedido sin validarlo entero (también el nombre de un archivo subido). `mia/../de-otra/foto` pasa un `startsWith('mia/')` y llega como `de-otra/foto`: se firma, o se pisa, el archivo de otra persona. No sigue el dato si pasa a otra función: eso lo mira `security-judge` | Excepción con motivo en `edgeFunctions.requestPaths`; una excepción vencida también falla |
| ARCH-46 | `docs/HARNESS-SCOPE.md` no clasifica una regla, antipatrón o skill, clasifica uno que ya no existe, o usa un alcance inventado | Siempre que el archivo exista |

Las excepciones viven en `scripts/lib/qa-guardrails.allowlist.json`, cada una con su motivo.
Los trinquetes de ARCH-36/37 comparan contra `scripts/lib/qa-guardrails.baseline.json`, que
Koa **no** entrega: tolerancia cero hasta que el proyecto adopte deuda a propósito con
`npm run lint:arch -- --update-qa-baseline`.

Los guardrails viven en `scripts/lib/` con sus propios tests: `npm run lint:arch:test`.

**Seguridad de datos (RLS), sobre el estado acumulado de `supabase/migrations/`:**

| Regla | Qué detecta | Método |
|---|---|---|
| SEC-RLS-01 | Tabla con RLS activado pero **ninguna** `CREATE POLICY` en todas las migraciones juntas | Agregado entre todas las migraciones |
| SEC-RLS-02 | Política permisiva (`USING (true)` / `WITH CHECK (true)`) en `FOR ALL/INSERT/UPDATE/DELETE` (o sin cláusula `FOR`, que Postgres interpreta como `ALL`) | Regex por sentencia `CREATE POLICY` |
| SEC-RLS-03 | Tabla creada sin `ENABLE ROW LEVEL SECURITY` en ninguna migración | Agregado entre todas las migraciones |
| SEC-RLS-04 | Tabla sin permisos escritos para la API (`GRANT` o `REVOKE`) | Esquema acumulado |
| SEC-RLS-05 | Función `SECURITY DEFINER` sin `search_path` fijo | La última definición de cada función |
| SEC-RLS-06 | Función `SECURITY DEFINER` de `public` que se puede llamar sin iniciar sesión | Permisos acumulados: `CREATE OR REPLACE` los conserva |
| SEC-RLS-07 | Vista de `public` sin `security_invoker` | La última definición de cada vista |

De la 04 a la 07 rigen desde la migración que diga `sqlPermissions.after` en
`scripts/lib/qa-guardrails.allowlist.json`: vacío, desde la primera, que es como nace un
proyecto. En uno que ya tiene tablas, la fecha de su última migración: el linter pide lo
nuevo y lo viejo se corrige con calma. Lo que quede así a propósito va en
`sqlPermissions.exempt` con su motivo; una excepción vencida también falla.

### RLS: por qué el hook y el linter no son redundantes

Es el único caso donde los dos miran lo mismo con criterios distintos, y es a propósito:

- **El hook** (`hooks/lib/guard-sql.js`, desde `pre-write-guard.js`) ve un archivo en el momento de escribirlo.
  Exige el par tabla+política **juntos**, que es la convención del blueprint (sus propias
  migraciones lo hacen así).
- **El linter** ve todas las migraciones a la vez. Reconstruye el esquema acumulado y
  detecta el agujero real: una tabla que, sumadas todas las migraciones, sigue sin
  políticas. Una tabla creada en la migración 3 con políticas en la 7 le parece bien al
  hook (cada archivo por separado está OK), pero deja la tabla inaccesible entre medio.

Por eso el linter es más permisivo en un eje y más completo en el otro. Ninguno de los
dos solo alcanza: el hook no puede ver los otros archivos, y el linter corre después de
que el código ya se escribió.

### La invariante: toda regla registrada tiene que poder fallar

`scripts/lib/rule-wiring.js` audita el linter a sí mismo. No busca violaciones en tu código:
busca **reglas desconectadas** en `architect.js`.

Existe porque el mismo fallo ocurrió dos veces con distinto disfraz:

- **ARCH-24** tenía detector, tests y su llamada — y estaba fuera de `DS_RULES`, la lista fija
  que decide qué se compara contra el baseline. Encontraba 3 hits y reportaba 0.
- **ARCH-26** tenía detector y tests, y **no lo llamaba nadie**. Es el detector del token que
  dejó los inputs del login ilegibles en producción.

En los dos casos el linter dio verde, porque **una regla desconectada se ve exactamente igual
que una regla que pasa**: cero hallazgos, build limpio. Esa ambigüedad es el bug.

El test verifica tres cosas contra el `architect.js` real:

| Falla | Qué significa |
|---|---|
| **Huérfana** | Está en `RULES` y no tiene ningún camino a un `reportError`. No puede fallar nunca |
| **Fantasma** | Se reporta un ID que no está en `RULES`. El usuario ve un código sin nombre, sin doc y sin fix |
| **Ratchet incompleto** | La regla asoma en el circuito del ratchet (`add()` → `dsCounts` → `DS_RULES`) con un eslabón roto. Cuenta en silencio |

**Al agregar una regla nueva**, este test se rompe hasta que esté enchufada de punta a punta.
Es intencional: es la única señal que distingue "no hay violaciones" de "la regla no corre".

> Lo que **no** prueba: que el detector detecte bien. De eso se encarga la micro-suite de cada
> módulo. La división es deliberada — el fallo nunca fue "el detector está mal", siempre fue
> "el detector no está enchufado".

## Antigravity (`.agents/`)
<a id="antigravity-agents"></a>

Si el proyecto se generó con la opción Antigravity, `.agents/` trae tres cosas:

- `hooks.json` — enchufa los eventos de Antigravity (`PreToolUse`, `PostToolUse`, `Stop`) a un único puente,
  en el grupo `koa-guardrails`. Los tuyos van en un grupo con otro nombre: al actualizar Koa quedan.
- `scripts/antigravity-bridge.cjs` — traduce el payload de Antigravity (`write_file`,
  `edit_file`, `read_file`, `run_command`) al de Claude Code y corre **los mismos hooks que
  declara `.claude/settings.json`**, los de Koa y los tuyos. No tiene una lista propia: agregar un
  hook en `settings.json` lo activa también para Antigravity, y no hay segunda fuente que se desfase.
  Lee cada uno como Claude Code (`matcher`, `if`, `args`, `timeout`, `async`, `onFailure`). Donde un
  hook pregunta, Antigravity te pregunta. El que no se entiende no corre, y los demás sí.
- `rules/` y `skills/` — se generan desde `.claude/`, y ARCH-35 vigila que sigan al día. Las
  skills se copian tal cual. Las reglas llevan otro frontmatter, porque Antigravity descarta sin
  avisar la que no trae `trigger:` y no entiende `paths:`:

  | En `.claude/rules/` | En `.agents/rules/` | Cómo llega al agente |
  |---|---|---|
  | `architecture`, `ai-readability`, `dates` | `trigger: always_on` | Entera, en cada conversación |
  | Las demás, con `paths:` | `trigger: model_decision` + `description` | La descripción siempre; la regla, cuando el agente la abre |
  | Una tuya sin `paths:` | `trigger: always_on` | Entera |
  | Una tuya con su propio `trigger:` | Igual | Como diga su `trigger:` |

  Las `always_on` comparten unos 20.000 tokens con `AGENTS.md`, `GEMINI.md` y tus reglas
  globales. Cuando no entran, Antigravity saca las más grandes sin avisar: por eso son tres
  (`ALWAYS_ON` en `scripts/lib/agents-mirror.js`). A una regla nueva y larga, ponle `paths:`.

Edita siempre en `.claude/` y corre `npm run agents:sync`. Al actualizar Koa, el puente y las copias se
ponen al día solos: no hace falta repetir `--with-antigravity`.

**Antigravity no corre los hooks de un proyecto hasta que confías en su carpeta**
([cómo funciona](https://antigravity.google/docs/workspace-trust/)). Mientras tanto, ninguno de estos
controles frena nada.

**Una regla o skill solo para Antigravity** va en `.agents/`, y se declara en `managedPaths` de
`blueprint.json`: `"!.agents/rules/mia.md"`, o `"!.agents/skills/mia/**"` para una skill. Ni ARCH-35, ni
`agents:sync`, ni una actualización de Koa la tocan. Sin esa línea, ARCH-35 la marca y te dice cuál agregar.

Las que ya tenías al instalar el adaptador quedaron así, con la línea puesta. Si alguna se llama como una de Koa,
el agente de Antigravity lee la tuya, aunque los hooks exijan lo de Koa. La de Koa quedó en
`tmp/koa-<versión>/.agents/`. Para unirlas, pasa lo tuyo a la de `.claude/`, quita la línea y corre
`npm run agents:sync`.

No enlaces `.agents/rules` a `.claude/rules`: Antigravity descarta las reglas sin traducir.

Lo que **no** pasa por el puente:

- **Las herramientas MCP.** En Antigravity no corre el control que frena al MCP de Supabase cuando va a
  cambiar la base. Si lo conectas ahí, ponle `--read-only`, como en `.mcp.json`. Tampoco corren los del
  navegador: el de Playwright puede ejecutar comandos y escribir en cualquier archivo del proyecto.
- **Lo que un hook dice sin bloquear ni preguntar.** El `additionalContext` (los recordatorios del plan)
  se descarta, y los avisos de Stop van a stderr en vez de volver al agente.
- **Lo que un hook cambia o aprueba.** Con `updatedInput` o `permissionDecision: "allow"` corre lo que
  pidió el agente, con los permisos de Antigravity.
- **Los demás eventos**, como `SessionStart` y `UserPromptSubmit`. El Discovery Gate sigue funcionando: lo
  levanta la lectura de un índice, que sí pasa por el puente.
- **Los hooks que no son de tipo `command`**, y los que no están en `.claude/settings.json`: los de
  `settings.local.json` y los de tu usuario.

## Diferencia entre Hooks y Linter

| | Pre-Write Guard (Hook) | architect.js (Linter) |
|---|---|---|
| **Cuándo corre** | En cada Edit/Write individual | Bajo demanda (`npm run lint:arch`) |
| **Qué analiza** | Solo el contenido nuevo (diff) | Todo el proyecto completo |
| **Profundidad** | Regex rápido | AST completo de TypeScript |
| **Puede bloquear** | Sí (exit 2) | Sí (exit 1), pero post-hoc |
| **Detecta OnPush faltante** | Solo en Write (archivo nuevo) | Siempre (recorre todos los .component.ts) |

Juntos forman un sistema de **defensa en profundidad**: el hook atrapa violaciones
en tiempo real, el linter las atrapa en auditoría completa.

## Personalización

### Desactivar un hook específico

Edita `.claude/settings.json` y elimina el bloque del hook que quieres desactivar. Commitea el cambio: al
actualizar Koa, el hook sigue desactivado porque tu git dice que lo sacaste.

### Desactivar todos los hooks temporalmente

`claude --settings '{"disableAllHooks": true}'` abre una sesión sin hooks. El menú `/hooks` solo los muestra.

### Agregar un hook propio

Cada hook corre en la carpeta donde está parado el agente, y un `cd src/app` la cambia para el resto
de la sesión. Con una ruta relativa, desde ahí el hook no encuentra su archivo y sale en 1, que no
bloquea: queda apagado sin avisar. Escribe la ruta desde `${CLAUDE_PROJECT_DIR}`:

```json
{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/mi-hook.js\"" }
```

Y si es de Node y abre archivos del proyecto, que empiece por entrar a la raíz:

```js
require('./lib/raiz.js').entrar(); // primera línea: desde acá las rutas son las del proyecto
```

El payload de `lib/payload.js` ya trae las dos carpetas: `cwd` es la raíz del proyecto y `carpeta`,
donde está el agente.

`npm run claude:test-hooks` revisa que el archivo de tu hook exista, que se encuentre desde cualquier
carpeta y, si es de Node, que se pueda leer. No lo corre, porque podría mandar un mensaje o borrar
algo: lo que hace, pruébalo tú.

### Agregar reglas nuevas al Architect Guard

Edita `.claude/hooks/pre-write-guard.js` y agrega checks en la sección 3 (Architect Guard).
Para reglas que requieren AST, agrégalas en `scripts/architect.js`.

### Pedir tu permiso para otros archivos

Agrégalos en `permissions.ask` de `.claude/settings.json`: `"Edit(/ruta/**)"` pregunta por
Edit y Write, también con `bypassPermissions`.

## Qué frenó cada hook

`npm run frenos` cuenta, por regla, cuántas veces un hook frenó, te preguntó o le devolvió un aviso al agente. «Insistió»
es que volvió a frenar por lo mismo en el mismo archivo: ahí el mensaje no explica cómo corregirlo. Con eso se decide qué
regla sobra, en vez de hacerlo de memoria.

Sale de `.claude/logs/frenos.jsonl`, que es de tu máquina y no va a git. Lo escribe todo hook que empiece con
`raiz.entrar()`, también los tuyos. No guarda el código ni el comando. Tampoco qué respondiste a una pregunta: eso no le
llega al hook.

## Troubleshooting

### "Discovery Gate me bloquea pero ya leí los índices"
El flag es por sesión. Si reiniciaste Claude Code, debes leer un archivo
de `indices/` de nuevo. Cualquier archivo de esa carpeta sirve.

### "El hook falla con error de JSON parsing"
Verifica que tu `~/.zshrc` o `~/.bashrc` no imprima texto en shells no-interactivas.
Envuelve los `echo` en `if [[ $- == *i* ]]; then ... fi`.

### "Quiero cambiar un hook"
Pídeselo a Claude y aprueba la pregunta, o edítalo tú. En los modos `auto` y `bypassPermissions` lo hace con
Edit o Write: por la terminal no siempre se te preguntaría, así que se frena. Después corre
`npm run claude:test-hooks`. Tu cambio sigue ahí cuando actualices Koa.

### "Ningún comando de terminal pasa: `failed; blocking because onFailure is "block"`"
Un hook de la terminal está roto, y ahí se cuida la base remota: nada corre hasta arreglarlo. Las ediciones
siguen, así que Claude puede repararlo. El error dice qué archivo es.

---

## Subagentes (`.claude/agents/`)

Los hooks restringen al agente. Los subagentes le dan **presupuesto de contexto**:
corren en su propia ventana y devuelven un resumen en vez de volcar archivos.

| Subagente | Devuelve | Modelo | Puede escribir |
|---|---|---|---|
| `discovery-scout` | Qué reutilizar / qué crear / qué evitar | rápido | no |
| `arch-auditor` | Violaciones de `lint:arch` + `tsc`, comprimidas | rápido | no |
| `index-syncer` | Qué escribió en `LAYOUTS.md` / `ANTI-PATTERNS.md` | rápido | solo `indices/` |
| `supabase-schema` | Tablas, FKs y políticas RLS reales | rápido | no |
| `code-judge` | Veredicto por criterio contra la rúbrica | razonador | no |

### Por qué el juez usa un modelo más caro

`code-judge` corre con un modelo de razonamiento mientras el resto usa uno rápido.
Un evaluador que razona igual que el generador no detecta los errores del generador —
comparte sus puntos ciegos. El resto de subagentes hacen tareas mecánicas (correr un
comando, comparar dos listas) donde un modelo rápido rinde igual y cuesta menos.

### Qué cubre el juez que los hooks no

Los guardrails detectan **sintaxis**: `*ngIf`, `@Input()`, colores hardcodeados, falta
de `OnPush`. Todo eso es regex y AST, y se atrapa solo.

Lo que ningún hook atrapa es el **diseño**: una facade que no respeta su contrato, un
Repository saltado, un Smart component disfrazado de Dumb, un nombre que contradice
`context/domain.md`. Para eso hace falta un modelo leyendo la rúbrica, y por eso
`/review` existe además de `npm run lint:arch`.

---

## Validadores genéricos (`.claude/hooks/validators/`)

A diferencia del resto de los hooks, `validate-file-contains.js` no sabe nada del
proyecto: recibe qué buscar por flags. Un validador, muchos usos.

```bash
node .claude/hooks/validators/validate-file-contains.js \
  --directory tmp \
  --pattern "task-spec-*.md" \
  --max-age 60 \
  --require-file \
  --contains "## Objetivo" \
  --contains "## Criterio de done"
```

| Flag | Qué hace |
|---|---|
| `--directory` | Dónde buscar (relativo a la raíz del proyecto). Requerido. |
| `--pattern` | Glob simple sobre el nombre (`*`, `?`). Default `*.md` |
| `--contains` | Substring requerido. Repetible. |
| `--max-age` | Solo archivos modificados en los últimos N minutos |
| `--require-file` | Fallar si no existe ningún archivo que coincida |

Sin `--require-file`, "no hay archivo" significa "nada que validar" y sale con 0.
Mal configurado (sin `--contains`) tampoco bloquea: un validador roto no debe
frenar al agente.

Frena **una vez por problema**. Si el agente vuelve a cerrar con lo mismo sin resolver es
porque no puede —le negaron la escritura, o no quisiste el archivo— y repetírselo no lo
destraba. Tu próximo pedido lo vuelve a exigir.

> **Lo que escribe el agente va en `tmp/`, no en `.claude/`.** Claude Code pide permiso por cada
> escritura en `.claude/`, y ni una regla `allow` ni un hook lo evitan. Por eso el plan de `/plan` y
> el diff de `/review` viven en `tmp/`, que tu `.gitignore` ya excluye. El estado que escriben los
> hooks sí va en `.claude/temp/`: no pasa por ese permiso.

### Hooks declarados en el frontmatter de una skill

Las skills pueden declarar sus propios hooks, que corren solo mientras esa skill
está activa. `/plan` lo usa para validar su propia salida:

```yaml
---
name: plan
hooks:
  Stop:
    - hooks:
        - type: command
          command: >-
            node "${CLAUDE_PROJECT_DIR}/.claude/hooks/validators/validate-file-contains.js"
            --directory tmp --pattern "task-spec-*.md"
            --require-file --contains "## Objetivo" --contains "## Criterio de done"
---
```

Por qué importa: pedirle a un agente en prosa que "genere un archivo con estas
secciones" es una *guideline*, y las guidelines se ignoran bajo presión de
contexto. Esto la convierte en *guardrail*. Y los encabezados no son decorativos —
`spec-reflection.js`, `prompt-context.js` y `compact-recovery.js` los leen por
nombre, así que renombrarlos en `/plan` rompe tres hooks.
