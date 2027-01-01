# Changelog — Koa Agent Blueprint

Formato basado en [Keep a Changelog](https://keepachangelog.com/). Solo se documentan **breaking changes** y **cambios que afectan proyectos generados**.

Para migrar un proyecto existente entre versiones, sigue las instrucciones de cada sección "Migración".

---

## [Unreleased]

El SDD deja de ser cascada. Las plantillas de Koa cortaban el trabajo por capas —«1.
Migración, 2. Facade, 3. Smart, 4. Dumb, 5. Conexión, 6. QA»— y no por culpa del modelo:
lo pedía la plantilla. Así nada se podía usar hasta la última fase, y el diff que llegaba a
revisión era el feature entero. Esta versión cambia la forma de trabajar —historias de una
línea, una por spec, entregadas en slices usables— y la hace cumplir con mecanismos, no con
prosa. También cierra las dos alarmas que el SDD dejaba abiertas: que el agente toque los
tests para ponerlos en verde, y que agregue cosas que nadie pidió.

### Lo que más importa si ya tenés un proyecto generado

**El código de una spec sin aprobar se bloquea, y aprobarla la decidís vos.** El `spec-gate` no miraba el `Status`, y el agente podía
escribir `approved` o `--bypass` sin que nadie se enterara. Ahora se te pregunta (`GATE-E1`). Si tenés una spec activa en `draft`, o sin
`Status`, el próximo cambio de código se frena hasta que la apruebes (`HUE-098`).

**Con una spec activa, el plan y las tareas no le llegaban al agente.** Claude Code corta en 10.000 caracteres lo que dice un hook, y las
plantillas sin llenar ya sumaban 13.000: veía el comienzo de la spec. Ahora las tres entran, y lo recortado dice qué archivo leer. Lo mismo
al abrir la sesión y después de compactar, en un proyecto grande (`HUE-097`).

**`A11Y-02` también mira los `.ts`**, que es donde Koa escribe el markup. Puede frenarte una tabla sin nombre que antes pasaba (`HUE-099`).

**Queda registrado qué frenó cada hook.** `npm run frenos` lo cuenta por regla, y dice cuándo el agente insistió con lo mismo en el mismo
archivo. Es de tu máquina, no va a git, y no guarda el código ni el comando. Con Inject Only llega solo; si falta el comando, sumalo:
`"frenos": "node .claude/scripts/frenos.js"` (`HUE-100`).

**Koa ya no usa PrimeNG.** Un proyecto nuevo no lo instala, y las reglas, las guías y los ejemplos mandan a piezas propias. Se suman
las tres que faltaban: `app-stepper`, `.checkbox` y `.switch`. `--no-primeng` ya no existe. En un proyecto que lo tiene sigue andando:
al actualizar cambian las reglas, no tu código. `A11Y-02` ya no mira `<p-table>`, solo `.data-table`. Para sacarlo, el paso 51.

**El calendario y la tabla tampoco usan PrimeNG.** `app-date-input` se usa igual y ahora también con `formControlName`. Sirve con el
teclado del celular, se recorre sin mouse, y una fecha que no existe se avisa al salir en vez de borrarse. Una tabla es ahora una
`<table class="data-table">` común, con `app-sort-header` y `app-paginator`: el ejemplo está en `indices/LAYOUTS.md`, y `A11Y-02` exige que tenga nombre. El código no llega con Inject Only. Para cambiarlos, el paso 50.

**El historial tiene su pantalla.** En `/app/historial`, y en el menú, solo para `admin`: quién creó, cambió o borró cada registro,
con el antes y el después. Se filtra por acción, registro, persona y período, y se puede ver todo lo que le pasó a uno solo. Los
filtros corren en la base: con 300.000 cambios, ninguno pasa de 30 ms. El código no llega con Inject Only: para sumarla, el paso 49.

**Las guías mandaban a correr `npx create-koa-agent`, y ese paquete no está en npm.** Ahora dicen cómo instalar Koa desde este
repositorio, y hay una guía de punta a punta: `docs/PRIMERA-PANTALLA.md` (`HUE-096`).

`generate feature` también te da el trigger que anota los cambios de la tabla nueva. Sin él, el historial no la ve.

**Las listas desplegables y los selectores tampoco usan PrimeNG, y hay un cuadro de diálogo propio.** `app-select` tiene buscador y
muestra un segundo dato por opción (un RUT); `app-segmented` es el de «Tema»; `app-modal` reemplaza a `p-dialog`. Los dos primeros
sirven en un formulario con `formControlName`. Cambia a propósito: el texto de «Ordenar por» quedaba 4 px caído y ahora va centrado, y la
lista se separa de su campo lo mismo que los demás paneles. El código no llega con Inject Only. Para cambiarlos, el paso 48.

**Avisos, menús, paneles y avatares ya no usan PrimeNG.** Es la primera de las piezas que salen: ahora son de Koa (`app-toasts`,
`app-menu`, `app-popover`, `app-avatar`), con las mismas medidas y animaciones, y la app baja 74 kB menos de JavaScript al entrar.
`ToastService` se usa igual. Cambia a propósito: los íconos de los avisos son los del resto de la app, un menú se separa de su botón lo
mismo que los demás paneles, las flechas dan la vuelta al llegar al final, y una opción deshabilitada también recibe el foco, para que se
escuche su motivo. El código no llega con Inject Only: si seguís con los de PrimeNG, funcionan igual. Para cambiarlos, el paso 47.

**GSAP y `@angular/animations` salieron: las animaciones son las mismas, y las hace el navegador.** `GsapAnimationsService` es
ahora `MotionService`, sobre `element.animate()`. Son 190 kB menos de JavaScript (sin comprimir) que la app bajaba al entrar. Cada animación se
comparó con la de GSAP cada 20 ms. Cambia a propósito la respuesta de botones y cards: la transición de CSS frenaba a GSAP, así que
ahora empieza al instante, y el rebote de «Guardado» y el temblor de «No se pudo guardar», que no se veían, se ven (`HUE-088`).

`--with-gsap`, `--no-gsap` y `stack.gsap` ya no existen. `ARCH-05` y `ARCH-07` dependían de ese dato, así que venían apagadas en el
linter de un proyecto normal; ahora corren siempre, y **pueden marcar un `@keyframes` que tenías en un componente**. El código no
llega con Inject Only: si seguís con GSAP, los hooks te nombran tu servicio y nada se rompe. Para cambiarlo, el paso 44.

**Cualquiera que se registrara podía leer el correo de todas las demás personas.** La migración de
fábrica abría la tabla `profiles` entera a quien tuviera sesión, y crear una cuenta es libre si no lo
cerraste. Ahora cada quien lee solo su perfil. **No llega con Inject Only: es el paso 32, y conviene
empezar por ahí** (`HUE-059`).

**Los hooks se apagaban cuando el agente hacía `cd`.** Claude Code corre cada hook en la carpeta
actual, y los comandos de `settings.json` eran relativos. Después de un `cd src/app`, ningún hook
encontraba su archivo y todos fallaban sin bloquear nada: Architect Guard, Commit Guard, Approval
Gate, los checks de RLS. Ahora la ruta sale de `CLAUDE_PROJECT_DIR` y cada hook busca la raíz del
proyecto antes de empezar, también dentro de un worktree. **Llega con Inject Only.** Si editaste tu
`settings.json` a mano o tenés hooks propios, mirá el paso 22 de la migración (`HUE-042`).

**Lo que un proyecto cambia del harness ya no se pierde al actualizar.** Inject Only reemplazaba entero
`.claude/`, `docs/`, `CLAUDE.md` y `AGENTS.md`, sin decirlo: se perdía una regla editada, un hook propio en
`settings.json` o una sección de `CLAUDE.md`, y volvía la skill que habías sacado. Ahora compara contra el
historial de Koa: lo intacto se reemplaza, lo cambiado se une con la versión nueva, y lo que choca queda
como estaba, con la versión nueva en `tmp/koa-<versión>/`. También actualiza `scripts/`, así que el linter
nuevo llega sin copiarlo a mano. Hay que correrlo desde un clon de este repo.

En `settings.json` une hook por hook: quedan los que agregaste y lo que ajustaste en los de Koa, y no vuelve el que
sacaste, si commiteaste el cambio (`HUE-071`). Y desde un clon con `--depth` que no llega a tu versión reemplaza y lo
nombra, en vez de dejarte archivos viejos como si los hubieras cambiado vos (`HUE-072`).

**En un proyecto que ya existía, Inject Only no instalaba `scripts/`, y el README decía que sí.** Las reglas, las
skills y los hooks mandaban a correr un linter y un auto-indexer que no estaban, `COMMIT-03` no tenía con qué
comparar y 38 tests del harness fallaban de entrada. Ahora llegan con sus comandos de `package.json`, sin tocar un
archivo ni un comando tuyo que se llame igual, y los índices nacen con el código que ya tenías. El linter marca lo
que ese código no cumple y no frena nada. **Llega con Inject Only**; si ya habías inyectado Koa así, mirá el paso 39
(`HUE-069`).

**Inyectar Koa en un proyecto que ya existía reemplazaba su `CLAUDE.md`, su `settings.json` y cualquier documento con el
nombre de uno de Koa.** Quien no había hecho commit los perdía. Ahora, la primera vez, lo que ya tenías queda como
estaba y la versión de Koa va a `tmp/koa-<versión>/`. Solo se une `settings.json`: quedan tus hooks y permisos, más
los de Koa. Funciona igual desde un clon y sin el historial, que es como llega desde npm. Al actualizar sin historial
se sigue reemplazando lo que sea distinto, también lo que agregaste a `settings.json`: lo nombra al terminar, y solo se
saltea lo que `blueprint.json` marca con `!`. Además, `npm run contracts:doc` ya no pisa un `docs/CONTRATOS.md` tuyo.
Si perdiste algo así, mirá el paso 39 (`HUE-070`).

**Con un hook propio, `npm run claude:test-hooks` daba rojo aunque estuviera todo bien.** Alcanzaba un
`npx prettier --write .`, y de paso 21 chequeos de los hooks de Koa no llegaban a correr. Ahora lo que Koa se exige lo
mira solo en los suyos. De los tuyos revisa que el archivo exista, que se encuentre desde cualquier carpeta y que se
pueda leer, sin correrlos. **Llega con Inject Only** (`HUE-073`).

**Un hook tuyo escrito con `import` dejaba de correr al instalar Koa, sin avisar.** Koa declaraba `"commonjs"` para todo
`.claude/hooks/`. Y si esa carpeta ya tenía un `package.json` tuyo con `"module"`, no corría ningún hook de Koa. Ahora
corren los de los dos, y en el segundo caso el CLI te dice qué línea quitar. **Llega con Inject Only** (`HUE-074`).

**Sumar Antigravity a un proyecto que ya usaba `.agents/` le reemplazaba lo suyo.** `--with-antigravity` escribía encima
de tu `hooks.json` y de las reglas y skills que se llamaran como una de Koa, y las demás te dejaban `lint:arch` en rojo.
Ahora quedan como estaban, anotadas con `!` en `blueprint.json`, y la versión de Koa de las que se llaman igual va a
`tmp/koa-<versión>/`. En `hooks.json` tus grupos quedan junto al de Koa, también al actualizar. Una regla o skill solo
para Antigravity se declara con esa misma línea. Y si `.agents/` la usa otra herramienta y no pediste Antigravity, el
linter ya no la mira. **Llega con Inject Only** (`HUE-075`).

**En Antigravity, un hook tuyo con `matcher: "*"` apagaba todos los controles de Koa.** El puente fallaba al leerlo, y
cuando falla deja pasar todo, también `npx supabase db push`. Si tu hook usaba `args` no corría, y si usaba `if` corría
siempre. Ahora lee los tuyos como Claude Code. Además, si un control de la terminal no puede correr, bloquea, y donde Koa
pregunta, te pregunta: antes los dos casos pasaban. **Llega con Inject Only**, y si ya tenés Antigravity no hace falta
repetir `--with-antigravity` (`HUE-076`).

**`/verify` ya no pide configurar nada.** Necesitaba el servidor MCP de Playwright y Koa no lo traía. Ahora viene en
`.mcp.json`, y Claude Code te pregunta una vez si lo habilitás. Abre tu Chrome con un perfil vacío: el agente no entra
con tus cuentas. De paso se arregló lo que no andaba al usarlo:

- El agente no veía las capturas. La skill las pedía con `filename`, y así la respuesta trae solo la ruta.
- En una app recién creada, tres sondas daban avisos falsos, como «0 peticiones a Supabase» con la base local.
- Ese navegador podía guardar código en `src/app/` o pisar `settings.json` sin que lo viera ningún control, y correr
  comandos en tu máquina. Ahora el Bash Guard mira dónde guarda, y la herramienta que corre comandos viene apagada.

**Llega con Inject Only**, que suma ese servidor a tu `.mcp.json` sin tocar los demás. Si ya lo habías agregado a mano,
mirá el paso 40 (`HUE-077`).

**Con `--with-e2e`, `npm run qa:visual` mira cada pantalla por vos.** La abre en celular y escritorio, en claro y oscuro, y
falla si cambió cómo se ve, si hay un error en la consola, si algo se sale del ancho o si axe encuentra un problema serio. No
necesita una base: simula Supabase con los datos que le des, y nada llega a la de verdad. Las capturas las aprobás vos con
`qa:visual:aprobar`. **No llega con Inject Only: es el paso 42.**

**Si abrís Claude Code fuera de la raíz del proyecto, el agente te avisa.** Claude Code lee `settings.json` solo de la
carpeta donde está abierto. Desde `src/`, o desde una carpeta que contiene al proyecto, no corre ningún control de Koa, y
nada lo decía: el agente seguía creyendo que los hooks lo miraban. Ahora `.claude/CLAUDE.md`, que sí llega a esas
carpetas, le pide que te lo diga antes de cambiar nada. Se arregla abriéndolo en la raíz, o con `/cd` y esa ruta.
**Llega con Inject Only** (`HUE-078`).

**El agente se entera cuando repite un error, y lo aprendido vuelve al planificar.** Koa contaba los fallos repetidos, pero el
aviso salía en un campo que Claude Code ignora. Ahora al tercero le dice que busque la causa, y si es del harness, que te
proponga `/harness-feedback` (`HUE-090`). `discovery-scout` lee `context/learnings.md` antes de un plan: hasta ahora solo
volvía cuando la sesión se compactaba (`HUE-091`). Y si usás el SDD, al cerrar un fix o un hotfix, `npm run specs:zonas` nombra
los lugares con tres arreglos o más, que es donde falta un test o una regla (`HUE-092`). **Llega con Inject Only.** El comando
`specs:zonas` lo agrega a `package.json`; si no aparece, sumalo: `"specs:zonas": "node scripts/zonas-repetidas.mjs"`.

**En un proyecto nuevo, lo aprendido y las decisiones ahora van a git.** Todo `context/` era local, así que un clon nuevo u otra
persona empezaba sin nada. Ahora viajan `context/learnings.md` y `context/decisions/`; el dominio, las restricciones y el
objetivo del día siguen en tu máquina. Antes de un commit del agente, una clave en esas notas lo frena y un correo, un teléfono
o un RUT te lo pregunta (`COMMIT-04`); `lint:arch` revisa lo mismo en lo que commiteás vos. El nombre de una persona o del
cliente no lo detecta nadie. **Con Inject Only llega el control; qué se comparte no cambia solo**: es el paso 43 (`HUE-093`).

**Queda guardado quién hizo cada cosa.** Medí dos pedidos de un sistema de gestión, pagos con folio y caja por sucursal, y a
los cuatro resultados les faltó lo mismo: quién registró, y qué se borró. Un proyecto nuevo trae la tabla `historial`: cada
tabla del negocio la activa con un trigger, y la regla de migraciones lo pide aunque nadie lo nombre. La lee un admin y no
la puede escribir nadie. **No llega con Inject Only: es el paso 45** (`HUE-094`).

**La zona horaria del negocio ya no nace en UTC.** En Chile, el «hoy» de la app cambiaba a las 20:00 o 21:00. Ahora queda la
del equipo donde generás el proyecto, y el CLI te la nombra al terminar. **En un proyecto que ya tenés, mirá el paso 46**
(`HUE-095`).

**El harness se puede ajustar; lo que se cuida es que te enteres.** Los hooks y `settings.json` estaban
prohibidos aunque lo pidieras, y en cambio una excepción o una línea base que sube pasaban sin aviso. Ahora
los hooks, `settings.json` y los permisos de agentes y skills se te preguntan (`GATE-C1` deja de bloquear);
el linter, sus excepciones y las líneas base son libres, y si un cambio deja pasar algo que el último commit
no dejaba, te lo dice `aviso-controles` al terminar y se te pregunta al commitear (`COMMIT-03`). El Approval
Gate deja de frenar comandos que solo nombran `db reset`, y por el de tu base local pregunta en vez de
bloquear. A cambio mira lo que antes pasaba: los `.sql` y `.sh` que corre un comando, `pg_restore`, la API de
administración y las herramientas MCP de Supabase. El servidor de `.mcp.json` ya corría con `--read-only`;
esto cuenta si se lo sacaste o si usás el conector de Claude, donde aprobar `execute_sql` una vez para leer
dejaba aprobado borrar. Y un hook roto ya no deja pasar los comandos de terminal (`onFailure`, desde Claude
Code 2.1.295).

**Al llegar al final de una lista, la app entera se iba de la pantalla.** En las filas con texto para
lectores de pantalla (`sr-only`), seguir deslizando movía la página completa y quedaba en blanco: 1.472 px en
un teléfono, 180 px en escritorio. Toda caja que se desplaza contiene ahora sus elementos absolutos. **No
llega con Inject Only: es el paso 38.**

**`/plan` no podía guardar su plan sin que lo aprobaras.** Lo escribía en `.claude/temp/`, y Claude
Code pide permiso por cada escritura en `.claude/`, sin regla ni hook que lo evite. Si nadie
aprobaba, el plan se perdía y su validador frenaba el cierre nueve veces pidiendo un archivo
imposible. Ahora el plan y el diff de `/review` van en `tmp/`, que tu `.gitignore` ya excluye, y el
validador avisa una sola vez. **Llega con Inject Only**; si tenés un plan a medias, mirá el paso 23
(`HUE-044`).

**`/review` no les mostraba a los jueces los archivos nuevos.** Usaba `git diff HEAD`, que ignora lo
que todavía no se agregó a git: una migración nueva con `using (true)` no aparecía en el diff ni en
la lista que decide si hace falta el juez de seguridad. Ahora el diff lo arma
`.claude/scripts/review-diff.js`, con los archivos nuevos adentro y sin tocar tu stage. **Llega con
Inject Only.**

**El token de la sesión viajaba a cualquier sitio.** El interceptor agregaba `Authorization` a todas
las peticiones de `HttpClient`, también a las de terceros: el servicio de mapas, el de facturación, el
que fuera. Con ese token se puede actuar como la persona hasta que vence. Ahora va solo a tu app, a
Supabase y a los orígenes que declares en `provideCoreAuth({ tokenOrigins: [...] })`. **No llega con
Inject Only**: copiá `auth.interceptor.ts` y `provide-core-auth.ts` (paso 26). Si llamás a otra API
tuya, declarala o va a empezar a responder 401 (`HUE-048`).

**«Recuperar contraseña» no dejaba cambiarla.** El enlace del correo iniciaba la sesión y abría la app,
sin pedir una contraseña nueva. Tampoco había forma de cerrar sesión desde la pantalla. El detalle está
en «La sesión» más abajo, y cómo traerlo, en el paso 26 (`HUE-049`).

**PrimeNG se veía a medias.** Su CSS entraba antes que el reset de Tailwind 4, así que tablas, campos y
diálogos perdían rellenos y bordes. En modo oscuro quedaban claros, los paneles de una lista salían
recortados dentro de un cajón y los textos estaban en inglés. **No llega con Inject Only**: es el paso 27
(`HUE-052`).

**`ConfirmModalService` no mostraba ninguna pregunta.** Estaba el servicio y faltaba el diálogo: quien
esperaba la respuesta de `confirm()` esperaba para siempre. Las pantallas de `generate feature` borraban
sin preguntar. Y `app-kpi-card` se quedaba en la primera cifra aunque el dato cambiara (`HUE-054`, paso 28).

**`text-gray-500` nunca estuvo bloqueado.** Es el ejemplo de lo prohibido en las guías, y ni el guard ni
el linter tenían los grises en su lista. Tampoco un borde de un solo lado, un trazo o un `divide-*`. Ahora
sí. **Llega con Inject Only** para lo que se escriba de ahí en más; para lo que ya está, el linter del paso
35 (`HUE-064`).

**Se entrega por slices, no por capas.** `tasks.md` tiene un bloque `## Slice` por AC: test
en rojo commiteado solo, lo mínimo para el verde, `verify` en el navegador, `/review` de su
diff, commit. El orden por dependencias sigue, pero **dentro** del slice. `plan.md` trae una
tabla de slices en lugar del «orden de implementación», y `/spec-tasks` valida su salida
desde el frontmatter. El `spec-gate` bloquea el código de una spec activa cuyo `tasks.md`
esté cortado por capas o tenga un slice que no termina usado y revisado.

**Una spec = una historia, y el backlog es barato.** `/backlog` agrega historias de una línea
(`Como…, quiero…, para…`) a la sección `## Historias` de `specs/ROADMAP.md`, sin carpeta ni
plantilla. `/spec-new H-NNN` toma una y la vuelve spec. El `spec-gate` bloquea una spec
activa con más de una historia. La forma vive en `.claude/hooks/lib/sdd-forma.js` y la usan,
con el mismo código, el `spec-gate` y `npm run lint:specs`, que ahora audita también las
tareas y el backlog.

**`commit-guard`, un hook nuevo en `git commit`.** `COMMIT-01` bloquea el commit que cambia
aserciones de un test existente —o le agrega `.skip`/`.only`, o lo borra— junto con código de
producto: es la trampa más barata para llegar a verde. `COMMIT-02` bloquea más de 400 líneas
de código de producto en un commit, porque un diff así no se revisa, se acepta. No frena
commits de solo tests, el primer commit, merges ni rebases, y no frena al humano: un caso
legítimo lo commitea la persona.

**Deriva de alcance.** `spec-reflection` coteja lo que la sesión escribió con lo que el
task-spec declara en `## Artefactos afectados`. Lo no declarado vuelve al agente: o se
revierte, o se declara y se le avisa al humano. Compara contra lo escrito desde que el spec
existe, con una foto en `spec-scope-base.json` (artefacto nuevo: son 22).

**`claude:tdd` con los permisos cerrados.** Era un bucle sin supervisión, con `Edit` y Bash
libres, y la orden «auto-corrige hasta que pase en verde». Ahora no puede editar
`*.spec.ts` (`--disallowedTools "Edit(**/*.spec.ts)"`), Bash solo corre `npm run test:ci`, y
el bucle tiene tope (`--max-turns 25`).

### Fallas de datos visibles y fechas en la zona del negocio

**supabase-js no lanza, y ahora hay con qué hacerlo lanzar.** Una lectura caída resuelve
`{ data: null, error }` y el `data ?? []` de después la muestra como «sin datos»; un UPDATE
que RLS filtró responde `error: null` con 0 filas y llega al toast de éxito. `db-error.utils`
suma `assertReadOk(result)` y `assertWriteOk(result, { requireRows: true })`, que lanzan
`DbError` (con el SQLSTATE) o `NoRowsAffectedError`. `database.md` ahora enseña ese patrón
—el que mostraba como «correcto» era justamente el `{ data, error }` suelto— y alcanza
también a `core/repositories/`. Para reportes y exportaciones, `fetchAllPages`: PostgREST
corta en 1.000 filas sin avisar.

**`generate feature` ya no esconde las fallas de la base.** En el Repository que escribía,
`findById` devolvía `null` si la consulta fallaba, y la página decía «no encontrado»; `update` y
`remove` daban por hecho un cambio que RLS había filtrado, y el toast decía «eliminado» con la
fila todavía en la base. Ahora usa `assertReadOk` y `assertWriteOk` con `requireRows`, y su spec
prueba los dos casos. Los toasts dan el motivo (`toSafeDbMessage`) y ya no nombran el dominio:
«No se pudo crear el productos» pasa a ser «No se pudo guardar». Además, el listado compila y el
spec del Repository nace en verde, que antes no. **En un proyecto ya generado, mirá el paso 7 de
la migración antes de generar otra feature.**

**El día del negocio no es el del navegador ni el de UTC.** `core/utils/app-time.utils.ts`
es el único lugar donde un instante se convierte en día: `todayIso()`, `toAppDate()`,
`appDayRange()` (rangos semiabiertos que cubren días de 23 y 25 horas), `formatAppDate()`,
aritmética pura sobre `'YYYY-MM-DD'` y el pipe `appDate`. La zona se configura una vez en
`APP_TIME_ZONE`; viene en `'UTC'`, que es un marcador, no una recomendación. Dos reglas
nuevas en el linter, con fixture en la provocación: **ARCH-32** (código y templates:
`toISOString().slice(0, 10)`, `new Date('YYYY-MM-DD')`, horas sin zona, `toLocaleDateString`
sin `timeZone`, getters locales, el pipe `date`, `slice: 0 : 10`) y **ARCH-33** (migraciones:
`CURRENT_DATE`, `now()::date`, `LOCALTIMESTAMP`, `timestamp` sin zona). Las excepciones —una
duración entre dos instantes no es una fecha— van a `date-discipline.allowlist.json` con su
justificación. La regla que lo explica es `.claude/rules/dates.md`.

**Identificadores en inglés en `core/utils/`.** `ErrorDeBd` → `DbError` y
`mensajeSeguroDeBd` → `toSafeDbMessage`. `date.utils` pierde `toISODate()` y `formatDate()`:
eran exactamente los dos patrones que ARCH-32 bloquea.

Los códigos ARCH-27 y ARCH-28 ya estaban tomados por el guard (`@Input()` y
`MessageService`); ARCH-29 a ARCH-31 no se usan.

### Pantallas que mostraban el dato equivocado

**`BaseFacade` sabe qué consulta contestan los datos.** Un Facade que depende de un filtro, un
período o una sede declara `queryKey()`. Cuando cambia, lo anterior se retira y vuelve el skeleton;
antes, las filas de la sede vieja quedaban en pantalla con el nombre de la nueva, y si la carga
fallaba se quedaban ahí. Las respuestas que llegan tarde se descartan solas: el guard a mano que
enseñaba `facades.md` ya no hace falta, y además mostraba «no hay nada» con la carga en camino.

**Un refresco que falla ahora se nota.** Los datos viejos siguen en pantalla, y `refreshFailed()`
avisa que pueden estar desactualizados. También se arregló que un error de la primera carga quedara
para siempre aunque la siguiente saliera bien, y que `reset()` dejara volver los datos que acababa
de borrar. `swr-pattern.md` dice qué mostrar en cada caso (`HUE-046`).

**Guardar ya no pierde cambios.** Si había un refresco en camino, lo recién creado desaparecía de la
lista y lo eliminado volvía. Ahora toda escritura termina refrescando, también en lo que escribe
`generate feature`. Las features nuevas además distinguen «no cargó» de «no existe», no dicen
«eliminado» cuando RLS rechazó el borrado, y un doble clic en «Guardar» ya no crea dos registros
(`HUE-047`). Lo que generaste antes no cambia solo: mirá el paso 25.

**`generate feature` avisa si tu proyecto es de otra versión.** Dice qué piezas del boilerplate usa lo
generado y tu proyecto no tiene, y de dónde copiarlas. También deja el código con tu formato.

**`ARCH-43` ya no marca el Realtime que enseña la regla.** Ampliar `initialize()` llamando a
`super.initialize()` cuenta como tener SWR (`INC-029`). `ARCH-42` acepta `queryKey()`.

### La sesión: entrar, salir y recuperar la contraseña

**Recuperar la contraseña funciona de punta a punta.** El enlace abre `/reset-password`, que pide la
nueva con los mismos requisitos del registro. Hasta que se guarda no se puede entrar a la app, aunque
se recargue la página. Un enlace vencido lo explica y ofrece pedir otro.

**Hay «Cerrar sesión».** Está en el menú del avatar. Funciona sin red, cierra solo la sesión de ese
equipo y vuelve a cargar la página, para que la cuenta siguiente no encuentre datos de la anterior ni
con «Atrás». Un Facade nuevo no necesita limpiarse al salir.

**Los cambios que pasan en otro lado se notan.** Si la sesión termina —se venció o alguien salió en
otra pestaña—, la app vuelve al login y dice por qué. Antes seguía mostrando la pantalla. Si en otra
pestaña entra otra cuenta, esta se carga de nuevo con los datos de esa cuenta.

**Un corte de red ya no le quita los permisos a un administrador.** Si no se podía leer el perfil, la
persona entraba como `member`, sin aviso. Ahora el login dice que no se pudo cargar la sesión.

**El login vuelve a la pantalla que se había pedido** y deja entrar con contraseñas de menos de 8
caracteres, que son las de cuentas creadas antes de la política. La política se exige al crear la
cuenta. Los mensajes de error ya no dicen si un correo tiene cuenta.

`signOut()` ahora usa `scope: 'local'`. Si necesitás «cerrar sesión en todos mis equipos», llamá a
Supabase con `scope: 'global'`.

### La base de datos: quién ve qué

**`profiles` nace cerrada.** Cada persona lee su perfil y le cambia el nombre y la foto. El rol y el
correo no los cambia nadie desde la app, ni un admin. Lo prueba `supabase/tests/database/profiles.test.sql`,
que entra a la base como una persona real e intenta lo prohibido: es el modelo para los tests que pide
ARCH-39, y corre con `npm run supabase:test` (`HUE-059`).

**Los permisos van escritos.** Supabase dejó de abrir por su cuenta las tablas de los proyectos nuevos:
sin un `GRANT`, la app recibe «permission denied for table…». Las migraciones de Koa no daban ninguno, así
que ahí un proyecto recién creado no podía leer ni el perfil propio.

**La configuración de Supabase de Koa no se aplicaba.** El CLI corría `supabase init` después de copiarla,
y eso dejaba al lado un `config.jsonc` que le gana: otra política de contraseñas, y enlaces de correo que
volvían a otra dirección. Además la CLI 3 la rechazaba. Ahora es un solo archivo, corto y válido, y la CLI
queda instalada en el proyecto: sin tenerla aparte, los scripts `supabase:*` no andaban (`HUE-060`).

**Inject Only ya no le suma migraciones a tu base.** Agregaba las de Koa, de 2024, a un proyecto con las
suyas: fuera de orden para `db push`, y sobre una tabla `profiles` que podía ser otra. Si ya tenés
configuración de Supabase o `supabase-js`, no las copia (`HUE-061`).

**Cinco reglas sobre lo que falla sin avisar** (`DEC-011`). `npm run lint:arch` las mira sobre todas tus
migraciones juntas, y el guard, las tres marcadas, al escribir una:

| Regla | Qué encuentra |
|---|---|
| `SEC-RLS-04` · guard | Una tabla o vista a la que ninguna migración le da ni le quita permisos |
| `SEC-RLS-05` · guard | Una función `SECURITY DEFINER` sin `search_path` fijo |
| `SEC-RLS-06` | Una función `SECURITY DEFINER` que cualquiera llama sin iniciar sesión |
| `SEC-RLS-07` · guard | Una vista sin `security_invoker`, que devuelve las filas que la RLS esconde |
| `ARCH-49` | Un canal de Realtime sobre una tabla sin publicar: se suscribe bien y no llega nada |

**`database.md` muestra una tabla completa para copiar**, con sus permisos, su índice y sus policies. La
skill `supabase-data-model` suma `references/errores-silenciosos.md`: lo que Supabase hace mal sin dar
error, ordenado por el síntoma que se ve en la app.

**La clave del servidor no puede salir en un build.** `set-env.js` escribe la clave en un archivo que baja
cualquier visitante; si le pasan la del servidor, que se salta la RLS, ahora se detiene. El guard y
ARCH-36 también la reconocen. Y lee `SUPABASE_PUBLISHABLE_KEY`: Supabase retira las claves `anon` y
`service_role` a comienzos de 2027. `SUPABASE_ANON_KEY` sigue andando.

### Las funciones: las del servidor y las de la base

Una edge function corre con la clave que se salta la RLS: lo único que separa a una persona de los datos de
las demás es lo que la función compruebe. Era el código más delicado del proyecto y el que menos miraba Koa
(`HUE-067`):

- **`/review` manda al juez de seguridad** todo cambio en `supabase/functions/`. Antes solo lo llamaban las
  migraciones, auth y los guards. Y el juez suma un criterio, S9: la función que comprueba la sesión y después
  le cree al pedido un id, un rol o un precio. O la que no pide sesión y le cambia el correo de la cuenta a quien
  tenga ese teléfono (`HUE-068`).
- **Es código de producto**: con el SDD activo pide spec, y cuenta en el tope de 400 líneas. `COMMIT-01` también
  reconoce los tests de Deno (`assertEquals`, `Deno.test.ignore`).
- **`ARCH-54`, una regla nueva**: código que lee lo que dice un token sin verificar su firma. Cualquiera arma uno
  con `role: 'service_role'`. Mientras `verify_jwt` esté prendido no se nota, pero Supabase pide apagarlo en una
  función que se llama con la clave secreta.
- **`ARCH-55`, otra**: una ruta de Storage que vino en el pedido. `mia/../de-otra/foto` pasa un
  `startsWith('mia/')`, y con la clave de servicio se lee o se pisa el archivo de otra persona. El nombre de un
  archivo subido también lo elige quien lo sube (`DEC-014`).
- **`ARCH-38` acepta la forma oficial**, `withSupabase({ auth: 'user' }, …)` de `npm:@supabase/server`. Antes la
  marcaba como función sin proteger (`INC-031`).
- **La skill `supabase-data-model` trae una función completa para copiar**, la que cambia el rol de una persona.
  Se probó en el runtime de Supabase: sin sesión contesta 401, a quien no es admin 403.

**Una función SQL nueva nace cerrada.** Postgres deja que cualquiera llame a una función recién creada, y en
`public` eso es una dirección abierta, también para quien no inició sesión. `SEC-RLS-06` solo miraba las
`SECURITY DEFINER`. Ahora la migración inicial las cierra a todas, y cada una lleva su `GRANT EXECUTE`:
a `authenticated` si la usa la app o una policy, a `service_role` si la llama una edge function. Sin él,
«permission denied for function» (`HUE-066`).

### Pantallas con el acabado de una app terminada

La receta estaba escrita: `screen-contract.md` pide una cabecera compacta con sus cifras y un panel que
llena la ventana. Pero `generate feature`, `layout-blueprints.md` y `LAYOUTS.md` enseñaban otra, con
títulos sueltos, tarjetas de KPI encima del contenido y formularios en una página propia. El agente
copiaba la que tenía más a mano. Ahora todas dicen lo mismo (`INC-030`).

- **El dashboard es la pantalla de referencia.** Dejó de ser una vitrina de celdas: cabecera con sus
  cifras, filtros y una lista que scrollea por dentro, con su `DashboardFacade` y los tres estados.
- **`generate feature` escribe la pantalla completa.** El listado y la ficha traen cabecera, carga, vacío
  y error con reintento. `--type form` ya no es una página: es un formulario para el panel lateral, que
  pregunta antes de descartar lo escrito.
- **El marco.** El contenido y el panel lateral son dos hojas sobre el mismo fondo. El menú se agrupa por
  secciones (`section` en cada entrada). La campana abre las notificaciones y el avatar, «Mi cuenta»:
  perfil, cambio de contraseña y tema.
- **`app-section-hero`.** La banda de cifras se acomoda al ancho, el menú de una acción se recorre con las
  flechas, y lo que pongas adentro se ve también en `density="slim"`. Sobre la portada, el texto y los
  botones se leen.
- **Las piezas de PrimeNG siguen el estilo del resto:** tablas, pasos, menús, avisos y selectores. Todo
  panel abre a la misma distancia de su botón.
- **Una clase de Tailwind le gana a `.card` y a `.field-*`.** Antes `card p-0` no hacía nada, porque esos
  estilos estaban fuera de las capas. Si tenías clases así, ahora se van a notar.
- **El alto y los márgenes los pone el marco.** Un panel que llena la ventana mide `100cqh`, no `100vh`
  menos un número, y una página ya no suma su propio `padding`.

### Componentes que fallaban a la vista

- **El panel lateral no pierde lo escrito.** La pregunta de `setCloseGuard()` se hace siempre que sale de
  la vista: la X, el fondo, Escape, «Volver», otro panel que se abre encima o ir a otra pantalla. Al
  cambiar de pantalla se cierra. `guardUnsavedChanges()` arma la pregunta para un formulario.
- **El pie de un formulario largo queda siempre a la vista.** Los botones salían de la pantalla.
- **`app-drawer` tapa la pantalla entera.** Quedaba debajo de la barra, y si la página cambiaba con el
  cajón abierto, la siguiente no se podía desplazar.
- **Las pestañas en el celular.** Sin ícono y sin lugar, quedaban en blanco. Además se recorren con las
  flechas, y las de tipo `segmented` y `pill` miden lo que miden sus nombres.
- **`(clickOutside)` y las listas de PrimeNG.** Elegir una opción cerraba el panel que contenía la lista.
- **El modo oscuro empieza en el login**, y el botón de la barra dice lo que va a hacer. El tema también
  se elige en «Mi cuenta», con «Sistema» para seguir al del equipo.
- **Contraste.** ARCH-25 mide también el texto sobre un degradado: el de la marca no llegaba con blanco
  encima, así que ahora es más oscuro. `--state-info` y los grises del texto también se ajustaron.
- **El iPhone ya no agranda la página al tocar un campo.**

### Seis reglas para pantallas y código

Salen de comparar Koa con una app real que creció con él (`DEC-012`). El mensaje de cada una trae el
arreglo:

| Regla | Qué encuentra |
|---|---|
| `ARCH-08` · guard | Todo color de la paleta de Tailwind, ahora también los grises, en `.ts`, `.html` y estilos |
| `ARCH-48` | Código que se salta el sanitizador de Angular. Lo que guardó una persona correría como código en la sesión de otra |
| `ARCH-50` · trinquete | Un color fijo, como `bg-white` o `bg-[#ff0000]`: en modo oscuro deja texto claro sobre blanco |
| `ARCH-51` | `effect()` dentro de un Facade, que vive toda la sesión y no se apaga nunca |
| `ARCH-52` | Dos `<ng-content>` iguales en un template. Angular llena solo el último, y la otra rama queda vacía |
| `ARCH-53` · trinquete | Una tarjeta armada a mano en vez de `.card`. En esa app había 40, en 32 combinaciones de borde, radio y sombra |

Las dos con trinquete aceptan lo que ya tenés y frenan lo que se sume. Koa mismo tenía cuatro casos, en el
login, en la contraseña nueva y en el panel de formularios.

**La guía a la que manda un bloqueo ahora habla de ese bloqueo.** `facades.md`, `swr-pattern.md` y
`notifications.md` decían «nada la bloquea», y tres reglas mandaban ahí. Son 12 guías con un mecanismo
detrás y 5 que son un acuerdo, y un test cruza las dos direcciones (`HUE-065`).

### Botones completos, área táctil y transiciones que animaban todo

- **Familia `.btn-*` completa.** Además de primary/secondary/ghost: `btn-danger-solid`,
  `btn-danger-ghost`, `btn-success-soft`, `btn-warning-soft`, `btn-outline` y `btn-neutral`,
  con la misma anatomía y tokens propios en `_variables.scss`. `btn-sm` es el modificador de
  tamaño (no utilities encima: eso es ARCH-16), y `tap-area` estira el área de toque a 44 px
  en punteros gruesos sin cambiar el tamaño visual.
- **`btn-secondary` no llegaba a AA.** Su texto era `--color-primary` (sky-500, 2.77:1 sobre
  blanco); ahora es `--brand-strong`. Los pares de los botones nuevos entran al chequeo de
  contraste.
- **ARCH-34 — `transition-(--token)` con un token shorthand.** Los `--transition-*` son
  shorthands completos (con duración), y esa utilidad de Tailwind escribe
  `transition-property`: la declaración es inválida y el navegador cae a `all`, así que el
  elemento anima todo. Se parece tanto a lo buscado que el boilerplate lo traía en siete
  lugares (login, not-found, sidebar); quedaron en `[transition:var(--token)]`. Los tokens
  shorthand se derivan de los estilos, no de una lista. De paso: el `<main>` del app-shell
  tenía `transition-[view-transition-name:main-content]`, que compila a
  `transition-property: main-content`; se quitó (el nombre ya lo pone el `style`).

- **Los campos de formulario tienen su partial.** `.field-label`, `.field-input` y sus
  estados salen de `_variables.scss` a `styles/components/_form-fields.scss`, y se suman
  `.field-input--valid`, `.field-hint`, `.field-error`, `.field-success` y `.section-title`,
  todos con tokens. La skill `form-ux` decía que hint y error «todavía no son globales» y
  pedía declararlos en cada componente; ya no hace falta.

- **El drawer pregunta antes de descartar.** `LayoutDrawerFacadeService.setCloseGuard()`
  registra una pregunta («¿descartar los cambios?»); la X, el backdrop y —nuevo— Escape
  pasan por `requestClose()`, que la respeta. `close()` sigue sin preguntar: es el cierre
  que decide el propio componente. La pregunta se descarta sola al cambiar de componente.
  `open()` acepta un ancho fijo (`width`, escritorio), y el 45 % / 400 px / 768 px salieron
  de GSAP a `layout-drawer-size.utils.ts`.
- **`ConfirmModalService.confirmWithReason()`** — confirmación con motivo obligatorio para
  acciones que quedan auditadas (anular, rechazar, dar de baja). Resuelve con el motivo o
  `null`; `accept()` no resuelve con un motivo bajo `minLength`.

- **`appScrollReveal` ya no deja contenido invisible.** Usaba ScrollTrigger, que calcula
  la posición de disparo una sola vez: si en ese momento el bento o el drawer todavía
  animaban, la posición quedaba vieja y el elemento se quedaba en `opacity: 0` hasta que el
  usuario scrolleara. Ahora es un IntersectionObserver, que mide de forma continua; sin
  observer disponible, el elemento se muestra.
- **Hover de cards con glow de marca.** Token `--card-shadow-hover-glow` (claro y oscuro);
  `addCardHover` lo usa y cae a `--card-shadow-hover` si un proyecto no lo define. Es un
  `rgba` del tono de marca: si cambiás `--ds-brand`, cambiá también este.

- **Primitivos de UI para acciones y listas.** `app-async-btn` (loading → éxito/error que
  vuelven solos a idle, con las clases `.btn-*` y anuncio para lectores de pantalla),
  `app-sort-header` y `app-sort-control` sobre `table-sort.utils.ts` (un solo ciclo de orden
  para toda lista, filas sin dato al final), `app-clear-filters-button`, `app-drawer-form`
  (el cuerpo canónico de un formulario en el drawer) y `[appModalFocus]` con
  `focus-trap.utils.ts` (el foco entra al modal, no sale con Tab y vuelve a quien lo abrió).
  `animateFormError()` se suma a GSAP. `appStableWidth` ya no revienta sin
  `ResizeObserver` (SSR, jsdom).

- **Campos de formulario listos.** `app-date-input` (fecha de calendario ISO con máscara
  dd/mm/aaaa), `app-email-input`, `app-phone-input` (prefijo de país, emite E.164) y
  `app-password-requirements` con `password-policy.utils.ts`. Todos usan las clases
  `.field-*` y esperan al blur para marcar error.
- **Contraseñas: mínimo 10, con letras y dígitos.** `supabase/config.toml` pasa de
  `minimum_password_length = 6` sin requisitos a `10` + `letters_digits`, para coincidir con
  `PASSWORD_MIN_LENGTH`. Es local: en el proyecto hospedado se fija en el dashboard.
  Un usuario existente con una clave más corta sigue entrando; el requisito aplica al fijarla.

### Antigravity: los mismos hooks, no una copia de ellos

`create-koa-agent` ofrece Antigravity junto a Cursor y Windsurf (`--with-antigravity`). A
diferencia de esos dos, Antigravity corre hooks, así que no recibe prosa sino el harness:
`.agents/hooks.json` manda cada llamada a `scripts/antigravity-bridge.cjs`, que la traduce al
payload de Claude Code y corre **los hooks que declara `.claude/settings.json`**. El puente no
tiene lista propia: agregar o quitar un hook ahí lo hace para los dos agentes, y no hay una
segunda fuente que se quede atrás. Si el puente mismo falla, deja pasar y lo dice por stderr;
un hook que bloquea sigue bloqueando. `additionalContext`, `SessionStart`, `UserPromptSubmit` y las
herramientas MCP no pasan por el puente (el Discovery Gate se levanta igual, leyendo un índice).

Las reglas y skills de Antigravity se generan desde `.claude/`. **ARCH-35** (`lint:arch`) marca
la que falta, la que quedó vieja y la que sobra; `npm run agents:sync` escribe lo que falta y lo
viejo, y deja los huérfanos para que alguien decida. Sin el adaptador, la regla no mira nada.

Las reglas no se copian byte a byte: Antigravity descarta en silencio la que no trae `trigger:`
y no entiende `paths:`, así que una copia lo dejaba sin ninguna. `architecture`,
`ai-readability` y `dates` van como `always_on`; las demás, como `model_decision` con una
descripción que dice cuándo abrirlas. `.claude/rules/` no cambia.

### Guardrails de QA: lo que vive fuera de `src/app`

El linter miraba el código de la app. Once reglas nuevas (ARCH-36 a ARCH-46) miran lo que
queda alrededor y se rompe sin que el build se entere:

- **Credenciales escritas** (ARCH-36). Una contraseña de prueba en una guía, un skill o un spec
  es una cuenta real. El propio skill `verify` traía una: ahora nombra `E2E_USER_PASSWORD`.
- **Tests que no corren** (ARCH-37). `.skip`, `xit`, specs excluidos de Vitest, `waitForTimeout`
  y `test.skip` en e2e, con trinquete. `.only` falla siempre: apaga el resto del archivo con el
  runner en verde.
- **La base** (ARCH-38 a 41). Edge function que no comprueba a quien la llama; migración que cambia una
  política o define `SECURITY DEFINER` sin un test SQL que la nombre; dos migraciones con la
  misma versión; `DROP`/`RENAME`/cambio de tipo sin expand/contract. Las de migraciones rigen
  para las posteriores a las iniciales de Koa.
- **Patrones de Facade y de `shared/`** (ARCH-42 a 44). Guard de orden ante una señal de alcance
  (las declara el proyecto en `facades.scopeSignals`; sin lista no mira nada), SWR en un
  `initialize()` propio, y el rol de los componentes de `shared/`: un Dumb no inyecta Facades,
  un **organismo** (el drawer que se abre con `open()` y no puede recibir `input()`) inyecta el
  de su dominio si un humano lo declara en `shared-organisms.allowlist.json`. El guard de
  escritura lee ese mismo archivo, y ya no bloquea `LayoutDrawerFacadeService`, que es plomería
  de UI.
- **Catálogos** (ARCH-45 y 46). `docs/PATTERNS.md` dice de qué implementación partir por
  arquetipo; `docs/HARNESS-SCOPE.md` clasifica cada regla, antipatrón y skill como `blueprint`,
  `mixto` o `proyecto`. Los dos son del proyecto: el CLI los siembra y Inject Only no los pisa.

**Preset `b2b-app`** (ARCH-47). En una app de gestión, toda página de `features/` llena la
ventana y scrollea por dentro de su celda principal. Es opcional: `--preset b2b-app` o la pregunta
del prompt, guardado en `blueprint.json` → `presets`. Sin él no cambia nada, para no forzar el
patrón en apps editoriales o de consumo. Inject Only puede activarlo, nunca apagarlo en silencio.
El dashboard del boilerplate es una vitrina del bento y viene declarado como excepción.

Las excepciones van con su motivo en `scripts/lib/qa-guardrails.allowlist.json`; una excepción
que deja de ser verdad también falla. Los trinquetes no traen línea base: tolerancia cero hasta
`npm run lint:arch -- --update-qa-baseline`.

### Los índices se sincronizan solos

**`sync-check` corre el auto-indexer en vez de pedirle al agente que lo haga.** Al terminar de
responder, si la sesión escribió código, el hook corre `scripts/indices-sync.js` y el cierre
sigue. Si algún índice cambió, te lo dice en una línea. El agente ya no gasta una ronda (ni una
llamada a `index-syncer`) en un paso mecánico.

**Y deja de frenar el cierre en bucle.** Tras un refactor que no cambiaba ningún índice, el hook
salía en 2 en cada cierre, y correr el script que pedía no lo apagaba (`HUE-035`).

`index-syncer` y `/sync-indices` quedan para lo que el código no puede contar: `LAYOUTS.md` y
`ANTI-PATTERNS.md`. Antes de commitear un componente o facade nuevo sigue haciendo falta
`npm run indices:sync`, porque `spec-diff-check` mira el índice en ese momento.

**Nadie más le pide al agente que edite los índices a mano.** El encabezado de ocho de ellos
seguía ordenando «DEBE usar sus herramientas de escritura para agregar…» —el de `COMPONENTS.md`,
además, en cada sesión: lo inyecta Session Start—, y lo mismo repetían dos reglas, una skill, la
tabla de `/plan` y tres mensajes de los hooks. Ahora dicen para qué sirve el índice y quién lo
regenera.

**`STORES.md` se genera de verdad.** Figuraba entre los 13 automáticos y ningún script lo
escribía; ahora lista los `signalStore()` de `core/state/` con su estado, sus computed y sus
métodos (`HUE-036`).

**El índice ya no lista lo que solo está en un comentario.** Los nombres salían de buscar en el texto, y
el ejemplo de `BaseFacade` figuraba como un `ProductosFacade` de verdad. Ahora salen del código, con los
nombres que ve la plantilla. `STYLES.md` muestra el valor de cada token en los dos temas; mostraba solo
el oscuro (`HUE-051`).

**La sesión nombra lo que no le entra.** Session Start corta cada índice para no llenar el contexto, y el
agente leía la mitad como si fuera todo: de veinte componentes veía cinco, y de los Facades del proyecto
ninguno. Ahora lo que queda afuera va por su nombre (`HUE-050`).

**La lista de `generate feature` ya no se queda en 1.000 filas.** Supabase corta ahí sin avisar: con 2.500, la
pantalla decía «1000 en total» y el buscador no encontraba lo demás. Ahora trae todas y dibuja de a 100, con
«Mostrar más». **Las listas que ya generaste siguen igual: mirá el paso 41 de la migración** (`HUE-079`).

**`lint:arch` ya no aprueba lo que no miró.** En un workspace con `projects/`, o con pantallas fuera de `core/`,
`features/`, `shared/` y `layout/`, decía que el proyecto cumplía sin abrirlas. Ahora las nombra (`HUE-080`).

**Dos personas que editan el mismo registro ya no se pisan.** Ganaba la última en guardar y las dos veían «Se guardó».
Ahora la segunda lee que alguien lo cambió, y el formulario conserva lo que escribió. La tabla necesita `updated_at` con un
trigger: el generador imprime el SQL (`HUE-086`).

**Un build de producción sin las claves de Supabase frena en CI.** Terminaba bien, y la app publicada no abría
(`HUE-081`).

### Correcciones que cambian comportamiento

- **`--no-supabase` y `--no-primeng` se rechazan en un proyecto nuevo**, también desde `koa-config.json`: creaban uno
  que no compila. En Inject Only siguen valiendo (`HUE-053`).
- **El CLI para con lo que no entiende**: una opción mal escrita, dos nombres, `--type` sin valor. Antes seguía de
  largo. Y ahora atiende `create-koa-agent mi-app`, `--help` y `--version` (`HUE-082`).
- **Una lista y una ficha del mismo dominio conviven.** `--type detail` escribe `<dominio>-detail.facade.ts` y
  `<dominio>-detail-form.component.ts`, y usa el Repository que ya esté. Antes daba conflicto (`HUE-082`).
- **La CSP de un proyecto nuevo** permite `blob:` en imágenes, audio y video, y Storage. Lo externo sigue cerrado, y
  `docs/TECH-STACK-RULES.md` dice qué agregar para cada caso. El tope de tamaño pasa a 1,2 MB de aviso y 2 MB de error
  (`HUE-083`).
- **El Architect Guard mira la ruta desde la raíz del proyecto.** Con el proyecto en una carpeta `shared/`, bloqueaba
  código correcto (`HUE-084`).
- **La campana nace sin notificaciones.** Traía tres de ejemplo, que veía cualquiera (`HUE-085`).
- **La letra de Koa vuelve a cargar.** Los proyectos creados desde el 13 de abril de 2026 piden Bricolage Grotesque y muestran
  la del sistema. Ahora viene en el proyecto, sin pedirle nada a Google (`HUE-089`).
- **Sin mouse y con lector de pantalla.** El foco vuelve a la campana al cerrar las notificaciones con Escape, y tocar el nombre
  de un campo de fecha, correo o teléfono lleva al campo. También se corrigieron tres nombres y un contraste (`HUE-087`).

- **El `spec-gate` ya no confunde el placeholder con un plan.** `/spec-new` crea `plan.md` con
  una línea de placeholder, y el gate solo preguntaba si el archivo existía: justo después de
  `/spec-new`, «la spec no tiene plan» no podía salir nunca.
- **El «AC verifier (Haiku)» no existía.** La skill `sdd` y dos plantillas lo describían como
  un hook de `Stop` cableado en `settings.json`, y ahí no había nada. Los AC los verifica
  `/spec-verify`, corrido por el agente principal, y los firma el humano.
- **`HOOKS-SYSTEM.md` describía `sync-check` como un hook `prompt` evaluado por Haiku.** Es un
  hook de comando desde que lo reemplazó; el documento seguía contando el viejo. También decía
  que `spec-reflection` calla sin casillas marcadas, que dejó de ser cierto con `HUE-004`.
- **`generate feature` ya no se presenta como «vertical slice».** Escribe todas las capas de un
  feature de una vez: es el andamio, no un slice de entrega.
- **`bash-guard` bloqueaba comandos legítimos.** La redirección se buscaba con `>\s*.*src/app/…`:
  el `>` de `2>&1` «alcanzaba» una ruta de otro comando de la línea, y `npm run lint 2>&1 &&
  npx vitest run src/app/x.spec.ts` quedaba bloqueado. Ahora el destino de `>` es un solo
  token, que no cruza `;`, `|` ni `&`. Y `tee src/app/foo.ts`, que escribe sin `>`, pasaba:
  ahora se bloquea.
- **`bash-guard` dejaba pasar un destino relativo.** Buscaba `src/app/` en el texto, así que
  `cd src/app && cat > core/x.ts` creaba código sin que ningún guard lo viera. Ahora resuelve cada
  archivo contra la carpeta donde corre su comando, también en `tee`, `touch`, `cp`, `mv` y `rm`, y te
  dice qué ruta encontró. Decidir sobre la ruta destraba lo que frenaba de más:
  `rm -rf dist && cd src/app && …`, o copiar un archivo de `src/app` a otro lado. Y protege
  `.claude/hooks/` y `settings.json` de cualquiera de esos comandos, no solo de `>` (`HUE-043`).
- **`text-brand`, `bg-brand` y `badge-brand` no pasaban AA.** Apuntaban a `--ds-brand`
  (sky-500, 2.77:1 sobre blanco). Ahora usan `--brand-strong` (sky-700 en claro, sky-400 en
  oscuro) y `--brand-strong-text` encima; `contrast-check` (ARCH-25) los verifica en los dos
  temas. `--ds-brand` queda para iconos, bordes y acentos, donde no hay texto que leer.
- **La documentación recomendaba clases que no existen.** `text-primary`, `text-muted`,
  `bg-surface-elevated`, `<skeleton-block>` y `app-kpi-card-skeleton` no generan nada; las
  reglas, índices, adaptadores y skills ahora dicen `text-text-*`, `bg-elevated`,
  `<app-skeleton-block>` y `<app-kpi-card [loading]="true">`. `form-ux` ya no pide copiar
  `.field-input`/`.field-label` al SCSS del componente, y usa `--invalid`, que es el
  modificador global (`--error` no existía).
- **`generate feature` escribía clases que no existen, y ARCH-08 las recomendaba.** Las pantallas
  generadas usaban `text-muted`, `text-primary` y `text-secondary`, que no generan CSS, y el
  mensaje que recibe el agente cuando pone un color a mano le sugería esas mismas. Ahora dicen
  `text-text-*`, y un test lo verifica.
- **El listado de `generate feature` no compilaba, y sus tests fallaban.** Usaba
  `<skeleton-block>`, que no existe, y pasaba `ariaHidden="true"` —texto— a un input booleano:
  `ng build` fallaba en un proyecto recién creado. El spec del repository, en los tres tipos,
  sustituía un provider con el TestBed ya instanciado, así que «corre los tests base» daba rojo.
  Y `appBentoGridLayout` y `pInputText` se usaban sin importarlos, que Angular ignora en
  silencio. Un test contrasta ahora las plantillas con los componentes del boilerplate.
- **Un proyecto nuevo commiteaba `.env`.** `ng new` crea su propio `.gitignore` y el CLI respeta
  lo que ya existe, así que el de Koa no llegaba nunca: `.env`, `context/` (que en su cabecera
  dice «privado — gitignored»), `.claude/temp/` y el código de autor quedaban a la vista de git.
  Ahora se le agregan al de `ng new`, y `.claude/.gitignore` cubre el estado del harness también
  en Inject Only. `indices/` y `.mcp.json` dejaron de ignorarse: sin índices, un clon no pasa el
  linter ni el Discovery Gate.
- **Un proyecto nuevo no podía correr `npm ci` ni instalar otra librería.** Koa instalaba Vitest
  sin fijar versión. Desde que salió la 5, en septiembre, `@angular/build` 21 —que declara
  `^4.0.8`— chocaba con ella (`ERESOLVE`): el scaffold terminaba bien y fallaba la siguiente
  instalación, la del CI incluida. Ahora es `~4.0.18`. Por lo mismo, `--with-ngrx-signals`
  abortaba el scaffold: bajaba NgRx 22, que pide Angular 22.
- **Un proyecto nuevo no pasaba sus propios chequeos.** `npm run typecheck` daba seis errores en
  dos specs del boilerplate (y uno más en el store de ejemplo de NgRx), `test:coverage` fallaba porque faltaba `@vitest/coverage-v8`, y
  `smoke:scripts` se corría a sí mismo y no terminaba nunca. Una prueba de integración crea un
  proyecto con dependencias y le pasa todo eso.
- **Los índices nacen poblados.** Salían con «sin entradas auto-detectadas»: la primera sesión
  leía que no había utilidades ni directivas, con el boilerplate lleno de ellas. El CLI corre
  `indices:sync` al terminar.
- **El linter dejaba de mirar el contraste sin avisar.** El hook que formatea al editar pasa
  `[data-mode="dark"]` a comillas simples y ARCH-25 solo entendía las dobles: bastaba tocar un
  token para apagarla, con «0 advertencias» al final. Ahora entiende las dos, y si no puede leer
  los tokens lo advierte.
- **El código nace con el formato del proyecto.** 109 de los 153 archivos de `src/` no cumplían el
  `.prettierrc`, así que el primer cambio reescribía el archivo entero: el diff se llenaba de
  comillas y la edición siguiente del agente no encontraba su texto.
- **Inject Only borraba los permisos que habías aprobado.** Pisaba `.claude/settings.local.json`,
  donde Claude Code los guarda, y ese archivo suele estar fuera de git. Ahora solo lo crea si falta
  (`HUE-045`).
- **`ARCH-12` se esquivaba con un salto de línea.** El guard buscaba `.db.from(` en una sola línea, y
  Prettier la parte: la consulta directa desde un Facade pasaba.
- **`A11Y-01` proponía dos salidas que no servían.** Una no compilaba y la otra no desbloqueaba. Ahora
  pide decir qué es el icono: `[ariaHidden]="true"` si es decorativo, `[ariaHidden]="false"
  ariaLabel="…"` si significa algo.
- **El commit no exigía registrar las facades de dominio.** `spec-diff-check` solo miraba
  `core/services/`, y `generate feature` las crea en `core/facades/`.
- **Los ejemplos que copia el agente ahora funcionan.** `facades.md`, `swr-pattern.md` y `models.md`
  consultaban la base desde el Facade con `supabase.client`, que no existe y que `ARCH-12` prohíbe; el
  rollback llamaba a `inject()` dentro del `catch` y lanzaba su propio error. También se corrigieron
  nombres de PrimeNG que cambiaron (`p-select`, `p-datepicker`, `p-tabs`), iconos e inputs que no
  existen, y la receta de multi-marca, que dejaba los botones celestes.
- **`/spec-new` le daba el ID `0001` a todas las specs.** Buscaba el último ID en una carpeta y las
  creaba en otra. Cuatro comandos SDD apuntaban a una ruta que no existe.
- **`arch-auditor` no veía los errores de tipos de los tests.** Solo compilaba la app; ahora corre
  `npm run typecheck`.
- **«Mecanizada» no quiere decir que la regla entera esté cubierta.** `.claude/CLAUDE.md` decía que un
  hook o el linter la bloquea; bloquea los códigos que nombra su frontmatter, y nada más (`INC-028`).
- **`lint:arch` veía una contraseña en la caché de los índices.** Pasaba solo mientras el proyecto
  no tenía git: ARCH-36 recorría también `.claude/temp/`.
- **Los íconos se registran en `LucideAngularModule.pick()`.** Reglas, skills y comentarios
  mandaban a `provideIcons()`, que `lucide-angular` no tiene. Y las etiquetas de KPI usan
  `.micro-label`: `.kpi-label` es un alias deprecado.
- **El visor de documentos confiaba en cualquier dirección.** `| safe: 'resourceUrl'` acepta ahora solo
  archivos de Supabase Storage, de tu app o un `blob:`; un `javascript:` guardado en una columna queda en
  blanco. Los modos `'html'`, `'script'`, `'style'` y `'url'` ya no existen: apagaban la protección de
  Angular (`HUE-056`).
- **El chequeo de pantalla completa de `verify` no podía fallar.** Medía el scroll del documento, que en
  el marco nunca se mueve. Ahora mide el del contenido (`DEC-010`).
- **Los ejemplos de la documentación se compilan.** Una prueba de integración pasa los bloques de reglas,
  skills y README por el compilador de Angular: varios usaban inputs o clases que no existen (`HUE-057`).
- **`generate feature` consultaba una tabla con guiones.** Con `ordenes-compra` escribía
  `.from('ordenes-compra')`; ahora es `ordenes_compra`.
- **El Approval Gate no miraba dentro de los scripts.** Bloqueaba `supabase db reset` y dejaba pasar
  `npm run supabase:reset`. Ahora los abre, y conoce la CLI 3: suma `migration down`, el SQL destructivo
  por `db query` y los cambios al proyecto alojado (`config push`, `secrets set`, borrar funciones o
  ramas). Probar en la base local queda libre (`HUE-062`).
- **Los hooks ponían la fecha de UTC.** En América, un hotfix cerrado a la noche quedaba con la fecha del
  día siguiente (`HUE-063`).
- **Las guías de Cursor, Windsurf y Copilot habían quedado viejas.** Hablaban de un linter de 28 reglas, que
  son 55, y las de Cursor y Windsurf mandaban a escribir los índices a mano: `npm run indices:sync` borra lo
  que se escribe entre sus marcadores. En `AGENTS.md` faltaba el juez de seguridad (`INC-032`).
- **`lint-arch-wrapper` truncaba el reporte en CI.** `process.exit(1)` cortaba el proceso con
  la salida aún en buffer; ahora usa `process.exitCode`. Y `styles.scss` tenía el `@use` de
  `animations` duplicado.

### Migración

1. Reinyectá el harness (`npx create-koa-agent` → Inject Only).
2. Si una spec **activa** tiene más de una historia, o un `tasks.md` por fases de capa, el
   `spec-gate` va a bloquear sus escrituras: dejá la primera historia, mandá las demás al
   backlog con `/backlog`, y regenerá las tareas con `/spec-tasks`. Las specs `done` y
   `archived` no se juzgan.
3. En `specs/ROADMAP.md`, agregá la sección `## Historias` de
   `.claude/skills/sdd/templates/ROADMAP.md` (`/backlog` la crea si falta) y renombrá la tabla
   «Backlog» a «Specs escritas, sin activar», que es donde ahora escriben `/spec-new` y
   `/assign-claim`.
4. Inject Only no reescribe `package.json`. Reemplazá el script `claude:tdd` por:
   `claude -p "Ejecuta las pruebas unitarias (npm run test:ci). Si fallan, corrige el código de producción hasta que pasen. Los tests son el contrato: no los edites. Si uno parece estar mal, detente y explica por qué." --allowedTools Read Glob Grep Edit "Bash(npm run test:ci)" --disallowedTools "Edit(**/*.spec.ts)" --max-turns 25`
5. Desde ahora, un commit del agente con más de 400 líneas de código de producto se bloquea.
   Si es una unidad de verdad (un renombre mecánico), hacelo vos desde la terminal.
6. El boilerplate no se reinyecta. Para el contraste de marca, agregá `--brand-strong` y
   `--brand-strong-text` a `:root` y `[data-mode="dark"]` en `_variables.scss` (valores en el
   boilerplate), y en `tailwind.css` apuntá `--color-brand`, `--color-brand-text` y el `color`
   de `badge-brand` a ellos. En `styles.scss`, borrá el segundo `@use "./styles/animations"`.
7. El boilerplate tampoco trae solos los utils nuevos ni ARCH-32/33. Para adoptarlos, copiá
   `core/utils/{app-time,db-error,paged-fetch}.utils.ts`, `shared/pipes/app-date.pipe.ts`,
   `scripts/lib/date-discipline.js` (+ su allowlist) y el bloque ARCH-32/33 de
   `scripts/architect.js`, y fijá `APP_TIME_ZONE`. Si tu código usaba `ErrorDeBd` o
   `mensajeSeguroDeBd`, renombralos a `DbError` y `toSafeDbMessage`. El linter va a marcar
   las fechas existentes: corregilas o declaralas en el allowlist con su motivo.
   `generate feature` ahora importa `db-error.utils.ts`: si el tuyo no está al día, lo que genera
   no compila. Los Repository que ya generaste no cambian solos y siguen escondiendo fallas:
   envolvé sus lecturas con `assertReadOk`, y escribí `update` y `remove` como muestra «Patrón de
   query» en `.claude/rules/database.md`.
8. Para los botones, copiá los tokens `--btn-*` / `--state-error-strong*` de `:root` y los
   `@utility btn-*`, `btn-sm` y `tap-area` de `tailwind.css`, y cambiá `--btn-secondary-text` a
   `var(--brand-strong)`. Para ARCH-34, copiá `scripts/lib/transition-shorthand-tokens.js` y el
   bloque ARCH-34 de `scripts/architect.js`, y reemplazá `transition-[var(--transition-X)]` /
   `transition-(--transition-X)` por `[transition:var(--transition-X)]`.
9. Para los campos, copiá `src/styles/components/_form-fields.scss`, sumá su `@use` en
   `styles.scss`, borrá el bloque «Campos de formulario» de `_variables.scss` y las copias
   locales de `.field-hint` / `.field-error` / `.section-title` en tus componentes.
10. Drawer y confirmación: copiá `layout-drawer.service.ts`, `layout-drawer.facade.service.ts`,
    `confirm-modal.service.ts` (con sus specs), `core/utils/layout-drawer-size.utils.ts`, y en
    `layout-drawer.component.ts` hacé que `close()` llame a `requestClose()` y pase
    `drawer.width()` a `animateLayoutDrawerEnter()`. Si tu modal de confirmación es propio,
    sumale el campo de motivo (`config().reason`, `setReason()`, `reasonValid()`).
11. Para `appScrollReveal`, seguí el paso 44. Agregá `--card-shadow-hover-glow` a `:root` y `[data-mode="dark"]` con el tono de tu marca.
12. Los primitivos son archivos nuevos: copiá las carpetas de `shared/components/`
    (`async-btn`, `sort-header`, `sort-control`, `clear-filters-button`, `drawer-form`),
    `core/utils/{table-sort,focus-trap}.utils.ts`, `core/directives/modal-focus.directive.ts`
    y registrá `LoaderCircle` y `ArrowUpDown` en `app.config.ts`.
13. Los campos (`date-input`, `email-input`, `phone-input`, `password-requirements`) y
    `core/utils/password-policy.utils.ts` también son nuevos. Si los adoptás, alineá la
    política de contraseñas de Supabase (local y hospedado) con `PASSWORD_MIN_LENGTH`.
14. Para Antigravity en un proyecto existente, corré el paso 37 con `--with-antigravity`: lo que ya tengas en
    `.agents/` queda. Alcanza con la primera vez: las actualizaciones siguientes lo ponen al día solas.
    Si tenías `.agents/rules` enlazada a `.claude/rules` y ya lo habías instalado, tus reglas de `.claude/` perdieron
    su `paths:` y Claude Code las carga todas siempre: recuperalas del commit anterior.
15. Para los guardrails de QA, copiá de `scripts/lib/` los módulos `versioned-credentials`,
    `test-discipline`, `pattern-guards`, `shared-roles` y `harness-scope`, los dos allowlists
    (`qa-guardrails.allowlist.json`, `shared-organisms.allowlist.json`) y el bloque ARCH-36…46
    de `scripts/architect.js`. Inject Only ya trae `docs/PATTERNS.md` y `docs/HARNESS-SCOPE.md`
    si no existían: agregá las filas de tus reglas y skills propias, y reemplazá las referencias
    del boilerplate por las de tu proyecto. En `qa-guardrails.allowlist.json`, fijá
    `permissionMigrations.after` y `destructiveMigrations.after` en tu última migración actual.
    Si la primera corrida encuentra deuda que vas a pagar después, regístrala con
    `npm run lint:arch -- --update-qa-baseline`; si un componente de `shared/` es un organismo,
    declaralo con su motivo.
16. Para el preset de app de gestión, agregá `"presets": ["b2b-app"]` a `blueprint.json` (o
    corré Inject Only y respondé que sí) y copiá el bloque `appLike` de
    `qa-guardrails.allowlist.json`. La primera corrida va a marcar cada página que todavía no es
    de pantalla completa: convertila, o declarala en `appLike.exceptions` con su motivo.
17. Si usás NgRx Signal Store, copiá `scripts/indices-sync.js` para que `STORES.md` se llene.
18. Si ya creaste features con `generate feature`: en `*.repository.spec.ts`, el tercer test llama
    a `overrideProvider` después de inyectar y falla; usá el mock del `beforeEach`. En los listados,
    cambiá `<skeleton-block>` por `<app-skeleton-block>` y quitale `ariaHidden="true"` a `<app-icon>`.
19. Agregá `.env`, `.env.*`, `!.env.example` y `context/` a tu `.gitignore` (para compartir lo
    aprendido, mirá el paso 43), y sacale `indices/` y `.mcp.json` si los tiene.
    `.claude/.gitignore` llega con Inject Only. Si git ya los seguía:
    `git rm -r --cached .claude/temp .claude/logs .claude/author.local.json`. Y si alguna vez
    commiteaste un `.env`, rotá esas claves: borrarlo no las saca del historial.
20. Si `npm ci` falla con `ERESOLVE` por `vitest`, corré
    `npm install -D vitest@~4.0.18 @vitest/coverage-v8@~4.0.18`. Para que `typecheck` pase, cambiá
    `vi.fn<[], Promise<string[]>>()` por `vi.fn<() => Promise<string[]>>()` en
    `base.facade.spec.ts`, y `return pending(…)` por `throw new Error(…)` en
    `notifications.service.spec.ts`. Y copiá `scripts/architect.js` con
    `scripts/lib/versioned-credentials.js` y `scripts/lib/smoke-scripts.js`.
21. Copiá `scripts/architect.js` con `scripts/lib/contrast-check.js` y
    `scripts/lib/provocacion.js`. Después corré `npx prettier --write src` y commitealo solo: es
    un diff grande y puro formato, que si no vas a ir pagando archivo por archivo.
22. Corré Inject Only para que los hooks no se apaguen con un `cd`. Si no querés pisar tu
    `settings.json`, copiá `.claude/hooks/` y `.claude/scripts/post-edit.js`, y cambiá cada
    `node .claude/…/x.js` por `node "${CLAUDE_PROJECT_DIR}/.claude/…/x.js"` (en el JSON, con las
    comillas escapadas). A un hook propio agregale además `require('./lib/raiz.js').entrar();`
    como primera línea.
23. Si tenés un plan a medio hacer, movelo para que los hooks lo sigan viendo:
    `mkdir -p tmp && mv .claude/temp/task-spec-*.md tmp/`. Si una skill o un hook tuyo lee
    `.claude/temp/review-diff.patch`, apuntalo a `tmp/review-diff.patch`.
24. Copiá `core/facades/base.facade.ts` con su spec, y de `scripts/` los archivos `architect.js`,
    `lib/pattern-guards.js` y `lib/provocacion.js`. En cada Facade que filtre por sede, período o
    tenant, agregá `queryKey()` y quitá el guard que tuviera en `fetchData()`. En las pantallas donde
    se decide con esos datos, mostrá el aviso de `refreshFailed()` (ejemplo en `swr-pattern.md`). Hasta
    que copies `base.facade.ts`, las reglas nuevas hablan de dos miembros que tu clase no tiene.
25. En los Facades que ya tenés, agregá `finally { void this.refreshSilently(); }` a cada escritura y
    cambiá `?? []` por `?? null` al tocar `_data`. En los repositories, que `findById()` no se trague
    el error (`assertReadOk`) y que `update()` y `remove()` usen
    `assertWriteOk(… .select('id'), { requireRows: true })`. En los formularios de `generate feature`,
    cambiá `facade.isLoading()` por una signal `isSaving` propia. El ejemplo completo está en
    `swr-pattern.md`, o generá una feature de prueba y copiá de ahí.
26. Para la sesión, corré `npm install @supabase/supabase-js@^2.119` (antes, cerrar sesión sin red la
    dejaba guardada) y copiá con sus specs: `core/services/{auth.facade,page.service,supabase.service}.ts`,
    `core/repositories/profiles.repository.ts`, `core/guards/`, `core/interceptors/auth.interceptor.ts`,
    `core/auth/`, `core/utils/{auth-errors,auth-notices}.utils.ts` y `features/auth/`. Sumá la ruta
    `reset-password` a `app.routes.ts`, el menú del avatar a `topbar.component.ts` y la línea de
    `auth-notices.utils` a `core/utils/index.ts`. En Supabase, poné la dirección de tu app en
    Authentication → URL Configuration → Site URL, y en local en `site_url` de `supabase/config.toml`:
    si no coincide, el enlace de recuperar no abre la pantalla. Si solo querés lo urgente, copiá
    `auth.interceptor.ts` y `provide-core-auth.ts`, y declará tus otras API en `tokenOrigins`.
27. Para PrimeNG y los estilos, copiá `core/config/` y, en `app.config.ts`, reemplazá lo que le pasás a
    `providePrimeNG()` por `PRIMENG_CONFIG`. Copiá `src/tailwind.css`, `src/styles.scss` y, de
    `src/styles/`, `vendors/_primeng-overrides.scss`, `components/_form-fields.scss` y
    `tokens/_variables.scss` (con tus colores: si cambiaste tokens, fusioná en vez de pisar). Después
    probá sacar los `appendTo="body"` y los estilos con que le devolvías bordes a PrimeNG: ya no hacen
    falta. Y buscá utilidades puestas sobre `.card` o `.field-*`, que ahora sí se aplican.
28. Para los componentes, copiá con sus specs: de `shared/components/`, `kpi-card`, `drawer`,
    `drawer-form`, `tabs`, `section-hero`, `empty-state` y `alert-card`; de `layout/`,
    `confirm-modal.component.ts` y `layout-drawer.component.ts`; de `core/services/`, `confirm-modal`,
    `modal-overlay`, `layout-drawer`, `layout-drawer.facade`, `theme` y `motion` (paso 44); de
    `core/directives/`, `click-outside`, `modal-overlay` y `search-shortcut`; y
    `core/models/section-hero.model.ts`, `core/guards/drawer-changes.guard.ts`, `core/pipes/safe.pipe.ts`
    y `core/utils/{color-mode,number-format,subnav-tier}.utils.ts`, con sus dos líneas nuevas en
    `core/utils/index.ts`.
    - Poné `<app-confirm-modal />` en `app.component.ts`, y en `app.routes.ts`,
      `canActivateChild: [drawerChangesGuard]` en la ruta del marco. En `app.config.ts`, creá
      `ThemeService` al arrancar, como el del boilerplate.
    - En `index.html`, sumá a la Content-Security-Policy
      `frame-src 'self' blob: https://*.supabase.co http://localhost:54321 http://127.0.0.1:54321;`.
    - Lo que cambió de nombre o ya no está: `cycleColorMode()` es `toggleColorMode()`;
      `animateThemeChange()` y `animateThemeToggleIcon()` no existen; `| safe: 'html'` es
      `[innerHTML]`; `SectionHeroKpi` no tiene `icon`.
29. Para el marco, copiá juntos `layout/{app-shell,sidebar,topbar,notifications-panel,account-drawer}.component.ts`,
    `core/directives/page-scroll.directive.ts`, `core/services/{menu-config,supabase}.service.ts` (con tus
    entradas de menú), `core/services/auth.facade.ts`, `core/utils/auth-errors.utils.ts` y
    `src/styles/layout/{_bento-grid,_page-shell}.scss`. El alto sale ahora de `100cqh`: si escribiste
    `calc(100vh - …)` o `--app-shell-offset`, cambialo. Sacá de tus páginas el `padding` exterior, que ya
    lo pone el marco; adentro, las clases `page-*` dejaron de agregarlo.
30. Si seguís con el dashboard del boilerplate, copiá `features/dashboard/`,
    `core/facades/dashboard.facade.ts` y `core/models/ui/dashboard.model.ts`, y borrá su entrada de
    `appLike.exceptions`: una excepción que ya no hace falta frena el linter. Las features que generaste
    siguen andando; para darles el acabado nuevo, generá una de prueba y copiá de ahí.
31. Para el linter y los índices, copiá todos los `.js` y `.mjs` de `scripts/` y de `scripts/lib/`:
    reemplazan las copias sueltas de los pasos anteriores. Los `.json` de `scripts/lib/` son tus
    excepciones: no los pises, sumales lo que les falte (`bento-classes.allowlist.json` trae clases nuevas).
    ARCH-25 puede marcar tu degradado de marca: oscurecelo hasta que el blanco se lea. Terminá con
    `npm run indices:sync`. `indices/LAYOUTS.md` no se pisa: si no lo editaste, copiá el nuevo.
32. Los perfiles, **antes que todo lo demás**. Creá una migración nueva, por ejemplo
    `supabase/migrations/20261226120000_auth_profiles_privados.sql`, con esto. Sirve en un proyecto de
    Supabase viejo o nuevo y se puede correr dos veces. Probala con `npx supabase migration up`, y después
    aplicala al proyecto alojado:

    ```sql
    -- spec:
    --   tables_modified: [profiles]
    --   columns_added: []
    --   breaking: true
    --   description: "Cada persona lee solo su perfil, y nadie se cambia el rol"
    -- /spec
    CREATE SCHEMA IF NOT EXISTS private;
    GRANT USAGE ON SCHEMA private TO authenticated, service_role;

    CREATE OR REPLACE FUNCTION private.current_user_role() RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
    AS $$ SELECT role FROM public.profiles WHERE id = (SELECT auth.uid()); $$;
    REVOKE EXECUTE ON FUNCTION private.current_user_role() FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, service_role;

    REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
    GRANT SELECT, UPDATE (display_name, avatar_url) ON TABLE public.profiles TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO service_role;

    DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
    DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
    CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
      FOR SELECT TO authenticated
      USING ((SELECT auth.uid()) = id OR (SELECT private.current_user_role()) = 'admin');

    DROP POLICY IF EXISTS "profiles_insert_via_trigger_only" ON public.profiles;
    DROP POLICY IF EXISTS "profiles_admin_update_role" ON public.profiles;
    DROP POLICY IF EXISTS "profiles_update_own_safe" ON public.profiles;
    DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
    CREATE POLICY "profiles_update_own" ON public.profiles
      FOR UPDATE TO authenticated
      USING ((SELECT auth.uid()) = id)
      WITH CHECK ((SELECT auth.uid()) = id AND role = (SELECT private.current_user_role()));
    ```

    - Si tu app le muestra a alguien datos de otra persona (una lista de usuarios, quién creó algo), va a
      dejar de verlos: sumá una policy que diga quién ve a quién. Si un admin cambiaba roles desde la app,
      pasalo a una edge function.
    - Si escribiste otras policies de lectura sobre `profiles`, siguen valiendo: se suman, y gana la más
      abierta.
    - Copiá `supabase/tests/database/profiles.test.sql`, agregá el número de tu migración en su primera
      línea (lo pide ARCH-39) y corré `npx supabase test db`.
33. La CLI de Supabase y su configuración: `npm i -D supabase@^3`. Si tenés `config.jsonc` y `config.toml`,
    la CLI usa el primero: dejá uno. `npx supabase config validate` dice qué cambiar, y el de Koa está en
    `templates/supabase/config.toml`; no pongas `auto_expose_new_tables = false` hasta que todas tus tablas
    tengan su `GRANT`. Copiá `templates/supabase/gitignore.template` como `supabase/.gitignore`. En
    `package.json`, `supabase:diff` pasa a ser `supabase db diff`, y se suma
    `"supabase:test": "supabase test db"`.
34. Las reglas de la base llegan con el paso 31. En `qa-guardrails.allowlist.json` agregá `sqlPermissions`,
    como el del boilerplate, con `after` en tu última migración: las reglas miran de ahí en adelante. Para lo
    anterior, corré una vez `npx supabase issues --type security`. Si activaste Realtime para una tabla desde
    el panel, ARCH-49 la va a marcar: escribilo en una migración, con el bloque que trae la skill
    `supabase-data-model`.
35. Las reglas de pantallas y código también llegan con el paso 31. En `qa-guardrails.allowlist.json`
    agregá `sanitizer`, como el del boilerplate, y declará ahí cada archivo que se salte el sanitizador a
    propósito, con su motivo. Después:
    - Los grises pasan a tokens: `text-gray-500` es `text-text-muted`, `bg-gray-100` es `bg-subtle` y
      `border-gray-200` es `border-border-subtle`.
    - El `effect()` de un Facade va al constructor de la pantalla. Con dos `<ng-content>` iguales, dejá uno
      dentro de un `<ng-template>` y dibujalo donde haga falta con `[ngTemplateOutlet]`.
    - Cuando solo queden ARCH-50 y ARCH-53, registrá una vez lo que ya tenés:
      `npm run lint:arch -- --update-ds-baseline`. De ahí en adelante se frena lo que se sume.
36. Las funciones. Para que las de SQL nazcan cerradas, creá una migración con su bloque `spec` y estas dos
    líneas. No cambian las que ya tenés; de ahí en más, la que use la app, una policy o una edge function
    necesita su `GRANT EXECUTE`:

    ```sql
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
    ```

    Para las del servidor, copiá `test-discipline.js` y `edge-functions.js` juntos, que ya vienen con el paso 31.
    Si ARCH-55 marca una ruta, empezá por ahí: probá mandarle `carpeta/../otra/archivo` y mirá qué contesta.
    Si ARCH-54 marca un archivo, arreglalo **antes** de apagarle `verify_jwt` a su función: ahí es cuando queda
    abierto. Y no cuentes con `verify_jwt` para dejar afuera a quien no inició sesión: la clave pública de la app
    lo pasa. Lo que cierra una función es que compruebe a quien llama (ARCH-38).
37. Corré Inject Only desde un clon de este repo con todo su historial (`git pull`, sin `--depth`) y revisá
    con `git diff` lo que unió. Si ya lo habías corrido desde `master`, mirá que `.claude/settings.json` no haya
    recuperado un hook que habías sacado ni perdido un ajuste tuyo. Después corré `npm run claude:test-hooks` y
    `npm run lint:arch`: las reglas nuevas pueden marcar código que antes pasaba. Los pasos que piden copiar
    archivos de `scripts/` ya no hacen falta. Si copiás los hooks a mano, copiá también su parte de `settings.json`:
    los bloques `permissions.ask` y `permissions.deny`, los grupos `mcp__.*[Ss]upabase.*` y `mcp__.*__browser_.*`, y
    `aviso-controles.js` en `Stop`.
38. Copiá a tu `src/styles.scss` la regla `:where(.overflow-auto, …)` del `@layer base` de
    `templates/boilerplate/src/styles.scss`.
39. Solo si inyectaste Koa en un proyecto que ya existía: el paso 37 te agrega también `scripts/` y sus comandos en
    `package.json`.
    - Si al inyectarlo se reemplazó tu `CLAUDE.md`, tu `settings.json` o un documento, está en el commit anterior:
      buscalo con `git log --oneline -- CLAUDE.md` y sumá lo que te falte antes del paso 37.
    - Los índices se generan desde tu código. Si escribiste algo a mano entre las marcas `AUTO-GENERATED` de
      `indices/`, movelo afuera antes, porque se reemplaza.
    - Corré `npm run lint:arch`: es la primera vez que revisa tu código. No frena nada.
    - Agregá los comandos que las reglas nombran y dependen de tus herramientas: `test:ci`, `typecheck` y, si usás
      Supabase, `supabase:test` y `supabase:types`.
    - Si no querés el linter, borrá `scripts/` y esos comandos y commiteá: la próxima vez no vuelven.
40. Solo si agregaste a mano el servidor `playwright`, como pedía `/verify`: queda el tuyo. Cambiale `@latest` por la
    versión de `templates/.mcp.json`, porque los controles reconocen sus herramientas por el nombre.
41. Lo que no llega con Inject Only, porque es código tuyo:
    - **Las listas que ya generaste.** En el `findAll()` de cada `*.repository.ts`, envolvé la consulta con
      `fetchAllPages` de `@core/utils/paged-fetch.utils`, agregale `.order('id').range(desde, hasta)` y sumá `'range'` a
      los métodos del mock de su spec. Para ver cómo queda, generá una feature de prueba.
    - **Dos personas en el mismo registro.** Agregá a la tabla la columna y el trigger de la skill `supabase-data-model`
      («Que dos personas no se pisen»), copiá `db-error.utils.ts` del boilerplate, y pasá `updated_at` del formulario al
      Facade y de ahí a `update()`, como en una feature recién generada. Hace falta también para sumarle la ficha a una
      lista que ya tenías: el generador pide que el Repository exporte `<Modelo>Input`.
    - **La campana.** Si no conectaste `notifications.service.ts`, vaciá su lista: hoy muestra tres avisos de ejemplo.
    - **El build.** En `package.json`, agregá `"prebuild": "node scripts/set-env.js --revisar"`. Si tu CI corre
      `npm run build` solo para ver que compila, cambialo por `npx ng build`.
    - **`index.html` y `angular.json`.** Copiá `img-src` y `media-src` de la CSP de un proyecto nuevo, poné `lang="es"` y,
      si el build avisa por el tamaño, subí el presupuesto `initial` a `1.2MB` y `2MB`.
    - **Las piezas que corrige `HUE-087`.** Copiá del boilerplate `date-input`, `email-input`, `phone-input` y `kpi-card`; de
      `topbar.component.ts`, `onNotificationsHidden()` y `userMenuLabel()`; y de `_primeng-overrides.scss`,
      `--p-toast-warn-color`.
    - **La letra.** Copiá `src/styles/fonts/` del boilerplate y agregá a `styles.scss` la línea
      `@use "./styles/fonts/bricolage-grotesque";`, junto a los otros `@use`. Cambia la letra de toda la app: mirala antes de
      publicar. Si preferís la del sistema, sacá `"Bricolage Grotesque"` de `--font-display` y `--font-body`.
42. Para sumar `qa:visual` a un proyecto que ya tenés: `npm i -D @playwright/test @axe-core/playwright`, copiá
    `playwright.calidad.config.ts` y `e2e/calidad/` de `templates/boilerplate-e2e/`, y los dos comandos `qa:visual` de un
    proyecto nuevo. Poné tus pantallas en `e2e/calidad/pantallas.ts`. Si ya tenías pruebas en `e2e/`, agregá
    `testIgnore: '**/calidad/**'` a su configuración.
43. Solo si querés que lo aprendido llegue a tu equipo. Leé entero `context/learnings.md` y `context/decisions/`, y sacá
    claves, correos, teléfonos y nombres de personas o del cliente: se escribieron pensando que eran privados. Después
    borrá la línea `context/` de tu `.gitignore`; `context/.gitignore`, que llega con Inject Only, deja locales los demás.
    Si el repo es público, o lo va a ser, lo lee cualquiera. Y si ya commiteabas todo `context/`, git sigue los archivos
    que ya seguía: para dejar uno local, `git rm --cached context/domain.md`. Lo anterior queda en el historial.
44. Para dejar GSAP. Hacelo junto con los pasos 28 y 29, que copian las piezas que lo usaban:
    - Copiá `core/services/motion.service.ts` con su spec y su README, `core/directives/` y `src/styles/_animations.scss`.
    - En tu código, cambiá `GsapAnimationsService` por `MotionService`. `killTweensOf(el)` es `stop(el)`, y `animateCounter()`
      devuelve una función que lo corta, en vez de un tween con `kill()`.
    - Se fueron los métodos que ninguna pieza usaba (`animatePageEnter`, `animatePanelIn`, `animateToastIn`, `createShimmer` y
      otros). Si usabas alguno, pasalo a `MotionService` como explica su README, o reemplazalo por `animate.enter`.
    - Sacá `provideAnimationsAsync()` de `app.config.ts`. Si no quedó ningún `import` de ellos,
      `npm uninstall gsap @angular/animations`. Con `provideRouter(routes)` a secas, sumale `withViewTransitions()`.
45. Para saber quién hizo cada cosa, copiá `20240101000002_historial_create_historial.sql` de `templates/supabase/migrations/`
    con la fecha de hoy en el nombre, y `historial.test.sql`. Necesita `private.current_user_role()`, del paso 32. Después
    agregá el trigger a cada tabla del negocio en otra migración: el modelo está en `.claude/rules/database.md`. Empieza a
    anotar ahí: lo de antes no se recupera. Si ya tenés tu propia tabla de auditoría, seguí con la tuya y sacá esa línea.
46. Mirá `APP_TIME_ZONE` en `src/app/core/utils/app-time.utils.ts`. Si dice `'UTC'`, poné la de tu negocio, como
    `'America/Santiago'`. Cambia el «hoy» y las horas que muestra toda la app: probalo antes de publicar.
47. Para sacar PrimeNG de avisos, menús, paneles y avatares. Hacelo después de los pasos 27 a 29, que copian las piezas que los usaban:
    - Copiá con sus specs `shared/components/{avatar,menu,popover}/`, `layout/toasts.component.ts`, `core/services/toast.service.ts`,
      `core/directives/{floating-panel,click-outside}.directive.ts`, `core/models/menu.model.ts` y
      `src/styles/components/_overlays.scss`, con su `@use` en `styles.scss`. Sin ese `@use`, los menús y los avisos salen sin estilo.
    - En `app.component.ts`, cambiá `<p-toast>` por `<app-toasts />`, y sacá `MessageService` de `app.config.ts`. Antes buscá
      `MessageService` en tu código: lo que mande por ahí deja de verse, pasalo a `ToastService`.
    - `section-hero.menu.ts` y su spec se borran, y `SectionHeroMenuItem` es `MenuOption`.
    - El `_primeng-overrides.scss` nuevo ya no trae los estilos de `p-toast`, `p-menu`, `p-popover` ni `p-avatar`. Si usás alguno en
      tus pantallas, pasalo a la pieza de Koa o conservá esas reglas.
48. Para sacar PrimeNG de las listas desplegables, después del paso 47:
    - Copiá con sus specs `shared/components/{select,segmented,modal,tabs,sort-control}/`, `core/models/select.model.ts`,
      `core/directives/{field-control,floating-panel}.directive.ts`, `core/services/motion.service.ts`,
      `core/utils/focus-trap.utils.ts` y `layout/account-drawer.component.ts`.
    - En tus pantallas, `<p-select inputId="x" optionLabel="nombre" optionValue="id">` pasa a `<app-select id="x">`, con las opciones
      como `{ label, value }`. `[filter]` es `[searchable]`, y `[showClear]` es `[clearable]`.
    - El `_primeng-overrides.scss` nuevo ya no trae los estilos de `p-selectbutton` ni `p-togglebutton`. Si usás alguno, conservalos.
49. Para ver el historial en una pantalla, después de los pasos 45 y 48:
    - Copiá `20240101000003_historial_add_consulta.sql` con la fecha de hoy en el nombre, y `historial_consulta.test.sql`.
    - Copiá con sus specs `features/historial/`, `core/facades/historial.facade.ts`, `core/repositories/historial.repository.ts`,
      `core/utils/historial.utils.ts` y `core/models/ui/historial.model.ts`. Sumá `findAllNames()` y `ProfileName` a tu
      `profiles.repository.ts`.
    - Agregá la ruta `historial` con `canActivate: [roleGuard('admin')]`, el ícono `History` en `app.config.ts` y la opción del menú, que
      en `menu-config.service.ts` aparece solo para `admin`.
50. Para sacar PrimeNG de las fechas y las tablas, después del paso 48:
    - Copiá con sus specs `shared/components/{date-input,calendar,paginator,select,segmented}/`,
      `core/directives/field-control.directive.ts`, `core/utils/pagination.utils.ts` y `src/styles/components/_data-table.scss`,
      con su `@use` en `styles.scss`. Sin ese `@use`, las tablas salen sin estilo.
    - Un `<p-datepicker>` tuyo pasa a `<app-date-input>`. Ojo: entrega `'YYYY-MM-DD'` y no un `Date`.
    - Un `<p-table>` pasa al ejemplo de `indices/LAYOUTS.md`. El `_primeng-overrides.scss` nuevo ya no trae los estilos de
      `p-table` ni `p-select`: hasta cambiar la última, conservalos.
51. Para terminar de sacar PrimeNG, después de los pasos 47, 48 y 50:
    - Buscá lo que quede en tus pantallas: `grep -rnE "primeng|<p-|pButton|pInputText" src`. Un `p-inputNumber` pasa a
      `<input type="number" class="field-input">`, un `p-toggleswitch` a `<input type="checkbox" role="switch" class="switch">`, un
      `p-checkbox` a `class="checkbox"`, un `p-message` a `app-alert-card` y un `p-stepper` a `app-stepper`.
    - Copiá `shared/components/stepper/` y `src/styles/components/_form-fields.scss`.
    - Borrá `providePrimeNG`, `ConfirmationService` y sus imports de `app.config.ts`, la carpeta `core/config/`,
      `src/styles/vendors/_primeng-overrides.scss` con su `@use`, y `.claude/skills/angular-primeng/`.
    - `npm uninstall primeng @primeng/themes`. Si `npm run build` compila, no quedó nada.

---

## [7.2.0] — 2026-09-03

La versión de la auditoría. 91 hallazgos registrados y cerrados sobre las 102 unidades
del harness y del generador, con una regla de método: **cada arreglo se midió antes y
después, y cada mecanismo se puso delante de su propia violación.** Una regla que no
dispara ante lo que prohíbe es decoración.

También es la primera versión que se publica en npm, como `create-koa-agent`.

### Lo que más importa si ya tenés un proyecto generado

**Los chequeos ahora se prueban a sí mismos.** `npm run lint:arch:provocar` arma un
sandbox por regla con el archivo mínimo que la viola y exige que el linter la nombre:
**28 de 28**, con el baseline vacío. `npm run smoke:scripts` hace lo mismo con los
scripts de `package.json` — les mete un defecto y exige que se den cuenta. Los dos
nacieron de tres bugs reales que vivieron meses: un `tsc` que compilaba cero archivos y
salía 0, un `node --test` sobre tests de Deno que fallaba siempre, y `ARCH-26` escrita,
testeada y sin cablear.

**Cada regla dice ahora si te frena o solo te pide.** Las 16 de `.claude/rules/` declaran
`enforcement: mecanizada` (con los códigos que la respaldan: `ARCH-01`, `A11Y-03`…) o
`enforcement: social`. Son **8 y 8**. Dos que se leían como acuerdos estaban mecanizadas
sin decirlo, así que un agente bloqueado con `[ARCH-12]` no tenía cómo llegar a la regla
que se lo explica.

**`docs/CONTRATOS.md`**, nuevo y generado: los 21 artefactos compartidos del harness —qué
pieza escribe cada uno, quién lo lee, cuándo se borra—. Antes eso vivía solo del lado del
CLI, así que un agente trabajando en tu proyecto no tenía forma de enterarse de que
`sync-check` borra el archivo del que depende `spec-diff-check`.

**Un segundo juez.** `security-judge` audita escalada de privilegios, RLS evadible y fuga
de datos — el fallo que pasa limpio por los checks deterministas. `/review` dispara por
**riesgo**, no por conteo de archivos: 🟢 estilos y docs no corren nada, 🟡 lógica corre
`code-judge`, 🔴 `supabase/migrations/`, auth o guards corren **los dos en paralelo y
manda el peor veredicto**. Y a los jueces se los mide: `.claude/evals/` trae 7 fixtures
con verdad de campo y `/eval-jueces` reporta recall y falsos positivos.

### Correcciones que cambian comportamiento

- **El Discovery Gate ya no se conforma con que el flag exista.** Exige una lectura de
  `indices/`. Abrir `context/brief.md` levantaba un bloqueo cuyo texto dice, literal,
  «lee los índices del proyecto».
- **El estado por sesión sale del payload de stdin.** `CLAUDE_SESSION_ID` no existe: todo
  vivía bajo la clave `'default'` en `$TMPDIR`, así que una lectura en un proyecto
  levantaba el Gate de otro.
- **`ARCH-09` mide el cuerpo de la clase, no el `@Component`.** Con template inline
  contaba HTML y lo llamaba «clase demasiado grande». `section-hero` pasó de 1.170 a 198
  líneas reales y `tabs` dejó de ser falso positivo.
- **`/fix-new` crea el track en `specs/fixes/<id>/`**, no en `specs/<id>/`. Enumeraba los
  IDs en un lado y creaba en otro: reutilizaba `fix-001` y producía lo que
  `assignments-audit.js` declara violación de naming.
- **`ARCH-07` no toca `src/styles/`.** La capa de motion del design system —view
  transitions, overrides de PrimeNG— tiene `@keyframes` curados a propósito.
- **El linter avisa cuándo NO pudo correr.** Sin el paquete `typescript` sale en 1 con el
  mensaje de qué falta, en vez de morir con un `TypeError` o —peor— reportar 28 reglas
  muertas que están vivas.

### Para el que trabaja sobre este repositorio

- **CI en GitHub Actions**, Node 20 y 22, corriendo las **cuatro** suites. Corría dos, y
  las dos que faltaban son justamente las que estuvieron en rojo tres tandas sin que
  nadie se enterara.
- `npm test` encadena las cuatro: `test:cli`, `test:hooks`, `test:guardrails`,
  `test:provocacion`. Más `test:integracion`, que corre `ng new` de verdad y le pasa el
  linter encima al proyecto generado.
- El paquete declara `files`: se publicaban 474 archivos y 2,9 MB, con los 38 de
  `docs/auditoria/` adentro.
- La versión del paquete y `BLUEPRINT_VERSION` se mueven juntas, con un test que lo
  verifica. Estaban en `1.0.0` y `7.1.0`, sin relación declarada.

### Migración

Ninguna acción obligatoria. Un proyecto generado con 7.1.0 sigue funcionando.

Para adoptar lo nuevo, volvé a correr el CLI en modo **Inject Only** sobre tu proyecto:
respeta lo que ya escribiste (`context/`, `indices/` y tu código quedan intactos) y
actualiza el harness. Después:

```bash
npm run contracts:doc        # genera docs/CONTRATOS.md desde el registro
npm run lint:arch:provocar   # confirma que las 28 reglas disparan en TU proyecto
npm run smoke:scripts        # confirma que tus scripts pueden fallar
```

Si tenés fix tracks abiertos en `specs/<id>/fix.md`, `/fix-close` sigue leyendo esa ruta
como fallback; los nuevos van a `specs/fixes/<id>/`.

---

## [7.1.0] — 2026-08-29

Continúa donde quedó 6.9.0. Aquel cierre puso guardrails deterministas sobre RLS
(`SEC-RLS-01/02/03`), que atrapan la política **ausente** o **obviamente abierta**.
Quedaba fuera la política **presente, acotada y aun así explotable** — y esa no la
ve ningún regex.

### Added
- **Subagente `security-judge`** (`.claude/agents/security-judge.md`, opus, sin
  `Bash`). Audita el diff con una sola pregunta: *¿cómo rompo esto?* Rúbrica de
  ocho criterios sobre el terreno que los checks deterministas no pisan: un `USING`
  más amplio que la escritura que hacía falta; escalada por columna dentro de la
  fila propia (`role = 'admin'` sobre tu propio perfil); ownership comparado contra
  una columna que el propio cliente escribe; `SECURITY DEFINER` sin `search_path`
  fijo; UI escondida por rol sin política que la respalde en la BD; fuga de esquema
  por errores que no pasan por `mensajeSeguroDeBd()`; `service_role` key en cliente;
  buckets de Storage sin políticas.
- **Semántica de `WITH CHECK` documentada en la rúbrica.** Un `WITH CHECK` ausente
  **no** es por sí solo un hallazgo: PostgreSQL reutiliza la expresión `USING` para
  validar la fila nueva. La rúbrica lleva los tres casos verificados contra
  PostgreSQL 16 —el falso positivo y las dos vulnerabilidades reales— para que el
  juez no grite lobo.
- **Regla del camino de explotación.** Todo `RECHAZADO` del nuevo juez debe nombrar
  atacante, petición y qué consigue leer o escribir. Sin eso no es un rechazo, es
  una observación, y baja a `APROBADO CON RESERVAS`. Un auditor que reporta
  sospechas en vez de fallos entrena al equipo a ignorarlo.
- **`/review` dispara por riesgo, no por conteo de archivos.** 🟢 solo estilos/docs
  → ningún juez; 🟡 lógica → `code-judge`; 🔴 `supabase/migrations/`, auth, guards,
  `has-role`, RPC o Storage → los dos jueces **en paralelo**, aunque el diff sea de
  una línea. El criterio viejo ("más de 2 archivos") trataba cinco archivos de SCSS
  como más riesgosos que una policy RLS invertida.
- **Manda el peor veredicto.** Un `RECHAZADO` de `security-judge` no lo compensa un
  `APROBADO` de `code-judge`.

- **Corpus de evals para los jueces** (`.claude/evals/`) y skill **`/eval-jueces`**.
  `provocar-reglas.mjs` ya medía si cada regla del linter puede fallar de verdad;
  su propia cabecera dice que *"una regla que nunca se pudo hacer fallar es
  decoración"*. Eso valía igual para los jueces y ahí nadie lo verificaba. El
  corpus trae 7 fixtures con verdad de campo: 4 vulnerables (uno por criterio) y
  **3 controles limpios**, porque un juez que rechaza todo saca 100% de recall.
  Dos de los limpios son trampas: un `WITH CHECK` omitido que es seguro, y un
  `USING (true)` legítimo sobre un catálogo público.
- **Baseline de criterios sin fixture**, con la misma regla que el del linter:
  solo puede achicarse. Los diez criterios de `code-judge` entran ahí — lleva
  versiones en producción sin una sola prueba de que detecte algo, y ahora eso
  está anotado en vez de ser invisible.

### Por qué dos jueces y no un criterio más en `code-judge`

Habría sido más barato: un subagente, una llamada. No funciona. La seguridad como
criterio C11 de once compite con diez criterios de arquitectura y pierde — el
modelo llega ahí con el análisis ya encaminado hacia capas y contratos. Una
escalada de privilegios no se encuentra de pasada; hay que ir a buscarla con esa
intención desde el primer token. Por eso corren en paralelo, y por eso
`security-judge` no ve el veredicto de arquitectura antes de emitir el suyo.

### Migración desde 7.0.0

Ninguna acción obligatoria. `create-koa-agent` sobrescribe `.claude/` (es
`CLI_OWNED`), así que el subagente y el `/review` nuevo llegan al regenerar. En un
proyecto existente que no quiera regenerar: copiar
`.claude/agents/security-judge.md` y reemplazar `.claude/skills/review/SKILL.md`.

No cambia ningún contrato de hooks ni de task-spec.

---

## [7.0.0] — 2026-08-24

Cosecha aprendizajes reales de Autoescuela (y de la spec 0002 de "app-familiar") hacia el
blueprint genérico, desarrollada en paralelo a 6.6.0→6.9.1. Esta versión reconcilia ambas
líneas de trabajo: nada de lo agregado en 6.5.0→6.9.1 (harness-gate.js, subagentes,
Circuit Breaker, Approval Gate, guardrails RLS) se perdió al integrar esto.

### Added
- **Motor SDD completo, dormido por defecto** (`.claude/hooks/sdd/`, `.claude/skills/sdd/`,
  `.claude/commands/`): `spec-gate.js`, `plan-injector.js`, `hotfix-autoclose.js`, 11 slash
  commands (`/spec-*`, `/fix-*`, `/hotfix`, `/assign-*`). Sin carpeta `specs/` no bloquea
  nada — es opt-in.
- **Patrón App-like (fill-screen)** + reparación del Full Scaffold.
- **Sistema de reveal del bento** + auto-indexer de 13 índices con caché incremental.
- **Guardrails nuevos en `architect.js`** (25 → 28 reglas con las `SEC-RLS-*` de 6.9.0):
  `ARCH-21` (allowlist del bento), `ARCH-23` (contrato App-like como guardrail, no prosa),
  `NAV-01` (el menú no puede apuntar a rutas inexistentes), `rule-wiring` (audita que toda
  regla registrada pueda fallar de verdad), integridad de enlaces entre specs.
- Componentes nuevos del boilerplate: `section-hero`, `tabs`, `badge`, `layout-drawer` con
  navegación interna (`back()`, inputs por nivel), sanitizador único de errores de BD
  (`db-error.utils.ts`, `error-sanitizer.service.ts`), `global-error-handler.ts`.
- Varias entradas de `LESSONS_LEARNED` documentando fricción real encontrada en el camino
  (migraciones semilla que nunca se pudieron aplicar, CSP bloqueando Supabase local, el CLI
  destruyendo contexto que no había escrito).

### Fixed
- **`indices/CLI-MODULES.md`** desactualizado respecto al schema real de `blueprint.json`
  (`scaffoldMode`, `tier`/`team`/`product` de Wikiflow, `ANGULAR_MAJOR`).
- **`doc-links.test.js`** asumía que toda regla emitida se documenta en un único archivo
  (`docs/TECH-STACK-RULES.md`). Ya no es cierto: `architect.js` declara un `doc:` por regla,
  y varias apuntan a `.claude/rules/visual-system.md`, `indices/STYLES.md`,
  `.claude/rules/a11y-spec.md`, `.claude/rules/screen-contract.md` o
  `.claude/skills/design-system/SKILL.md`. El test ahora resuelve el `doc:` real de cada
  regla en vez de asumir uno solo, y respeta el ancla explícita cuando difiere del ID
  (`SEC-RLS-01` documentada bajo `#ap-012`, no `#sec-rls-01`).
- **15 reglas del linter sin sección documentada** (`ARCH-11/15/16/17/18/19/21/22/23/24/25/26`,
  `A11Y-03`, `NAV-01`, `ICON-01`): la mayoría ya tenían prosa real escrita, solo faltaba el
  `<a id>` explícito; las que no tenían ninguna cobertura (`ARCH-11/15/16/17/18/19/22`,
  `NAV-01`, `ICON-01`) suman una sección mínima nueva.

- **Colisión de IDs resuelta**: `ARCH-11` significaba dos reglas distintas según quién lo
  emitía — `pre-write-guard.js` ("`supabase.types.ts` es auto-generado") vs `architect.js`
  ("clases de token muertas"), desarrolladas en paralelo sin verse. Se renumeró la de
  `pre-write-guard.js` a **`ARCH-13`** (la menos referenciada de las dos: `architect.js` ya
  tenía toda la documentación nueva de este release construida alrededor de su ARCH-11).
  `ARCH-12` (Repository boundary) no colisionaba y queda igual. Actualizado en
  `pre-write-guard.js`, su test, `docs/TECH-STACK-RULES.md` (reordenado a ARCH-10→12→13),
  `.claude/rules/database.md` y `docs/KOA-AGENT-CLI-DOCUMENTO-COMPLETO.md`.

### Migración desde 6.9.1
1. Copiar `.claude/hooks/sdd/`, `.claude/skills/sdd/`, `.claude/commands/` completos.
2. Copiar `.claude/hooks/context-enrichment-guard.js` (opt-in, no se cablea solo).
3. Reemplazar `scripts/architect.js`, `scripts/indices-sync.js`, `scripts/lib/` completo.
4. Reemplazar `.claude/rules/visual-system.md`, `a11y-spec.md`, `screen-contract.md` (si no
   los personalizaste) y `indices/STYLES.md` — traen las anclas nuevas de este release.
5. Copiar los componentes de boilerplate nuevos (`section-hero`, `tabs`, `badge`,
   `layout-drawer`, `error-sanitizer.service.ts`, `global-error-handler.ts`) si tu proyecto
   generado los necesita.
6. Correr `npm run claude:test-hooks` y `npm test` — ambas suites deben quedar en verde.

---

## [6.9.1] — 2026-08-19

Enlaces de documentación rotos y reglas sin documentar. Nada de esto rompe un
build, que es exactamente por qué llevaba tiempo pasando desapercibido.

### Fixed
- **Dos anclas rotas**, ambas introducidas en 6.9.0 al agregar los checks de RLS:
  `docs/TECH-STACK-RULES.md#database` y `indices/ANTI-PATTERNS.md#ap-012`. Cada
  mensaje de error del linter termina en una línea `Doc:` — si el ancla no existe,
  el agente recibe una instrucción que no lleva a ninguna parte.
- **9 reglas se emitían sin estar documentadas** en el archivo al que el propio
  mensaje de error apunta: `ARCH-11`, `ARCH-12`, `A11Y-01/02`, `LLM-01/02` y los
  tres `SEC-RLS-*`. Ahora tienen sección propia en `docs/TECH-STACK-RULES.md`.
- **`.claude/rules/database.md`** decía "activar RLS" y nada más. Ahora explica por
  qué activar RLS sin policies deja la tabla *inaccesible*, por qué `USING (true)`
  no es el arreglo, y qué check salta en cada caso — con SQL de los dos lados.

### Added
- **`doc-links.test.js`** — el fix real. Recorre todo el payload, junta cada
  referencia `archivo.md#ancla` y verifica que resuelva; además comprueba que toda
  regla que los hooks o el linter **emiten** tenga sección documentada, y que su
  ancla sea explícita (`<a id="…">`) en vez de un slug derivado del título, que se
  rompe en silencio si alguien reescribe el encabezado.

  Se verificó que el test falla de verdad: renombrando un ancla y simulando una
  regla nueva sin documentar, ambos casos quedan en rojo.

- **Anclas explícitas en los 12 anti-patrones** de `indices/ANTI-PATTERNS.md`.

### Nota
En el proceso reporté "12 anclas rotas". Era un error de mi verificación, que solo
miraba slugs de encabezados e ignoraba las etiquetas `<a id>` que ya existían. Las
rotas de verdad eran 2, y las dos las había introducido yo en 6.9.0. El test nuevo
usa el criterio correcto.

### Migración desde 6.9.0
1. Reemplazar `docs/TECH-STACK-RULES.md`, `.claude/rules/database.md` e
   `indices/ANTI-PATTERNS.md` (si no lo personalizaste).
2. Copiar `.claude/tests/doc-links.test.js` y correr `npm run claude:test-hooks`.

---

## [6.9.0] — 2026-08-19

Cierra el punto que 6.8 dejó documentado como sabido-y-no-resuelto: no había
guardrail para políticas RLS.

### Added
- **`SEC-RLS-01` — tabla creada sin ninguna política.** El guard ya exigía
  `ENABLE ROW LEVEL SECURITY`, pero nada verificaba que existiera una sola
  `CREATE POLICY`. Una tabla con RLS y cero políticas **no es segura: es
  inaccesible** — Postgres deniega por defecto, así que ni tu propia app puede
  leerla. El fallo aparece en runtime, lejos de la migración que lo causó.
- **`SEC-RLS-02` — política permisiva sobre una escritura.** El "arreglo" natural
  del bloqueo anterior es `USING (true)`, que abre la tabla a cualquier usuario
  autenticado: se pasa de inaccesible a totalmente abierta en un commit, y ambos
  extremos compilan. Se bloquea en `FOR ALL / INSERT / UPDATE / DELETE`, y también
  cuando **falta la cláusula `FOR`** — ahí Postgres asume `ALL`, que es el caso más
  permisivo y el más fácil de escribir por accidente.
  `FOR SELECT USING (true)` sigue permitido: una tabla de catálogo pública es
  legítima, y es la única forma en que `true` se defiende.
- **`architect.js` ahora audita `supabase/migrations/`.** Nunca lo había hecho: el
  linter solo escaneaba `src/app/**`, así que el SQL del proyecto no pasaba por
  ninguna auditoría completa. Suma `SEC-RLS-03` (tabla sin RLS en ninguna migración).

### Por qué el hook y el linter no son redundantes aquí

Es el único caso donde ambos miran lo mismo con criterios distintos, a propósito:

- El **hook** ve un archivo en el momento de escribirlo y exige el par
  tabla+política **juntos** — la convención del blueprint, que sus propias
  migraciones siguen.
- El **linter** ve todas las migraciones a la vez, reconstruye el esquema acumulado
  y detecta el agujero real: una tabla que, sumadas todas las migraciones, sigue sin
  políticas. Una tabla creada en la migración 3 con políticas en la 7 le parece bien,
  porque lo es.

Ninguno solo alcanza: el hook no puede ver los otros archivos, y el linter corre
después de que el código ya se escribió.

### Changed
- **Un test existente cambió de expectativa.** `permite CREATE TABLE con RLS`
  afirmaba que activar RLS bastaba. Desde `SEC-RLS-01` no basta, y el test lo
  detectó al primer intento. Ahora es `permite CREATE TABLE con RLS y politica`.
- **AP-012 se reescribió.** Estaba en el Grupo 2 ("invisibles para el regex") y ya
  no pertenece ahí. Se conserva porque el razonamiento —cómo se pasa de inaccesible
  a abierta— vale más que la regla, y ahora lista qué check lo vigila.
- 105 tests (6.8 cerró con 91). Incluye una regresión que verifica que las
  migraciones que envía el blueprint sigan pasando el guard: si un check nuevo las
  rompe, el proyecto generado arranca bloqueado.

### Migración desde 6.8
1. Reemplazar `.claude/hooks/pre-write-guard.js` y `scripts/architect.js`.
2. Correr `npm run lint:arch`. Si tenés tablas sin políticas o con `USING (true)`
   en operaciones de escritura, van a aparecer ahora. **No las silencies**: una
   tabla sin políticas está rota, y una permisiva está abierta.
3. Reemplazar `indices/ANTI-PATTERNS.md` (AP-012 reescrito) si no lo personalizaste.

---

## [6.8.0] — 2026-08-19

Dos huecos que quedaron abiertos al agregar los subagentes en 6.5.

### Added
- **`.claude/rules/delegation.md`** — los subagentes existían desde 6.5 pero solo
  estaban anunciados en `CLAUDE.md`, que es precisamente el tipo de *guideline* que
  este proyecto sostiene que no funciona. Ahora es una regla path-scoped: se carga
  sola al editar código, que es cuando la decisión de delegar se toma.

  La mitad útil de la regla es **cuándo NO delegar**. Cada subagente es una llamada
  completa que arranca sin nada de lo que el agente principal ya sabe: pedirle a
  `discovery-scout` un dato que Session Start ya inyectó paga una llamada por
  nada, y un resumen de treinta líneas es lo peor que puedes tener antes de
  refactorizar un servicio.

- **`indices/ANTI-PATTERNS.md` — 6 anti-patrones nuevos (AP-007→012).** El índice
  ya traía seis, pero los seis eran cosas que el Architect Guard bloquea por regex:
  documentaban lo que el hook ya impedía, sin aportar nada que el hook no supiera.

  Los nuevos son los que **ningún regex puede ver**: un Smart component disfrazado
  de Dumb, `effect()` usado para estado derivado, un Facade que expone su signal
  escribible, un Repository que filtra la forma de la respuesta de Supabase, un
  nombre que contradice `context/domain.md`, y una tabla con RLS activado pero sin
  políticas —el guard exige `ENABLE ROW LEVEL SECURITY` pero no verifica que exista
  una sola `CREATE POLICY`, y una tabla con RLS y cero políticas no es segura: es
  inaccesible, hasta que alguien la "arregla" con `USING (true)`.

  El archivo ahora explica esa división y cómo agregar entradas nuevas. Importa
  porque `code-judge` lee este índice como criterio C9 de su rúbrica: una entrada
  aquí se convierte en algo que se revisa en cada `/review`.

### Migración desde 6.7
1. Copiar `.claude/rules/delegation.md`.
2. Reemplazar `indices/ANTI-PATTERNS.md` — o, si ya lo llenaste con hallazgos
   propios, copiar solo el Grupo 2 y la sección "Cómo leer este índice". Tus
   entradas propias son más valiosas que las que trae el blueprint.

### Sabido y no resuelto
El Architect Guard no verifica que una migración con `CREATE TABLE` incluya
políticas RLS. Queda documentado como AP-012 y lo detecta `/review`, pero no hay
guardrail automático. Sería una regex más en `pre-write-guard.js`.

---

## [6.7.0] — 2026-08-19

Auditoría del **boilerplate**. Las versiones 6.5 y 6.6 trabajaron sobre el harness;
nadie había ejecutado nunca los scripts que se le envían al usuario final.

El hallazgo que resume todo: **el proyecto generado fallaba su propio linter**.
Un usuario corría `npx create-koa-agent`, después `npm run lint:arch`, y recibía
4 errores en un scaffold recién creado. El agente, en el paso VALIDAR, se
encontraba con que el proyecto estaba roto antes de escribir una línea.

### Fixed
- **`core/services/ui/` era una copia mal hecha.** Contenía un `gsap-animations.service.ts`
  duplicado (39 KB) y dos servicios de layout-drawer. Los tres sin `.spec.ts`, que es lo
  que producía 3 de los 4 errores de `lint:arch`.
  La copia de `ui/` resultó ser el **superset**: 46 métodos contra 39 del canónico, sin
  ninguna firma incompatible (la única diferencia era el nombre de un parámetro). Y
  `drawer.component.ts` importaba desde `ui/` precisamente porque necesitaba
  `animateDrawerEnter`/`animateDrawerLeave`, que solo existían allí. Se promovió la
  versión completa al path canónico, se movieron los layout-drawer a `core/services/`
  —donde viven todos los demás— y `ui/` desapareció.
- **`toast.service.ts` no tenía tests** (el 4º error de `lint:arch`). Ahora tiene spec,
  igual que `layout-drawer.service.ts` y `layout-drawer.facade.service.ts`.
- **`.animate-fade-in-up` y `.animate-stagger` no existían.** `styles/_animations.scss`
  las define, y `AGENTS.md`, `.claude/CLAUDE.md` y la inyección de contexto de
  `pre-write-guard.js` se las recomiendan a los proyectos **sin GSAP** — que es el
  default. Pero `styles.scss` nunca hacía `@use` del archivo: las clases existían solo
  en la documentación. Ahora está cableado y verificado en el CSS compilado.
- **5 parciales SCSS huérfanos eliminados** (~28 KB inalcanzables desde `styles.scss`):
  `styles/_view-transitions.scss`, `styles/_animations.scss` (este se cableó en vez de
  borrarse), y los directorios anidados `styles/layout/layout/` y `styles/motion/motion/`.
  Los anidados eran más nuevos y más ricos que los importados, pero **no se podían
  promover**: migran a container queries con `@container layoutmain (…)` y nada en el
  boilerplate declara `container-name: layoutmain` — sus breakpoints nunca habrían
  disparado. Son trabajo extraído de otro proyecto y nunca adaptado. Siguen en el
  historial de git si se quiere retomarlos, pero requieren además declarar ese container
  en el shell.

### Verificado
Los cuatro scripts del boilerplate se ejecutaron por primera vez contra un proyecto
generado real: `architect.js` (0 errores, 0 advertencias), `indices-sync.js` (incluida
la segunda corrida, que confirma el cache incremental), `lint-arch-wrapper.js` y
`set-env.js` (exit 1 sin variables de entorno, exit 0 y escritura correcta con ellas).

### Changed
- `indices/TEMPLATES-REGISTRY.md` y `indices/CLI-MODULES.md` sincronizados. El registry
  llevaba tres versiones desactualizado: decía 8 hooks (hay 12 + 1 validador), 7 skills
  (hay 9), 12 reglas (hay 13) y no mencionaba los subagentes. Ahora documenta también
  los dos contratos que se pueden romper en silencio: el del task-spec y el del
  discovery flag.

### Migración desde 6.6
1. Si tu proyecto importaba desde `@core/services/ui/…`, cambia a `@core/services/…`.
   El servicio de GSAP resultante es un superset — no pierdes métodos.
2. Agrega `@use "./styles/animations";` a `src/styles.scss` si usas las clases
   `.animate-*` sin GSAP.
3. Copia los tres `.spec.ts` nuevos si quieres que `lint:arch` pase en limpio.
4. Revisa si tienes parciales SCSS bajo `src/styles/` que ningún `@use` alcance.

---

## [6.6.0] — 2026-08-19

Los guardrails de 6.5 corrigen al agente **después** de que decidió mal. Esta versión
mueve la intervención hacia adelante: al arranque de la sesión y antes de cada prompt.

Cambios inspirados en revisar [disler/claude-code-hooks-mastery](https://github.com/disler/claude-code-hooks-mastery),
que documenta los 13 hook events del ciclo de vida — Koa usaba 6.

### Added
- **`session-start.js`** (SessionStart) — inyecta los índices core (Quick Reference,
  truncados), el objetivo de `context/brief.md` y los pendientes del último task-spec
  al abrir la sesión. **Levanta el Discovery Gate** escribiendo el mismo flag que
  `discovery-tracker.js`: si el agente ya tiene los índices en contexto, bloquearlo por
  "no haberlos leído" sería falso. Si no hay índices, el flag no se escribe y el Gate
  sigue activo como red de seguridad.
- **`prompt-context.js`** (UserPromptSubmit) — corre antes de que Claude vea el prompt.
  No repite lo de SessionStart: solo lleva lo que se degrada dentro de una sesión — el
  `## Out of scope` del brief y las casillas abiertas del spec. Con dedup por contenido
  y refresco cada 8 prompts.
- **`validators/validate-file-contains.js`** — validador genérico parametrizado por
  flags (`--directory`, `--pattern`, `--contains`, `--max-age`, `--require-file`). No
  sabe nada del proyecto: un validador, muchos usos.
- **Hooks en el frontmatter de `/plan`** — la skill declara un hook de `Stop` que valida
  que el task-spec exista y contenga sus cinco secciones obligatorias. Pedir un formato
  en prosa es una guideline; esto lo convierte en guardrail.
- **Tests** para los tres hooks nuevos: 91 en total, todos en verde (6.5 cerró con 55).

### Changed
- **`code-judge` perdió `Bash`.** Ahora tiene solo `Read, Grep, Glob` y recibe el diff
  como archivo (`.claude/temp/review-diff.patch`, que deja `/review` con una
  redirección). Antes tenía `Bash` para correr `git diff`, y con `Bash` podía escribir
  usando `>` — la regla "el juez no arregla nada" dependía de que el juez se portara
  bien. Un juez que puede editar el código que juzga no es un juez.
- **`/review`** deja el diff en un archivo en vez de leerlo. El diff completo no entra
  al contexto principal: lo lee el juez en su propia ventana.
- **La frescura de `context/brief.md` se audita en SessionStart**, no en el Stop hook.
  Avisar al cerrar que el brief estaba viejo llega después de que el agente ya codeó
  contra el objetivo equivocado. `context-guardian.js` conserva el check de
  `learnings.md`, que sí tiene sentido al cerrar.

### Migración desde 6.5
1. Copiar `.claude/hooks/session-start.js`, `.claude/hooks/prompt-context.js` y
   `.claude/hooks/validators/` (carpeta nueva, con su `package.json` que fuerza CommonJS).
2. Registrar en `.claude/settings.json` los eventos `SessionStart` y `UserPromptSubmit`.
3. Reemplazar `.claude/hooks/context-guardian.js` (se le quitó el check de brief).
4. Reemplazar `.claude/agents/code-judge.md` y `.claude/skills/review/SKILL.md`.
5. Reemplazar `.claude/skills/plan/SKILL.md` — trae el hook de validación en su frontmatter.
6. Copiar los tests nuevos y correr `npm run claude:test-hooks`.

**Nota sobre los encabezados del task-spec**: ahora los valida un hook. Si tu `/plan`
está personalizado con otros nombres de sección, actualiza los `--contains` del
frontmatter o el hook bloqueará el cierre de cada tarea.

---

## [6.5.0] — 2026-08-19

Esta versión cierra los huecos agénticos del harness: hasta ahora los guardrails
detectaban **sintaxis** pero nada revisaba **diseño** ni gobernaba el harness mismo,
un agente bloqueado podía reintentar sin límite, y el criterio de done que generaba
`/plan` no lo verificaba nadie.

### Fixed
- **`compact-recovery.js` no compilaba.** Tenía saltos de línea literales dentro de
  strings con comillas simples: el hook PostCompact fallaba en silencio en cada
  compactación desde que se añadió el bloque de `context/`. La re-inyección de índices
  y contexto **no estaba ocurriendo** en ningún proyecto generado. Además el regex de
  detección de plantillas vacías usaba `[sS]` en vez de `[\s\S]`, con lo que no
  eliminaba comentarios HTML y trataba plantillas vacías como contenido real.
- **`bash-guard.js` no cubría `touch`, `cp`, `mv` ni `ng generate`.** Todos escriben
  archivos fuente a disco sin pasar por Edit/Write, así que el Architect Guard nunca
  veía el contenido. La suite de tests ya afirmaba que `touch` estaba bloqueado — el
  test decía la verdad y el hook no.
- **La suite de tests estaba roja (4 de 8).** `pre-write-guard.test.js` no compilaba
  (comillas simples anidadas) y su harness no creaba el flag de discovery, así que el
  Discovery Gate bloqueaba antes que el Architect Guard y todos los asserts sobre
  mensajes de violación fallaban. Ahora: **55 tests, 55 en verde.**

### Added
- **Subagentes (`.claude/agents/`)** — `discovery-scout`, `arch-auditor`, `index-syncer`,
  `supabase-schema`, `code-judge`. Corren en su propia ventana de contexto y devuelven
  un resumen en vez de volcar archivos al contexto principal.
- **Skill `/review` + subagente `code-judge`** — juez con rúbrica que califica el diff
  contra `ARCH-*`, `A11Y-*`, `.claude/rules/*` e `indices/ANTI-PATTERNS.md`. Cubre el
  diseño, que es lo que ni el regex del hook ni el AST del linter pueden ver. Corre con
  un modelo de razonamiento a propósito: un evaluador que razona igual que el generador
  comparte sus puntos ciegos.
- **Circuit Breaker** en `pre-write-guard.js` — cuenta bloqueos por `{archivo, violación}`
  y al 3º deja de explicar el arreglo y ordena escalar al humano, cerrando explícitamente
  las vías de escape (Bash, renombrar, trocear el cambio).
- **Approval Gate** en `bash-guard.js` — `supabase db push`, `db reset`, `migration repair`,
  `link` y SQL destructivo vía `psql` requieren un humano. `start`, `migration new` y
  `gen types` siguen permitidos.
- **`spec-reflection.js`** (Stop hook) — lee el "Criterio de done" del task-spec activo y
  devuelve los puntos sin cerrar, con evidencia del filesystem. Incluye anti-bucle: el
  mismo estado del spec no se reporta dos veces.
- **Context Offloading activo** — `compact-recovery.js` re-inyecta solo las casillas
  `- [ ]` pendientes del task-spec; lo completado se descarta del contexto.
- **`harness-gate.js`** (nuevo hook, PreToolUse Edit/Write/MultiEdit): Generalization Gate +
  Placement Guard sobre el harness mismo. Bloquea ediciones a `.claude/rules/*.md`,
  `context/learnings.md`, `indices/ANTI-PATTERNS.md` y `CLAUDE.md` que citan un track ID
  (`fix-NNN`/`spec-NNN`/`hotfix-NNN`/`task-NNN`) sin un criterio de aplicabilidad explícito,
  o que contienen snippets de despacho por keyword-matching literal / código ejecutable
  colado en un archivo de guía. También bloquea ediciones a `scripts/*.js` que solo agregan
  un mensaje consultivo sin ningún `process.exit(2)` que lo respalde. Inspirado en el
  "Generalization Gate" y la regla de placement capacidad/guía de HarnessCompass
  (arXiv:2608.01918).
- **`/harness-feedback`** (nuevo skill, user-invocable): reporte proactivo de fricción con
  el harness en dos pasadas (ciega, luego con hindsight tras correr `lint:arch`/`test:ci`),
  con grounding obligatorio contra evidencia de la sesión y enrutamiento a track
  estructural (hook/script) o guía (`rules/`/`learnings.md`/`ANTI-PATTERNS.md`), gateado
  por `harness-gate.js`.
- **Tests nuevos** — `spec-reflection.test.js` y `compact-recovery.test.js` (el hook que
  estuvo roto sin que nadie lo notara ahora tiene un test que verifica que simplemente corre).

### Changed
- **`.mcp.json` — mínimo privilegio.** El servidor MCP de Supabase venía con un Personal
  Access Token inline y sin acotar: escritura a nivel de cuenta sobre **todos** los
  proyectos del usuario, producción incluida. Ahora ships con `--read-only`,
  `--project-ref` y el token vía variable de entorno `SUPABASE_ACCESS_TOKEN` en vez de
  commiteado en el repo.
- **`skills/plan.md` → `skills/plan/SKILL.md`** — era la única skill suelta; el resto ya
  usaba la forma de directorio. El task-spec ahora incluye una sección de reutilización
  (alimentada por `discovery-scout`) y pasos de ejecución en casillas marcables.
- **Flujo de 5 pasos** — DESCUBRIR delega en `discovery-scout`, VALIDAR suma `arch-auditor`
  y `/review`, SINCRONIZAR delega en `index-syncer`.

### Migración desde 6.4
1. Copiar `.claude/agents/` completo (carpeta nueva).
2. Reemplazar `.claude/hooks/compact-recovery.js`, `pre-write-guard.js` y `bash-guard.js`.
3. Copiar `.claude/hooks/spec-reflection.js` y registrarlo en `.claude/settings.json`
   dentro de `Stop`, **antes** de `sync-check.js`.
4. Mover `.claude/skills/plan.md` a `.claude/skills/plan/SKILL.md` y copiar
   `.claude/skills/review/SKILL.md`.
5. Copiar `.claude/hooks/harness-gate.js` y registrarlo en `.claude/settings.json`
   (matcher `Edit|Write|MultiEdit`, junto a `pre-write-guard.js`); copiar
   `.claude/skills/harness-feedback/SKILL.md`.
6. **Revisar `.mcp.json`**: si ya pegaste un PAT inline, rótalo en
   supabase.com/dashboard/account/tokens — quedó en el historial de git — y pasa a
   `SUPABASE_ACCESS_TOKEN` + `--read-only` + `--project-ref`.
7. Copiar los tests nuevos y correr `npm run claude:test-hooks`.

**Nota sobre el Approval Gate**: si tu flujo dependía de que el agente corriera
`supabase db push`, ahora queda bloqueado a propósito. El agente escribe la migración
e informa el comando; lo aplica una persona.

---


## [6.1.0] — 2026-03-26

### Changed
- **indices-sync.js**: Ahora usa cache incremental por mtime. Solo re-parsea archivos modificados desde la última ejecución. Cache en `.claude/temp/indices-cache.json` (ya en `.gitignore`).
- **testing-tdd.md**: Dumb components sin lógica ya no requieren tests obligatorios. Solo obligatorio si tienen `computed()` o lógica derivada.
- **Bug Fix**: Se añadió `templates/.claude/hooks/package.json` para forzar `type: commonjs` en los hooks. Esto evita errores de `require is not defined` en proyectos que usan `type: module` (ESM).

### Migración desde 6.0
1. Reemplazar `scripts/indices-sync.js` con la versión nueva
2. Reemplazar `.claude/rules/testing-tdd.md` con la versión nueva
3. No hay breaking changes — el cache se genera automáticamente en la primera ejecución

---

## [6.0.0] — 2026-03-19

### Added
- `preflight()` + `checkCommand()` + `validateProjectName()` (regex, 214 chars, Windows reserved words)
- NPM/NPX con `.cmd` suffix en Windows + `shell: platform === 'win32'`
- Scaffold en directorio temporal con rollback automático via `fs.rmSync(tempDir)`
- `blueprint.json` en raíz del proyecto generado con versión y metadata
- Objeto `RULES` con doc links en `architect.js` + `reportError()`/`reportWarning()` con códigos `[ARCH-NN]`
- ARCH-09 (shared >200 líneas) y ARCH-10 (facade >5 inject o método >50 líneas) como warnings
- `indices/ANTI-PATTERNS.md` con 5 anti-patrones documentados
- `scripts/indices-sync.js` — auto-indexer AST para 4 índices (COMPONENTS, SERVICES, FACADES, MODELS)
- `scripts/lint-arch-wrapper.js` — memoria de fallos en `.claude/temp/arch-last-failure.json`
- Flags `--no-supabase`, `--no-gsap`, `--no-primeng` + `koa-config.json` opcional

### Migración desde 5.1
1. Agregar `blueprint.json` manualmente a la raíz del proyecto:
   ```json
   { "name": "koa-agent-blueprint", "version": "6.0.0", "stack": { "angular": true, "tailwind": true, "primeng": true, "gsap": true, "supabase": true } }
   ```
2. Agregar marcadores `<!-- AUTO-GENERATED:BEGIN -->` / `<!-- AUTO-GENERATED:END -->` a cada `indices/*.md`
3. Copiar `scripts/indices-sync.js` y `scripts/lint-arch-wrapper.js`
4. Agregar a `package.json`: `"indices:sync": "node scripts/indices-sync.js"`
5. Copiar `indices/ANTI-PATTERNS.md`

---

## [5.1.0] — 2026-03-16

### Added
- **ToastService** — wrapper sobre PrimeNG MessageService con duraciones pre-configuradas
- **core/utils/** — `date.utils.ts`, `validation.utils.ts` con barrel export
- **Tailwind @utility** — `btn-primary`, `btn-secondary`, `btn-ghost` con tokens semánticos
- **Lucide icons** expandidos de 24 a 58 iconos curados
- **linkedSignal()** — patrón de two-way binding en Facades para formularios
- **pre-write-guard.js** actualizado con checks para MessageService directo y context injection expandido

### Changed
- `_variables.scss` — eliminado branding específico, aliases legacy
- `_primeng-overrides.scss` — 1122 a 803 líneas (limpieza de dead code)
- `tailwind.css` — btn utilities usan tokens en vez de valores hardcodeados

### Migración desde 5.0
1. Crear `core/services/toast.service.ts` y reemplazar inyecciones directas de `MessageService` en componentes
2. Crear `core/utils/` con barrel export
3. Actualizar `tailwind.css` con las nuevas `@utility`
4. Actualizar `app.config.ts` con los 58 iconos Lucide

---

## [5.0.0] — 2026-03

### Added
- Sistema de hooks completo (7 hooks): pre-write-guard, discovery-tracker, bash-guard, compact-recovery, post-edit, sync-check, file-protector
- 9 reglas arquitectónicas en `.claude/rules/`
- 7 skills con frontmatter oficial
- 8 índices de memoria viva en `indices/`
- Boilerplate Angular completo con KPI card, skeleton, icon component
- Design system con Bento Grid, Frosted Cards, GSAP animations

### Notes
- Primera versión con sistema de guardrails automáticos
- No hay migración desde versiones anteriores — generar proyecto nuevo
