# {{PROJECT_NAME}} — Koa Agent Blueprint v{{BLUEPRINT_VERSION}}

Tu stack: **Angular + Tailwind v4 + Supabase**, con piezas propias (`indices/COMPONENTS.md`).

## Sistema de Hooks Activo

**Solo funciona con Claude Code abierto en la raíz del proyecto.** Si tu directorio de trabajo principal
no tiene `.claude/settings.json` (es `src/`, o una carpeta que contiene al proyecto), no corre ningún hook
ni valen los permisos. Díselo a la persona en tu primera respuesta, antes de cambiar nada: se arregla
abriéndolo en la raíz, o con `/cd` y esa ruta.

Este proyecto tiene guardrails automáticos que se ejecutan sin intervención humana:

- **Session Start** — Al abrir la sesión se te inyectan los índices core (COMPONENTS, SERVICES, FACADES), el objetivo de `context/brief.md` y el trabajo pendiente del último task-spec. No arrancas a ciegas.
- **Prompt Context** — Antes de cada prompt se te recuerda lo que está **fuera de alcance** esta sesión y qué queda pendiente del spec. Es lo primero que se olvida y nada en la conversación lo repite.
- **Discovery Gate** — NO puedes escribir código en `src/app/` sin antes tener los **índices** en contexto. Session Start suele resolverlo por ti; si no, serás bloqueado hasta que leas `indices/`. Leer `context/` no lo levanta: el bloqueo pide índices. Delegar en `discovery-scout` **sí** cuenta — el flag registra quién descubrió y qué.
- **Architect Guard** — Cada Edit/Write es validado en tiempo real. Se bloquean: `*ngIf`, `@Input()`, colores hardcodeados, imports de Supabase en UI, `@angular/animations`, `@keyframes` **en estilos de componente** (`src/app/`; la capa de motion del DS en `src/styles/` está fuera), y migraciones que dejan datos abiertos o inaccesibles: permisos, RLS, funciones y vistas (`SEC-RLS-01` a `07`).
- **Qué puedes cambiar del harness** — Reglas, skills, docs, índices, el linter y sus excepciones: libremente. Los hooks, `settings.json` y lo que un agente o skill puede hacer (`tools:`, `hooks:`): con Edit o Write, y se le pregunta a la persona. Si un cambio deja pasar algo que el último commit no dejaba (una excepción, una línea base que sube, una regla que ya no marca), dilo en tu respuesta con el motivo: al terminar la persona recibe la lista, y al commitear se le pregunta.
- **Bash Guard** — No puedes crear archivos `.ts/.html/.scss` via Bash. Usa Edit/Write.
- **Compact Recovery** — Si el contexto se compacta, los índices se re-inyectan automáticamente (PostCompact).
- **Failure Tracker** — Los errores de tools se registran en `.claude/temp/LESSONS_LEARNED.md` con dedup y rotación automática (max 20).
- **Circuit Breaker** — Si el mismo Edit se bloquea 3 veces por la misma violación, el guard deja de explicar el arreglo y te ordena parar y escalar al humano. No intentes rodearlo.
- **Subagent Cleanup** — Cuando un subagente termina, su estado de hilo (dedup de avisos, anti-bucle, breaker) se borra. Lo que descubrió o escribió no: eso es de la sesión.
- **Approval Gate** — Lo que toca la base remota o el proyecto alojado (`supabase db push`, `migration repair`, `link`, SQL destructivo) lo ejecuta un humano, no tú, también desde un script de npm, un `.sql` o una herramienta MCP. Lo que borra datos en la base local (`db reset`) se le pregunta. Tú escribes la migración, la pruebas en la base local (`npx supabase migration up`, `npm run supabase:test`) y pides que la corran.
- **Spec Reflection** — Al terminar de responder, se revisa el "Criterio de done" del task-spec activo y se te devuelven los puntos sin cerrar. Y lo que escribiste sin declararlo en `## Artefactos afectados`: o nadie lo pidió y se revierte, o se declara y se le avisa al humano.
- **Commit Guard** — Un commit no puede cambiar las aserciones de un test existente junto con el código que lo pone en verde (`COMMIT-01`), ni llevar más de 400 líneas de código de producto (`COMMIT-02`). El test en rojo se commitea solo; lo que no entra en un `/review` se parte por slice. Y si deja pasar algo que el anterior no dejaba, se le pregunta a la persona con la lista (`COMMIT-03`). `context/learnings.md` y `context/decisions/` van a git: ahí una credencial bloquea y un correo pregunta (`COMMIT-04`).
- **Harness Gate** — Cada edición a `.claude/rules/`, `context/learnings.md`, `indices/ANTI-PATTERNS.md`, `CLAUDE.md` o `scripts/*.js` se valida contra el Generalization Gate: bloquea lecciones que citan un track ID sin criterio de aplicabilidad, snippets de despacho por keyword-matching, código ejecutable colado en un archivo de guía, o consejos sin mecanismo colados en un script. Y en `.claude/agents/`, `.claude/skills/` y `.claude/commands/` le pregunta a la persona antes de tocar el **frontmatter que reparte permisos** (`tools:`, `hooks:`, `model:`): el texto de esos archivos es tuyo, esas claves las aprueba el humano (`GATE-C1`). La prosa de este archivo no es decorativa — que `code-judge` no tenga `Bash` es la razón por la que «el juez no arregla nada» es un hecho y no una promesa. Y bloquea escribir **dentro** de una región `AUTO-GENERATED` (`GATE-D1`): eso no falla en el momento, desaparece en la próxima corrida del generador. Lo que quieras conservar va **fuera** de los marcadores, que es el lugar que existe para eso.
- **Sync Check** — Al terminar de responder, si escribiste código corre `npm run indices:sync` por ti. Los 13 índices que salen del código no son tarea tuya.
- **Context Guardian** — Al terminar de responder, pregunta si algo de esta sesión merece quedar en `context/learnings.md` (avisa si lleva más de 14 días sin crecer). La frescura del brief se audita al **arrancar**, no al cerrar.
- **Spec Gate (SDD)** — Si el proyecto tiene carpeta `specs/`, no puedes tocar código de producto sin una spec activa y aprobada, con su plan, una sola historia y sus tareas cortadas por slice. Aprobarla o saltearlo (`--bypass`) lo decide la persona: se le pregunta. Sin `specs/`, no bloquea nada.
- **Prettier** — Cada archivo editado se formatea automáticamente.

> Hook adicional **opt-in**: `context-enrichment-guard.js` (Day 0 Context Guard) bloquea escribir
> código mientras `context/domain.md` e `indices/DATABASE.md` sigan vacíos. No viene cableado —
> actívalo en `.claude/settings.json` cuando el dominio lo amerite.

Detalle completo: `docs/HOOKS-SYSTEM.md`

## Comandos del proyecto

- Dev: `ng serve`
- Build: `ng build`. Para publicar: `docs/TECH-STACK-RULES.md#publicar`
- Lint: `ng lint`
- Lint arquitectónico: `npm run lint:arch`
- Supabase local: `npx supabase start`

## Flujo obligatorio (5 pasos)

1. **DESCUBRIR** — Session Start ya te dio los índices core y el objetivo. Para descubrimiento dirigido ("¿qué existe que pueda reutilizar para X?") delega en `discovery-scout`, que te devuelve un veredicto en vez de volcarte archivos. Lee `context/domain.md` si necesitas el vocabulario del negocio. **El Discovery Gate te bloqueará si escribes sin los índices en contexto.**
2. **PLANIFICAR** — `/plan` genera el task-spec. Su formato **lo valida un hook**, no tu buena voluntad: si falta una sección obligatoria, no terminas. Marca las casillas `[x]` a medida que avanzas: Spec Reflection, Prompt Context y Compact Recovery dependen de eso.
3. **EJECUTAR** — Un slice a la vez: la porción más chica que se puede **usar**, cruzando las capas que necesite. Test en rojo commiteado solo, lo mínimo para el verde, usarlo, commit. Nunca "primero toda la BD, después la UI". Reutiliza siempre lo existente primero. Los hooks validarán cada escritura en tiempo real.
4. **VALIDAR** — `arch-auditor` corre el linter y el build y te devuelve solo las violaciones. Después `/review` juzga el diseño contra la rúbrica, que es lo que los hooks de regex no pueden ver.
5. **SINCRONIZAR** — Los 13 índices que salen del código los sincroniza Sync Check. Quedan los dos que el AST no puede deducir: si cambiaste un layout (`LAYOUTS.md`) o descubriste un anti-patrón (`ANTI-PATTERNS.md`), delega en `index-syncer`, el **único** que escribe a mano en `indices/`. Antes de commitear un componente o facade nuevo corre `npm run indices:sync`: el commit exige que ya figure.

## Skills disponibles

| Skill | Cuándo usar |
|---|---|
| `/plan` | SIEMPRE antes de una tarea no trivial (>2 archivos). Genera task-spec con artefactos afectados, reglas que aplican y criterio de done. |
| `/review` | Antes de commitear algo no trivial. Juzga el diseño contra la rúbrica del proyecto — lo que los guardrails de regex no alcanzan. |
| `angular-component` | Crear o refactorizar un componente Angular |
| `angular-signals` | Implementar estado reactivo con Signals |
| `/sync-indices` | Completar los índices que el AST no deduce. Es la **puerta**: delega en `index-syncer` y no edita nada (`DUP-003`) |
| `/harness-feedback` | Reportar fricción con el harness (hooks/rules/skills) al cerrar sesión — distinto de sync-indices |
| `sdd` | Ciclo Spec-Driven Development por historias y slices. Comandos: `/backlog`, `/spec-new`, `/spec-activate`, `/spec-plan`, `/spec-tasks`, `/spec-verify`, `/fix-new`, `/fix-close`, `/hotfix`, `/hotfix-close`, `/assign-new`, `/assign-list`, `/assign-claim` (los `/assign-*` requieren `specs/AUTHORS.md`) |
| `verify` | Verificar visualmente en el navegador (Playwright MCP) que un cambio funciona de verdad — no solo que compila |
| `form-ux` | Diseñar o revisar la UX de un formulario |
| `grill_me` | Estresar una propuesta con preguntas antes de convertirla en spec |

### SDD — cómo activarlo

El motor SDD viene incluido pero **dormido**: sin carpeta `specs/`, el `spec-gate` deja pasar todo.
Para activarlo, ver la sección "Activar el SDD en este proyecto" en `.claude/skills/sdd/SKILL.md`.

## Subagentes disponibles

Corren en su propia ventana de contexto y devuelven un resumen. Úsalos para no
llenar tu contexto principal de output que solo necesitas una vez.

| Subagente | Para qué | Modelo |
|---|---|---|
| `discovery-scout` | Qué ya existe que puedas reutilizar (paso DESCUBRIR) | rápido |
| `arch-auditor` | `lint:arch` + `tsc` comprimidos a violaciones accionables | rápido |
| `index-syncer` | Escribir a mano lo que el AST no deduce: `LAYOUTS.md`, `ANTI-PATTERNS.md` | rápido |
| `supabase-schema` | Esquema real de la BD a partir de las migraciones | rápido |
| `code-judge` | Veredicto de diseño contra la rúbrica (lo invoca `/review`) | razonador |
| `security-judge` | Escalada de privilegios, RLS evadible y fuga de datos (lo invoca `/review` en diffs de BD, edge functions y auth) | razonador |

El juez usa a propósito un modelo más capaz que el que genera el código: un
evaluador que razona igual que el generador no detecta los errores del generador.

### Cuándo delegar

| Situación | Subagente |
|---|---|
| Vas a crear un componente, facade o servicio | `discovery-scout` — te dice qué reutilizar antes de que escribas un duplicado |
| Terminaste de escribir y quieres validar | `arch-auditor` — devuelve violaciones accionables, no output de compilador |
| Vas a escribir un Repository, una query o una migración | `supabase-schema` — el esquema real sale de las migraciones, no de tu memoria |
| Vas a commitear algo no trivial | `/review` → `code-judge` — juzga el diseño, que es lo que el regex no ve |
| Tocaste `supabase/migrations/`, `supabase/functions/`, auth o guards | `/review` → **+ `security-judge`** — los checks `SEC-RLS` ven el permiso o la policy ausente; este ve la presente y equivocada |
| Cambiaste un layout o descubriste un anti-patrón | `index-syncer` — los demás índices se sincronizan solos |

### Cuándo NO delegar

**Delegar no es gratis** — cada subagente es una llamada completa que arranca sin
nada de lo que ya sabes. Hazlo tú mismo cuando:

- **Ya tienes la respuesta en contexto.** Si Session Start te inyectó `COMPONENTS.md`
  y la pregunta es "¿existe un `app-kpi-card`?", léelo.
- **El cambio es de un archivo y ya lo entiendes.** Renombrar una variable no
  necesita comité.
- **Necesitas el detalle, no el resumen.** Los subagentes comprimen a propósito: si
  vas a refactorizar un servicio, lee el archivo.
- **Estás dentro de un subagente.** No encadenes: devuelve tu resultado y deja que el
  agente principal decida el siguiente paso.

Los subagentes **reportan**, no deciden: `arch-auditor` dice qué está mal, elegir el
arreglo es tuyo. Si uno te devuelve algo que contradice lo que ves en el filesystem,
**gana el filesystem** — los índices se desincronizan, el código no miente. Y delegar
no te exime: el Discovery Gate y el Architect Guard se aplican igual a lo que escribas
después de consultar.

**Dos** tienen los permisos acotados de verdad: ni `code-judge` ni `security-judge`
tienen `Write`, `Edit` **ni `Bash`** — reciben el diff como archivo
(`tmp/review-diff.patch`, que deja `/review`). Con `Bash` podrían escribir
usando `>`, y "el juez no arregla nada" pasaría a ser una promesa en vez de un hecho.

Cuando el diff toca la BD corren **los dos en paralelo, y manda el peor veredicto**. Un
`RECHAZADO` de seguridad no lo compensa un `APROBADO` de arquitectura: que las capas
estén bien no hace segura una policy abierta.

`index-syncer` es el caso que **no** es el mismo (`INC-026`): que escriba sólo en
`indices/` es una regla de su prompt, no un permiso. Tiene `Bash`, `Write` y `Edit`
porque corre `npm run indices:sync`, así que por el argumento del párrafo anterior eso es
una promesa, no un hecho. Vale saber cuál de las dos cosas te está protegiendo: si el
syncer escribe donde no debe, no hay nada que lo frene salvo el Architect Guard, que mira
lo que escribe y no quién lo escribió.

## Reglas del proyecto (path-scoped — se cargan automáticamente)

Las reglas viven en `.claude/rules/` con frontmatter `paths:`. Claude Code las inyecta
**solo cuando el archivo editado coincide con el path** — no se cargan todas al inicio.

**No todas te frenan igual, y cada una lo dice en su frontmatter** (`enforcement:`):

| | Qué significa |
|---|---|
| `mecanizada` | Un hook o el linter bloquea **los códigos que nombra su frontmatter** (`ARCH-01`, `A11Y-03`…). Cuando uno te frene, por ahí llegás a la regla que lo explica. El resto del archivo no lo bloquea nada |
| `social` | **Nada la bloquea.** Es un acuerdo del proyecto: si la rompés, no hay guardrail que te avise — se nota en la revisión, o no se nota |

Son **12 y 5**. Saberlo importa en las dos direcciones: creer que algo te frena cuando no
te frena nada es tan caro como no encontrar la explicación de lo que sí te frenó. Un test
comprueba las dos: cada código nombrado lo emite alguien, y la guía a la que manda un bloqueo
lo nombra.

## Referencias (leer bajo demanda — no cargadas automáticamente)

- Stack completo: `docs/TECH-STACK-RULES.md`. Antes de conectar un servicio externo (API, pagos, mapas, videos), su sección `#csp`
- Brand & UI: `docs/BRAND_GUIDELINES.md`
- Sistema de Hooks: `docs/HOOKS-SYSTEM.md`
- Contratos del harness (qué escribe cada pieza y quién lo lee): `docs/CONTRATOS.md` — generado desde `.claude/hooks/lib/contracts.js` con `npm run contracts:doc`
- Visión del producto: `docs/PRODUCT-VISION.md`
