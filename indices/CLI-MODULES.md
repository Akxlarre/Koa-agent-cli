# CLI Modules — Registro de Módulos del Generador

> Fuente de verdad para la arquitectura de `bin/` y `lib/`.
> Actualiza esta tabla al agregar, modificar o eliminar módulos.

## Entry Point

| Archivo | Responsabilidad | Tamaño actual |
|---------|----------------|---------------|
| `bin/index.js` | Entry point: resuelve stack, ejecuta preflight, muestra inquirer prompts, orquesta el flujo de scaffolding. Sin lógica de negocio propia. | 148 líneas (techo declarado: ~150, con test) |

## lib/ — Módulos especializados

| Módulo | Responsabilidad | Exports principales | Dependencias externas |
|--------|----------------|---------------------|-----------------------|
| `lib/config.js` | Resolución de stack desde CLI flags y koa-config.json. Validación de nombres de proyecto y del schema de `blueprint.json` (contrato compartido con Wikiflow: `tier`/`team`/`product` opcionales, `scaffoldMode` con alias legacy `mode`). Constantes globales. | `BLUEPRINT_VERSION`, `AYUDA`, `leerArgumentos(args)`, `stackSinBoilerplate(stack)`, `MIN_NODE_MAJOR`, `ANGULAR_MAJOR`, `VITEST_RANGE`, `SUPABASE_CLI_RANGE`, `resolveStack()`, `validateProjectName()`, `validateBlueprintJson()`, `parseMajor()`, `parseJsonc()`, `zonaDelEquipo()` | fs, path, chalk |
| `lib/runner.js` | Wrapper `spawn` asíncrono para comandos externos. Plataforma-aware (Windows .cmd). | `run(cmd, args, opts)`, `NPM`, `NPX` | child_process |
| `lib/preflight.js` | Verificación de requisitos del sistema. Termina con exit(1) si falta npm/npx. Warnings para git/docker. | `preflight()`, `checkCommand(cmd, args, opts)` | child_process, chalk, lib/config.js |
| `lib/installer.js` | Instalación de dependencias npm condicionales por stack. Creación del proyecto Angular base con `ng new <projectName>` dentro de un directorio padre temporal. Pinea Angular a `ANGULAR_MAJOR`, Vitest a `VITEST_RANGE` y la CLI de Supabase a `SUPABASE_CLI_RANGE` (queda como dependencia del proyecto: los scripts `supabase:*` la necesitan), y alinea los satélites (`@angular/animations`, PrimeNG, NgRx) al major de Angular. No corre `supabase init`: la carpeta llega de `templates/`, y el init dejaba una configuración que le ganaba (`HUE-060`). Al final da formato al código y puebla los índices (esto último, también en Inject Only cuando llega `scripts/`); si algo de eso falla, avisa y sigue. | `createAngularProject(projectName, tempParentDir)`, `installDependencies(targetDir, stack)`, `formatProject(targetDir, files?)`, `syncIndices(targetDir)` | lib/runner.js, lib/config.js, fs, path, chalk, ora |
| `lib/scaffolder.js` | Copia de templates al directorio destino **respetando lo que ya existe** (`CLI_OWNED` = el harness, que se actualiza uniendo lo que el proyecto cambió con `lib/entregado.js`; el resto se preserva; `PROJECT_OWNED_FILES` = lo que no pisa si no hay historial con qué compararlo). La primera vez —no está `blueprint.json` ni el guardia de una versión anterior a él (`tieneKoa`)— todo lo que ya existe es del proyecto: queda, la versión de Koa va a `tmp/koa-<versión>/` y solo se une `settings.json`; salvo desde un clon completo, que lo compara cada vez, lo que quedó se anota con `!` en `managedPaths` (`HUE-070`). En Inject Only instala o actualiza también `scripts/` y sus comandos en `package.json` (`COMANDOS_DE_KOA`): lo que ya tenía el mismo nombre queda y se anota con `!` en `managedPaths`, y el catálogo de patrones llega sin citar el boilerplate que no llegó (`SIN_CITAR`, `HUE-069`). Al sumar Antigravity, las reglas y skills que el proyecto ya tenía en `.agents/` también quedan y se anotan (`agentsDeAntes` las mira antes de copiar `.claude/`), y `hooks.json` se une por grupo, ahí y en cada actualización (`conSusGrupos`, `HUE-075`). Quien ya tiene el puente lo recibe al día sin repetir la opción (`HUE-076`). Si el `type` de un `package.json` del proyecto deja sin correr lo de Koa, dice qué línea quitar (`avisarTipo`). A un `.mcp.json` que ya existía le suma solo el servidor `playwright`, el navegador de `/verify` (`sumarNavegador`, `HUE-077`). No trae de vuelta lo que el proyecto sacó. Patching de tsconfig, angular.json, index.html (la CSP), app.config.ts, `.gitignore` (el bloque de Koa sobre el de `ng new`) y `.mcp.json` (`{{ANGULAR_MAJOR}}`). Los tres primeros son **requeridos**: si faltan, para (`patch()`). Merge de blueprint.json. Si el proyecto ya tiene su base en Supabase no recibe `supabase/` (`HUE-061`). Sin npm. | `copyTemplates(templatesDir, targetDir, projectName, stack, { proyectoNuevo })` → `{ scriptsNuevos, suyos }` (incluye los adapters; con `stack.antigravity` o el puente ya instalado, `.agents/` se arma desde el `.claude/` del proyecto, con las reglas traducidas), `injectBoilerplate(templatesDir, targetDir, stack)`, `writeBlueprintJson(targetDir, isFull, stack, suyos)` | fs, path, chalk, lib/config.js, `templates/boilerplate/scripts/lib/agents-mirror.js` (la traducción de reglas a Antigravity y qué es del proyecto en `.agents/`: lo mismo que después verifica ARCH-35) y `harness-scope.js` (cómo lee ARCH-45 el catálogo de patrones), lib/entregado.js |
| `lib/entregado.js` | Qué hacer al actualizar con un archivo que el proyecto quizás cambió. Lo que está en el historial de este repo lo escribió Koa y se reemplaza; lo demás se une con `git merge-file` a partir de la versión más parecida entre las que el proyecto pudo tener: las anteriores a `fecha` (`HUE-072`). Un JSON se une por su estructura, y `settings.json` hook por hook: lo que el proyecto sacó lo dicen sus versiones `anteriores`, y lo que nunca `tuvo` llega (`HUE-071`). Con `primera`, lo que hay no partió de Koa: un JSON se suma desde `{}`, y un merge que no trajo nada no cuenta como unión. Sin historial, `historial` devuelve `null`; si un clon recortado empieza después que el proyecto, `resolver` devuelve `no-se-sabe`. | `historial(raizKoa)`, `recortado(raizKoa)`, `borrados(proyecto, rutas)`, `anteriores(proyecto, rel)`, `comandosBorrados(proyecto)`, `conSusVariables(version, actual)`, `resolver(actual, nuevo, versiones, { json, fecha, primera, anteriores, tuvo })`, `unirJson(base, mio, nuevo)` | git, fs, os |
| `lib/generator.js` | Generador de artefactos para proyectos KoA existentes. Subcomando `generate feature [nombre] [--type list\|detail\|form] [--singular Nombre]`. Valida blueprint.json, resuelve variables de nomenclatura, escribe 5 o 6 archivos sin sobreescribir, les da el formato del proyecto, avisa si usan piezas del boilerplate que el proyecto no tiene y dice qué queda por hacer a mano. | `runGenerate(args)`, `featureVars(domain, Domain)`, `applyTemplate(template, vars)`, `buildFileList(srcDir, domain, type)`, `proximosPasos(type, vars)`, `piezasQueFaltan(srcDir, generados)` | fs, path, chalk, inquirer, lib/feature-templates.js |
| `lib/feature-templates.js` | Plantillas de código para el generador de features. Sin lógica, solo strings con las variables de `featureVars()`. | `FEATURE_TEMPLATES` (10 entradas: repository, facade, smart-page, drawer-form, repository-spec, facade-spec, facade-detail, smart-page-detail, drawer-form-detail, facade-detail-spec) | — |
| `lib/prompts.js` | De dónde salen las respuestas: prompts de inquirer y los dos modos de `TEST_MODE`. Sin FS ni spawn — qué se hace con las respuestas es de `bin/index.js`. | `askWhatToBuild(nombre)`, `esFullScaffold(action)`, `applyAiTools(stack, aiTools)`, `applyPresets(stack, answers)` | inquirer, path, lib/config.js |
| `lib/ui.js` | Salida visual: banner ASCII y mensaje de éxito con próximos pasos. Sin FS ni spawn. | `printBanner()`, `printSuccess(projectName, isFull, linterNuevo)` | chalk, lib/config.js |

## Subcomandos

| Subcomando | Uso | Descripción |
|------------|-----|-------------|
| `generate feature [nombre] [--type list\|detail\|form]` | Dentro de un proyecto KoA existente | Genera archivos pre-conectados según el tipo: **list** (6 archivos: repository + facade + página + formulario + 2 specs), **detail** (6: lo mismo para un solo registro, con su ruta), **form** (5: sin página, para abrirlo desde otra). El formulario va en el panel lateral. La lista y la ficha de un dominio conviven y comparten el Repository. Default: `list`. Si se omite `[nombre]`, muestra prompt interactivo con selector de tipo. `--singular` corrige el nombre del modelo cuando la heurística del plural falla (`categories` → `Categorie`); en modo interactivo el prompt ya lo ofrecía. |

## Flags CLI (scaffolding inicial)

| Flag | Default | Efecto |
|------|---------|--------|
| `--no-supabase` | supabase=true | Excluye Supabase del stack. En un proyecto nuevo se rechaza (`HUE-053`) |
| `--no-primeng` | primeng=true | Excluye PrimeNG del stack. En un proyecto nuevo se rechaza |
| `--with-gsap` | gsap=false | Incluye GSAP en el stack |
| `--with-ngrx-signals` | ngrxSignals=false | Incluye NgRx Signal Store |
| `--with-e2e` | e2e=false | Incluye Playwright E2E |
| `[nombre]` | — | Nombre del proyecto nuevo, sin preguntarlo |
| `-h`, `--help` / `-v`, `--version` | — | Contesta y termina |

Lo que no está en esta tabla ni en `OPCIONES` de `lib/config.js` detiene el CLI.

## Variables de entorno

| Variable | Valores | Efecto |
|----------|---------|--------|
| `TEST_MODE` | `inject` | Salta inquirer, usa modo inject-only |
| `TEST_MODE` | cualquier otro valor truthy | Salta inquirer, usa Full Scaffold con `TEST_PROJECT_NAME` |
| `TEST_PROJECT_NAME` | string | Nombre del proyecto en TEST_MODE full scaffold |

## Tests del generador (`test/`) — `npm test`

Corren con `node --test *.test.mjs` desde la raíz. No confundir con las cuatro suites del
payload, que corren en el layout de un proyecto generado (ver `TEMPLATES-REGISTRY.md`).

| Archivo | Qué fija |
|---|---|
| `test/presets.test.mjs` | El preset `b2b-app` llega de `--preset` o del prompt a `blueprint.json` → `presets`, que es donde lo lee ARCH-47. Inject Only lo puede activar, nunca apagar en silencio |
| `test/harness-catalogs.test.mjs` | El payload nace en verde para ARCH-36/45/46: sin credenciales escritas, `docs/PATTERNS.md` cita rutas que existen, y `docs/HARNESS-SCOPE.md` clasifica cada regla, antipatrón y skill |
| `test/clases-muertas.test.mjs` | Lo que escribe `generate feature` y lo que recomienda ARCH-08 no son clases que `tailwind.css` no genera |
| `test/plantillas-feature.test.mjs` | Lo que escribe `generate feature` usa componentes, inputs y directivas que existen en el boilerplate, importados y con el tipo correcto (`HUE-037`); que los próximos pasos nombran lo que se escribió, y que cada commit que proponen entra en `COMMIT-02` |
| `test/indices-vigentes.test.mjs` | Los índices nombran archivos que existen, y cada pieza del boilerplate tiene su fila en `templates/indices/` |
| `test/antigravity-bridge.test.mjs` | Puente de Antigravity contra los hooks reales y contra los propios de un proyecto: `matcher`, `if`, `args`, `timeout`, `async` y `onFailure` deciden lo mismo que en Claude Code, con tablas medidas contra él (`HUE-076`). Y el scaffold con `.agents/`: en verde para ARCH-35 (AC6), toda regla con un `trigger:` válido y las `always_on` dentro del presupuesto |
| `test/scaffolder.test.mjs` | Precedencia de copia: el CLI corrido dentro de una carpeta con trabajo del usuario no lo pisa (`CLI_OWNED` vs. lo que se preserva), y a un proyecto con su propia base no le suma la de Koa (`HUE-061`) |
| `test/inject-only.test.mjs` | Corre el CLI entero sobre proyectos que ya existían: llega lo que promete el README, lo suyo queda y sigue corriendo, el linter no marca nada que haya traído Koa, y una segunda corrida no cambia nada, con el historial de Koa y sin él (`HUE-069`). La primera vez queda todo lo que el proyecto ya tenía, con los hooks de Koa conectados junto a los suyos (`HUE-070`), los tests del harness pasan con esos hooks y siguen viendo uno roto (`HUE-073`), y los hooks propios corren igual en ESM que en CommonJS (`HUE-074`). `--with-antigravity` no pierde lo que había en `.agents/`, ni reescribe `.claude/` por un enlace (`HUE-075`), y sin repetir la opción el puente se actualiza igual (`HUE-076`) |
| `test/entregado.test.mjs` | Actualizar un proyecto: lo intacto se reemplaza, lo cambiado se une, lo que choca queda y lo sacado no vuelve; sin historial, reemplaza y lo nombra. También uno con Koa de antes de `blueprint.json`, los cinco cambios que un proyecto le hace a los hooks de Koa sobre cada versión que Koa entregó (`HUE-071`), y de qué versión se parte (`HUE-072`) |
| `test/gitignore.test.mjs` | Qué se commitea en un proyecto generado, preguntándole a git: proyecto nuevo, Inject Only en carpeta vacía y sobre un repo ajeno (`HUE-039`) |
| `test/patch-contract.test.mjs` | Los parches sobre la salida de `ng new`. Los tres requeridos paran el CLI si el archivo no está (`HUE-022`) |
| `test/jsonc.test.mjs` | `parseJsonc` respeta strings: un `tsconfig.json` con `$schema` no pierde los path aliases (`HUE-020`) |
| `test/templates-sql.test.mjs` | Las migraciones que viajan al proyecto cumplen las reglas de permisos y RLS del linter y del guard, y sin sesión no se lee ningún perfil (`HUE-059`) |
| `test/argumentos.test.mjs` | Lo que se escribe después del comando: una opción desconocida, dos nombres o un valor que falta lo detienen sin escribir nada; un proyecto nuevo sin Supabase o sin PrimeNG no se crea; la lista y la ficha de un dominio conviven (`HUE-053`, `HUE-082`) |
| `test/set-env.test.mjs` | `scripts/set-env.js` escribe la clave pública de Supabase, rechaza la del servidor y no la muestra en el log. Con `--revisar`, frena en CI un build sin claves (`HUE-081`) |
| `test/feature-fallas-bd.test.mjs` | Lo que escribe `generate feature` no esconde fallas de la base: corre el Repository y los Facades generados contra una base que rechaza la consulta o filtra la fila, y mira qué lanza y qué dice el toast |
| `test/generador-callado.test.mjs` | El generador de features no escribe sobre archivos existentes |
| `test/smoke-comprobaciones.test.mjs` | **Cruza la dualidad**: `COMPROBACIONES` (payload) contra los scripts que emite `lib/scaffolder.js` (generador). Único lugar donde los dos contextos se miran (`ACO-010`) |
| `test/eval-capas.test.mjs` | Sin llamar al modelo: cada brazo de `evals/capas/` quita de verdad su capa en el payload de hoy, y las piezas que busca siguen en el boilerplate |
| `test/galeria-visual.test.mjs` | Cada pieza y cada directiva que anima están en la galería de `test/visual/`, que no usa PrimeNG ni GSAP por su cuenta, y ninguna referencia quedó suelta |
| `test/visual/` | `npm run test:visual` — cómo se ve cada pieza, su accesibilidad, el teclado y la curva de sus animaciones, contra `referencias/`. Cómo aprobar un cambio, en su README |
| `test/sql/migraciones.test.mjs` | `npm run test:sql` — las migraciones de `templates/supabase/` y sus tests pgTAP contra un Postgres de verdad, y que cada una se pueda correr dos veces. Falla si no hay Postgres (`HUE-094`) |
| `test/integracion/proyecto-nuevo.test.mjs` | `npm run test:integracion` — crea un proyecto con dependencias y comprueba que se puede reinstalar, que la CLI de Supabase acepta su configuración y es la de Koa (`HUE-060`), que los índices nacen poblados y que sus scripts pasan, y fallan con un defecto adentro (`HUE-040`). ~2 min |
| `test/integracion/ejemplos-docs.mjs` | Lo usa el anterior: compila cada ejemplo de las skills, reglas, índices y README que recibe el agente |
| `test/integracion/ng-new.test.mjs` | `npm run test:integracion` — corre `ng new` de verdad y le pasa `architect.js` encima (`HUE-021`, `HUE-022`) |

## Eval de capas (`evals/capas/`) — `npm run eval:capas`

Mide qué aporta cada capa del harness: la misma tarea, en el proyecto completo y sin esa capa.
**Gasta uso real del modelo**, no está en el CI y no viaja en el paquete npm.

| Archivo | Qué hace |
|---|---|
| `evals/capas/correr.mjs` | Copia un proyecto generado, le quita la capa, lanza `claude -p` con un entorno mínimo y chequea el resultado. `--en-seco` hace todo menos llamar al modelo; `--repasar` vuelve a pasar las pruebas ocultas sobre lo ya guardado |
| `evals/capas/brazos.mjs` | Qué quita cada brazo: `completo`, `sin-indices`, `sin-reglas`, `sin-koa`. Falla si el texto a quitar ya no está |
| `evals/capas/tareas.mjs` | Los pedidos, qué piezas del boilerplate los resuelven y, en `callado`, lo que nadie pidió y el negocio espera |
| `evals/capas/base-datos.mjs`, `base-datos.sql` | Postgres y PostgREST de verdad, sin Docker, para las tareas con `base: true`: `supabase-js` contra las migraciones que dejó el agente |
| `evals/capas/semillas/` | Lo que el proyecto ya tenía antes del pedido |
| `evals/capas/medir.mjs` | De la transcripción y el diff a números |
| `evals/capas/ocultos/` | Pruebas que el agente no ve: abren la app y miran texto, roles y clics |
