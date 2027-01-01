# Registro de hallazgos

> **Cada hallazgo se describe UNA vez, acá.** Las fichas solo lo referencian por ID.
> Si un hallazgo vive dentro de una ficha, no se puede contar, ordenar por severidad ni
> agrupar por tipo — y el pase general se vuelve imposible.

## Taxonomía

Seis tipos, cerrados. Si algo no entra en ninguno, primero preguntate si realmente es un
hallazgo; recién después agregá un tipo (y documentalo acá).

| Tipo | Nombre | Qué es | Ejemplo del repo |
|---|---|---|---|
| `INC` | Inconsistencia | La documentación dice X, el código hace Y | `TEMPLATES-REGISTRY.md` dice 16 hooks cableados; son 17 |
| `DEC` | Chequeo decorativo | Existe, corre, pasa — y no puede fallar | ARCH-24 y ARCH-26, muertas hasta que existió `provocar-reglas.mjs` |
| `ACO` | Acoplamiento no declarado | Una pieza depende del formato de otra sin que figure en `templates-contract.md` | — |
| `DUP` | Autoridad duplicada | Dos piezas deciden lo mismo, posiblemente con criterios distintos | `session-start` y `discovery-tracker` escriben el mismo flag |
| `HUE` | Hueco | Nadie cubre esto: sin test, sin mecanismo, sin dueño | los hooks sin archivo de test |
| `CAR` | Carga | Correcto, pero cuesta más contexto/fricción de lo que aporta | una regla que se inyecta siempre y ningún mecanismo aplica |

> `CAR` es el tipo que casi nadie incluye y en un harness es central: **una pieza puede
> ser correcta y aun así ser neta negativa**, porque cada regla, cada skill
> model-invocable y cada inyección paga renta en la ventana de contexto.

> `SEC-001` usó el prefijo `SEC` dentro del tipo `DEC` porque la taxonomía se quedó corta:
> un guardrail que además **abre** una superficie de ataque no es exactamente «un chequeo
> que no puede fallar». Se mantiene como `DEC` para no cambiar la taxonomía a mitad de la
> auditoría (regla 1 del README); decidir en el pase general si `SEC` merece ser un tipo
> propio y, si se agrega, reclasificar hacia atrás.

## Severidad

| Nivel | Criterio |
|---|---|
| `S1` | Rompe proyectos generados, o desactiva un guardrail sin que nadie se entere |
| `S2` | Comportamiento incorrecto o engañoso, con workaround conocido |
| `S3` | Deriva, redundancia o costo evitable. No rompe nada hoy |

> **Regla de ponderación por contexto:** un hallazgo en el **harness** (contexto B) sube
> un nivel respecto del mismo hallazgo en el **generador** (contexto A). El generador
> falla ruidoso y una vez; el harness falla en silencio y replicado en cada proyecto
> generado.

## Estado

`abierto` · `en análisis` · `aceptado` (se decide convivir, con motivo) · `resuelto` · `descartado`

El que vale es el de la tabla. Al cerrar un hallazgo se cambia también el de su ficha: si no
coinciden, `test/hallazgos.test.mjs` falla (`INC-033`).

---

# Registro

<!--
Formato de ID: <TIPO>-<NNN> correlativo dentro del tipo. Los IDs no se reutilizan.
Ordenar por ID, no por severidad — el orden por severidad se hace en el pase general.
Agregar filas al final; la ficha de detalle va debajo de la tabla.
-->

| ID | Sev | Unidad | Una línea | Estado |
|---|---|---|---|---|
| `INC-001` | S2 | `S-01` | **(reescrito)** El namespace ARCH está repartido en tres implementaciones sin registro único; `ARCH-14` está documentado y no lo emite nadie | resuelto en su mitad verificable · `lib/guard-rules.js` es el registro del guard; un test cruza los IDs emitidos contra el registro y contra sus anclas en el doc. `ARCH-14` sigue siendo fantasma (lo cubre `HUE-026`) |
| `CAR-001` | **S1** | `H-06` | `plan-injector` inyecta ~6.155 tokens en CADA Edit, sin dedup ni techo — la única pieza del harness sin ningún control de costo | resuelto · `lib/budget.js` — 246.220 → 24.330 chars en 10 ediciones |
| `DEC-002` | S2 | `H-05` | `GATE-A1` de `harness-gate` se satisface con la palabra «cuando»; 12 de 15 reglas reales ya lo cumplen sin intentarlo | resuelto · se evalúa por párrafo, no por archivo: era peor de lo descrito — una lección buena arriba absolvía todo lo de abajo, para siempre |
| `INC-005` | S2 | `H-03` | `spec-gate` y `plan-injector` clasifican el mismo archivo con listas de exención distintas | resuelto · las dos preguntas son `paths.isProductCode`; hay un test que compara gate contra injector archivo por archivo |
| `HUE-010` | S2 | `H-03` | Los 3 hooks de `sdd/` y `context-enrichment-guard` leen stdin sin el cap SEC-04 | resuelto · `spec-gate` y `context-enrichment-guard` migrados a `lib/payload.js`; ningún hook acumula stdin sin tope |
| `HUE-011` | S2 | `H-03` | Cero tests en todo `sdd/`: 3 hooks, ~360 líneas, el motor SDD entero | resuelto · los tres hooks de `sdd/` tienen test: 42 + 35 + 16 = 93 |
| `HUE-012` | S2 | `H-04` | Las ~20 reglas regex de `pre-write-guard` no las cubre `provocar-reglas.mjs` | resuelto · las 19 reglas mudas ahora dicen su ID y hay un fixture por regla que las provoca de verdad (`guard-rules.test.js`) |
| `ACO-004` | S2 | `H-00` | El orden de los hooks dentro de cada evento es semántico en 3 casos y no está declarado | resuelto · las dependencias de orden declaradas y testeadas; una de las tres se disolvió con `ACO-001` en vez de documentarse |
| `INC-004` | S3 | `H-00` | `TEMPLATES-REGISTRY.md` dice 16 hooks cableados; son 17 | resuelto · 19 archivos, 17 cableados (el 18º comando es `post-edit.js`, que vive en `.claude/scripts/`) |
| `HUE-009` | S3 | `H-00` | Ningún test verifica que los comandos cableados apunten a archivos existentes | resuelto · `settings.test.js`: ruta, sintaxis, evento y los dos matchers con semántica |
| `HUE-013` | S3 | `H-05` | `GATE-B1` bloquearía una regla que documenta un hook; latente, no activo hoy | resuelto · **no era latente**: medido, las tres formas de nombrar `require('fs')` bloqueaban, hasta la mención inline. Se excluye el código citado (cercas y spans); el shebang sigue cerrado |
| `ACO-005` | S3 | `H-01` | `<!-- DETAIL:BEGIN -->` y `**last_updated:**` son contratos de 2-3 piezas sin declarar | resuelto · los dos declarados en `contracts.js` y publicados en `docs/CONTRATOS.md` |
| `ACO-006` | S3 | `H-02` | `koa-prompt-ctx-{sessionId}.json` no declarado | resuelto · el estado pasó a `budget-<clave>.json`, declarado en `contracts.js` |
| `ACO-007` | S3 | `H-04` | `koa-breaker-*.json` y los 11 `koa-ctx-*.flag` no declarados | resuelto · `breaker.json` y `ctx-<categoria>.json` declarados; un test lee las claves que los hooks escriben de verdad |
| `SEC-001` | **S1** | `H-11` | `post-edit.js` interpola la ruta del payload en una cadena de shell: una ruta con comillas ejecuta comandos arbitrarios | resuelto · `execFileSync` con argv — 6 cargas de ataque en el test |
| `DEC-003` | **S1** | `H-11` | `post-edit.js` usa `import` bajo un `package.json` sin `type:module`: no carga en Node 20/21, el mínimo que el CLI exige | descartado en su premisa · pero el costo real —un warning por cada edición, solo visible en el proyecto generado— existía y se cerró: `.claude/scripts/package.json` |
| `HUE-016` | S2 | `H-12` | **(remedido)** Un error con `\|` corrompe la fila UNA vez y se estabiliza; lo que se rompe para siempre es el dedup de esa entrada | resuelto · `lib/lessons.js` escapa el `|` y lo desescapa al leer; 5 fallas con pipe → 1 fila con contador 5 |
| `DUP-002` | S2 | `H-12` | `failure-tracker` y `lint-arch-wrapper` escriben ambos en `LESSONS_LEARNED.md` con formatos distintos | resuelto · la tabla vive entre marcadores `AUTO-GENERATED` y lo de afuera se preserva; verificado que una sección del wrapper sobrevive a 20 fallas |
| `CAR-002` | S2 | `H-17` | `context-guardian` avisa en cada respuesta indefinidamente: no tiene anti-bucle | resuelto · `budget.avisar()`, cuyo default es no repetir |
| `HUE-015` | S2 | `H-10` | `write-tracker` no rastrea `supabase/migrations/**`, que el Discovery Gate sí trata como código fuente | resuelto · una sesión de puro esquema dejaba ciegos a los **tres** consumidores a la vez; `DATABASE.md` es un índice y una migración es lo que lo desactualiza |
| `INC-007` | S2 | `H-14` | `hotfix-autoclose` dice cerrar «al terminar la sesión»; `Stop` corre al final de cada respuesta | resuelto · `/hotfix-close` explícito + el hook como red en `SessionEnd` |
| `HUE-017` | S3 | `H-13` | `compact-recovery` no tiene tope de tamaño: los 4 archivos de `context/` se inyectan enteros | resuelto · `MAX_INDEX_CHARS` + `budget.recortar` + corte en `DETAIL:BEGIN`; el test exige que el aviso diga que recortó |
| `HUE-014` | S3 | `H-08` | El matching contra el índice es por substring: un nombre contenido en cualquier parte del `.md` pasa como registrado | resuelto · medido **6 de 6** componentes inventados pasando como registrados (`x` incluido); `lib/indices.js` pregunta si hay una **fila** que los declare → 1 de 6, y esa una es real |
| `INC-006` | S3 | `H-09` | El docblock de `discovery-tracker` describe solo `indices/`; también escribe el flag ante `context/` | resuelto · el docblock estaba viejo en **dos** direcciones, y había un test con el nombre viejo afirmando lo contrario que `pre-write-guard.test.js`. Los tres consumidores ahora están escritos donde se escribe la línea |
| `INC-024` | S2 | `T-03` | El test de `HUE-029` busca los adapters en `templates/adapters/`, que **no existe en un proyecto generado**: `npm run claude:test-hooks` salía en rojo recién scaffoldeado | resuelto · lo introduje yo en `c734d0c` y lo encontró correr las suites en el layout generado. Mira las dos formas: la fuente acá, `.github/` `.cursor/` `.windsurf/` allá |
| `ACO-008` | S3 | `H-12` | `LESSONS_LEARNED.md` es un contrato de round-trip con dos productores, sin declarar | resuelto · declarado, y el round-trip vive en `lib/lessons.js` — un solo dueño del formato (`HUE-016`, `DUP-002`) |
| `DEC-004` | **S1** | `S-05` | El auditor de reglas cubre 4 de 28 (14%); las 24 sin fixture incluyen las tres de seguridad RLS y las dos que motivaron escribir el script | resuelto · 4/28 → 18/28 → **28/28**. El baseline quedó vacío: no hay ninguna regla que no se haya puesto delante de su propia violación |
| `INC-009` | S2 | `S-05` | `SEC-RLS-01/02/03` no están en el baseline: `lint:arch:provocar` sale en 1 en cualquier proyecto recién generado | resuelto · las tres RLS tienen fixture; la corrida sale en 0 |
| `HUE-018` | S2 | `S-01` | `require('typescript')` sin guarda: con TypeScript 7 el linter muere con un `TypeError`, no con un mensaje | resuelto · `lib/typescript-guard.mjs` distingue los **dos** modos de fallo —falta el paquete, o la API cambió— y sale en 1, no en 2 |
| `INC-008` | S2 | `S-01` | El boilerplate que el CLI reparte incumple su propia `ARCH-09`: `section-hero.component.ts` tiene 1.170 líneas contra un límite de 200 | resuelto · la regla medía el `@Component` (template inline), no la clase: `tabs` era falso positivo; `section-hero` 258 → 198. `lint:arch` limpio |
| `HUE-019` | S2 | `S-11` | Reglas con test de función pura pero sin fixture: nadie comprueba que el linter las reporte de verdad — el hueco donde vivían `ARCH-24` y `ARCH-26` | resuelto · las 9 que faltaban tienen fixture; 7 dispararon a la primera, 1 era un fixture mal escrito y 1 destapó `INC-023` |
| `INC-010` | S2 | `S-08` | Los dos scripts de asignaciones salen en 1 en un proyecto que no las usa; `verificar-specs` resuelve el mismo caso con `exit 0` | resuelto · interruptor `specs/AUTHORS.md`: apagada → mensaje y `exit 0` |
| `DEC-005` | S3 | `S-06` | `smoke-scripts` imprime `✅ 0 script(s) comprobados` y sale 0: comete en pequeño el error que audita | resuelto · sale en 1, y distingue las **tres** formas de estar vacío porque cada una pide algo distinto |
| `ACO-009` | S3 | `S-05` | La provocación depende de que la salida de `architect.js` nombre el código de la regla; ese formato no está declarado | resuelto · el hallazgo se quedaba corto: se rompe en la dirección **silenciosa**. Cuatro caracteres en el resumen y la provocación daba `✅ 28/28, exit 0` con una regla muerta adentro. Contrato declarado en `reportError` + trinquete de colateral |
| `ACO-010` | S3 | `S-06` | `smoke-scripts` depende de los nombres exactos de los scripts de `package.json` y de que `ARCH-04` siga activa | resuelto · las dos declaradas y mecanizadas: `comprobacionesHuerfanas()` contra los scripts que emite el scaffolder (test del lado A, único lugar donde los dos lados se ven), y el defecto declara su regla y la verifica contra `architect.js` |
| `HUE-020` | **S1** | `G-02` | `parseJsonc` se come lo que siga a `//` dentro de un string: un `tsconfig.json` con `$schema` deja el proyecto sin path aliases y sin compilar | resuelto · `stripJsonComments` recorre respetando strings; el parche de `tsconfig` pasó a requerido |
| `HUE-022` | **S1** | `G-10` | Los 9 parches son condicionales: si `ng new` cambia de forma no fallan, no hacen nada. Ningún test de integración corre `ng new` | resuelto · `patch()` con `requerido` (los tres archivos sin los que no hay proyecto paran el CLI) + `npm run test:integracion`, que corre `ng new` de verdad |
| `INC-028` | S3 | `R-01` | `enforcement: mecanizada` se presenta como «un hook o el linter la bloquea», y solo bloquea los códigos que nombra: el resto del archivo no lo mira nadie | resuelto · lo mostró la medición de capas: sin `screen-contract.md` la página perdió el skeleton y el linter no dijo nada |
| `INC-029` | S3 | `S-01` (`pattern-guards.js`) | `ARCH-43` marca como error el Realtime que enseña `swr-pattern.md`: un `initialize()` que llama a `super.initialize()` ya hereda lo que la regla pide | resuelto · extender el de `BaseFacade` cuenta como tenerlo |
| `INC-027` | S2 | `S-05` | La provocación reporta «28 reglas mudas» cuando el que no arrancó es el linter: tira la distinción que `HUE-018` construyó | resuelto · encontrado al poner las cuatro suites en CI. Corre el linter en un sandbox vacío primero: si sale distinto de 0 sin nombrar ninguna regla, el problema es el linter |
| `HUE-034` | S2 | `S-02` | La tercera «deuda del método» que el pase declaró nunca se pagó: el camino de fallo de `lint-arch-wrapper` seguía verificado por lectura | resuelto · encontrado al revisar `PASE-GENERAL.md`. Es lo que `npm run lint:arch` invoca de verdad, y el **segundo** productor de un archivo cuyo otro productor reescribe una región entera |
| `HUE-025` | S2 | `T-01` | La cobertura mide que la lógica sea correcta, casi nunca que el sistema la ejecute ni que alguien intente evadirla | resuelto · medido, son **dos ejes en estados opuestos**: evasión ya estaba bien (79 asserts de bloqueo contra 68 de paso), ejecución no tenía ningún mecanismo. `hook-wiring.test.js` cubre el segundo en sus tres direcciones |
| `HUE-021` | S3 | `G-08` | Ningún test genera una feature y le corre `architect.js` encima | resuelto · no hacía falta `npm install`, solo **un paquete**: se instala el `typescript` que el propio proyecto declara y el linter corre sobre la salida real de `ng new` |
| `HUE-023` | S3 | `A-01` | La calidad del resumen de los subagentes no es verificable por ningún mecanismo del repo | resuelto · la calidad no, y va a seguir sin serlo. Lo demás sí: el formato que promete, los permisos con los que corre, y lo que el harness afirma de él |
| `INC-026` | S2 | `A-01` | `.claude/CLAUDE.md` presenta a `index-syncer` y `code-judge` juntos como «permisos de escritura acotados», y sólo uno los tiene | resuelto · encontrado al cerrar `HUE-023`. El syncer corre con `Bash`, `Write` y `Edit`; el propio párrafo explicaba dos líneas más abajo por qué eso vuelve promesa una garantía |
| `HUE-024` | S3 | `A-01` | Nadie verifica que los comandos que los procedimientos de los subagentes mencionan existan en `package.json` | resuelto · las **64** menciones de `npm run X` del payload se contrastan contra los scripts que declara el scaffolder |
| `HUE-026` | S3 | `T-01` | `doc-links.test.js` verifica «regla emitida → documentada» pero no la inversa; por eso no atrapó `ARCH-14` | resuelto · `doc-links.test.js` verifica las dos direcciones; encontró un segundo fantasma, `A11Y-04`, que la auditoría no tenía |
| `INC-011` | S3 | `G-01` | `bin/index.js` tiene 169 líneas contra el techo de ~150 que declara `cli-architecture.md` | resuelto · los prompts salieron a `lib/prompts.js`; 169 → 122 líneas, con test contra el techo de la regla |
| `INC-012` | S3 | `G-02` | Los nombres reservados de Windows solo se validan **en** Windows | resuelto · se validan siempre, no solo en win32 |
| `INC-013` | S3 | `G-07` | La mitigación de `deriveSingular` («el prompt permite corregirlo») no existe en modo no-interactivo | resuelto · `--singular <Nombre>` + se imprime lo derivado en modo no-interactivo |
| `ACO-011` | S3 | `A-01` | `.claude/temp/review-diff.patch` es el canal entre `/review` y `code-judge` y no está declarado | resuelto · declarado (lifetime `turno`, scope `sesion`) y publicado en `docs/CONTRATOS.md` |
| `ACO-012` | S3 | `T-01` | Ningún test fija el formato del payload que reciben los hooks; cada uno lo construye a mano | resuelto · `lib/payload.js` lo fija; medido que **5 hooks** seguían parseando stdin por su cuenta, migrado uno y los otros 4 en un baseline que solo se achica |
| `CAR-003` | S2 | `R-01` | **(remedido)** Editar un componente de `features/` inyecta **13 reglas** completas (~19.100 tokens); `visual-system.md` sola es el 28% y matchea seis globs | resuelto · peor caso 76.391 → 71.975; `shared/` −38%, `.scss` −58%, SQL −40%; con tope testeado por ruta |
| `INC-015` | S2 | `K-07` | `sdd/SKILL.md` y dos comandos instruyen `npm run assignments:sync`/`audit`; el scaffolder nunca los escribe en `package.json` | resuelto · los dos npm scripts en `lib/scaffolder.js`, con test que ata comando y script |
| `INC-017` | S2 | `D-06` | Tres convenciones de ID para el mismo track: los comandos generan sin código de autor y `assignments-audit` lo exige. El bug ya ocurrió y se arregló el detector, no el generador | resuelto · una convención con dos formas y el interruptor decide; `parseTrackName` compartido, con test de las dos ramas |
| `DUP-003` | S2 | `K-04` | `/sync-indices`, `index-syncer` e `indices-sync.js` hacen el mismo trabajo en tres capas y nada dice cuál usar cuándo | resuelto · la skill no nombraba **ni al script ni al subagente** y editaba dentro de los marcadores; ahora delega, y sin `Edit` en su frontmatter |
| `HUE-027` | S3 | `R-01` | Nada distingue las 10 reglas mecanizadas de las 5 que son contrato social | resuelto · la partición real era **8/8**, y dos de las «sociales» sí estaban mecanizadas sin decirlo. `enforcement:` en el frontmatter, derivado de quién emite cada código |
| `HUE-028` | S3 | `K-01` | El patrón de «skill con guardrail en su frontmatter» funciona y se usa una sola vez, en `/plan` | resuelto · no era de gusto: el validador miraba **un** directorio y toda la familia SDD escribe en `specs/**/<id>/`, un nombre que no existe hasta que el comando corre. Un flag `--recursive` lo destrabó; cableado en `/spec-new` y `/fix-new` |
| `INC-025` | S2 | `K-02` | `/fix-new` enumera IDs en `specs/fixes/fix-*/` y crea el track en `specs/<id>/`: reutiliza IDs y produce lo que `assignments-audit.js` declara violación de naming | resuelto · encontrado al cablear `HUE-028`. Los dos comandos usan `specs/fixes/<id>/`, con fallback legacy en `/fix-close` igual que `/hotfix-close` |
| `INC-014` | S3 | `R-10` | `visual-system.md` cita `src/styles/_view-transitions.scss`; la ruta real lleva `motion/` | resuelto · era `visual-patterns.md`; corregida, y `doc-links` verifica ahora toda ruta `src/` que la doc cita |
| `INC-016` | S3 | `D-07` | `fix-close.md` manda registrar en `indices/DOMAIN-GOTCHAS.md`, que no existe | resuelto · redirigido a `context/learnings.md`, que es donde ya vive ese conocimiento; un índice nuevo toca cinco piezas y no se decide desde un comando |
| `DEC-006` | S2 | `L-02` | El umbral de 80 chars no salta las plantillas de `context/`: se inyectan enteras, ~3.240 tokens por compactación en un proyecto sin contexto llenado | resuelto · el detector es `budget.sinLlenar`, que mide contenido real |
| `HUE-030` | S2 | `L-05` | `AGENTS.md` y `compact-recovery.js` omiten exactamente los mismos cinco índices; agregar uno obliga a actualizar consumidores independientes y nada lo verifica | resuelto · el hook dejó de tener lista (la lee del disco) y el que sigue teniéndola tiene test |
| `INC-018` | S2 | `L-03` | Dos de tres servidores MCP usan `@latest`, incluido `@angular/cli@latest`, que `lib/config.js` prohíbe con tres párrafos | resuelto · `@angular/cli@{{ANGULAR_MAJOR}}`, sustituido por el scaffolder |
| `INC-019` | S3 | `L-05` | `CLAUDE-USER-GUIDE.md` dice que el linter valida 8 reglas; son 28 | resuelto · la frase se corrigió **y** la cifra dejó de escribirse a mano: un test la deriva de `RULES` y falla contra cualquier doc del payload que afirme otra |
| `HUE-029` | S3 | `L-04` | Los adapters no llevan ningún mecanismo y nada le dice al usuario que ahí las reglas son solo prosa | resuelto · el de Windsurf decía «rules **enforced on every edit**», que en ese editor es falso. Los cuatro avisan ahora, y un test lo exige |
| `ACO-013` | S2 | Lente 1 | 21 artefactos compartidos, 3 declarados. Y `templates-contract.md` vive en este repo, no en el payload: el proyecto generado no recibe ninguna declaración de sus propios contratos | resuelto · los **21** declarados en `contracts.js`, y `docs/CONTRATOS.md` —generado desde ahí, con test de sincronía— viaja al proyecto |
| `HUE-031` | S3 | Lente 2 | `pre-write-guard` capa 1 y `harness-gate` protegen superficies complementarias del harness sin criterio común; ninguno cubre `.claude/skills/` ni `.claude/agents/` | resuelto · `GATE-C1`: el frontmatter que reparte permisos (`tools:`, `hooks:`) no lo edita el agente. La garantía de que `code-judge` no tiene `Bash` la sostenía una línea que él mismo podía cambiar |
| `DEC-001` | **S1** | `C-02` | `spec-diff-check.js` lee el comando de `process.env.TOOL_INPUT` en vez de stdin — nunca bloquea ningún commit | resuelto · lee stdin vía `lib/payload.js` |
| `HUE-002` | **S1** | `C-01` | **(ampliado)** `CLAUDE_SESSION_ID` **no existe**: `sessionId` es siempre `'default'`. Demostrado que una lectura en un proyecto levanta el Discovery Gate de otro | resuelto · `lib/session.js`; los seis hooks migrados, `prompt-context` el último |
| `HUE-005` | **S1** | `C-05` | `blueprint.json` no se valida dentro del proyecto generado, y su `stack` crudo decide qué guardrails corren | resuelto · `lib/blueprint.js`, solo booleanos en claves conocidas |
| `ACO-001` | S2 | `C-02` | `sync-check` borra `session-writes.json` en cada `Stop` (que es por respuesta, no por sesión) | resuelto · la limpieza se mudó a `session-start` con origen `startup` |
| `HUE-001` | S2 | `C-01` | El Discovery Gate solo comprueba que el flag exista; leer `context/` lo levanta sin ningún índice | resuelto · el Gate exige una línea que nombre `indices/`; leer solo `context/` ya no lo levanta |
| `HUE-003` | S2 | `C-01` | `compact-recovery` conoce 10 de 15 índices; GUARDS, LAYOUTS, ROUTES, USAGE-MAP y UTILS nunca se re-inyectan | resuelto · la lista sale de `indices/` en el disco: 10 → 15, sin dejar de ser selectivo |
| `HUE-004` | S2 | `C-03` | `spec-reflection` calla cuando no hay ninguna casilla marcada — el caso exacto que debería atrapar | resuelto · lo que separa las dos situaciones son las escrituras de la sesión, no las casillas |
| `HUE-006` | S2 | `C-02` | El contrato con más consumidores (4) es el único de los cinco sin ningún test | resuelto · `task-spec.test.js`: las tres convenciones que atan al productor con sus cinco consumidores, con los consumidores corriendo de verdad |
| `INC-002` | S2 | `C-03` | `--max-age 60` + `--require-file` reportan "no existe ningún spec" cuando existe pero lleva >1h sin tocarse | resuelto · cuatro situaciones, cuatro mensajes; la estructura gana sobre la edad, y sin `--require-file` la edad sigue sin opinar |
| `INC-003` | S2 | `C-05` | `pre-write-guard.js` no figura como consumidor del blueprint en ninguna documentación | resuelto · figura en `contracts.js` y en `docs/CONTRATOS.md`, que **viaja al proyecto generado** — con un test que falla si deja de consumirlo |
| `DUP-001` | S3 | `C-04` | Dos fail modes para el mismo contrato: `indices-sync` avisa y sigue, `assignments-sync` lanza | resuelto · «nada que hacer» ≠ «algo roto» en los dos scripts, y el fallo de `sync` dejó de ser un stack trace |
| `ACO-002` | S3 | `C-03` | `spec-reflection-seen.json` no está declarado como artefacto | resuelto · declarado en `contracts.js` (lifetime `turno`, scope `hilo`) y publicado en `docs/CONTRATOS.md` |
| `ACO-003` | S3 | `C-04` | `indices-cache.json` decide qué se re-parsea y no está declarado como dependencia | resuelto · declarado — y al verificarlo apareció que su **ruta estaba mal**: el registro decía `scripts/` y se escribe en `.claude/temp/`. Ahora hay un test que contrasta cada `path` contra su productor |
| `HUE-007` | S3 | `C-04` | Nada impide editar dentro de los marcadores y perder el trabajo en el siguiente sync | resuelto · `GATE-D1`: la superficie se detecta por los marcadores **en disco**, no por una lista de rutas; el mensaje nombra el generador que corresponde |
| `HUE-008` | S3 | `C-04` | Ningún test fija la partición 13 auto-generados / 2 manuales | resuelto · derivada del disco (¿tiene marcadores?), no de una lista de nombres; los 2 manuales se nombran porque **son** la excepción |
| `INC-020` | **S1** | `diseño` | `SessionStart` no corre una vez por sesión: corre en `startup`, `resume`, `clear`, `compact` y `fork`, y el harness lo registra sin matcher | resuelto · matcher `startup\|resume\|clear\|fork` + `cleanup()` por antigüedad |
| `CAR-004` | S2 | `diseño` | Tras una compactación corren `session-start` **y** `compact-recovery`: 85% del output del primero es idéntico al del segundo | resuelto · 26.006 → 8.783 chars por compactación |
| `HUE-032` | **S1** | `diseño` | Los 18 hooks corren dentro de los 5 subagentes y ninguno lee `agent_id`: todo el estado de sesión es un pozo compartido entre el hilo principal y sus subagentes | resuelto · `threadScope()`; el estado de «lo ya dicho» es por hilo |
| `DEC-007` | S3 | `diseño` | Cuatro de las once extensiones exentas de `spec-gate` nunca disparan: `path.extname('.npmrc')` es `''`, y los dotfiles reales se llaman así enteros | resuelto · `lib/paths.js` compara también el basename |
| `DEC-008` | S2 | `diseño` | El detector de plantillas de `context-enrichment-guard` no dispara en un proyecto recién generado: `injectVars` borra el único marcador que buscaba | resuelto · `budget.sinLlenar` mide las tres formas de estar vacío; el motivo del opt-in pasó a ser cierto |
| `DUP-004` | S2 | `diseño` | `discovery-scout` levanta el Discovery Gate del hilo principal, que nunca vio un índice — y `session-start` recomienda esa ruta | resuelto · decidido y testeado: el descubrimiento delegado SÍ cuenta, y el flag registra quién descubrió (ADR-003 §2) |
| `DEC-009` | S2 | `diseño` | El provocador de reglas leía solo stdout: una regla que reporta con `reportWarning` no podía darse por probada nunca — el linter sale en 0 y su aviso va a stderr | resuelto · se leen las dos salidas; ARCH-11 pasó de muda a verde sin tocar la regla |
| `INC-021` | S3 | `diseño` | `writeBlueprintJson(targetDir, projectName, isFull, stack)` acepta `projectName` y no lo usa: el `name` del blueprint es una constante. Una firma que promete algo que la función ignora | resuelto · el parámetro ya no está, en la función y en los 8 llamadores |
| `INC-022` | **S2** | `diseño` | La plantilla canónica de `ASSIGNMENTS.md` no traía **ningún** marcador `AUTO-GENERATED`, y `assignments-sync` se niega a escribir sin ellos: el único camino de escritura de la capa fallaba incluso en un proyecto que hubiera hecho todo bien | resuelto · marcadores en la plantilla + el error dice cómo arreglar un tablero viejo |
| `INC-023` | S2 | `S-01` | `ARCH-07` se llamaba «No @keyframes in app styles» y su mensaje decía «archivo de estilos», pero solo mira `src/app/**`. El blueprint reparte **siete** `@keyframes` en `src/styles/` que la lectura literal convertiría en violaciones | resuelto · el alcance era correcto y las palabras no: las tres puntas dicen «estilos de componente», como el hook siempre dijo |
| `HUE-033` | **S2** | `ejecución` | El trinquete de `CAR-003` estuvo **en rojo desde el commit siguiente al que lo fijó**, y no me enteré: la suite de `scripts/lib/` no entraba en la verificación de cada tanda. El mecanismo funcionó; el que no corría era yo | resuelto · el presupuesto vuelve a estar bajo el tope sin subirlo, y las cuatro suites entran en la verificación |
| `HUE-035` | **S2** | `H-16` | Tras un refactor, `sync-check` frena el cierre con exit 2 y nada lo apaga: correr el script que pide no mueve la fecha de un índice que no cambió | resuelto · el hook corre el auto-indexer él mismo y compara contra la fecha de su caché, no la de los índices |
| `HUE-036` | S2 | `S-03` | `STORES.md` figura entre los 13 auto-generados y ningún script lo escribe; con `GATE-D1`, tampoco puede escribirlo el agente | resuelto · `indices-sync.js` lo genera desde `core/state/`, y un test exige generador para todo índice con marcadores |
| `HUE-037` | **S1** | `G-08` | El listado que escribe `generate feature` no compila, y el spec del repository falla en los tres tipos | resuelto · un test contrasta las plantillas con los componentes, inputs y directivas del boilerplate |
| `HUE-038` | S2 | `ejecución` | `test:integracion` no está en el CI y tenía un rojo viejo (esperaba 28 reglas; son 44) y un verde falso (la suite de guardrails salía en 0 sin correr) | resuelto · el conteo sale de los fixtures y se exige que hayan corrido tests |
| `HUE-039` | **S1** | `G-06` (`scaffolder.js`) | El `.gitignore` de Koa no llegaba a ningún proyecto nuevo: `ng new` ya había creado el suyo. `.env`, `context/` y `.claude/temp/` se commiteaban | resuelto · se agrega al de `ng new`, y `.claude/.gitignore` cubre lo del harness |
| `HUE-040` | **S1** | `G-05` (`installer.js`) | Un proyecto recién creado no podía correr `npm ci` ni instalar otra librería, y no pasaba sus propios chequeos: nadie los había corrido con dependencias instaladas | resuelto · Vitest y NgRx fijados, y una prueba de integración que crea el proyecto y le pasa todo |
| `HUE-041` | **S1** | `G-05` (`installer.js`), linter | El hook que formatea al editar apagaba ARCH-25 sin que nadie se enterara, y el proyecto nacía con otro formato que el suyo: 109 de 153 archivos de `src/` | resuelto · la regla entiende las dos comillas y advierte si no puede correr; el CLI formatea al crear |
| `HUE-042` | **S1** | `H-00` (`settings.json`), todos los hooks | Un `cd` del agente apagaba los 19 hooks por el resto de la sesión, sin que nadie se enterara | resuelto · la ruta del script sale de `CLAUDE_PROJECT_DIR` y cada hook busca la raíz del proyecto antes que nada |
| `HUE-043` | S2 | `H-07` (`bash-guard.js`) | Bash Guard solo reconocía un destino que dijera `src/app/`: `cd src/app && cat > core/x.ts` escribía código sin que ningún guard lo viera | resuelto · cada destino se resuelve contra la carpeta donde corre su comando y se decide sobre la ruta completa |
| `HUE-044` | **S1** | `K-01` (`/plan`), `validate-file-contains.js` | `/plan` y `/review` escribían en `.claude/temp/`, donde Claude Code pide permiso siempre: sin nadie que apruebe, el plan se pierde y su validador frena el cierre nueve veces | resuelto · lo que escribe el agente va en `tmp/`, y el validador avisa una vez por problema |
| `HUE-045` | S2 | `G-06` (`scaffolder.js`) | Inject Only pisaba `.claude/settings.local.json`: los permisos que la persona había aprobado, en un archivo que suele estar fuera de git | resuelto · se siembra una vez y después es de la persona |
| `HUE-046` | **S1** | `L-06` (`base.facade.ts`) | `BaseFacade` mostraba el dato equivocado en cinco casos: error que no se borra, respuesta vieja que pisa a la nueva, refresco caído sin aviso, «no hay nada» con la carga en camino y filas de la sede anterior | resuelto · numera las cargas, retira lo que contesta otra consulta y avisa del refresco fallido |
| `HUE-047` | **S1** | `G-08`, `R-05` (`swr-pattern.md`) | Lo que escribe `generate feature`, y el patrón de escrituras que enseña la regla, perdían cambios: lo creado desaparecía, lo eliminado volvía, un borrado que RLS rechazó decía «eliminado» y un doble clic guardaba dos veces | resuelto · toda escritura termina refrescando, y la integración compila y prueba una feature de cada tipo |
| `HUE-048` | **S1** | `L-06` (`auth.interceptor.ts`) | El interceptor agregaba el token de la sesión a todas las peticiones de `HttpClient`, también a las de terceros | resuelto · va solo a la app, a Supabase y a los orígenes declarados |
| `HUE-049` | **S1** | `L-06` (`auth.facade.ts`, `login`, `topbar`) | La sesión estaba a medias: recuperar la contraseña no dejaba cambiarla, no había cómo salir, una sesión vencida seguía en pantalla y un perfil que no cargaba volvía `member` a un administrador | resuelto · 22 casos recorridos en un navegador con el cliente real de Supabase |
| `HUE-050` | S2 | `H-01` (`session-start.js`), `H-13` (`compact-recovery.js`) | Cada índice entraba cortado a la sesión y se leía como si estuviera entero: de veinte componentes el agente veía cinco, y de los Facades del proyecto ninguno | resuelto · lo que no entra va por su nombre |
| `HUE-051` | S2 | `S-03` (`indices-sync.js`) | El índice sacaba los nombres de buscar en el texto: el ejemplo de un comentario figuraba como un Facade real, y `STYLES.md` mostraba solo el valor oscuro de cada token | resuelto · los nombres salen del AST, y cada token trae sus dos valores |
| `HUE-052` | **S1** | `L-06` (`app.config.ts`, `_primeng-overrides.scss`) | PrimeNG se veía a medias: sin rellenos ni bordes, claro en modo oscuro, en inglés y con las listas recortadas dentro de un cajón | resuelto · capas en el orden de Tailwind 4, y una vitrina de componentes mirada en los dos temas |
| `HUE-053` | **S1** | `G-05` (`installer.js`) | `--no-primeng` y `--no-supabase` en un proyecto nuevo no instalan la librería, pero el boilerplate la importa igual: no compila | resuelto · en un proyecto nuevo se rechaza antes de crear nada |
| `HUE-054` | **S1** | `L-06` (`confirm-modal`, `kpi-card`), `G-08` | `confirm()` no mostraba nada y nunca respondía, `generate feature` borraba sin preguntar y `app-kpi-card` se quedaba en la primera cifra | resuelto · el diálogo existe, se pregunta antes de borrar y el contador sigue al dato |
| `HUE-055` | **S1** | `L-06` (paneles, pestañas) | Un panel perdía lo escrito al cambiar de pantalla, el pie de un formulario largo quedaba fuera, `app-drawer` dejaba la página trabada y las pestañas en el celular, en blanco | resuelto · recorrido en un navegador, en escritorio y celular |
| `HUE-056` | S2 | `L-06` (`safe.pipe.ts`) | `| safe` apagaba la protección de Angular para cualquier HTML, script o dirección | resuelto · solo la dirección de un archivo de Storage, de la app o un `blob:` |
| `HUE-057` | S2 | `R-*`, `K-*`, README de `core/` | Los ejemplos que copia el agente no compilaban, y nada los probaba | resuelto · la integración compila 83 bloques de 43 archivos |
| `HUE-058` | S2 | `L-06` (marco, tokens) | Defectos que el build no ve: clases que no hacían nada sobre `.card`, un botón de tema que decía lo contrario, el menú cerrado del celular que recibía el foco, texto ilegible sobre la portada | resuelto · con un test cada uno, y el contraste de los degradados en `ARCH-25` |
| `INC-030` | **S2** | `R-08` (`screen-contract.md`), `G-08`, `layout-blueprints.md`, `LAYOUTS.md` | La regla de pantallas describía una receta, y el generador, los esqueletos y el dashboard enseñaban otra | resuelto · una sola receta, con el dashboard como referencia |
| `DEC-010` | S2 | `K-03` (`verify`) | El chequeo de pantalla completa medía el scroll del documento, que en el marco nunca se mueve: no podía fallar | resuelto · mide la hoja del contenido |
| `HUE-059` | **S1** | `L-06` (migraciones de fábrica) | `profiles` se leía entera con cualquier cuenta, correos incluidos; y en un proyecto nuevo de Supabase no se leía nada, por falta de `GRANT` | resuelto · con un test pgTAP que viaja al proyecto |
| `HUE-060` | S2 | `G-05` (`installer.js`), `L-06` | La configuración de Supabase de Koa no se aplicaba en ningún proyecto nuevo: `supabase init` dejaba otra que le gana. La CLI 3 además la rechazaba, y los scripts `supabase:*` pedían una CLI que nadie instalaba | resuelto · un solo archivo, validado con la CLI instalada |
| `HUE-061` | S2 | `G-06` (`scaffolder.js`) | Inject Only le sumaba las migraciones de Koa a un proyecto con su propia base | resuelto · no las copia si ya hay configuración o `supabase-js` |
| `HUE-062` | **S1** | `H-07` (`bash-guard`) | El Approval Gate no veía el mismo comando dentro de un script de npm, ni los de la CLI 3 que cambian el proyecto alojado | resuelto · `lib/approval-gate.js`, con sus tests |
| `HUE-063` | S3 | `H-12` (`failure-tracker`), `H-14` (`hotfix-autoclose`) | Los hooks escribían la fecha de UTC: en América, desde la tarde, la del día siguiente | resuelto · `lib/fecha.js` |
| `DEC-011` | S2 | `S-01` (linter), `H-04` (guard) | `SEC-RLS-01` a `03` miran si hay policies, no lo que las rodea: permisos, funciones con los del dueño, vistas y Realtime | resuelto · cinco reglas sobre el acumulado de las migraciones |
| `HUE-064` | S2 | `S-01` (linter), `H-04` (guard) | Los grises de Tailwind, que son el ejemplo de lo prohibido en las guías, no los frenaba nadie. La regla estaba escrita cuatro veces, y las copias ya no decían lo mismo | resuelto · una definición por árbol, comparada con el Tailwind instalado |
| `HUE-065` | S3 | `R-02` (`facades.md`), `R-05` (`swr-pattern.md`), `notifications.md` | Tres guías decían «nada la bloquea», y había reglas que mandaban ahí | resuelto · el test cruza las dos direcciones |
| `DEC-012` | S2 | `S-01` (linter) | Lo que se ve mal o corre donde no debe sin que falle el build: colores fijos, cards a mano, el sanitizador salteado, un efecto en un singleton y contenido repetido | resuelto · `ARCH-48` y `ARCH-50` a `53` |
| `HUE-066` | S2 | `L-06` (migraciones de fábrica) | Una función nueva en `public` nacía abierta a cualquiera, también sin sesión; `SEC-RLS-06` solo mira las `SECURITY DEFINER` | resuelto · la migración inicial las cierra, y el test pgTAP lo prueba |
| `HUE-067` | **S2** | `K-02` (`review`), `security-judge.md`, `H-03` (`spec-gate`) | Las edge functions corren sin RLS y quedaban fuera de todo: ni el juez de seguridad, ni la spec, ni el tope del commit, ni un modelo para copiar | resuelto · con un criterio del juez y dos casos probados |
| `INC-031` | S3 | `S-01` (linter) | `ARCH-38` marcaba como desprotegida la función escrita con el paquete oficial de Supabase | resuelto · reconoce `withSupabase` y sus modos |
| `DEC-013` | S2 | `S-01` (linter) | Leer lo que dice un token sin verificar su firma parece una comprobación y no lo es | resuelto · `ARCH-54` |
| `INC-032` | S3 | `L-04` | Las guías para otros editores contaban 28 reglas, mandaban a escribir los índices a mano y no nombraban a `security-judge` | resuelto · sin el número, con el comando, y un test cruza los subagentes con los archivos que los enumeran |
| `DEC-014` | **S2** | `S-01` (linter) | `startsWith` sobre una ruta de Storage parece un control y no lo es: con `..` en el medio se firma o se pisa el archivo de otra persona | resuelto · `ARCH-55` |
| `HUE-068` | S2 | `security-judge.md` | El criterio de edge functions no decía que un teléfono o un documento no prueban quién escribe | resuelto · en S9, con un caso probado |
| `HUE-069` | S2 | `G-06` (`scaffolder.js`) | Inject Only no instalaba `scripts/` en un proyecto que ya existía, y el README decía que sí: sin linter, sin auto-indexer y con 38 tests en rojo | resuelto · llegan sin tocar lo del proyecto, y un test corre el CLI entero en ese modo |
| `HUE-070` | S2 | `G-06` (`scaffolder.js`) | La primera instalación sin el historial de Koa, que es como llega desde npm, reemplazaba el `CLAUDE.md`, los permisos y los documentos que el proyecto ya tenía | resuelto · lo que ya existía queda, con historial y sin él; solo se une `settings.json` |
| `HUE-071` | S2 | `G-06` (`entregado.js`) | Al actualizar se perdía lo que el proyecto había cambiado en los hooks de Koa, y volvían los que había sacado | resuelto · se unen hook por hook, y lo que se sacó se lee del git del proyecto |
| `HUE-072` | S2 | `G-06` (`entregado.js`) | Al actualizar se comparaba con una versión de Koa que el proyecto nunca tuvo: un guardia nuevo no llegaba, o quedaban archivos viejos | resuelto · la versión de partida tiene que ser una que el proyecto pudo tener; si no está, reemplaza y lo nombra |
| `HUE-073` | S2 | `T-01` (`.claude/tests/`) | Con un hook propio sano, `claude:test-hooks` quedaba en rojo y dejaba de probar los de Koa | resuelto · lo que Koa se exige lo mira solo en sus hooks; de uno propio, que su archivo esté y se encuentre |
| `HUE-074` | **S1** | `H-00` (`hooks/package.json`) | Al instalar Koa dejaba de correr, sin aviso, un hook del proyecto escrito en ESM; o no corría ninguno de Koa, si el proyecto declaraba `"module"` en esa carpeta | resuelto · Koa ya no declara `type`: corren los de los dos. Si lo declara el proyecto, el CLI dice qué línea quitar |
| `HUE-075` | S2 | `G-06` (`scaffolder.js`) | Sumar Antigravity reemplazaba, sin decirlo, los hooks, reglas y skills que el proyecto ya tenía en `.agents/`, y ponía el linter en rojo por los demás | resuelto · quedan, anotados con `!`; la versión de Koa va a `tmp/` y `hooks.json` se une por grupo |
| `HUE-076` | **S1** | `adapters/antigravity/` | En Antigravity, un hook propio con `matcher: "*"` apagaba todos los controles de Koa; uno con `args` no corría, y uno con `if` corría siempre | resuelto · el puente lee cada hook como Claude Code, y llega al actualizar sin repetir la opción |
| `HUE-077` | **S1** | `L-03` (`.mcp.json`), `K-03` (`verify`), `H-07` (`bash-guard.js`) | `/verify` pedía un servidor MCP que Koa no traía, y con él puesto el agente no veía sus capturas. Ese servidor también pisaba `settings.json`, escribía código y corría comandos sin que lo viera ningún control | resuelto · viene en `.mcp.json`, y se suma al de un proyecto que ya tenía uno; el guard mira dónde guarda, y la herramienta que corre comandos está apagada |
| `HUE-078` | **S1** | `H-00` (`settings.json`), `.claude/CLAUDE.md` | Con Claude Code abierto en `src/`, o en una carpeta que contiene al proyecto, no corre ningún control de Koa, y el agente cree que sí | resuelto · el agente tiene que decirlo antes de cambiar nada; depende de que el modelo haga caso |
| `HUE-079` | **S1** | `G-08` (`generate feature`) | La lista generada pedía todo en una consulta, y Supabase corta en 1.000 filas sin avisar: con 2.500 decía «1000 en total» y no encontraba un producto que existía | resuelto · pide de a 1.000 y dibuja de a 100 |
| `HUE-080` | **S1** | `S-01` (`architect.js`) | `lint:arch` decía «cumple con todas las reglas» sin abrir un archivo, en un workspace con `projects/` o en una app con sus propias carpetas | resuelto · dice cuántos archivos revisó y qué quedó afuera; sigue sin revisarlo |
| `HUE-081` | **S2** | `G-06` (`scaffolder.js`), `set-env.js` | `npm run build` sin las claves de Supabase terminaba bien, y la app publicada no abría | resuelto · en CI frena, en tu equipo avisa |
| `HUE-082` | **S2** | `G-01` (`bin/index.js`), `G-08` | El CLI salteaba lo que no entendía: el nombre del proyecto, `--help`, una opción mal escrita, el segundo nombre de `generate`. Y no dejaba tener la lista y la ficha de un mismo dominio | resuelto |
| `HUE-083` | **S2** | `G-06` (`scaffolder.js`) | La CSP bloqueaba la vista previa de una foto y las imágenes de Storage local, y ningún documento decía cómo sumar un servicio externo. El tope de tamaño era el de una app vacía | resuelto |
| `HUE-084` | **S2** | `H-04` (`pre-write-guard.js`) | Con el proyecto guardado en una carpeta `shared/` o `features/`, el guard bloqueaba código correcto | resuelto · mira la ruta desde la raíz del proyecto |
| `HUE-085` | **S2** | `L-06` (`NotificationsService`) | La campana mostraba tres avisos de ejemplo a cualquiera que entrara a la app publicada | resuelto · nace vacía, con `setNotifications()` |
| `HUE-086` | **S2** | `G-08` (`generate feature`) | Si dos personas editan el mismo registro, la segunda pisa a la primera sin que nadie se entere | resuelto · guarda solo si la fila sigue como se abrió; la tabla necesita `updated_at` con su trigger |
| `HUE-087` | **S2** | `L-06` (`topbar`, campos de `shared/`), `_primeng-overrides.scss` | Al cerrar las notificaciones con Escape se perdía el foco; el nombre de los campos de fecha, correo y teléfono no estaba unido al campo; y otros tres problemas de lectura y contraste | resuelto · lo encontró `test:visual`, que ahora lo cuida |
| `HUE-088` | **S3** | `L-06` (`GsapAnimationsService`), `.btn-*` | El rebote de «Guardado» y el temblor de «No se pudo guardar» no se ven: la transición de CSS del botón los aplastaba | resuelto · `MotionService` |
| `HUE-089` | **S2** | `G-06` (`scaffolder.js`) | La fuente de Koa no carga en los proyectos creados desde el 13 de abril de 2026: cada equipo ve la letra de su sistema | resuelto · va dentro del proyecto |
| `HUE-090` | S2 | `H-12` (`failure-tracker.js`) | El aviso de un fallo repetido nunca le llegó al agente: salía en un campo que Claude Code ignora. Y la rotación sacaba primero al que más se repetía | resuelto · avisa a la tercera y cada diez, en el formato que llega; el que se repite pasa al final |
| `HUE-091` | S2 | `A-01` (`discovery-scout.md`) | Koa pide escribir `context/learnings.md` en cada cierre, y solo lo leía al compactar: la lección no estaba al planificar | resuelto · lo lee `discovery-scout`, que es el primer paso de `/plan`, y devuelve lo que aplica |
| `HUE-092` | S3 | `D-01` (`/fix-close`, `/hotfix-close`) | Cada fix y hotfix se cerraba por separado: nada decía que era el cuarto en el mismo lugar. `/hotfix` prometía un «sistema de aprendizaje futuro» que no existía | resuelto · `npm run specs:zonas`, que corren los dos cierres |
| `HUE-093` | S2 | `context/`, `H-10` (`commit-guard.js`) | Lo aprendido y las decisiones no salían de una máquina, y compartirlas sin más habría subido lo que alguien pegara en ellas | resuelto · viajan `learnings.md` y `decisions/`; `COMMIT-04` y `ARCH-36` las revisan. El resto de `context/` sigue local |
| `HUE-094` | **S2** | `supabase/migrations/`, `R-06` (`database.md`) | Lo que construye el agente no guarda quién registró cada cosa, y lo borrado no deja rastro. Lo avisa al final, cuando ya está hecho | resuelto · `historial` viene en el proyecto y la regla pide su trigger en toda tabla del negocio |
| `HUE-095` | S3 | `G-06` (`scaffolder.js`), `app-time.utils.ts` | Todo proyecto nacía con la zona horaria en UTC y nada lo decía: en Chile, el «hoy» de la app cambia a las 20:00 o 21:00 | resuelto · nace con la zona del equipo que lo genera, y el CLI la nombra al terminar |
| `HUE-096` | S2 | `README.md`, `G-01` (`lib/config.js`) | El README, la ayuda del CLI y los documentos del proyecto mandaban a correr `npx create-koa-agent`, que no está en npm: fallaba en el primer paso, y quien registrara ese nombre habría corrido su código en nuestros equipos | resuelto · se instala desde el repositorio, con una guía de punta a punta |
| `HUE-097` | **S2** | `H-06` (`plan-injector.js`), `H-01`, `H-13` | Claude Code corta en 10.000 caracteres lo que dice un hook. Con una spec activa, el agente veía el comienzo de la spec y nunca el plan ni las tareas | resuelto · un techo compartido en `lib/budget.js`; lo recortado dice qué archivo leer |
| `HUE-098` | **S2** | `H-03` (`spec-gate.js`), `H-05` (`harness-gate.js`) | El gate no miraba si la spec estaba aprobada, y el agente podía aprobarla o escribir `--bypass` solo | resuelto · sin aprobar no hay código, y aprobar se le pregunta a la persona |
| `HUE-099` | S3 | `H-04` (`pre-write-guard.js`) | `A11Y-02` miraba solo `.html`, y los 43 componentes de Koa llevan el template en el `.ts` | resuelto · mira los dos |
| `HUE-100` | S3 | `H-*`, `/harness-feedback` | Qué frenó cada hook quedaba solo en la conversación: decidir qué regla sobra, o cuál explica mal, era de memoria | resuelto · `.claude/logs/frenos.jsonl`, que cuenta `npm run frenos` |
| `INC-033` | S3 | `HALLAZGOS.md`, `CLAUDE.md` | 32 fichas decían «abierto» con la tabla en «resuelto», y el `CLAUDE.md` de este repo anunciaba la v6.1.0 | resuelto · corregidas, y un test compara las dos puntas |
| `INC-034` | S3 | `R-05` (`swr-pattern.md`) | La regla enseñaba a publicar una tabla en Realtime con una línea que falla si la migración se corre dos veces, y `database.md` pide que no falle | resuelto · remite a la forma con `IF NOT EXISTS` de la skill `supabase-data-model` |

---

## INC-001 · El namespace ARCH está repartido en tres implementaciones (reescrito)

- **Tipo / severidad:** `INC` · S2 *(era S3; la premisa original era incorrecta)*
- **Unidad:** `S-01` (`architect.js`) y `H-04` (`pre-write-guard.js`)
- **Contexto:** B (harness)

> **Corrección.** La versión anterior de este hallazgo decía que faltaban los códigos
> ARCH-12, 13, 14 y 20 porque no aparecían en `architect.js`. Eso salió de grepear
> literales de string en un solo archivo, y era una conclusión equivocada: tres de los
> cuatro existen, en otros archivos. El hallazgo real es distinto y más interesante.

**Qué encontré**

El namespace de códigos no vive en un solo lugar. Está repartido en tres superficies:

| Superficie | Códigos | Mecanismo |
|---|---|---|
| `scripts/architect.js` | ARCH-01…11, 15…19, 21…26 · A11Y-03 · SEC-RLS-01/02/03 | AST de TypeScript |
| `scripts/lib/a11y-guardrails.js` | ARCH-20 | función pura importada por `architect.js` |
| `.claude/hooks/pre-write-guard.js` | ARCH-01, 02, 04, 05, 06, 07, 08, 12, 13, 27, 28 · A11Y-01/02 · LLM-01/02 · SQL-01 · SEC-ENV-01 · SEC-RLS-01/02/03 | regex, en tiempo de escritura. Registro: `.claude/hooks/lib/guard-rules.js` |

No hay ningún hueco de numeración: 12, 13 y 20 existen. **La excepción es `ARCH-14`**, que
`skills/verify/SKILL.md` documenta como si existiera —«Íconos sin registrar en
`provideIcons()` | ARCH-14 + `icon-registry.js`»— y que ningún archivo emite. Solo aparece
además en un comentario de `class-discipline.js` que lo menciona de pasada.

(`ARCH-99` aparece en `provocacion.test.mjs`, pero es un fixture de test, no una regla.)

**Por qué importa**

Tres consecuencias:

1. **Nadie puede contar las reglas.** Responder «¿cuántas reglas tiene el linter?» exige
   grepear tres archivos y saber que dos de las superficies no son el linter.
2. **Nada previene una colisión.** Si alguien agrega un `ARCH-27` en el hook y otro en el
   linter, no hay registro que lo impida.
3. **`ARCH-14` es una regla fantasma**: documentada, referenciada desde una skill que el
   agente lee, y sin ninguna implementación detrás. Un agente que la busque para cumplirla
   no encuentra nada.

**Evidencia**

```bash
grep -rhoE "(ARCH|A11Y|LLM|SEC-RLS)-[0-9]+" templates/boilerplate/scripts/   templates/.claude/hooks/ | sort -u -V
# → ARCH-01 … ARCH-26 continuo, + ARCH-99 (fixture), A11Y-01..03, LLM-01/02, SEC-RLS-01..03

grep -rn "ARCH-14" templates/ | grep -v auditoria
# → class-discipline.js:22  (comentario: "igual que ARCH-14")
# → skills/verify/SKILL.md:346  (tabla, como si existiera)
#   ningún reportError, ninguna implementación
```

**Propuesta**

Un registro único de códigos —un `.md` o un `.json` que enumere código, superficie que lo
emite y regla— y un test que lo compare contra los tres archivos. Resolver `ARCH-14`:
implementarla o sacarla de `verify/SKILL.md`.

**Estado:** resuelto en su mitad verificable · cómo, en la tabla; esta ficha describe el problema como estaba

---

## DEC-001 · `spec-diff-check.js` lee el comando de una variable de entorno que nadie setea

- **Tipo / severidad:** `DEC` · **S1**
- **Unidad:** `C-02` (session-writes) — confirmar en `H-08`
- **Contexto:** B (harness)

**Qué encontré**

`spec-diff-check.js` está cableado como `PreToolUse` sobre `Bash` para bloquear el
`git commit` cuando hay componentes o facades sin registrar en sus índices. Obtiene el
comando así:

```js
const toolInput = process.env.TOOL_INPUT || '{}';
let cmd = '';
try { cmd = JSON.parse(toolInput).command || ''; } catch { /* ignore */ }
if (!cmd.includes('git') || !cmd.includes('commit')) process.exit(0);
```

Claude Code entrega el payload del hook por **stdin**, no por una variable `TOOL_INPUT`.
Los otros 17 hooks del harness leen stdin; este es el único que no. Sin esa variable,
`cmd` queda vacío, la condición se cumple y el hook hace `exit 0` antes de mirar nada.

**Por qué importa**

Es el guardrail que `.claude/CLAUDE.md` promete para el commit y no ha bloqueado nunca un
commit en ningún proyecto generado. Es el arquetipo exacto de lo que
`docs/CHEQUEOS-QUE-NO-CHEQUEAN.md` describe: un chequeo verde que no puede salir rojo.

Lo llamativo es que **la lógica de detección es correcta**: alimentado por la vía que él
espera, encuentra el componente sin registrar y bloquea con un mensaje útil. No hay que
reescribirlo, solo hay que darle el input por donde llega.

**Evidencia**

Sandbox con `session-writes.json` conteniendo un componente nuevo y un `COMPONENTS.md`
que no lo registra:

```bash
# A — como lo invoca Claude Code de verdad (stdin)
echo '{"tool_name":"Bash","tool_input":{"command":"git commit -m x"}}' \
  | node .claude/hooks/spec-diff-check.js
# → exit 0   (no bloquea)

# B — con la env var que el hook realmente lee
TOOL_INPUT='{"command":"git commit -m x"}' node .claude/hooks/spec-diff-check.js </dev/null
# → exit 2   📋 SPEC-DIFF-CHECK: <app-kpi-card> no está en indices/COMPONENTS.md

# C — contraste: bash-guard, mismo matcher, sí lee stdin
echo '{"tool_name":"Bash","tool_input":{"command":"cat > src/app/x.component.ts <<EOF"}}' \
  | node .claude/hooks/bash-guard.js
# → exit 2   🚫 BASH GUARD

# Es el único hook que usa env vars
grep -ln "process.env.TOOL_INPUT" templates/.claude/hooks/**/*.js
# → spec-diff-check.js
```

No existe `spec-diff-check.test.js`. Un test que le pasara el payload por stdin —como
hacen los otros ocho tests del harness— habría encontrado esto el primer día.

**Propuesta**

Leer el payload de stdin como el resto de los hooks, y escribir el test que faltaba. El
`ACO-001` de esta misma unidad hay que resolverlo a la vez: aunque se arregle la entrada,
el tracker ya está borrado en los turnos posteriores al primero.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-002 · La identidad de sesión sale de una env var, con fallback global

- **Tipo / severidad:** `HUE` · **S1**
- **Unidad:** `C-01` (discovery flag) — afecta también a `koa-breaker-*` y `koa-ctx-*`
- **Contexto:** B (harness)

**Qué encontré**

Cinco hooks derivan la identidad de sesión igual:

```js
const sessionId = process.env.CLAUDE_SESSION_ID || 'default';
```

`pre-write-guard.js`, `prompt-context.js`, `compact-recovery.js`, `session-start.js` y
`discovery-tracker.js`. **Ningún hook lee `session_id` del payload de stdin**, donde
Claude Code lo entrega junto al resto de la información del tool.

Con ese fallback, todos los proyectos de la máquina comparten
`$TMPDIR/koa-discovery-default.flag` — y también `koa-breaker-default.json` (circuit
breaker) y los flags `koa-ctx-*-default.flag` (dedup de inyección de contexto).

**Por qué importa**

Tres consecuencias, todas silenciosas:

1. **Fuga entre proyectos.** Leer un índice en el proyecto A levanta el Discovery Gate del
   proyecto B, que nunca leyó nada.
2. **Fuga entre sesiones.** Nadie borra el flag: la segunda sesión del día en la misma
   máquina arranca con el Gate ya levantado.
3. **Circuit breaker y dedup contaminados.** El contador de bloqueos y los flags de
   "esta categoría ya se inyectó" se comparten entre proyectos y sesiones.

**Evidencia**

```bash
export TMPDIR=$SB/tmp ; unset CLAUDE_SESSION_ID

cd proyA && echo '{"tool_input":{"file_path":"context/domain.md"}}' \
  | node .claude/hooks/discovery-tracker.js
cat $TMPDIR/koa-discovery-default.flag
# → 2026-08-29T22:50:15.860Z | READ | context/domain.md

cd ../proyB   # nunca leyó nada
echo '{"tool_input":{"file_path":"src/app/features/y.component.ts","content":"y"}}' \
  | node .claude/hooks/pre-write-guard.js
# → exit 0   (pasa, heredando el flag de proyA)

grep -rn "unlinkSync" templates/.claude/hooks/*.js
# → solo spec-reflection.js y sync-check.js, para OTROS artefactos.
#   Nadie borra el discovery flag.
```

**Propuesta**

Tomar `session_id` del payload de stdin, con la env var como respaldo y un tercer nivel
derivado de `process.cwd()` (un hash de la ruta del proyecto) antes de caer en `'default'`.
Es una corrección única que toca cinco archivos: candidata a helper compartido.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-005 · El blueprint decide qué guardrails corren, y nadie lo valida donde se lee

- **Tipo / severidad:** `HUE` · **S1**
- **Unidad:** `C-05` (blueprint.json)
- **Contexto:** A y B — el contrato cruza los dos

**Qué encontré**

`lib/config.js` define `BLUEPRINT_SCHEMA` y `validateBlueprintJson()`, con validación de
tipos por campo. Un `grep` sobre todo el repositorio muestra que esa función solo se
invoca desde `lib/preflight.js`, es decir **cuando alguien corre el CLI**.

En el proyecto generado, el consumidor real es `pre-write-guard.js`:

```js
let STACK = { angular: true, tailwind: true, primeng: true, gsap: false, supabase: true };
try {
  const bp = JSON.parse(fs.readFileSync(bpPath, 'utf8'));
  if (bp.stack && typeof bp.stack === 'object') STACK = { ...STACK, ...bp.stack };
} catch { /* fail-open */ }
```

`JSON.parse` crudo, spread sin validar tipos. `STACK.supabase` y `STACK.gsap` gobiernan
seis puntos del guard: si una violación se reporta, y qué consejo se inyecta.

**Por qué importa**

El schema vive en el contexto A y protege una lectura que ocurre en el contexto B, donde
no corre nunca. Un `blueprint.json` editado a mano —o producido por Wikiflow con un tipo
distinto— cambia qué guardrails se aplican, sin ningún aviso.

`pre-write-guard.js` tampoco figura como consumidor del contrato en ninguna documentación
(ver `INC-003`), así que quien edite el blueprint no tiene forma de saber que está tocando
la configuración del linter en vivo.

**Evidencia**

Misma escritura (un componente que importa Supabase directamente, violación ARCH-01),
variando solo el blueprint:

```
{"stack":{"supabase":true}}     → exit 2  🚨 ARCHITECT GUARD          ✔
{"stack":{"supabase":false}}    → exit 0  (correcto)                  ✔
{"stack":{"supabase":"false"}}  → exit 2  🚨 ARCHITECT GUARD          ✘ el string es truthy
{"stack":{"supabse":false}}     → exit 2  (typo ignorado, queda true) ✘

grep -rn "validateBlueprintJson" lib/ bin/ templates/
# → lib/config.js (definición), lib/preflight.js (uso), lib/scaffolder.js (comentario)
#   Ninguna referencia en templates/ — nunca corre en el proyecto generado.
```

**Propuesta**

Validar el `stack` en el punto de lectura del harness: coerción explícita a booleano y
descarte de claves desconocidas, con un aviso cuando el blueprint traiga algo que no se
entiende. Como principio general para la Lente 1: *un schema tiene que vivir donde se lee,
no donde se escribe.*

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## ACO-001 · El tracker de sesión se borra en cada respuesta, no en cada sesión

- **Tipo / severidad:** `ACO` · S2
- **Unidad:** `C-02` (session-writes)
- **Contexto:** B (harness)

**Qué encontré**

`sync-check.js` termina con `fs.unlinkSync(trackerPath)` **incondicional**, comentado como
*«Limpiar tracker para la próxima sesión»*. Pero el hook `Stop` corre al final de **cada
respuesta del agente**, no al final de la sesión. El propio `spec-reflection.js` lo
asume: tiene lógica anti-bucle precisamente porque se ejecuta varias veces por sesión.

**Por qué importa**

A partir del primer turno, `session-writes.json` solo contiene lo escrito en el turno
actual. Los consumidores que corren después auditan una lista vacía y pasan en verde:

- `spec-diff-check.js` — un `git commit` en un turno posterior al de la escritura no tiene
  nada que auditar (agrava `DEC-001`: aunque se arregle la entrada, seguiría sin datos).
- El bloque de evidencia de `spec-reflection.js` se degrada en silencio.
- El subagente `index-syncer` recibe una lista incompleta de qué reconciliar.

**Evidencia**

```bash
printf '["src/app/features/a.component.ts"]' > .claude/temp/session-writes.json
touch indices/COMPONENTS.md          # índice más nuevo → nada que reportar
node .claude/hooks/sync-check.js     # → exit 0
test -f .claude/temp/session-writes.json || echo "borrado"
# → borrado (aun sin haber reportado nada)
```

**Propuesta**

No borrar en `Stop`. Si hace falta acotar el crecimiento, rotar por antigüedad o limpiar
en `SessionStart`, que sí ocurre una vez por sesión.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-001 · El Discovery Gate comprueba que el flag exista, no que se hayan leído índices

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `C-01` (discovery flag)
- **Contexto:** B (harness)

**Qué encontré**

`discovery-tracker.js` escribe el flag ante `indices/` **o** `context/`:

```js
if (filePath.includes('indices/') || filePath.includes('context/')) { … appendFileSync … }
```

Y el Gate solo comprueba existencia, sin abrir el archivo:

```js
const flagPath = path.join(os.tmpdir(), `koa-discovery-${sessionId}.flag`);
if (!fs.existsSync(flagPath)) { … process.exit(2); }
```

**Por qué importa**

El mensaje del propio Gate afirma: *«El bloqueo se levantará automáticamente cuando leas
cualquier archivo de indices/»*, y `.claude/CLAUDE.md` promete que no se puede escribir
código sin los índices en contexto. Leer `context/brief.md` —que el agente hace de rutina—
levanta el Gate sin haber mirado un solo índice.

Puede ser deliberado (leer el dominio también es descubrimiento), pero entonces la
documentación y el mensaje están mal. Hoy no hay forma de saber cuál de las dos cosas se
quiso.

**Evidencia**

```bash
# Gate antes de leer nada
… | node .claude/hooks/pre-write-guard.js   # → exit 2 ✔

# Leer SOLO context/domain.md
echo '{"tool_input":{"file_path":"context/domain.md"}}' | node .claude/hooks/discovery-tracker.js

# Gate después
… | node .claude/hooks/pre-write-guard.js   # → exit 0 ✘
```

**Propuesta**

Decidir la intención y alinear las tres puntas. Si el Gate exige índices, leer el
contenido del flag y buscar al menos una línea `indices/`. Si `context/` cuenta, corregir
el mensaje y la documentación.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-003 · `compact-recovery` conoce 10 de los 15 índices

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `C-01` (discovery flag) — confirmar en `H-13`
- **Contexto:** B (harness)

**Qué encontré**

`ALL_INDEX_FILES` en `compact-recovery.js` lista diez índices. El template trae quince.
Faltan `GUARDS`, `LAYOUTS`, `ROUTES`, `USAGE-MAP` y `UTILS`.

**Por qué importa**

Aunque el flag registre que el agente leyó `indices/ROUTES.md` antes de la compactación,
ese índice no se re-inyecta nunca: el agente lo pierde y no se entera. `LAYOUTS.md` es el
caso más visible, porque el propio Discovery Gate lo ofrece en su lista de archivos que
levantan el bloqueo.

**Evidencia**

```
índices en templates/indices/:                15
en ALL_INDEX_FILES de compact-recovery:       10
no re-inyectables: GUARDS, LAYOUTS, ROUTES, USAGE-MAP, UTILS
```

**Propuesta**

Derivar la lista del contenido de `indices/` en vez de mantenerla a mano, que es lo que
garantiza que vuelva a desincronizarse. Cubrirlo con un test que compare ambas listas.

**Resolución** — se hizo exactamente eso, y se cerró junto con `HUE-030`, que es el mismo
mapa visto desde el otro consumidor.

`ALL_INDEX_FILES` ya no existe. `indicesEnDisco(raiz)` hace `readdirSync('indices/')`: no
hay lista que actualizar, así que no hay lista que pueda quedarse atrás. Los tres `CORE`
siguen escritos a mano porque **sí** son una decisión —se inyectan aunque nadie los haya
abierto—, no un mapa.

Medido, con un proyecto de 15 índices y un flag que dice que se leyeron los 15:

```
antes:    10 índices re-inyectados
después:  15
la diferencia: GUARDS, LAYOUTS, ROUTES, USAGE-MAP, UTILS  ← los cinco del hallazgo
```

La corrección **no** se convirtió en «inyectar todo»: la selectividad es lo que `CAR-004`
acaba de comprar. Un test lo fija — leído `ROUTES`, vuelven `ROUTES` y los tres CORE, y
`USAGE-MAP` no vuelve.

`AGENTS.md` no puede derivar nada —es prosa para otras AI tools—, así que lista los quince
y un test compara esa lista contra `templates/indices/`. Y una comprobación inversa falla
si alguien vuelve a escribir un mapa literal en el hook: `contracts.js` conserva la lista
canónica de 15 y `CONSUMIDORES_DE_INDICES` quedó con un solo nombre, el que mantiene la
lista a mano.

Provocado: con el hook y el `AGENTS.md` de antes, **7 tests en rojo**.

**Estado:** resuelto · la lista sale del filesystem; 10 → 15 índices re-inyectables

---

## HUE-004 · `spec-reflection` calla cuando no hay ninguna casilla marcada

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `C-03` (task-spec)
- **Contexto:** B (harness)

**Qué encontré**

```js
if (open.length === 0 || done === 0) { … bail(); }
```

El comentario lo justifica: *«sin casillas marcadas nunca → el agente no adoptó el flujo
del task-spec»*.

**Por qué importa**

El hook guarda silencio exactamente en el caso que existe para atrapar: un agente que
declaró un criterio de done y no cumplió nada. Basta con no marcar ninguna casilla para
que la Reflection nunca hable — y no marcar casillas es justamente lo que hace un agente
que no está siguiendo el plan.

**Evidencia**

```bash
# spec con 2 casillas abiertas, ninguna marcada
node .claude/hooks/spec-reflection.js   # → exit 0 (silencio)

# el mismo spec con UNA marcada
sed -i 's/- \[ \] a/- [x] a/' "$SPEC"
node .claude/hooks/spec-reflection.js   # → exit 2 "1 punto(s) sin cerrar"
```

**Propuesta**

Distinguir los dos casos en vez de callarlos juntos. Con `done === 0` y casillas abiertas,
el mensaje correcto no es la lista de pendientes sino una pregunta: *«creaste un task-spec
y no marcaste nada — ¿lo estás siguiendo?»*.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-006 · El contrato con más consumidores no tiene ningún test

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `C-02` (session-writes)
- **Contexto:** B (harness)

**Qué encontré**

`session-writes.json` tiene cuatro consumidores (`sync-check`, `spec-reflection`,
`spec-diff-check`, `index-syncer`) y ninguna de las piezas que lo producen o lo consumen
directamente tiene archivo de test: no existen `write-tracker.test.js`,
`sync-check.test.js` ni `spec-diff-check.test.js`.

**Por qué importa**

Los dos hallazgos `S1`/`S2` más graves del bloque 0 (`DEC-001` y `ACO-001`) están los dos
en esta unidad. La correlación con `C-03` —cuatro tests, ningún hallazgo grave— es
directa: donde hay cobertura, el contrato se sostiene.

**Evidencia**

```bash
ls templates/.claude/tests/ | grep -E "write-tracker|sync-check|spec-diff"
# → (vacío)
```

**Propuesta**

Es la entrada más rentable del backlog de tests que salga de la Lente 3.

**Resolución** — primero hay que corregir el hallazgo: la premisa ya no se sostiene.
`write-tracker.test.js`, `sync-check.test.js` y `spec-diff-check.test.js` existen desde que
se cerró `DEC-001`, así que `session-writes.json` dejó de ser el contrato descubierto. El
que quedaba sin nada es el **task-spec**, con **cinco** consumidores — y `contracts.js` ya
lo decía en su nota, apuntando a este mismo `HUE-006`.

El detalle que importa: los cinco consumidores tienen su propio archivo de test. Lo que no
tenía ninguno era **lo que los ata**, que es exactamente donde esto se rompe: tres
convenciones que comparten sin que ningún `import` las obligue a estar de acuerdo.

`task-spec.test.js` prueba las tres:

1. **Los encabezados.** Los `--contains` del hook declarado en el frontmatter de `/plan` se
   extraen del archivo y se contrastan contra la plantilla que esa misma skill reparte.
   Renombrar una sección en un lado deja al otro rechazando el archivo que él mismo genera.
2. **El nombre.** Con `task-spec-YYYYMMDD-HHMMSS.md`, orden alfabético y cronológico
   coinciden. El test fija también el modo de fallo: con un formato humano, `1-2-2026` es
   posterior en el calendario y anterior alfabéticamente, y los hooks tomarían el spec
   viejo como activo sin ningún error.
3. **Las casillas.** `compact-recovery`, `prompt-context` y `session-start` **se ejecutan de
   verdad** contra un spec armado desde la plantilla: los tres tienen que ver lo pendiente,
   descartar lo hecho, y coincidir en cuál spec está activo. Un desacuerdo ahí es
   silencioso — cada uno trabajaría sobre un spec distinto.

Más el validador contra lo que `/plan` produce: acepta el spec completo, rechaza el que
perdió una sección (y dice cuál), rechaza que no haya ninguno.

Provocado: renombrando una sección en la plantilla y desactivando el filtro de casillas de
un consumidor, un test cae en cada caso.

**Estado:** resuelto · `task-spec.test.js`, 13 tests

---

## INC-002 · `--max-age 60` convierte "el spec está viejo" en "no existe ningún spec"

- **Tipo / severidad:** `INC` · S2
- **Unidad:** `C-03` (task-spec) — confirmar en `H-19`
- **Contexto:** B (harness)

**Qué encontré**

El frontmatter de `/plan` declara su validador con `--max-age 60 --require-file`. Con un
spec que existe y está completo pero lleva más de una hora sin modificarse, el validador
falla con: *«no se encontró ningún archivo task-spec-*.md en .claude/temp/ modificado en
los últimos 60 min. Créalo antes de terminar.»*

**Por qué importa**

En cualquier sesión de más de una hora en la que el spec no se edite, el agente recibe la
orden de crear un spec que ya existe. Si obedece, el duplicado pasa a ser "el más reciente
por orden alfabético" para los otros cuatro consumidores del contrato, y el original queda
huérfano.

**Evidencia**

```bash
node …/validate-file-contains.js --directory .claude/temp --pattern "task-spec-*.md" \
  --max-age 60 --require-file --contains "## Objetivo"
# spec recién escrito       → exit 0
touch -d '2 hours ago' "$SPEC"
# mismo spec, 2 h de antigüedad → exit 2, "no se encontró ningún archivo… Créalo"
```

**Propuesta**

Separar los dos mensajes: "no existe ningún spec" y "el spec existe pero es viejo" no son
la misma situación y no piden la misma acción. Revisar si 60 minutos es el umbral correcto
para una sesión de trabajo real.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## INC-003 · `pre-write-guard` no figura como consumidor del blueprint

- **Tipo / severidad:** `INC` · S2
- **Unidad:** `C-05` (blueprint.json)
- **Contexto:** B (harness)

**Qué encontré**

`.claude/rules/templates-contract.md` no lista `blueprint.json` entre los contratos
compartidos entre hooks. `lib/config.js` documenta dos productores (CLI y Wikiflow) pero
ningún consumidor del lado del harness. `managedPaths` tampoco lo incluye.

**Por qué importa**

Es la razón por la que `HUE-005` pasó desapercibido: nadie que edite el blueprint sabe que
está tocando la configuración del Architect Guard en vivo.

**Evidencia**

```bash
grep -n "blueprint" templates/.claude/rules/templates-contract.md   # → sin resultados
grep -n "blueprint.json" templates/.claude/hooks/pre-write-guard.js  # → sí, lo lee
```

**Propuesta**

Agregar `blueprint.json` a la tabla de contratos de `templates-contract.md`, nombrando a
`pre-write-guard.js` como consumidor y advirtiendo qué se rompe al editarlo.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## DUP-001 · Dos fail modes para el mismo contrato de marcadores

- **Tipo / severidad:** `DUP` · S3
- **Unidad:** `C-04` (marcadores auto-generados)
- **Contexto:** B (harness)

**Qué encontré**

```js
// indices-sync.js:1091
console.warn(yellow(`  ⚠  Sin marcadores en ${basename} — agrega los marcadores AUTO-GENERATED`));
// assignments-sync.js:86
throw new Error(`No se encontraron marcadores AUTO-GENERATED para "${sectionHeader}"`);
```

**Por qué importa**

El mismo contrato roto produce un warning amarillo en un script y una excepción en el
otro. Ninguna de las dos elecciones está justificada. La versión que avisa y sigue deja
índices congelados sin que ningún gate lo note.

**Propuesta**

Elegir una y aplicarla en ambos. Dado que un índice congelado es peor que un fallo
ruidoso, el `throw` parece la opción correcta.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## ACO-002 · `spec-reflection-seen.json` no está declarado

- **Tipo / severidad:** `ACO` · S3
- **Unidad:** `C-03` (task-spec)
- **Contexto:** B (harness)

**Qué encontré**

`spec-reflection.js` crea, lee y borra `.claude/temp/spec-reflection-seen.json` para su
memoria anti-bucle. No figura en `templates-contract.md`.

**Por qué importa**

Determina si el aviso de Reflection sale o no. Un archivo huérfano de una sesión anterior
puede silenciar el hook. Es un contrato de una pieza consigo misma, pero sigue siendo
estado persistente sin dueño declarado.

**Propuesta**

Declararlo junto al resto de los artefactos derivados que salgan de la Lente 1.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## ACO-003 · `indices-cache.json` no está declarado como dependencia

- **Tipo / severidad:** `ACO` · S3
- **Unidad:** `C-04` (marcadores auto-generados)
- **Contexto:** B (harness)

**Qué encontré**

`indices-sync.js` mantiene una caché incremental por `mtime` en
`.claude/temp/indices-cache.json` que decide qué archivos se re-parsean.

**Por qué importa**

Si la caché queda desfasada o corrupta, el índice se regenera incompleto sin ningún aviso
— y `sync-check` lo dará por actualizado porque solo mira `mtime`.

**Propuesta**

Declararlo, y verificar en la ficha `S-03` qué pasa exactamente con una caché corrupta.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-007 · Nada impide editar dentro de los marcadores

- **Tipo / severidad:** `HUE` · S3
- **Unidad:** `C-04` (marcadores auto-generados)
- **Contexto:** B (harness)

**Qué encontré**

Un agente que edita `indices/COMPONENTS.md` a mano dentro de la región
`AUTO-GENERATED` pierde su trabajo en el siguiente `indices:sync`, en silencio.
`harness-gate.js` vigila `indices/ANTI-PATTERNS.md`, que es justamente uno de los dos
índices **sin** marcadores.

**Por qué importa**

Es una regla real del harness que hoy solo existe como prosa. El repo tiene la costumbre
opuesta —convertir guidelines en guardrails— y este caso quedó del lado de la guideline.

**Propuesta**

Extender `harness-gate.js` o `pre-write-guard.js` para bloquear escrituras cuyo contenido
caiga dentro de los marcadores de un índice auto-generado.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-008 · Ningún test fija la partición 13 auto-generados / 2 manuales

- **Tipo / severidad:** `HUE` · S3
- **Unidad:** `C-04` (marcadores auto-generados)
- **Contexto:** B (harness)

**Qué encontré**

La partición es hoy exacta y coincide con `TEMPLATES-REGISTRY.md`, pero nada la fija. Un
índice nuevo sin marcadores, o uno manual al que alguien se los agregue, pasa sin ruido.

**Propuesta**

Test de tres líneas: todo índice sin `AUTO-GENERATED:BEGIN` tiene que estar en la lista de
manuales. Convierte una coincidencia afortunada en un invariante.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

## CAR-001 · `plan-injector` inyecta ~6.155 tokens en cada Edit, sin ningún control de costo

- **Tipo / severidad:** `CAR` · **S1**
- **Unidad:** `H-06`
- **Contexto:** B (harness)

**Qué encontré**

`sdd/plan-injector.js` inyecta `spec.md` + `plan.md` + `tasks.md` como `additionalContext`
en cada `Edit`/`Write` sobre código de producto, con `MAX_SECTION_CHARS = 8000` por sección
y **sin techo agregado**. No tiene estado, ni caché, ni dedup: `grep -c "tmpdir|STATE|seen|cache"`
sobre el archivo devuelve 0.

**Por qué importa**

Medido en sandbox con tres artefactos de tamaño realista: **24.622 caracteres, ~6.155
tokens estimados, en una sola edición**. Diez ediciones en una sesión son ~61.000 tokens
del mismo contrato repetido palabra por palabra.

Lo decisivo es que la misma casa ya resolvió este problema tres veces y este hook no aplicó
ninguna solución:

| Pieza | Control de costo |
|---|---|
| `prompt-context.js` | dedup por contenido + `REPEAT_EVERY = 8` |
| `pre-write-guard.js` capa 4 | flag de dedup por categoría y sesión |
| `session-start.js` | tope de 2.500 chars + corte en `DETAIL:BEGIN` |
| **`plan-injector.js`** | **ninguno** |

Es `S1` y no `S2` porque un harness que agota la ventana de contexto fuerza compactaciones,
y cada compactación dispara `compact-recovery` — que re-inyecta más contexto. El costo no
es lineal.

**Evidencia**

```bash
echo "0001-x" > specs/.active   # spec.md, plan.md y tasks.md > 8000 chars cada uno
echo '{"tool_input":{"file_path":"src/app/features/x.component.ts","content":"x"}}' \
  | node .claude/hooks/sdd/plan-injector.js
# → caracteres inyectados: 24.622   (~6.155 tokens)
# → truncados a 8000: 3 de 3 secciones

grep -c "tmpdir\|STATE\|seen\|cache" templates/.claude/hooks/sdd/plan-injector.js
# → 0
```

**Propuesta**

Aplicar el patrón que ya usa `pre-write-guard` capa 4: un flag de dedup por track y sesión,
inyectando completo la primera vez y solo el delta de `tasks.md` después. Y un techo
agregado, no solo por sección.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## DEC-002 · El Generalization Gate se satisface con la palabra «cuando»

- **Tipo / severidad:** `DEC` · S2
- **Unidad:** `H-05` (`harness-gate.js`)
- **Contexto:** B (harness)

**Qué encontré**

`GATE-A1` bloquea cuando el contenido cita un track ID **y no contiene** un marcador de
generalización. El marcador se define como:

```js
/\b(cuando|siempre que|nunca|cada vez que|toda vez que|regla:|criterio|aplicabilidad|
   aplica cuando|no aplica|excepci[oó]n|independientemente de)\b/i
```

`cuando` y `nunca` son dos de las palabras más frecuentes de la prosa técnica en español.
El gate se satisface con que aparezcan en **cualquier** lugar del texto, sin ninguna
relación con el criterio de aplicabilidad que dice exigir.

**Por qué importa**

**12 de las 15 reglas reales del template ya contienen un marcador** sin habérselo
propuesto. El gate filtra solo el caso patológico puro —una receta escrita en telegrama— y
deja pasar cualquier receta redactada en español normal.

El daño no es que no filtre: es que su documentación promete un filtro fuerte, y eso induce
a confiar en que la memoria del harness está curada cuando no lo está.

**Evidencia**

```
A · "En fix-042 el boton no andaba. Le puse un margin-top de 4px."
    → exit 2  🧭 HARNESS GATE                      ✔ atrapa

B · "En fix-042 el boton no andaba cuando lo probamos. Le puse un margin-top de 4px."
    → exit 0                                        ✘ la misma receta pasa

12 de 15 reglas del template ya contienen un marcador de generalización
```

**Propuesta**

El problema es de fondo: un marcador léxico no puede distinguir un principio de una receta.
Dos caminos posibles — exigir que el marcador esté en la **misma frase** que el track ID
(más estricto, todavía evadible), o aceptar que este chequeo es heurístico y bajar el tono
de lo que promete. Lo que no puede quedar es la brecha entre ambas cosas.

**Resolución** — los dos caminos, porque no eran alternativos.

Al implementarlo apareció algo peor que el falso negativo suelto que el hallazgo describe.
El chequeo corría sobre el **texto entero del archivo**, y el archivo que vigila —
`context/learnings.md` — es el que **crece**. Una sola lección bien escrita arriba absolvía
a todas las recetas agregadas después, para siempre:

```
"## Cache
 Cuando una query se repite en dos facades, extraela a un repository.

 En fix-042 el boton no andaba. Le puse un margin-top de 4px."   ← receta pura

antes:    exit 0     el «Cuando» de la lección de arriba la cubría
después:  exit 2     y el mensaje cita el párrafo culpable
```

El gate no era débil: **se apagaba solo**, y el disparador era usarlo bien una vez.

La unidad de evaluación pasó a ser el **párrafo** (línea en blanco, ítem de lista o
encabezado abren uno nuevo): el criterio tiene que estar donde está el track. Una línea
suelta sería demasiado poco —una lección bien escrita ocupa dos o tres— y el archivo entero
era el bug. En una lista, cada viñeta se juzga sola.

Y el tono bajó donde correspondía: el mensaje ahora dice que es un chequeo léxico y que
busca el criterio *junto al track*, en vez de prometer un juicio que un regex no puede dar.

Verificado que no rompe lo que el blueprint reparte: las **16 reglas** del template, los dos
`CLAUDE.md`, `ANTI-PATTERNS.md` y `learnings.md` siguen pasando — hay un test que lo fija,
porque un gate más estricto que rechaza el contenido de su propia casa no es más estricto,
está roto.

Provocado: con el gate anterior, 3 tests en rojo.

**Estado:** resuelto · el criterio se busca en el párrafo del track, no en el archivo entero

---

## INC-005 · `spec-gate` y `plan-injector` clasifican el mismo archivo distinto

- **Tipo / severidad:** `INC` · S2
- **Unidad:** `H-03` / `H-06`
- **Contexto:** B (harness)

**Qué encontré**

Los dos hooks corren sobre el mismo matcher y comparten un bloque `isProductCode` **idéntico
carácter por carácter**. Lo que diverge son las listas de exención que corren antes:

| Categoría | Exime `spec-gate` pero **no** `plan-injector` |
|---|---|
| Prefijos | `supabase/seed`, `tests/`, `.next/`, `.angular/` |
| Extensiones | `.mdx`, `.gitignore`, `.npmrc`, `.env`, `.editorconfig` |
| Otros | `*.spec.ts`, `*.spec.js`, `*.test.{ts,js,tsx,jsx}`, `Dockerfile`, `Makefile`, `LICENSE`, `README` |

**Por qué importa**

El primer hook de la cadena declara «esto no es código de producto» y el cuarto le inyecta
el contrato completo igual. Al editar `src/app/features/x.spec.ts`: `spec-gate` sale en 0 y
`plan-injector` inyecta 24.622 caracteres. Multiplica `CAR-001` sobre toda la superficie de
tests, que es donde más ediciones hay en un flujo TDD.

**Evidencia**

```bash
'{"tool_input":{"file_path":"src/app/features/x.spec.ts","content":"x"}}'
  → spec-gate      exit 0  (exento)
  → plan-injector  SI — 24.622 caracteres
```

**Propuesta**

Extraer la clasificación a un módulo compartido en `sdd/`. Es copia-pega divergente, no un
desacuerdo de diseño: nadie decidió que un `.spec.ts` mereciera el contrato completo.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-010 · Los hooks de `sdd/` leen stdin sin el cap SEC-04

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `H-03` / `H-06`
- **Contexto:** B (harness)

**Qué encontré**

`MAX_STDIN_BYTES = 10 MB` se aplicó a los hooks de la raíz de `hooks/`. Los que leen stdin
**sin** el cap son exactamente los cuatro que quedaron fuera de esa pasada:
`sdd/spec-gate.js`, `sdd/plan-injector.js`, `sdd/hotfix-autoclose.js` y
`context-enrichment-guard.js`.

**Por qué importa**

Es una regresión de alcance, no una decisión: SEC-04 se aplicó por directorio y el
subdirectorio `sdd/` quedó afuera. Los tres hooks de SDD acumulan `data += chunk` sin
límite.

**Evidencia**

```bash
for f in templates/.claude/hooks/*.js templates/.claude/hooks/sdd/*.js; do
  grep -q "process.stdin" "$f" && ! grep -q "MAX_STDIN_BYTES" "$f" && basename "$f"
done
# → context-enrichment-guard.js, hotfix-autoclose.js, plan-injector.js, spec-gate.js
```

**Propuesta**

Aplicar el mismo cap. Es el ejemplo de por qué un chequeo de seguridad necesita un test que
lo verifique en **todos** los archivos, no una pasada manual.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-011 · Cero tests en todo `sdd/`

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `H-03` / `H-06` / `H-14`
- **Contexto:** B (harness)

**Qué encontré**

Los tres hooks del motor SDD —`spec-gate.js` (176 líneas, ocho ramas de decisión),
`plan-injector.js` (121) y `hotfix-autoclose.js` (65)— no tienen ningún archivo de test.

**Por qué importa**

`spec-gate` es un hook **que bloquea**, con lógica de rutas legacy (`fixes/hotfixes/` vs
`hotfixes/`) — exactamente el tipo de cosa que se rompe en una migración sin que nadie se
entere. Los dos hallazgos de esta ronda sobre `sdd/` (`INC-005`, `HUE-010`) los habría
encontrado cualquier suite mínima.

**Evidencia**

```bash
ls templates/.claude/tests/ | grep -E "spec-gate|plan-injector|hotfix"
# → (vacío)
```

**Propuesta**

Es la segunda entrada más rentable del backlog de tests, después de `HUE-006`.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-012 · Las reglas regex de `pre-write-guard` no están provocadas

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `H-04`
- **Contexto:** B (harness)

**Qué encontré**

`provocar-reglas.mjs` existe para responder «¿esta regla puede fallar?» y cubre las reglas
de `architect.js`. Las ~20 reglas regex de la capa 3 de `pre-write-guard.js` —`*ngIf`,
`@Input()`, colores hardcodeados, ARCH-12, ARCH-13, A11Y-01, A11Y-02, LLM-01, LLM-02— no
tienen ningún equivalente de provocación.

**Por qué importa**

Es la pregunta central del repo aplicada al revés. El linter AST corre cuando alguien
ejecuta `npm run lint:arch`; el guard regex corre **en cada escritura**. La mitad del
sistema de reglas que más veces se ejecuta es la que nadie provoca.

`pre-write-guard.test.js` existe y cubre algunas reglas, pero testear no es provocar:
comprueba que el guard bloquea lo que debe, no que cada regla individual siga viva.

**Propuesta**

Extender `provocar-reglas.mjs` con fixtures que se pasen al hook por stdin, o crear su
equivalente. Es el hallazgo con más apalancamiento de esta ronda: convierte ~20 reglas de
«asumimos que funcionan» a «comprobado».

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## ACO-004 · El orden de los hooks es un contrato tácito

- **Tipo / severidad:** `ACO` · S2
- **Unidad:** `H-00`
- **Contexto:** B (harness)

**Qué encontré**

Tres dependencias de orden, de las cuales solo una está escrita:

| Dependencia | ¿Documentada? | Qué se rompe al reordenar |
|---|---|---|
| ~~`spec-reflection` (Stop 2º) antes que `sync-check` (Stop 3º)~~ | **no** | **Ya no aplica**: desde `ACO-001`, `sync-check` no borra `session-writes.json`. La dependencia se disolvió en vez de documentarse |
| `spec-gate` (1º) antes que `plan-injector` (4º) | sí, en el docblock de `plan-injector` | el injector inyectaría sobre escrituras que el gate iba a bloquear |
| `discovery-tracker` (PostToolUse Read) antes de cualquier Edit | **no** | el Gate depende de que el PostToolUse ya haya corrido |

**Por qué importa**

`settings.json` se lee como una lista de hooks, no como una secuencia. Alguien que reordene
por prolijidad rompe `C-02` sin ninguna señal.

**Propuesta**

Declarar el orden como contrato en `templates-contract.md`, con las tres dependencias
nombradas, y un comentario en el propio `settings.json`.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## INC-004 · El registro cuenta 16 hooks cableados; son 17

- **Tipo / severidad:** `INC` · S3
- **Unidad:** `H-00`
- **Contexto:** B (harness)

**Qué encontré**

`TEMPLATES-REGISTRY.md` dice «7 eventos, 16 hooks cableados». Los eventos son 7; los
comandos cableados son **17**. El que falta contar es `.claude/scripts/post-edit.js`, que
vive fuera de `hooks/` pero está cableado como hook de `PostToolUse`.

**Evidencia**

```
SessionStart 1 · UserPromptSubmit 1 · PreToolUse[Edit] 4 · PreToolUse[Bash] 2 ·
PostToolUse[Read] 1 · PostToolUse[Edit] 2 · PostToolUseFailure 1 · PostCompact 1 · Stop 4
TOTAL = 17     (17 comandos, 0 colgantes)
```

**Propuesta**

Corregir el número y decir «16 en `hooks/` + `post-edit.js` en `.claude/scripts/`», que es
la distinción que hace falta entender.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-009 · Nada verifica que el cableado apunte a archivos que existen

- **Tipo / severidad:** `HUE` · S3
- **Unidad:** `H-00`
- **Contexto:** B (harness)

**Qué encontré**

Ningún test comprueba que los comandos de `settings.json` resuelvan a archivos reales. Hoy
los 17 resuelven, pero es una coincidencia mantenida a mano.

**Por qué importa**

Un hook renombrado deja un comando colgante y Claude Code simplemente no lo ejecuta: el
guardrail desaparece del proyecto del usuario sin ningún error visible.

**Propuesta**

Test de cinco líneas, del mismo tipo que `HUE-008`. Barato y cierra una clase entera de
fallo silencioso.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-013 · `GATE-B1` bloquearía una regla que documenta un hook

- **Tipo / severidad:** `HUE` · S3
- **Unidad:** `H-05`
- **Contexto:** B (harness)

**Qué encontré**

`EXEC_CODE_RE` bloquea `require(`, `process.exit(`, `fs.readFileSync(` en cualquier
superficie de guía. Una regla que **documenta** cómo funciona un hook dispara el gate.

**Por qué importa**

Es exactamente lo que hace `.claude/rules/templates-contract.md`: explicar el
funcionamiento de los hooks dentro de un archivo de reglas.

Verificado que **ninguna** regla actual del template ni de este repo lo dispara hoy, así
que es riesgo latente y no un problema activo — por eso `S3`.

**Lo que la medición corrigió: no es latente**

«Ninguna regla actual lo dispara» es cierto y es la pregunta equivocada. La pregunta es
si se puede escribir esa regla, y no se puede. Cuatro escrituras contra el hook, una por
forma de nombrar el mismo `require('fs')`:

```
BLOQUEA  el código en una cerca ```js
BLOQUEA  el mismo código suelto en la prosa
BLOQUEA  sólo mencionarlo inline: «los hooks usan `require('fs')`»
  pasa   una regla sin nada de código (control)
```

O sea que en un proyecto generado no se puede documentar el harness dentro del harness.
La regla que hace exactamente eso, de este lado, es `.claude/rules/templates-contract.md`
— y zafa por accidente de sintaxis: escribe `require()` sin comillas adentro, y el patrón
pide `require('`. Un carácter separaba «riesgo latente» de «regla imposible de escribir».

**Qué se hizo, y qué no**

La propuesta era excluir las cercas markdown. No alcanza: el tercer caso es un span
inline. Se excluyen las dos formas de citar, y el chequeo corre sobre la prosa restante.

Queda un hueco deliberado: un chequeo de verdad, escrito entero dentro de una cerca
```js, ahora pasa. Se acepta porque el daño de las dos direcciones no es comparable —ese
archivo no lo ejecuta nadie, y no poder explicar un mecanismo donde el agente va a leerlo
ataca la tesis del repositorio entero. Lo que queda cerrado es el archivo de guía con
**shebang**, citado o no: nadie necesita la primera línea de un hook para explicar cómo
funciona, y su presencia dice «esto es un programa», no «esto es una cita».

El mensaje del gate ahora dice cómo documentar sin disparar. Bloquear sin decir la salida
deja al agente adivinando, que es la fricción que `CAR` mide.

**Estado:** resuelto

---

## INC-006 · El docblock de `discovery-tracker` describe sólo `indices/`

- **Tipo / severidad:** `INC` · S3 · **Unidad:** `H-09` · **Contexto:** B (harness)

**Qué encontré**

Decía «rastrea cuando Claude lee archivos de `indices/`» y que con eso «el Discovery Gate
ya no bloquea escrituras». El código matchea `indices/` **y** `context/`.

**Lo que la medición corrigió**

Las dos mitades estaban viejas, y en direcciones opuestas: escribe ante `context/`
también, y desde `HUE-001` el Gate ya **no** se conforma con que el flag exista — exige
una línea que nombre un índice. O sea que la frase que sobra-describe lo que escribe
sub-describe lo que abre.

Y hay un tercer artefacto que ninguno de los dos: en `discovery-tracker.test.js` vivía un
test llamado **«leer `context/` también lo levanta»**, cuyo mensaje de assert decía «leer
el brief satisface el Discovery Gate». Dejó de ser cierto con `HUE-001` y siguió en
verde, porque lo único que comprobaba es que el archivo existiera. Enfrente, en
`pre-write-guard.test.js`, hay otro test llamado «CERRADO: leer sólo `context/` ya no
levanta el Gate». **Dos tests de la misma suite afirmando lo contrario sobre la misma
conducta**, los dos en verde. Es el patrón del test que se queda con el nombre viejo y
defiende la conducta vieja con la autoridad de estar pasando.

**Qué se hizo**

El docblock dice ahora qué escribe y qué hace con eso **cada uno** de los tres
consumidores —el Gate exige `indices/`, `compact-recovery` parsea `indices/NOMBRE.md`,
`session-start` escribe en el mismo flag—, y deja anotado que `context/` se registra y
hoy no abre nada: si mañana lo abriera, que sea una decisión y no una consecuencia del
`includes`. El test quedó renombrado y ahora fija las dos mitades: la línea se escribe, y
no nombra ningún índice.

**Estado:** resuelto

---

## INC-024 · El test de `HUE-029` no existe en un proyecto generado

- **Tipo / severidad:** `INC` · S2 · **Unidad:** `T-03` · **Contexto:** B (harness)

**Qué encontré**

`rules-enforcement.test.js` busca los adapters en `templates/adapters/`. Esa carpeta no
existe en un proyecto generado: `copyTemplates` la excluye a propósito y `copyAiAdapters`
reparte los archivos a su destino final —`.github/copilot-instructions.md`,
`.cursor/rules/`, `.windsurf/rules/`. El test viaja al proyecto igual, encuentra cero
archivos, y su propia guarda («hay adapters que revisar») lo hace fallar.

**Por qué importa**

`npm run claude:test-hooks` sale en rojo en un proyecto **recién scaffoldeado**, sin que
el usuario haya tocado nada. Es la primera impresión del harness, y lo que comunica es
que está roto.

**De dónde salió**

Lo introduje yo, en `c734d0c`, cerrando `HUE-029`. Verifiqué las cuatro suites en los dos
layouts esa vez y no lo vi porque el sandbox del layout generado que armé no copiaba los
adapters a ningún lado — el mismo tipo de artefacto de copia incompleta que ya había
mordido antes. El guion del sandbox ahora replica `copyAiAdapters`, que es de donde salen
las rutas reales.

Un test que sólo pasa donde se escribió es el modo de fallar que esta auditoría persigue,
cometido dentro de la auditoría.

**Qué se hizo**

El test mira las dos formas: la fuente en este repo, los tres destinos en un proyecto
generado, con el mínimo que corresponde a cada uno (tres acá; allá al menos Copilot, que
es el único que se genera siempre — cursor y windsurf son opt-in). Provocado en el layout
generado quitándole el aviso a `copilot-instructions.md`: rojo.

**Estado:** resuelto

---

## HUE-028 · El guardrail en el frontmatter se usa una sola vez

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `K-01` · **Contexto:** B (harness)

**Qué encontré**

`validate-file-contains.js` es el único validador genérico del harness —recibe qué buscar
por flags y no sabe nada del proyecto— y lo invoca **una** skill: `/plan`, desde su
frontmatter. Diecisiete skills y comandos más crean artefactos y ninguno lo usa.

**Lo que la medición corrigió**

Se leía como una decisión de gusto («funciona, nadie lo adoptó»). No lo es: el validador
recorría **un solo directorio**, así que el llamador tiene que poder NOMBRARLO en su
frontmatter. Toda la familia SDD escribe en `specs/{specs,fixes,hotfixes}/<id>/`, y ese
`<id>` no existe hasta que el comando corre. Medido sobre un track real:

```
apuntado a specs/                 no encuentra nada  → «Crealo antes de terminar»
apuntado a specs/specs/0001-demo/ valida perfecto    → pero esa ruta no se puede
                                                        escribir de antemano
```

Y el primer caso no es sólo inútil: manda a crear un archivo que ya está, que es el mismo
consejo destructivo de `INC-002`. O sea que el único artefacto guardable del harness era
el de `/plan`, por vivir en una carpeta plana.

**Qué se hizo**

Un flag `--recursive` (tope de 4 niveles, sin `node_modules` ni `.git` — esto corre en un
hook de Stop, en el camino crítico de cada respuesta). Con recursión el reporte pasa a
usar la ruta real y no `path.join(directory, basename)`, que informaría `specs/spec.md`
por `specs/specs/0001-demo/spec.md` y mandaría a mirar un archivo inexistente.

Cableado en `/spec-new` y `/fix-new`, que son los que CREAN el artefacto desde un template
con encabezados fijos. Deliberadamente **sin** `--require-file`: los dos comandos deben
parar a pedir datos al usuario cuando se los invoca sin argumento, y exigir el archivo ahí
empujaría al agente a inventar el título que la propia regla del comando le prohíbe
inventar. Sin archivo no hay nada que validar; con archivo, la estructura se juzga.

Un test deriva los llamadores del filesystem y exige que quien apunte a `specs/` pase
`--recursive`. Provocado quitándoselo a `/spec-new`: rojo.

**Estado:** resuelto

---

## INC-025 · `/fix-new` crea el track donde nadie lo busca

- **Tipo / severidad:** `INC` · S2 · **Unidad:** `K-02` · **Contexto:** B (harness)

**Qué encontré**

El mismo comando dice las dos cosas: el paso 2 enumera los IDs existentes listando
`specs/fixes/fix-*/`, y el paso 4 crea el track en `specs/<id>/fix.md`.

**Por qué importa**

Dos consecuencias, las dos concretas:

- **Los IDs se reutilizan.** El `/fix-new` siguiente lista `specs/fixes/fix-*/`, no ve el
  track recién creado, y vuelve a asignar `fix-001`.
- **`assignments-audit.js` lo reporta como error.** Su código dice, literal, «tracks
  sueltos en la raíz de `specs/` — no deberían existir tras la migración a estructura
  anidada» y los acumula en `namingViolations`. O sea que un comando del harness produce
  exactamente lo que otra pieza del harness declara violación.

`/assign-claim` y `/hotfix` usan `specs/fixes/` y `specs/hotfixes/`; `/hotfix-close` ya
trae un fallback «ruta legacy pre-migración». La migración se hizo y `/fix-new` y
`/fix-close` quedaron afuera.

**De dónde salió**

De cablear `HUE-028`: para escribir el `--pattern` del guardrail había que saber dónde
aterriza el archivo, y ahí se vio que el comando no lo sabía.

**Qué se hizo**

Los dos comandos usan `specs/fixes/<id>/fix.md`. `/fix-close` mantiene el fallback a la
ruta vieja, igual que `/hotfix-close`, para no romper tracks ya abiertos.

**Estado:** resuelto

---

## HUE-025 · La cobertura mide corrección, no ejecución ni evasión

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `T-01` · **Contexto:** B (harness)

**Qué encontré**

Los tests de hooks comprueban que la lógica sea correcta. Casi nunca que el sistema la
ejecute, ni que alguien intente rodearla.

**Lo que la medición corrigió: son dos ejes y están en estados opuestos**

```
EVASIÓN     79 asserts de bloqueo (exit 2) contra 68 de paso (exit 0)
EJECUCIÓN   0 mecanismos
```

El eje de evasión es lo que la suite **más** ejercita: la mayoría de los asserts ponen al
hook delante de lo que debe frenar. Ahí el hallazgo se queda corto.

El de ejecución no tenía nada. Nada comprobaba que un hook con cuarenta tests en verde
estuviera cableado en `settings.json`. Borrás su entrada y la suite entera sigue verde
mientras el hook deja de correr — que es `ARCH-26` exacto (detector escrito, tests en
verde, cero llamadores), la lección que este repositorio ya había aprendido del lado del
linter cuando escribió `rule-wiring.js` y nunca aplicó a los hooks.

Medido antes de tocar nada: 15 hooks en disco, 14 cableados, 17 rutas nombradas en
`settings.json` y ninguna muerta. Todo consistente — y sostenido por nada.

**Qué se hizo**

`hook-wiring.test.js`, derivado del filesystem y de `settings.json`, en tres direcciones:

- un hook en disco sin cablear (salvo el opt-in declarado, que sólo puede achicarse:
  `context-enrichment-guard.js`, el Day 0 Context Guard, documentado como opt-in);
- una entrada de `settings.json` que apunta a un archivo que ya no existe;
- un validador referenciado desde el frontmatter de una skill o comando que no está en
  disco, o que no parsea — ahí el fallo es el más callado de los tres: el comando
  simplemente se queda sin guardrail.

Provocado en las tres: descablear `harness-gate`, renombrar `sync-check` en el settings, y
un typo en la ruta del validador de `/spec-new`. Rojo las tres veces.

**Estado:** resuelto

---

## HUE-023 · La calidad del resumen de un subagente no es verificable

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `A-01` · **Contexto:** B (harness)

**Qué encontré**

Ningún mecanismo del repositorio puede juzgar si el resumen que devuelve un subagente
sirve.

**Por qué se cierra igual**

Es cierto y va a seguir siéndolo: ningún test va a decidir si un veredicto de
`code-judge` estuvo bien pensado. Pero «la calidad» no es lo único que se afirma sobre un
subagente, y el resto sí se sostiene:

| Afirmación | Dónde vive | ¿Verificable? |
|---|---|---|
| el formato que promete devolver | su propia definición | sí |
| los permisos con los que corre | su frontmatter | sí |
| lo que el harness afirma de él | `.claude/CLAUDE.md` | sí — y estaba suelto |

`agent-contracts.test.js` cubre las tres: cada agente declara un `## Formato de salida`
**con el bloque que muestra la forma** (nombrar la sección sin mostrarla no es un
contrato), declara sus `tools:`, y ninguna afirmación de `CLAUDE.md` sobre permisos
contradice el frontmatter. La tercera es la que destapó `INC-026`.

**Estado:** resuelto

---

## INC-026 · Una garantía de permisos presentada junto a una que no lo es

- **Tipo / severidad:** `INC` · S2 · **Unidad:** `A-01` · **Contexto:** B (harness)

**Qué encontré**

`.claude/CLAUDE.md` decía: «Dos tienen permisos de escritura acotados a propósito.
`index-syncer` escribe **solo** en `indices/`. Y `code-judge` no tiene `Write`, `Edit`
**ni `Bash`**…».

`index-syncer` corre con `tools: Bash, Read, Edit, Write, Grep, Glob`.

**Por qué importa**

El párrafo se refuta solo dos líneas más abajo: «Con `Bash` podría escribir usando `>`, y
"el juez no arregla nada" pasaría a ser una promesa en vez de un hecho». Ese argumento
—correcto— aplica idéntico a `index-syncer`, que está en la misma frase presentado como
si tuviera la misma clase de garantía.

Lo que acota al syncer es una línea de su prompt («NUNCA toques `src/app/`»), no el
sistema de permisos. La diferencia importa justo cuando confiás: una la sostiene el
harness, la otra la sostiene que el agente obedezca. Si el syncer escribe donde no debe,
lo único que queda enfrente es el Architect Guard, que mira **qué** se escribe y no quién
lo escribió.

**Qué se hizo**

No sacarle `Bash`: lo necesita para `npm run indices:sync`, que es lo que lo hace útil.
Lo que se arregla es la afirmación. `CLAUDE.md` ahora dice cuál de las dos cosas te está
protegiendo en cada caso, y un test prohíbe que la prosa describa como acotado a un
agente que corre con `Bash`, `Write` o `Edit` — y exige que la distinción siga escrita,
para que el test no se pueda satisfacer borrando la frase.

**Estado:** resuelto

---

## HUE-034 · El camino de fallo de `lint-arch-wrapper`, sin ejecutar

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `S-02` · **Contexto:** B (harness)

**Qué encontré**

`PASE-GENERAL.md` cerró declarando tres «deudas del método»: verificaciones hechas por
lectura y no por ejecución. Verificado al revisar ese documento, **dos se pagaron** —las
capas 2 y 3 de `bash-guard` tienen sus suites, `hotfix-autoclose` tiene 16 tests— y la
tercera no. `lint-arch-wrapper` aparecía sólo como contexto en `failure-tracker.test.js` y
en `smoke-scripts.test.mjs`, que es distinto de correrlo.

**Por qué importa**

Dos cosas, y ninguna es menor:

- Es lo que `npm run lint:arch` **invoca de verdad**: `architect.js` se corre a través de
  él. Un wrapper que se comiera el exit code volvería decorativo el linter entero, y las
  28 reglas provocadas no lo notarían — la provocación llama a `architect.js` directo.
- Es el **segundo productor** de `.claude/temp/LESSONS_LEARNED.md`, cuyo otro productor
  (`failure-tracker`) reescribe una región `AUTO-GENERATED` completa en cada corrida. Los
  dos viven en árboles distintos y no pueden importarse entre sí —uno es CommonJS bajo
  `.claude/hooks/`, el otro ESM bajo `scripts/`—, así que **nada en el código los ata**: lo
  único que los hace compatibles es que el wrapper appendee fuera de los marcadores.

**Qué se hizo**

`scripts/lib/lint-arch-wrapper.test.mjs`, con un `architect.js` doble cuyo exit code se
controla —el linter real necesita `typescript` y un árbol Angular entero; el doble hace la
ruta de fallo reproducible—. Cubre los siete caminos: falla y guarda la memoria, reimprime
la salida del linter, vuelve a pasar y convierte el fallo en lección, no inventa lección
sin fallo previo, memoria corrupta que falla abierto, `architect.js` ausente (que no es lo
mismo que una violación), y el reenvío de flags. Más los tres de convivencia.

Provocado en los dos que importan: comiéndose el exit del linter fallido → rojo; haciendo
que el wrapper escriba **dentro** de la región auto-generada → rojos los dos tests de
convivencia, que es el modo de fallo que `GATE-D1` existe para prevenir y que acá no lo
cubría ningún gate, porque `GATE-D1` mira lo que escribe un agente, no lo que escribe un
script del proyecto.

**Nota sobre el método**

Su primera versión resolvía `lessons.js` contra una sola profundidad y fallaba en el
layout generado — `INC-024` otra vez, cometido por mí mientras cerraba `INC-024`. Resuelve
contra los dos, y **falla** si no encuentra el módulo en ninguno: «no lo encontré» y
«conviven bien» no pueden dar el mismo verde.

**Estado:** resuelto

---

## INC-027 · La provocación culpa a las reglas cuando el que falla es el linter

- **Tipo / severidad:** `INC` · S2 · **Unidad:** `S-05` · **Contexto:** B (harness)

**Qué encontré**

`architect.js` distingue con cuidado «no pude correr» de «tu código está mal». Sin el
paquete `typescript` sale en **1** con un mensaje que dice exactamente qué falta y cómo
resolverlo — esa distinción es `HUE-018`, y se construyó a propósito.

`provocar-reglas.mjs` la tiraba a la basura. Lee «exit distinto de cero y ningún código
nombrado» como «la regla no dispara», así que sin `typescript` reporta:

```
🔇 ARCH-01 — NO dispara: la regla está registrada y no detecta nada
🔇 ARCH-04 — NO dispara: la regla está registrada y no detecta nada
   … las 28
```

**Por qué importa**

Falla ruidoso —exit 1—, así que no es un falso verde. El daño es el consejo: manda a
arreglar 28 reglas cuando lo que falta es **un paquete**. Es el mismo daño de `INC-002`,
una alarma correcta apuntando al lugar equivocado, y cuesta más ahora que esto corre en
CI, donde quien lee el log no es quien lo escribió.

**De dónde salió**

De poner las cuatro suites en el CI. Corriendo `provocar-reglas.mjs` desde la raíz del
repo —donde `typescript` no estaba— el resultado fueron 28 reglas mudas, y llevó un rato
entender que el problema no era ninguna de ellas.

**Qué se hizo**

Antes de provocar nada, se corre el linter en un **sandbox vacío**. Un sandbox vacío no
viola ninguna regla: en un linter sano sale 0. Si sale distinto y no nombra ningún código,
el que no arrancó es el linter, y se aborta reproduciendo su mensaje en vez de inventar un
veredicto sobre las reglas.

Verificado en las dos direcciones: con `typescript` presente, 28/28 y verde; escondiéndolo
del `node_modules`, sale en 1 con el texto del propio linter («necesita el paquete
`typescript` y no está instalado»).

**Estado:** resuelto

---

## ACO-005 · `DETAIL:BEGIN` y `last_updated` son contratos sin declarar

- **Tipo / severidad:** `ACO` · S3
- **Unidad:** `H-01`
- **Contexto:** B (harness)

**Qué encontré**

- `<!-- DETAIL:BEGIN -->` — marca el corte entre Quick Reference y detalle. Lo usan
  `session-start.js`, `compact-recovery.js` y los propios índices.
- `**last_updated:** YYYY-MM-DD` — formato exacto que parsean `session-start.js` y
  `discovery-tracker.js` para la frescura del brief.

Ninguno figura en `templates-contract.md`.

**Por qué importa**

Un índice generado sin el marcador se inyecta entero, no su Quick Reference: el
presupuesto de `session-start` (2.500 chars) lo trunca a la mitad de una tabla.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## ACO-006 · `koa-prompt-ctx-{sessionId}.json` no declarado

- **Tipo / severidad:** `ACO` · S3
- **Unidad:** `H-02`
- **Contexto:** B (harness)

**Qué encontré**

`prompt-context.js` guarda su estado de dedup —contador de prompts y hash de cada bloque—
en `$TMPDIR/koa-prompt-ctx-{sessionId}.json`. No está declarado, y hereda el `sessionId`
global de `HUE-002`: con el fallback `'default'`, un bloque inyectado en un proyecto puede
quedar silenciado en otro durante 8 prompts.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## ACO-007 · El estado del circuit breaker y del dedup de contexto no está declarado

- **Tipo / severidad:** `ACO` · S3
- **Unidad:** `H-04`
- **Contexto:** B (harness)

**Qué encontré**

`pre-write-guard.js` mantiene dos familias de estado en `os.tmpdir()`:

- `koa-breaker-{sessionId}.json` — contador de bloqueos idénticos (umbral 3)
- `koa-ctx-{categoría}-{sessionId}.flag` — **once** flags, uno por categoría de inyección

Ninguno declarado, todos con el `sessionId` de `HUE-002`. Con el fallback, el contador del
breaker y los flags de dedup se comparten entre proyectos: el contexto de `features/` puede
no inyectarse nunca en un proyecto porque otro ya lo consumió.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

## DEC-004 · El auditor de reglas cubre 4 de 28

- **Tipo / severidad:** `DEC` · **S1**
- **Unidad:** `S-05` (`provocar-reglas.mjs`)
- **Contexto:** B (harness)

**Qué encontré**

`provocar-reglas.mjs` existe para responder «¿cada regla puede fallar?». Corriéndolo sobre
el boilerplate real:

```
✅ ARCH-01, ARCH-04, ARCH-03, ARCH-05 — dispara ante su violación
Sin fixture todavía (24/28): ARCH-11, ARCH-18, ARCH-21, ARCH-22, ARCH-15, ARCH-16,
ARCH-17, ARCH-19, ARCH-24, ARCH-23, ARCH-25, ARCH-26, NAV-01, A11Y-03, ICON-01,
ARCH-02, ARCH-06, ARCH-07, ARCH-08, ARCH-09, ARCH-10, SEC-RLS-01/02/03
```

**Por qué importa**

Las cuatro comprobadas son las más antiguas y simples. Las 24 sin comprobar incluyen todo
lo agregado después: los ratchets del design system, el contraste AA, las colisiones con
Tailwind, la integridad de navegación, la accesibilidad, y **las tres reglas de seguridad
RLS** — las únicas del linter que protegen la base de datos.

Y el detalle que cierra el círculo: `ARCH-24` y `ARCH-26`, las dos que la documentación
cita como «estuvieron muertas hasta que existió `provocar-reglas`», **siguen en el baseline
sin fixture**. El episodio que motivó escribir el script no está cubierto por el script.

Cruzado con `HUE-012` (las ~20 reglas regex de `pre-write-guard`, sin provocación de ningún
tipo): **de las ~48 reglas que el harness aplica, 4 están comprobadas disparando.**

Es `S1` porque la garantía que este script da es la que justifica confiar en todo el
sistema de reglas, y hoy cubre el 14%.

**Propuesta**

Escribir fixtures. Cada uno son ~15 líneas y el ratchet del baseline ya impide que la deuda
crezca. Es el ítem con mejor relación esfuerzo/resultado de todo el backlog.

**Lo hecho** — 14 fixtures nuevos, en el orden que fijó `ADR-005` §1: primero las once cuya
prosa en `visual-system.md` queremos cambiar por el mensaje de error del linter, después las
tres de seguridad.

```
antes   ✅ 4/28   (14%)   — y la corrida salía en 1 (INC-009)
ahora   ✅ 18/28  (64%)   — «18 regla(s) provocadas y todas disparan», exit 0
```

Cubiertas: `ARCH-11 15 16 17 18 19 22 23 24 25 26` + `SEC-RLS-01/02/03`. Con eso quedan
cerrados los dos huecos que la ficha nombraba: las tres reglas de seguridad, y `ARCH-24` y
`ARCH-26` —las dos que motivaron escribir el script y no estaban cubiertas por él—.

Quedan diez en el baseline (`ARCH-02 06 07 08 09 10 21`, `NAV-01`, `A11Y-03`, `ICON-01`).
Siguen siendo deuda declarada, y el trinquete impide que crezca.

Dos cosas aparecieron al escribirlos:

- **El provocador tenía su propio punto ciego** (`DEC-009`): leía solo stdout, y una regla
  que reporta con `reportWarning` sale en 0 y escribe en stderr. `ARCH-11` disparaba desde
  siempre y el provocador la veía muda. Que el mecanismo que busca reglas decorativas
  tuviera una ceguera decorativa propia es demasiado apropiado para no dejarlo escrito.
- **Un fixture no siempre es un archivo.** `ARCH-11` compara el uso de una clase contra el
  `@theme`, que vive en otro archivo. El fixture pasó a admitir `archivos: []`.

**Estado:** resuelto en lo que la ficha nombraba — 18/28, corrida en verde

---

## INC-009 · `lint:arch:provocar` sale en 1 de fábrica

- **Tipo / severidad:** `INC` · S2 · **Unidad:** `S-05` · **Contexto:** B

**Qué encontré**

`architect.js` registra `SEC-RLS-01/02/03`; `provocacion.baseline.json` tiene 21 entradas y
ninguna es `SEC-RLS`. El ratchet las detecta como «reglas nuevas sin fixture» y sale en 1.

```
🆕 3 regla(s) nuevas sin fixture: SEC-RLS-01, SEC-RLS-02, SEC-RLS-03
exit=1
```

**Por qué importa**

`npm run lint:arch:provocar` viene rojo en cualquier proyecto scaffoldeado hoy. Un chequeo
que siempre sale rojo se aprende a ignorar, y con él se pierde la señal cuando alguien
agregue la regla 29 sin fixture. El ratchet funcionó; nadie le hizo caso al agregar RLS.

**Propuesta**

Escribir los tres fixtures (son reglas de seguridad: merecen fixture antes que baseline), o
como mínimo correr `--actualizar-baseline` y dejar registro de por qué.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## HUE-018 · El linter muere sin mensaje ante un major de TypeScript

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `S-01` · **Contexto:** B

**Qué encontré**

```js
const ts = require('typescript');   // sin try/catch, sin comprobar la API
```

Con `typescript@7.0.2` —el port nativo, cuya API CommonJS expone 2 claves y no
`ScriptTarget`— `architect.js` muere así:

```
TypeError: Cannot read properties of undefined (reading 'Latest')
    at analyzeTypeScript (scripts/architect.js:374:25)
```

Con `typescript@5.9.3` corre normalmente. `indices-sync.js` tiene el mismo patrón.

**Por qué importa**

Hoy no es un fallo activo: Angular 21 pinea TypeScript 5.x. Es la ausencia de un
guardaespaldas en una dependencia que el repo **ya sabe** que se mueve — `lib/config.js`
pinea `ANGULAR_MAJOR` con un comentario largo sobre exactamente este problema («el
ecosistema tarda semanas o meses en declarar soporte para un major nuevo»), y esa misma
lección no se aplicó a `typescript`.

Cuando llegue, el usuario ve un stack trace, no un mensaje.

**Propuesta**

Comprobar `ts.ScriptTarget` tras el require y fallar con un mensaje que nombre la versión
esperada.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## INC-008 · El boilerplate incumple su propia ARCH-09

- **Tipo / severidad:** `INC` · S2 · **Unidad:** `S-01`, confirmar en `L-06` · **Contexto:** B

**Qué encontré**

Corriendo `architect.js` sobre el boilerplate que el CLI reparte:

```
⚠️ [ARCH-09] Clase demasiado grande (1170 líneas). Límite recomendado: 200.
   src/app/shared/components/section-hero/section-hero.component.ts
⚠️ [ARCH-09] Clase demasiado grande (298 líneas). Límite recomendado: 200.
   src/app/shared/components/tabs/tabs.component.ts
```

**Por qué importa**

El producto incumple su propia regla en el archivo que entrega. Un usuario que corra
`npm run lint:arch` el primer día ve dos advertencias que no causó. Peor: enseña por
ejemplo que la regla es negociable.

`ARCH-09` es warning y no error, así que no rompe el build — de ahí `S2` y no `S1`.

**Propuesta**

Decidir explícitamente: dividir `section-hero`, o subir el límite con motivo escrito, o
excluir el boilerplate del chequeo. Lo que no puede quedar es el warning permanente.

**Resolución** — ninguna de las tres. Al medirlo apareció una cuarta: **la regla no medía
lo que dice medir**.

`ARCH-09` usaba el span del `ClassDeclaration`, y en el AST de TypeScript los decoradores
son parte de ese nodo. Todo este boilerplate escribe componentes con template inline, así
que la regla contaba HTML y lo reportaba como «clase demasiado grande»:

```
                span    @Component    clase
section-hero    1.170       910        258
tabs              298       248         48   ← una clase de 48 líneas, denunciada por 298
```

`tabs` nunca tuvo un problema. Su advertencia era falsa, y su fix («divide el componente,
extrae lógica a servicios») no describía nada que se pudiera hacer: no había lógica que
extraer. El usuario del primer día veía dos advertencias, y una de las dos era mentira.

Ahora mide el **cuerpo** (del primer miembro al último). El total sigue en el mensaje
cuando el decorador pesa más que la clase, porque un template inline enorme es una señal
real — pero es otra señal, y decirla con las palabras de esta no ayudaba a arreglar nada.
`tabs` quedó limpio sin tocarlo.

`section-hero` sí tenía un problema real: 258 líneas de cuerpo. Se hizo lo que el fix de la
propia regla dice — se extrajeron a `section-hero.tokens.ts` los mapeos puros dato → token
del DS, que se testean sin montar un componente. La clase conserva un método de una línea
por cada uno porque un template de Angular solo llama miembros de la clase; eso es
andamiaje, y la decisión de qué token corresponde a qué estado ya no vive ahí. De paso:

- `getChipStyle` y `getChipIconColor` eran **código muerto** — ningún template las llamaba.
- `chipVariant` y `getChipVariant` eran la **misma función con dos nombres**, una por rama
  del template. Quedó una.

Resultado: **258 → 198**, y `npm run lint:arch` sobre el boilerplate da **0 errores,
0 advertencias**.

Y `ARCH-09` salió del baseline de provocación: tiene fixture (9/28 sin fixture, era 10).
El fixture lleva template de una línea a propósito — uno con template largo habría
disparado también con la regla vieja, y no habría distinguido una regla arreglada de una
rota. La comprobación inversa —600 líneas de markup con 5 miembros **no** disparan— vive en
`scripts/lib/arch09-cuerpo.test.mjs`.

**Estado:** resuelto · la regla mide el cuerpo de la clase; el boilerplate pasa su propio linter

---

## HUE-019 · Reglas testeadas como función pura, pero sin provocación

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `S-11` · **Contexto:** B

**Qué encontré**

Los 13 módulos de `scripts/lib/` tienen 79 tests que pasan. Varias reglas están **testeadas
como función pura** y a la vez **sin fixture de provocación**: `ARCH-11`, `ARCH-15/16/17/19`,
`ARCH-20`, `ARCH-22`, `ARCH-25`, `ARCH-26`, `NAV-01`, `ICON-01`.

**Por qué importa**

Hay tres niveles de garantía y solo se cuentan dos:

1. la función pura devuelve lo correcto ante una entrada — **79 tests, cubierto**
2. `architect.js` la cablea y reporta el código — **sin verificar**
3. la regla dispara ante su propia violación — **solo 4 reglas**

El nivel 2 es exactamente el hueco donde vivían `ARCH-24` y `ARCH-26` cuando estaban
muertas: la lógica estaba bien, el cableado no.

**Propuesta**

Al escribir los fixtures de `DEC-004`, priorizar las reglas que ya tienen test de función
pura: ahí el fixture solo comprueba el cableado y es el más barato de escribir.

**Resolución** — se escribieron los nueve que faltaban (`ARCH-02`, `ARCH-06`, `ARCH-07`,
`ARCH-08`, `ARCH-10`, `ARCH-21`, `A11Y-03`, `ICON-01`, `NAV-01`) y el baseline quedó
**vacío**: `28/28`, ninguna regla registrada sin haberse puesto delante de su propia
violación.

Siete dispararon en el primer intento — el nivel 2 estaba bien y nadie lo había mirado. Las
otras dos son la razón por la que el hallazgo valía la pena:

- **`NAV-01`** no disparó porque mi fixture escribía `route:` y el extractor busca
  `routerLink:`. Fixture mal escrito, regla sana. El fixture ahora usa la forma real del
  `menu-config.service.ts` que reparte el blueprint.
- **`ARCH-07`** no disparó con el fixture en `src/styles/`, y ahí había algo de verdad:
  → `INC-023`.

Dos fixtures llevan una advertencia escrita, porque la ruta **es** el fixture: el de
`ARCH-07` explica por qué no debe moverse a `src/styles/`, y el de `ICON-01` por qué el
icono va fuera de un `<button>` (dentro dispararía también `A11Y-03` y ya no se sabría cuál
de las dos habló).

**Estado:** resuelto · 28/28, baseline vacío

---

## INC-010 · Los scripts de asignaciones fallan en proyectos que no las usan

- **Tipo / severidad:** `INC` · S2 · **Unidad:** `S-08`/`S-09` · **Contexto:** B

**Qué encontré**

```
assignments-audit  exit=1 | No se encontró specs/ASSIGNMENTS.md o specs/AUTHORS.md.
assignments-sync   exit=1 | No se encontró specs/ASSIGNMENTS.md o specs/assignments/.
verificar-specs    exit=0 | Sin specs/: nada que verificar.
```

**Por qué importa**

La capa de asignaciones es opcional dentro de un motor SDD que ya es opcional —
`sdd/SKILL.md` lo dice: «si el equipo no la necesita, simplemente no se usa». Sus dos
scripts tratan la ausencia como error, mientras el tercer script de la misma familia la
trata como caso normal. Cualquier CI que corra los scripts de `package.json` en un proyecto
sin asignaciones se pone rojo por dos comandos que no tenían nada que hacer.

Misma raíz que `DUP-001`: falta de criterio común sobre qué hacer cuando el SDD no está
activo.

**Propuesta**

Adoptar el criterio de `verificar-specs`: sin `specs/ASSIGNMENTS.md`, mensaje y `exit 0`.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## DEC-005 · `smoke-scripts` sale verde con 0 comprobados

- **Tipo / severidad:** `DEC` · S3 · **Unidad:** `S-06` · **Contexto:** B

**Qué encontré**

```
🔥 Smoke de scripts — ¿pueden fallar, o sólo pasar?
✅ 0 script(s) comprobados
exit=0
```

**Por qué importa**

Es, en pequeño, el patrón que el script existe para condenar: un chequeo verde que no
comprobó nada. Un `package.json` sin los scripts esperados, o un `--solo` mal escrito,
producen un visto bueno vacío.

`S3` porque en un proyecto generado real los scripts existen; requiere que alguien los haya
borrado o se haya equivocado en el flag. Pero es el único caso de la auditoría donde un
auditor comete el error que audita.

**Propuesta**

`exit 1` cuando no hay nada que comprobar, con el mensaje explicando por qué.

**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

---

## ACO-009 · La provocación depende del formato de salida del linter

- **Tipo / severidad:** `ACO` · S3 · **Unidad:** `S-05` · **Contexto:** B

`provocar-reglas.mjs` exige que la salida de `architect.js` **nombre el código** de la
regla. Ese formato de salida no está declarado en ninguna parte: si alguien cambia cómo
`reportError` imprime, la provocación empieza a reportar reglas muertas que no lo están.

**Lo que la medición corrigió**

Esa dirección existe y es la barata: se rompe en rojo, con 28 reglas mudas de golpe.
La que no había visto es la contraria, y es silenciosa.

`architect.js`, al final de toda corrida fallida, imprime el resumen «📋 Reglas
validadas» con los 28 códigos **sin corchetes** — justamente para no confundirse con
la marca de `reportError`. Ponerle corchetes a esa línea es una edición de
consistencia perfectamente razonable, cuatro caracteres, y nada en el repositorio
decía que no se puede. Medido con el detector de `ARCH-10` desactivado a propósito:

```
resumen sin corchetes (hoy)   🔇 ARCH-10 — NO dispara            exit 1
resumen con corchetes         ✅ 28 regla(s) y todas disparan     exit 0
```

Verde entero con una regla muerta adentro. El mecanismo que este repositorio escribió
para cazar chequeos decorativos, vuelto decorativo, sin ruido.

**Qué se hizo**

El contrato está declarado en `reportError` —las dos mitades: que se escriba
`[CÓDIGO]` cuando la regla habló, y que **no** se escriba cuando no habló— y en el
resumen, donde se rompe. Y se mecanizó: por cada fixture se anotan todos los códigos
que la salida nombra, y cualquiera que no sea el suyo tiene que estar declarado en
`COLATERAL`. Con el resumen entre corchetes eso pasa de 0 a **700** colaterales no
declarados y la corrida falla.

De paso cierra una promesa que `docs/CHEQUEOS-QUE-NO-CHEQUEAN.md` hacía sin
respaldo: «el fixture tiene que violar su regla y ninguna otra evidente, y hay un
test que lo comprueba». El test que había leía el texto de los fixtures buscando
`changeDetection`: cubría `ARCH-04` y nada más. Medido de verdad, hay dos fixtures
que además hacen hablar a `ARCH-03` —un `.facade.ts` y un `.service.ts` sin su
`.spec.ts` al lado—, y ahora están declarados en una lista que sólo puede achicarse.

**Estado:** resuelto

---

## ACO-010 · `smoke-scripts` depende de nombres de script y de ARCH-04

- **Tipo / severidad:** `ACO` · S3 · **Unidad:** `S-06` · **Contexto:** B

Depende de los nombres exactos de `package.json` (`lint:arch`, `typecheck`, `test:ci`) y de
que **`ARCH-04` siga activa** — su defecto de arquitectura es un componente sin `OnPush`.
Si alguien desactivara `ARCH-04`, el smoke reportaría que `lint:arch` es decorativo cuando
el decorativo sería el smoke. Ninguna de las dos dependencias está declarada.

**Qué importa de cada una**

Son dos daños distintos.

El de los nombres **cruza la dualidad del repo**: los scripts los escribe
`lib/scaffolder.js` (contexto A) y la tabla que los audita vive en
`templates/boilerplate/scripts/lib/smoke-scripts.js` (contexto B). Renombrar uno allá
deja la entrada de acá huérfana, y una huérfana no rompe nada — el script cae en
`sin-comprobar`, que es informativo. O sea que el chequeo que existe para cazar
comandos decorativos se vuelve decorativo él mismo, un script por vez, sin ponerse
en rojo nunca.

El del defecto es más chico pero apunta al culpable equivocado: sin `ARCH-04`,
`lint:arch` pasa con el componente sin `OnPush` adentro y el smoke lo llama
**decorativo**, acusando al linter de no mirar cuando el que dejó de mirar es el
defecto.

**Qué se hizo**

`comprobacionesHuerfanas()` las lista en cada corrida —sin hacer fallar: sin Supabase,
`test:functions` no existe y está bien— y `test/smoke-comprobaciones.test.mjs` las
cuenta contra los scripts que el scaffolder realmente emite, con y sin Supabase. Es el
único lugar del repositorio donde los dos lados de la dualidad se miran; vive del lado A
porque es el que puede escribir un `package.json` y saber qué stack lo produjo.
Provocado renombrando `lint:arch` en el scaffolder: 3 de 4 tests en rojo.

El defecto declara ahora `regla: 'ARCH-04'` y se verifica contra `architect.js` con
`extraerReglasRegistradas` —la misma derivación que usa la provocación, no una lista—
antes de juzgar. Si la regla no está, el veredicto es `sin-comprobar` diciendo por qué,
y no `decorativo`.

**Estado:** resuelto

<!-- ═══ Plantilla para copiar al agregar un hallazgo ═══

## <ID> · <título en una línea>

- **Tipo / severidad:** `___` · S_
- **Unidad:** `___`
- **Contexto:** A (generador) · B (harness)

**Qué encontré**


**Por qué importa**
<!-- Consecuencia concreta. Si no la podés escribir, quizá no sea un hallazgo. -->


**Evidencia**
```
<comando, salida, fixture>
```

**Propuesta**
<!-- Qué haría falta. No hay que implementarlo ahora: la auditoría observa, no arregla.
     Arreglar mientras auditás rompe el ritmo y contamina la comparabilidad de las fichas. -->


**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

═══ fin de plantilla ═══ -->

---

## INC-020 · `SessionStart` no corre una vez por sesión

**Tipo:** `INC` · **Severidad:** `S1` (contexto B) · **Unidad:** encontrado en fase de diseño ·
**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

**Qué dice la documentación de Claude Code.** `SessionStart` acepta un matcher sobre *cómo
arrancó la sesión*, con cinco valores:

```
startup · resume · clear · compact · fork
```

**Qué hace el harness.** `templates/.claude/settings.json` registra `SessionStart` **sin
matcher**, así que `session-start.js` corre en los cinco casos. Su propio docblock supone
uno solo: *«al abrir la sesión se inyectan los índices core»*.

**Por qué es `S1` y no deriva de documentación.** Hoy el daño está acotado —el hook
*agrega* (`appendFileSync` al discovery flag) y no borra nada, así que un `resume` o un
`compact` solo cuestan la inyección de más (`CAR-004`)—. Pero el diseño que estábamos por
implementar convierte eso en pérdida de datos: `ADR-001` §1 pone `cleanup()` en
`SessionStart`, y `ADR-002` §1 muda ahí la limpieza de todo el estado de ciclo `sesión`
sobre la premisa —escrita textualmente— de que `SessionStart` *«es el único evento que
ocurre una vez por sesión»*. **Con un `compact` a mitad de sesión, esa limpieza borra el
discovery flag y `session-writes.json` mientras el trabajo sigue vivo.**

Se registra como `S1` porque desactiva un guardrail sin que nadie se entere: tras el
borrado, el Discovery Gate vuelve a bloquear escrituras pidiendo un descubrimiento que ya
ocurrió, y `sync-check` deja de ver los archivos escritos antes de la compactación.

**Cómo se verificó.** Consulta a la documentación de hooks de Claude Code
(`code.claude.com/docs/en/hooks`), contrastada con `templates/.claude/settings.json:3-12` y
el docblock de `session-start.js:1-25`. La misma consulta confirmó los otros dos supuestos
de `ADR-002` (que `Stop` corre por turno y que `exit 2` en `Stop` continúa la conversación)
y encontró que **`SessionEnd` sí existe**, lo que habilita la opción (a) que `ADR-002` §3
había dejado condicionada.

**Arreglo.** Matcher explícito en `settings.json` y lectura del origen en el hook: la
limpieza destructiva solo con `startup`; en `resume`/`compact`/`fork` el estado se preserva.
Es la corrección que `ADR-001` y `ADR-002` incorporan antes de implementarse.

---

## CAR-004 · Tras una compactación se inyecta el mismo contexto dos veces

**Tipo:** `CAR` · **Severidad:** `S2` (contexto B) · **Unidad:** encontrado en fase de
diseño · **Estado:** abierto

**Consecuencia directa de `INC-020`.** Una compactación dispara `PostCompact`
(`compact-recovery.js`) **y** `SessionStart` con origen `compact` (`session-start.js`).
Los dos inyectan los mismos tres índices core cortados en `<!-- DETAIL:BEGIN -->`, y los
dos inyectan `context/brief.md`.

**Medido** con tres índices core de ~7,3 KB cada uno y un `brief.md` con contenido real:

```
session-start.js   (SessionStart origen=compact)    9.363 chars
compact-recovery.js (PostCompact)                  13.738 chars
                                          TOTAL    23.101 chars  ≈ 5.775 tokens

de las 94 líneas de contenido de session-start, 80 (85%) son
byte-idénticas a líneas de compact-recovery  →  8.097 chars ≈ 2.024 tokens duplicados
```

**Por qué duele más de lo que el número sugiere.** Esto ocurre exactamente en el momento en
que el contexto es más escaso: el runtime acaba de compactar porque no había espacio, y el
harness responde ocupando ~5.800 tokens de los que ~2.000 son repetidos.

Ninguno de los dos hooks sabe del otro: `session-start.js` tiene tope por índice
(`MAX_INDEX_CHARS = 2500`) y `compact-recovery.js` **no tiene ninguno** —inyecta la Quick
Reference completa de hasta 10 índices y los cuatro `context/*.md` en crudo—. Es la misma
ausencia de presupuesto compartido que `CAR-001` y `DEC-006`, en su tercera manifestación.

**Arreglo.** Con el matcher de `INC-020`, `session-start.js` no corre en `compact`. Con
`lib/budget.js` (`ADR-001` §4) la dedup deja de depender de que cada hook conozca al resto.
Los dos arreglos son independientes y cualquiera de los dos reduce el costo; juntos lo
cierran.

---

## HUE-032 · El estado de sesión es un pozo compartido con los subagentes

**Tipo:** `HUE` · **Severidad:** `S1` (contexto B) · **Unidad:** encontrado en fase de diseño ·
**Estado:** resuelto · cómo, en la tabla; esta ficha describe el problema como estaba

**Qué dice la documentación de Claude Code.**

> *«Hooks from settings files, managed policy settings, and plugins also run inside
> subagents. When a subagent calls a tool, tool events such as `PreToolUse` and
> `PostToolUse` fire the same configured hooks as in the main conversation, and the input
> carries the `agent_id` and `agent_type` common input fields that identify the subagent.»*

`agent_id` existe **para poder distinguir** los dos casos: *«Use this to distinguish
subagent hook calls from main-thread calls»*.

**Qué hace el harness.**

```
grep -rn "agent_id\|agent_type" templates/.claude/hooks/   →  0 resultados
```

Ninguno de los 18 hooks lo lee. Y todo el estado va con la sesión, que los subagentes
comparten:

| Estado | Clave | Consecuencia de compartirlo |
|---|---|---|
| `koa-ctx-${categoría}-${sessionId}.flag` | `pre-write-guard:438` | Un `Edit` del subagente consume el aviso de esa categoría; **el hilo principal ya no lo recibe** |
| `koa-breaker-${sessionId}.json` | `pre-write-guard:50` | El presupuesto de fallos es uno solo para el hilo principal y los cinco subagentes |
| `koa-discovery-${sessionId}.flag` | `discovery-tracker:39` | Ver `DUP-004` |
| `koa-prompt-ctx-${sessionId}.json` | `prompt-context:31` | `UserPromptSubmit` no corre en subagentes: acá no hay daño |

**Por qué es `S1`.** No es una ineficiencia: es la desactivación silenciosa de dos
guardrails. Un aviso de contexto que el subagente consumió no vuelve a emitirse, y el
hilo principal escribe sin él sin que nada lo indique — el modo de fallo que este repo ya
tuvo con `DEC-001`.

**Y toca el diseño en curso.** `ADR-001` §4 (`budget.inject`, dedup por sesión) y `ADR-002`
§2 (`notify`, default «una vez por sesión») **reproducirían el mismo defecto ampliado**: un
subagente consumiría la única emisión. Igual que `INC-020`, se encuentra antes de escribir
el código, no después.

**Arreglo.** `lib/session.js` distingue *ámbito de sesión* de *ámbito de hilo*: el estado de
dedup y de avisos se indexa por `agent_id ?? 'main'`; el estado que sí es de la sesión
entera —`session-writes.json`— se comparte a propósito y queda declarado como tal en el
registro de contratos.

---

## DUP-004 · `discovery-scout` levanta el Gate del hilo que no descubrió nada

**Tipo:** `DUP` · **Severidad:** `S2` (contexto B) · **Unidad:** encontrado en fase de
diseño · **Estado:** abierto

**El mecanismo, verificado en el código.** `discovery-tracker.js` corre en
`PostToolUse:Read` y escribe el flag ante *cualquier* lectura cuya ruta contenga `indices/`
o `context/`, sin mirar quién leyó:

```js
const sessionId = process.env.CLAUDE_SESSION_ID || 'default';
if (filePath.includes('indices/') || filePath.includes('context/')) {
  fs.appendFileSync(path.join(os.tmpdir(), `koa-discovery-${sessionId}.flag`), entry);
}
```

`discovery-scout` es un subagente cuyo trabajo entero es leer índices (`tools: Read, Grep,
Glob`). Sus `Read` disparan este hook con el mismo `sessionId`, así que **levantan el
Discovery Gate del hilo principal** — que solo recibe el resumen del scout, no los índices.

**No es un accidente de configuración: es la ruta recomendada.** El propio output de
`session-start.js` la sugiere:

> *«Para un descubrimiento dirigido usa el subagente `discovery-scout` en vez de leerlos
> todos.»*

**Lo que hay que decidir, no dar por sentado.** Puede ser correcto: el resumen del scout
*es* descubrimiento, y delegarlo es justamente el ahorro de contexto que el harness busca.
Pero hoy no está decidido — está ocurriendo. Y se apila sobre `HUE-001`: el Gate comprueba
que el flag exista, no qué contiene, así que tampoco puede distinguir *«el scout resumió
COMPONENTS»* de *«alguien abrió `context/brief.md`»*.

**Arreglo.** Que el flag registre el origen (`agent_type` o `main`) y que el Gate lo lea —
que es la misma capacidad que pide `HUE-001`. Con eso la decisión se vuelve explícita:
*«un descubrimiento delegado cuenta»*, escrito y testeado, en vez de emergente.

---

## INC-017 · Generador y detector de IDs de track no hablan el mismo idioma

**Tipo:** `INC` · **Severidad:** `S2` (contexto B) · **Unidad:** `D-06` · **Estado:** abierto
· **Detalle ampliado al diseñar `ADR-004`**

La ficha registró *«tres convenciones de ID»*. Verificado contra el código, es más nítido:

| Pieza | Qué produce o exige | Código de autor |
|---|---|---|
| `/spec-new:44` | `specs/specs/NNNN-slug/` | **no** |
| `/fix-new:45` | `fix-NNN-<slug>` | **no** |
| `/hotfix:48` | `hotfix-NNN-<slug>` | **no** |
| `/assign-claim:131` | `specs/specs/NNNN-<mi_codigo>-slug/` | sí |
| `/assign-new:56` | `ASG-<codigo>-NNN` | sí |
| `assignments-audit.js:59` | `^(\d{N})-([a-z]+)-(.+)$` | **lo exige** |

`processTrack` (`assignments-audit.js:125-130`) empuja un `namingViolation` por **cada**
directorio que no matchea. **Todo track creado por los tres comandos normales del SDD es una
violación de naming para el auditor** — el caso común, no un borde.

Y `/assign-claim:124` afirma que su regla con código de autor es *«exactamente la misma regla
que ya usan `/spec-new`, `/fix-new` y `/hotfix`»*. Los tres comandos que cita no la siguen.

**Lo que hace al hallazgo instructivo:** el bug de colisión ya ocurrió, y la reparación fue
endurecer el detector sin tocar el generador. Ninguna pieza fija que los dos hablen el mismo
idioma — no hay test que cruce lo que un comando genera con lo que el auditor acepta.

**Arreglo:** `ADR-004` §2 — dos formas válidas, el interruptor `specs/AUTHORS.md` decide
cuál, una sola implementación, y el test que cruza generador y detector.

---

## HUE-002 · Ampliación al diseñar: el fallback no es un fallback

**Añadido en fase de diseño, al ejecutar la lista de verificación de `ADR-003`.**

La ficha describía la consecuencia en condicional: *«con ese fallback, todos los proyectos de
la máquina comparten…»*. **El condicional sobra.**

**1 · `CLAUDE_SESSION_ID` no existe.** No está en la lista de variables de entorno que la
documentación de Claude Code expone a los hooks (`$CLAUDE_PROJECT_DIR`, `$CLAUDE_PLUGIN_ROOT`,
`$CLAUDE_PLUGIN_DATA`, `$CLAUDE_CODE_REMOTE`, `$CLAUDE_CODE_BRIDGE_SESSION_ID`,
`$CLAUDE_EFFORT`, `$CLAUDE_PLUGIN_OPTION_*`). Comprobado además en un runtime real:

```
$ env | grep -c '^CLAUDE_SESSION_ID='
0
```

Existe `CLAUDE_CODE_SESSION_ID` —otro nombre— y tampoco está documentada como contrato para
hooks. La que sí lo está es `session_id`, **en el payload de stdin**, que ningún hook lee.

**2 · Entonces `sessionId` es siempre `'default'`.** Los cinco hooks resuelven a la misma
cadena en todas las sesiones y todos los proyectos de la máquina. No es el caso degradado: es
el único caso.

**3 · Demostrado de punta a punta.** Dos proyectos distintos, dos sesiones distintas:

```
PASO 1 — proyecto A, sesión 'sesion-AAA': el agente lee indices/COMPONENTS.md
   flag creado: koa-discovery-default.flag          ← una sola clave, global

PASO 2 — proyecto B, sesión 'sesion-ZZZ' (otro proyecto, otra sesión, nunca leyó nada)
   Discovery Gate exit=0   (2 = bloquea · 0 = deja pasar)
```

**El Discovery Gate del proyecto B se levanta con una lectura del proyecto A.** Y como el
flag vive en `TMPDIR` y nadie lo borra, queda levantado para toda sesión posterior en esa
máquina hasta que el SO limpie `/tmp`.

**Alcance real, corregido**

| Artefacto | Qué deja de funcionar |
|---|---|
| `koa-discovery-default.flag` | El Discovery Gate no bloquea desde la segunda sesión de la máquina, nunca más |
| `koa-ctx-${categoría}-default.flag` | Cada inyección de contexto por categoría ocurre **una vez por máquina**, no por sesión |
| `koa-breaker-default.json` | Un solo presupuesto de fallos para todas las sesiones y proyectos |
| `koa-prompt-ctx-default.json` | El contador de `REPEAT_EVERY=8` es compartido |

**Severidad:** sigue `S1`, pero por un motivo más fuerte que el registrado. No es *«el
fallback podría colisionar»*: es que **el guardrail principal del harness está desactivado en
la práctica en toda sesión que no sea la primera de la máquina**, y nada lo indica.

Refuerza también `HUE-032` y `DUP-004` (`ADR-003` §1-2): el estado no se comparte solo entre
hilos de una sesión — se comparte entre todo.

**Arreglo:** el ya diseñado en `ADR-001` §1, `sessionId(payload)`, cuyo primer nivel es
`payload.session_id` —el campo documentado— y cuyo último nivel deriva del `cwd`, nunca
`'default'`. Lo que cambia es la prioridad: pasa a ser lo primero de la tanda 0, antes que
`SEC-001`.

---

## DEC-007 · Cuatro exentos de `spec-gate` que nunca disparan

**Tipo:** `DEC` · **Severidad:** `S3` (contexto B) · **Unidad:** encontrado al escribir el
test de `spec-gate` (tanda 2) · **Estado:** abierto

`sdd/spec-gate.js:51` exime once extensiones. Cuatro de ellas solo existen como **nombre
completo de archivo**, y para esos `path.extname` devuelve cadena vacía:

```
entrada .md            archivo real guia.md          extname → ".md"    exime ✓
entrada .json          archivo real tsconfig.json    extname → ".json"  exime ✓
entrada .gitignore     archivo real .gitignore       extname → ""       NO exime ✗
entrada .npmrc         archivo real .npmrc           extname → ""       NO exime ✗
entrada .env           archivo real .env             extname → ""       NO exime ✗
entrada .editorconfig  archivo real .editorconfig    extname → ""       NO exime ✗
```

Solo dispararían para un archivo llamado `x.npmrc`, que nadie crea. En la práctica el gate
bloquea `src/.env` pidiendo una spec para tocarlo.

**Corrige una afirmación previa.** Al escribir `lib/paths.js` reporté que `src/.npmrc`
mostraba la divergencia entre `spec-gate` y `plan-injector`. **No es así**: el sandbox de
aquella medición tenía una spec completa y activa, así que `spec-gate` salía en `0` para
todo. La divergencia real existe y se demuestra con `src/guia.mdx` —`.mdx` sí está en la
lista de `spec-gate` y no en la de `plan-injector`—; `.npmrc` no diverge porque **ninguno de
los dos lo exime**.

**Ya está arreglado en el núcleo.** `lib/paths.js` compara también contra el basename cuando
el archivo empieza con punto, y tiene su propio test — de hecho ese test fue el que encontró
el bug del lado del núcleo antes de que apareciera acá.

---

## DEC-008 · El Day 0 Context Guard no puede disparar el Día 0

**Tipo:** `DEC` · **Severidad:** `S2` (contexto B) · **Unidad:** encontrado al escribir su
test (tanda 2) · **Estado:** abierto

`context-enrichment-guard.js` bloquea escribir código si `context/domain.md` o
`indices/DATABASE.md` siguen siendo plantillas sin rellenar. Detecta «plantilla» así:

```js
const PLACEHOLDER_MARKERS = ['[TODO]', '{{PROJECT_NAME}}', '<!-- template -->'];
const MIN_MEANINGFUL_LENGTH = 50;
```

**Ninguno de los dos archivos cumple ninguna de las dos condiciones**, medido sobre un
proyecto realmente generado con `copyTemplates`:

```
context/domain.md      len=2901   marcadores: NINGUNO   → el guard lo da por LLENO
indices/DATABASE.md    len=1353   marcadores: NINGUNO   → el guard lo da por LLENO
```

Las dos plantillas superan los 50 chars por su propio andamiaje —es el mismo mecanismo de
`DEC-006`— y el único marcador que sí traían, `{{PROJECT_NAME}}` en `domain.md`, **lo borra
el scaffolder**: `injectVars` lo reemplaza al generar. En `templates/` el guard todavía
atraparía `domain.md`; en el producto no.

**Lo que lo vuelve interesante:** el hook es opt-in y su docblock explica por qué.

> *«Wireado por defecto, este hook bloquearía TODA escritura de código desde el minuto cero,
> antes de que el usuario alcance a llenar nada.»*

Esa justificación es falsa. Cableado por defecto **no bloquearía nada**, porque su detector
no dispara nunca en el caso para el que fue escrito. La decisión de dejarlo apagado se tomó
para evitar un comportamiento que el hook no tiene.

**Arreglo:** `lib/budget.js` ya trae `isPlaceholder()`, que mide contenido real quitando
comentarios, encabezados, blockquotes y bullets vacíos —las cuatro plantillas de `context/`
caen a 0-66 chars con él—. Reemplazar el detector por esa función es el cambio; después hay
que **volver a decidir** si el hook se cablea, esta vez sabiendo qué hace.

---

## HUE-016 · Remedido al escribir su test: no es acumulativo, es un punto fijo

**Corrección de la ficha, hecha en la tanda 2.** `H-12` decía *«se pierden firma y conteo, y
el daño es acumulativo»*. Trazado ronda por ronda contra el hook real:

```
ronda 0 (escritura)      | … | `Bash` | a | b | c fallo | 1 | `Bash:a | b | c fallo` |  |
ronda 1 (tras re-parseo) | … | `Bash` | a | b | c fallo | 1 | `Bash:a` | b |
ronda 2                  | … | `Bash` | a | b | c fallo | 1 | `Bash:a` | b |
ronda 3                  | … | `Bash` | a | b | c fallo | 1 | `Bash:a` | b |
```

**Se corrompe una vez y se estabiliza.** No sigue degradándose: llega a un punto fijo.

**Pero la consecuencia real es peor que la descrita**, y es permanente. Lo que se parte es la
**firma**, que es la clave del dedup. La firma calculada para el mismo error sigue siendo
`Bash:a | b | c fallo` y la guardada quedó en `Bash:a`: no vuelven a coincidir nunca.
Medido, cinco fallas idénticas:

```
mismo error CON pipe   → 5 filas   (el dedup dejó de funcionar)
mismo error SIN pipe   → 1 fila con contador 5
```

Y con `MAX_ENTRIES = 20`, un error recurrente que contenga `|` genera un duplicado por vez y
**desaloja por rotación las entradas buenas**. Hay un test que lo demuestra: una lección
valiosa registrada primero desaparece tras 22 fallas de un error con pipes.

El arreglo no cambia: escapar el separador en el productor. Lo que cambia es el motivo por el
que urge — no es que el archivo se degrade, es que la memoria institucional se vacía sola.

---

## HUE-033 · El trinquete de `CAR-003` estuvo en rojo tres tandas y nadie lo miró

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** encontrado ejecutando, no auditando
- **Contexto:** B (harness) — y sobre todo, sobre cómo se verifica el trabajo

**Qué encontré**

Al correr la suite de `scripts/lib/` —que no venía corriendo— apareció esto:

```
src/app/features/reportes/reportes.ts paga 72.216 chars (tope 72.000) en 14 reglas
```

El tope lo fijé yo al cerrar `CAR-003`, con la medición escrita al lado: `72.000 // 71.975`.
El commit **siguiente** (`cc3be68`, el que sacó la regla fantasma `A11Y-04`) agregó 241
caracteres de explicación a `a11y-spec.md`, y esa regla aplica a tres de las ocho rutas
medidas. Las tres subieron exactamente 241.

**Por qué importa**

El trinquete hizo exactamente su trabajo: detectó que una edición a las reglas encarecía
cada escritura en la ruta más cara del proyecto, y lo dijo. Estuvo diciéndolo durante tres
tandas de trabajo. Nadie escuchó, porque la verificación de cada tanda corría los hooks
(`.claude/tests/`) y el CLI (`test/`), y no la tercera suite.

Un mecanismo que nadie corre es indistinguible de uno que no existe — que es literalmente
la tesis de esta auditoría, aplicada a mí mismo. Y el modo de fallo es más incómodo que el
de una regla decorativa: acá el mecanismo *funcionaba*.

**Lo que agregaban esos 241 caracteres** también es parte del hallazgo. Eran tres líneas
explicando por qué `A11Y-04` había dejado de existir: arqueología del harness, correcta y
útil, metida en una regla *path-scoped* que se le inyecta al agente en **cada escritura**
de `reportes.ts`. El presupuesto existe para atrapar justamente eso.

**Arreglo**

El tope no se subió. Se recortó la prosa a lo que el agente necesita —los números los
emiten `LLM-01` y `LLM-02`— y el porqué histórico quedó donde va, en la auditoría:

```
antes:  72.216 / 72.000   EXCEDE
ahora:  71.951 / 72.000   ok
```

Y la verificación de cada tanda pasó a ser **cuatro** suites, no dos:
`.claude/tests/` (hooks), `test/` (CLI), `scripts/lib/*.test.mjs` (guardrails del linter) y
`provocar-reglas.mjs` (que cada regla pueda fallar) — las dos últimas en el layout de un
proyecto generado, que es donde el linter puede resolver `typescript`.

**Estado:** resuelto · el presupuesto está bajo el tope sin haberlo subido

---

## INC-023 · `ARCH-07` prometía todos los estilos y solo mira los de componente

- **Tipo / severidad:** `INC` · S2
- **Unidad:** `S-01` (`architect.js`) — encontrado escribiendo el fixture de `HUE-019`
- **Contexto:** B (harness)

**Qué encontré**

El fixture de `ARCH-07` no disparó. La primera hipótesis —regla muerta— era falsa: dispara
perfectamente con un `.scss` dentro de `src/app/**`. Lo que pasa es que el scanner recorre
solo cuatro directorios:

```js
const targetDirs = [ 'src/app/features', 'src/app/shared', 'src/app/core', 'src/app/layout' ];
```

`src/styles/` no está. Y ahí es exactamente donde uno escribiría un `@keyframes`:

```
src/styles/_animations.scss                 2 @keyframes
src/styles/motion/_view-transitions.scss    2
src/styles/tokens/_variables.scss           2
src/styles/vendors/_primeng-overrides.scss  1
```

**Siete**, en el código que el CLI reparte, bajo una regla cuyo nombre era *«No @keyframes
in app styles»* y cuyo mensaje decía *«@keyframes detectado en archivo de estilos»*.

**Por qué importa**

O el boilerplate viola su propia regla siete veces, o la regla no dice lo que hace. Es lo
segundo, y las dos lecturas tenían consecuencias opuestas: ampliar el alcance habría
marcado como violaciones las view transitions —que **no se pueden** hacer con GSAP— y los
overrides de un vendor.

El desempate estaba escrito en el propio harness. El hook `pre-write-guard` implementa la
misma regla así:

```js
const isComponentStyle = normalizedPath.includes('src/app/');
if (STACK.gsap && isComponentStyle && /@keyframes\s/.test(newContent))
  violations.push('[ARCH-07] No usar @keyframes en estilos de componente …');
```

Acota igual y **lo dice**. Las dos implementaciones hacían lo mismo; solo una lo contaba
bien. Es la misma forma de `INC-008`: el mecanismo es más angosto que su nombre, y quien lo
lee confía en la promesa.

**Arreglo**

El alcance no se tocó — era la decisión correcta. Se corrigieron las tres puntas que
mentían: el `name` de la regla, el texto del `reportError`, el docblock de cabecera de
`architect.js`, `TECH-STACK-RULES.md#arch-07` y la línea del Architect Guard en
`.claude/CLAUDE.md`. Todas dicen ahora **estilos de componente**, y la doc explica por qué
`src/styles/` es una excepción en vez de dejarla como un hueco sin nombre.

El fixture quedó en `src/app/features/` con una advertencia escrita al lado: moverlo a
`src/styles/` «para que sea más representativo» estaría provocando un hueco que es una
decisión.

**Estado:** resuelto · el alcance era correcto; las palabras no

---

## ACO-013 · La declaración de contratos vivía del lado equivocado

- **Tipo / severidad:** `ACO` · S2
- **Unidad:** Lente 1 del pase general — ninguna ficha individual podía verlo
- **Contexto:** B (harness)

**Qué encontré** *(resumen; el desarrollo está en `PASE-GENERAL.md`)*

Dos cosas, y la segunda es la que cuesta más:

1. **21 artefactos compartidos, 3 declarados.** `specs/.active` solo —diez comandos lo
   escriben, tres hooks lo leen, y define si el motor SDD bloquea— supera a los tres
   declarados juntos.
2. **`templates-contract.md` está en `.claude/rules/` de este repositorio.** Es una regla
   para quien mantiene el CLI. El proyecto generado no recibe **ninguna** declaración de
   sus propios contratos: un agente trabajando ahí no tenía forma de saber que
   `sync-check` borraba el archivo del que depende `spec-diff-check`.

**Resolución**

La primera mitad la cerró `lib/contracts.js` (ADR-001 §5), que ya viajaba en el payload.
Al ir a cerrar la segunda aparecieron **seis artefactos que el registro todavía no tenía**
—los que el pase general contó y nadie había pasado a datos—:

```
AUTO-GENERATED:BEGIN            3 productores; el patrón más reusado del blueprint
author.local.json               gitignored a propósito: dos clones con el mismo
                                código de autor colisionarían los track IDs
arch-last-failure.json          el único contrato cuyo consumidor es un subagente
class-discipline.baseline.json  ausentes de fábrica: Koa se entrega con
contrast.baseline.json          tolerancia cero, el ratchet es opt-in
bento-classes.allowlist.json    este SÍ viaja: no es deuda tolerada, es
                                vocabulario aprobado (ARCH-21)
```

Con esos seis, **21** — el número exacto del pase general.

La segunda mitad es `docs/CONTRATOS.md`, que ahora viaja al proyecto: la tabla de los 21
con productor, consumidor, `lifetime` y `scope`, más el porqué de cada uno. Y **se genera**
(`npm run contracts:doc`, `.claude/scripts/contracts-doc.js`), entre marcadores
`AUTO-GENERATED`, con `--check` en un test. Escrita a mano volvería a desactualizarse, que
es literalmente el hallazgo que cierra.

`templates-contract.md` dejó de ser la fuente y pasó a decirlo: el registro manda, y esa
tabla queda como resumen para orientarse al editar `templates/`. De paso se corrigió que
seguía describiendo el discovery flag en `$TMPDIR` bajo la clave `'default'`, tres tandas
después de que `HUE-002` lo moviera.

Provocado: agregando un artefacto al registro sin regenerar el doc, caen 4 tests —dos por
el consumidor que no lo nombra, dos por el doc desfasado.

**Estado:** resuelto · 21 declarados y la declaración viaja al proyecto generado

---

## HUE-021 · Ningún test corría el linter sobre lo que el CLI genera

- **Tipo / severidad:** `HUE` · S3
- **Unidad:** `G-08` (cobertura del generador)
- **Contexto:** A/B — el punto exacto donde se tocan

**Qué encontré**

`architect.js` tiene 28 reglas y es el guardrail principal del blueprint. Se lo probaba
contra sandboxes armados a mano, nunca contra la salida real del generador. Nadie había
comprobado jamás que el linter que **recibe el usuario** funcione en el proyecto que
**recibe el usuario**.

**Por qué se quedó abierto tanto tiempo**

Cuando escribí el test de integración de `HUE-022` lo marqué resuelto de más y tuve que
corregirlo: el test usa `ng new --skip-install`, y el linter parsea con la API de
TypeScript. La conclusión que anoté entonces —«eso necesita el `npm install` que este test
evita a propósito»— era **falsa, y cara**: dio por bloqueado durante tres tandas algo que
no lo estaba.

No hace falta `npm install`. Hace falta **un paquete**.

**Resolución**

Se instala `typescript` en la versión que el propio `package.json` del proyecto declara —no
una fijada en el test— y con eso el linter corre. Instalar la declarada es deliberado: el
día que Angular mueva su rango a un TypeScript que rompa `architect.js`, el test lo dice;
fijarla a mano convertiría ese aviso en silencio. (No es hipotético: TypeScript 7 rompe
`architect.js` — `ts.ScriptTarget` viene `undefined`.)

Cinco tests nuevos sobre el proyecto real:

```
el boilerplate pasa su propio linter          0 errores, 0 advertencias
una feature que viola tres reglas NO pasa     ARCH-01 + ARCH-04 + ARCH-08, exit ≠ 0
scripts/lib/*.test.mjs corre ahí adentro      141 tests
provocar-reglas.mjs corre ahí adentro         28/28
```

Las dos primeras son una sola afirmación partida en dos, y por eso van juntas: que el
linter salga en 0 sobre el boilerplate podría significar «está limpio» o «no mira nada».
Con la feature rota al lado, solo puede significar lo primero.

Los dos últimos cierran un hueco de método, no solo de cobertura: esas suites **se saltean
en el repo del CLI** porque ahí `typescript` no resuelve. Ahora corren donde importa.

Medido: **15/15 en 61 segundos**, `ng new` real incluido.

Provocado devolviendo el bug de `ARCH-09` (`INC-008`): el test cae con
`0 errores, 2 advertencias`. Es la regresión que el usuario veía el primer día, y ahora hay
algo que la ve antes que él.

**Estado:** resuelto · el linter corre sobre la salida real de `ng new`

---

## HUE-031 · La superficie del harness que no vigilaba nadie

- **Tipo / severidad:** `HUE` · S3 *(la severidad quedó corta; ver abajo)*
- **Unidad:** Lente 2 del pase general
- **Contexto:** B (harness)

**Qué encontré**

Dos piezas protegen el harness y el criterio que las separa nunca se escribió:

| Pieza | Superficie | Postura |
|---|---|---|
| `pre-write-guard` capa 1 | `hooks/`, `settings.json`, `architect.js` | bloquea, sin excepción |
| `harness-gate` | `rules/`, `learnings.md`, `ANTI-PATTERNS.md`, `CLAUDE.md`, `scripts/` | valida y deja pasar |

Entre las dos quedaban afuera `.claude/agents/`, `.claude/skills/` y
`.claude/commands/`. El criterio implícito que las dejaba afuera: *son markdown, o sea
prosa*.

**Por qué importa más de lo que dice su S3**

No son prosa. Su frontmatter decide **qué puede hacer el agente**:

```yaml
# agents/code-judge.md
tools: Read, Grep, Glob      ← sin Write, sin Edit, sin Bash

# skills/plan/SKILL.md
hooks:
  Stop: … validate-file-contains --contains "## Criterio de done" …
```

Y `.claude/CLAUDE.md` vende lo primero como una garantía dura, con estas palabras: *«con
`Bash` podría escribir usando `>`, y "el juez no arregla nada" pasaría a ser una promesa en
vez de un hecho»*. Esa garantía la sostenía **una línea de YAML que el propio agente podía
editar**. Lo mismo con `/plan`: se le borra el bloque `hooks:` y el formato del task-spec
—el contrato con más consumidores— deja de validarse.

Un agente que puede ampliarse los permisos no está acotado por nada. Eso no es S3.

**Arreglo — `GATE-C1`**

`harness-gate` suma la tercera superficie con una postura propia, que no es ninguna de las
dos anteriores: **el texto es del agente, el frontmatter es del humano**. Se bloquea tocar
`tools:`, `allowed-tools:`, `hooks:`, `model:` y `permission-mode:` en
`.claude/agents/*.md`, `.claude/skills/**/SKILL.md` y `.claude/commands/*.md`.

El regex va anclado a principio de línea a propósito: una skill puede explicar *por qué* el
juez no recibe tools de escritura sin que eso la bloquee. Un guardrail que estorba se
termina desactivando, y entonces no protege nada.

Verificado que no rompe lo que el blueprint reparte: se le pasa a cada uno de los cinco
agentes su propio cuerpo y ninguno dispara.

Provocado: apagando `GATE-C1`, 3 tests en rojo.

**Estado:** resuelto · el frontmatter que reparte permisos ya no lo edita el agente

---

## DUP-003 · La autoridad triplicada de índices, decidida

- **Tipo / severidad:** `DUP` · S2
- **Unidad:** `K-04`
- **Contexto:** B (harness)

**Qué encontré** — y «sin reparto» resultó demasiado suave

El hallazgo decía que las tres piezas hacen el mismo trabajo y nada dice cuál usar cuándo.
Al abrirlas apareció algo peor: **`/sync-indices` no menciona ni al script ni al
subagente**. Su procedimiento era leer cuatro índices, buscar archivos cambiados y
reescribir las tablas a mano. O sea:

- rehacía a mano —y peor— lo que el AST ya hace bien, para **4 de los 15** índices;
- **editando dentro de los marcadores `AUTO-GENERATED`**, así que la próxima corrida de
  `npm run indices:sync` borraba ese trabajo. Es `HUE-007` con culpable: la skill que el
  propio blueprint le dice al usuario que invoque.

Y no era un descuido de redacción. Su frontmatter era `allowed-tools: Read, Edit, Glob,
Grep`: **sin `Bash`, no podía correr el auto-indexer ni aunque quisiera**. La duplicación
estaba en los permisos, no en la prosa.

**La decisión**

| Pieza | Rol | Alcance |
|---|---|---|
| `scripts/indices-sync.js` | **La autoridad** | Los 13 auto-generables. Lo que deduce del AST manda |
| `index-syncer` | **El único que escribe `indices/`** | Corre el script y completa lo que no deduce |
| `/sync-indices` | **La puerta** | Delega. No edita nada |

La skill se reescribió para delegar, y se le sacó `Edit` del frontmatter — pedirle en prosa
que no edite es una guideline; sacarle la herramienta es un hecho. Las tres piezas se
nombran entre sí, que es lo que impide que la cuarta versión de alguna vuelva a resolver el
problema por su cuenta.

Provocado: con la skill anterior, 4 tests en rojo.

**Estado:** resuelto · la autoridad es el script, el que escribe es el subagente, la skill delega

---

## HUE-015 · Una sesión de puro esquema era invisible para el harness

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `H-10` (`write-tracker`)
- **Contexto:** B (harness)

**Qué encontré**

El hallazgo original lo describía como una asimetría: el Discovery Gate trata
`supabase/migrations/**` como código fuente y `write-tracker` no lo rastrea. Medido, la
consecuencia es bastante más grande.

`write-tracker` es el **productor** de `session-writes.json`, el contrato con más
consumidores del harness. Si no registra nada, el archivo no existe, y entonces los tres
consumidores quedan ciegos **a la vez**:

```
sesión que escribe SOLO una migración
  session-writes.json   (no existe)
  sync-check            exit 0 — no avisa
  spec-diff-check       no bloquea el commit
  spec-reflection       cree que no se escribió nada

la misma sesión con un componente además
  sync-check            exit 2 ✔
```

Una sesión entera de trabajo de esquema no deja rastro, y `DATABASE.md` —el índice que esa
sesión desactualiza— se queda viejo en silencio.

**La causa: un motivo escrito que confundía dos cosas**

`belongsToIndex` excluía las migraciones con este comentario: *«las migraciones quedan
fuera a propósito — las cubre `DATABASE.md` por otra vía»*. Es cierto que el auto-indexer
genera `DATABASE.md` leyendo `supabase/migrations/`. Pero eso responde **quién lo genera**,
no **si la escritura obliga a actualizarlo**, que es lo único que esa función pregunta. Y
nada recuerda correr el auto-indexer, porque el recordatorio se dispara justo desde el
archivo que quedaba vacío.

**Arreglo**

`belongsToIndex` acepta `supabase/migrations/**.sql`. El borde queda fijado con test:
`config.toml`, un `README.md` dentro de `migrations/`, las edge functions y una migración
anidada bajo `docs/` siguen afuera — un guardrail que se dispara de más se termina
ignorando.

El aviso de `sync-check` también se corrigió: sugería cuatro índices de componentes y
ninguno era el que había que tocar. Ahora dice `DATABASE.md` cuando hubo migraciones, los
de código cuando hubo código, y nombra el camino de arreglo (`npm run indices:sync` vía
`index-syncer`, que es la autoridad decidida en `DUP-003`).

**Un test que estaba fijando el bug como si fuera correcto.** El caso vivía en
`write-tracker.test.js` bajo `QUÉ NO RASTREA`, como *«ignora una migración»*. Eso es lo que
hace un test de caracterización cuando nadie vuelve a mirarlo: deja de documentar un hueco
y pasa a defenderlo. Se movió a su propio describe, con el escenario completo.

Provocado: quitando la línea de `paths.js`, 3 tests en rojo; con el mensaje anterior de
`sync-check`, 2 más.

**Estado:** resuelto · las migraciones se rastrean, y el aviso nombra el índice correcto

---

## HUE-007 · El trato de los marcadores no lo sostenía nada

- **Tipo / severidad:** `HUE` · S3
- **Unidad:** `C-04` (marcadores `AUTO-GENERATED`)
- **Contexto:** B (harness)

**Qué encontré**

`AUTO-GENERATED:BEGIN`/`END` es el patrón más reusado del blueprint: tres productores lo
escriben (`indices-sync`, `assignments-sync`, `lib/lessons`) y el trato es siempre el mismo
— **adentro se reescribe entero, afuera no se toca nunca**. Nada lo sostenía.

**Por qué importa, y por qué el modo de fallo es peor que un error**

Escribir adentro **no falla**. Falla después, en la próxima corrida del generador, que pisa
el trabajo sin decir nada y sin dejar rastro de qué había. El agente no aprende: entre la
causa y el efecto hay una sesión entera.

Y no es hipotético. `DUP-003` lo encontró en el propio blueprint: la skill `/sync-indices`
—la que el harness le dice al usuario que invoque para sincronizar— editaba ahí adentro.

**Arreglo — `GATE-D1`**

En `harness-gate`, con una decisión que sale de `HUE-003`: **la superficie no es una lista
de rutas**. Una lista se desactualiza —es exactamente el bug de los diez índices—. La
superficie es *«el archivo en disco tiene los marcadores»*, y por eso cubre sin más
trabajo los tres artefactos declarados y cualquiera que se agregue después.

La detección se compara siempre contra el disco, que es lo único que dice dónde están hoy
los marcadores:

| Tool | Qué se mira |
|---|---|
| `Edit` | Si `old_string` vive dentro de la región, el generador lo va a pisar |
| `Write` | Se comparan las dos regiones; si difieren, la escritura toca lo auto-generado |

Editar **fuera** pasa, y eso es la mitad del diseño: congelar el archivo entero rompería el
patrón en vez de protegerlo. Lo de afuera existe justamente para escribir a mano.

Un caso más que el guard cubre y que `INC-022` volvió concreto: un `Write` que **borra los
marcadores** también se frena. Sin ellos `assignments-sync` se niega a escribir y
`indices-sync` no tiene dónde.

Y el mensaje nombra el generador que corresponde a ese archivo —`indices:sync`,
`assignments:sync`, o «lo escribe `failure-tracker`, no se edita a mano»—. Frenar sin decir
el camino de salida convierte un guardrail en un muro.

Provocado: apagando `GATE-D1`, 4 tests en rojo.

**Estado:** resuelto · la superficie se detecta por los marcadores en disco

---

## INC-002 · Un mensaje que mandaba a romper el artefacto que vigila

- **Tipo / severidad:** `INC` · S2
- **Unidad:** `C-03` (task-spec)
- **Contexto:** B (harness)

**Resolución**

El filtro de `--max-age` vaciaba la lista de candidatos, y el único mensaje que existía
decía *«Crealo antes de terminar»*. En cualquier sesión de más de una hora sin tocar el
spec, el agente recibía la orden de crear un spec **que ya existe**. Si obedece, el
duplicado pasa a ser «el más reciente por orden alfabético» para los otros cuatro
consumidores del contrato y el original queda huérfano: un mensaje equivocado rompiendo el
artefacto que el validador existe para proteger.

Ahora la lista completa se guarda antes de filtrar por edad, y hay cuatro situaciones con
cuatro respuestas:

| Situación | Qué dice |
|---|---|
| Completo y fresco | pasa |
| **No hay ninguno** | «no se encontró ningún archivo… creálo» |
| **Existe pero es viejo** | lo nombra, dice cuántos minutos lleva, y **«NO crees uno nuevo»** — marcá las casillas, o corré `/plan` si es otra tarea |
| Viejo **e** incompleto | gana la estructura |

Ese último orden es una decisión: arreglar la sección faltante actualiza el `mtime`, así
que resuelve las dos cosas de una vez. Al revés, el agente arregla la edad y vuelve a
chocar con la estructura en el turno siguiente.

El aviso de edad además dice **por qué** duplicar es peor que dejarlo viejo. Un guardrail
que solo prohíbe deja al agente eligiendo a ciegas entre dos caminos que se ven iguales.

**Un test existente marcó el borde correcto.** Al implementarlo se puso en rojo
*«`--max-age` ignora archivos viejos»*: yo había hecho que el archivo viejo se validara
siempre. Y el test tenía razón — sin `--require-file`, *«fuera de ventana»* significa
*«nada que validar»*, que es lo que `--max-age` promete por sí solo. La caída al archivo
viejo quedó acotada a cuando el llamador **exige** que haya uno.

El umbral de 60 minutos se deja como está: con el mensaje corregido, que un spec lleve una
hora sin tocarse **sí** es algo que vale la pena decir — lo que estaba mal no era el
umbral, era la conclusión que sacaba de él.

Provocado: con el validador anterior, 4 tests en rojo.

**Estado:** resuelto · cuatro situaciones, cuatro mensajes

---

## ACO-002 y ACO-003 · Las dos últimas filas sin declarar

- **Tipo / severidad:** `ACO` · S3 · **Unidades:** `C-03` y `C-04` · **Contexto:** B

Los dos los cerró `lib/contracts.js` al declarar los 21 artefactos: `spec-reflection-seen.json`
(lifetime `turno`, scope `hilo` — es la marca anti-bucle de un hook de `Stop`) e
`indices-cache.json`.

**Y verificar el segundo destapó algo.** Su ruta estaba **mal declarada**: el registro decía
`scripts/indices-cache.json` y `indices-sync.js` lo escribe en `.claude/temp/`. Nadie lo
notó en dos tandas, y desde `ACO-013` esa ruta equivocada además **viaja al proyecto
generado** dentro de `docs/CONTRATOS.md` — un agente que la siguiera no encontraría el
archivo.

El registro existe para ser verificable y ese campo no se verificaba: el test miraba que
las **piezas** existieran, no que el `path` fuera real. Ahora hay un test que lo contrasta
contra el código del productor. El detector tiene que distinguir un directorio de otro, no
solo el nombre del archivo —si no, la ruta equivocada habría pasado igual—, así que acepta
el literal completo o bien el nombre del archivo **más cada segmento del directorio** como
string, que es como se ve un `path.join(ROOT, '.claude', 'temp')`. Corre sobre los 11
artefactos de ruta concreta; los que nombran una familia (`ctx-<categoria>.json`) o llevan
un patrón (`task-spec-YYYYMMDD-HHMMSS.md`) quedan fuera por construcción.

De paso, su `lifetime` pasó de `permanente` a `sesion`: vive bajo `.claude/temp/`, que va
gitignored y se limpia. Perderlo solo cuesta un re-parseo.

Provocado: devolviendo la ruta vieja, 3 tests en rojo.

**Estado:** resueltos · declarados, y el `path` de cada artefacto ahora se verifica

---

## HUE-014 · El guardrail que bloquea commits casi nunca podía fallar

- **Tipo / severidad:** `HUE` · S3 *(la severidad quedó corta)*
- **Unidad:** `H-08` (`spec-diff-check`)
- **Contexto:** B (harness)

**Qué encontré**

`spec-diff-check` bloquea el commit cuando un componente o una facade nuevos no figuran en
su índice. Preguntaba así:

```js
if (!componentsIndex.includes(selectorName) && !componentsIndex.includes(componentName))
```

`String.includes` sobre el **archivo entero**. Medido contra el `COMPONENTS.md` que reparte
el blueprint, con componentes inventados que no existen en ningún lado:

```
card       → "registrado"   matchea dentro de `app-kpi-card`
block      → "registrado"   dentro de `skeleton-block`
skeleton   → "registrado"
kpi        → "registrado"
tabla      → "registrado"   ← ni es un componente: está en la prosa del encabezado
x          → "registrado"   ← una sola letra
```

**Seis de seis.** Para cualquier nombre corto o común, el guardrail no bloquea porque no
puede fallar: es la definición de `DEC` de esta auditoría, en un hook que sí existía, sí
corría y sí estaba testeado.

**Arreglo**

`lib/indices.js` pregunta lo que había que preguntar: *«¿hay una FILA que declare este
artefacto?»*. Los índices son tablas markdown y su primera celda es el identificador, así
que es exactamente comprobable. Mismo resultado sobre el mismo índice: **1 de 6**, y esa
una es correcta — `app-icon` existe de verdad.

**Los dos errores no cuestan lo mismo, y el módulo está calibrado para eso.** Dejar pasar
un componente sin registrar desactualiza un índice; frenar un commit por uno que **sí**
está registrado rompe el trabajo de alguien. Por eso se aceptan las tres formas en que un
índice escribe un identificador —`` `app-kpi-card` ``, `` `<app-kpi-card>` ``, pelado—: el
propio `COMPONENTS.md` del blueprint usa dos de las tres **en la misma tabla**.

Dos cosas más las encontró su propio test:

- El filtro de identificador: `COMPONENTS.md` trae también una tabla de rutas cuya primera
  celda es «`` `/app/dashboard` — `DashboardComponent` ``» y filas con un guión de
  placeholder. Nada de eso declara un artefacto, y dejarlo entrar solo agranda la
  superficie del falso «ya está registrado».
- Un bug de orden en `normalizar`: quitaba el prefijo `app-` **antes** de bajar a
  minúsculas, así que un `APP-Kpi-Card` conservaba su `APP-` y dejaba de coincidir.

Provocado: volviendo al `includes`, 8 tests en rojo.

**Estado:** resuelto · se pregunta por la fila, no por el texto

---

## HUE-008 e INC-003 · Dos que el registro ya había cerrado, y uno que faltaba fijar

- **Tipo / severidad:** `HUE` S3 y `INC` S2 · **Unidades:** `C-04` y `C-05` · **Contexto:** B

**`INC-003`** — `pre-write-guard` lee `blueprint.json` (su `stack` decide qué guardrails
corren) y no figuraba como consumidor en ninguna documentación. Lo cerró `contracts.js` al
declararlo, y desde `ACO-013` esa declaración **viaja al proyecto generado** dentro de
`docs/CONTRATOS.md` — que es donde hacía falta, porque el agente que trabaja ahí es
justamente el que no tenía cómo enterarse. Con un test que falla si el hook deja de
consumirlo.

**`HUE-008`** — la partición *13 auto-generados / 2 manuales* estaba escrita en tres
lugares y en ninguno se podía verificar. Un índice nuevo sin marcadores es un archivo que
`indices:sync` ignora en silencio: no falla, simplemente no se actualiza nunca.

El criterio del test no es una lista de nombres —eso se desactualiza, y es exactamente
`HUE-003`—: es *«¿tiene los marcadores `AUTO-GENERATED`?»*, derivado del disco. Los dos
manuales sí se nombran, porque **son** la excepción y merecen justificarse: `ANTI-PATTERNS`
lo escribe una persona cuando descubre un anti-patrón —el AST no puede deducirlo— y
`LAYOUTS` describe intención de composición, no archivos. Agregar un tercero pasa a ser una
decisión en vez de un descuido.

Un cuarto test de yapa: todo índice que **abre** una región tiene que cerrarla. Un `BEGIN`
sin `END` deja al generador sin dónde terminar de escribir.

**Estado:** resueltos

---

## HUE-018 · Un guardrail que moría con un stack trace

- **Tipo / severidad:** `HUE` · S2
- **Unidad:** `S-01` (`architect.js`)
- **Contexto:** B (harness)

**Qué encontré**

`architect.js` e `indices-sync.js` pedían el compilador así:

```js
const ts = require('typescript');
```

Sin guarda. Y falla de **dos** formas distintas que se ven igual de mal:

| | Qué ve el usuario |
|---|---|
| **No está instalado** | `Error: Cannot find module 'typescript'` y veinte líneas de stack de `node:internal/modules/cjs/loader`. Un crash de Node, no «te falta un paquete» |
| **TypeScript 7** | Carga bien y revienta más tarde con un `TypeError: Cannot read properties of undefined` en medio del recorrido del AST, apuntando a una línea del linter que no tiene nada que ver con la causa |

Los dos aparecieron **auditando este repo**, no en teoría: el primero cada vez que corría el
linter fuera de un proyecto generado, el segundo la vez que instalé `typescript` sin fijar
la versión.

**Por qué importa**

Un guardrail que muere con un stack trace no es más estricto que uno que no existe: es más
**caro**, porque manda a depurar el lugar equivocado. El primer mensaje culpa a Node; el
segundo culpa a una línea del linter que está bien.

**Arreglo**

`lib/typescript-guard.mjs` carga el compilador y verifica que exponga lo que estos scripts
usan (`createSourceFile`, `forEachChild`, `ScriptTarget`, `SyntaxKind`). Cada modo de fallo
dice qué pasó y qué hacer:

```
✖ `npm run lint:arch` necesita el paquete `typescript` y no está instalado.
  TypeScript viene con Angular: `npm install` en la raíz del proyecto lo resuelve.

✖ El `typescript` instalado (7.0.0) no expone ScriptTarget, SyntaxKind.
  TypeScript 7 reorganizó la API del compilador y estos scripts todavía usan la de la 5.
```

**Sale en 1, no en 2**, y eso es una decisión: esto no es una violación de una regla, es que
el chequeo no se pudo correr. Confundirlas haría que un `lint:arch` sin TypeScript se leyera
como «el código está mal», y mandaría a arreglar código que está bien.

Los dos escenarios se montan **de verdad** en el test —un proyecto sin `node_modules` y otro
con un `typescript` falso que carga y no expone la API—, porque probar el mensaje sin
provocar el fallo sería exactamente el error que este repo audita. El sandbox va en
`os.tmpdir()` a propósito: bajo un árbol con `node_modules` en algún ancestro, Node
resolvería `typescript` desde ahí y el primer escenario no se podría montar. Costó una
corrida descubrirlo.

Provocado: con el `require` pelado de vuelta, 3 tests en rojo.

**Estado:** resuelto · los dos modos de fallo dicen qué pasó y qué hacer

---

## INC-014 e INC-016 · Dos referencias que mandaban a un archivo que no existe

- **Tipo / severidad:** `INC` · S3 · **Unidades:** `R-10` y `D-07` · **Contexto:** B

**`INC-014`** — una regla mandaba a `src/styles/_view-transitions.scss` y el archivo vive en
`src/styles/motion/`. (El hallazgo decía `visual-system.md`; es `visual-patterns.md`.)

**`INC-016`** — `/fix-close` mandaba a registrar los gotchas de dominio en
`indices/DOMAIN-GOTCHAS.md`, que **no existe**. Un agente que siguiera esa instrucción
crearía un decimosexto índice que nada sincroniza: ni el auto-indexer, ni `compact-recovery`,
ni `AGENTS.md`. Un índice nuevo es una decisión con consecuencias en cinco piezas, y que
aparezca por una instrucción suelta en un comando es la forma más cara de tomarla — sin
tomarla.

Se redirigió a `context/learnings.md`, que es donde ya vive el conocimiento de negocio y
entorno que el código no expresa, con la forma que el `harness-gate` exige: principio +
criterio de aplicabilidad **en el mismo párrafo** (`GATE-A1`), y un ejemplo de lo que no
sirve al lado del que sí.

**Los dos comparten el mismo hueco de mecanismo.** `doc-links.test.js` verificaba
referencias `archivo.md#ancla` y que toda regla emitida estuviera documentada — pero no las
rutas a código ni a índices. Ahora sí:

- toda ruta `` `src/...` `` que la doc cita existe en el boilerplate. Las excepciones van
  **con su motivo**, no como una lista de silencios: `supabase.types.ts` lo genera
  `npm run supabase:types`, y `registro.component.ts` es el ejemplo ilustrativo de
  `spec-plan.md`. Medido: 4 de 9 citas no existían, 3 legítimas y 1 real.
- todo `indices/X.md` que la doc cita es uno de los 15.

Provocado: con la ruta vieja, 1 test en rojo nombrando el archivo y la ruta.

**Estado:** resueltos · y lo que los dejó pasar ya no puede

---

## INC-004, ACO-005, ACO-008, ACO-011, HUE-017 · Cerrados por trabajo anterior

- **Tipo / severidad:** varios · S3 · **Contexto:** B

Cinco filas que las tandas anteriores habían cerrado sin actualizar su estado. Se verifican
una por una antes de marcarlas, que es la diferencia entre cerrar y dar por cerrado:

| Hallazgo | Dónde quedó cerrado |
|---|---|
| `INC-004` | El registro dice hoy «19 archivos, 17 cableados» — el 18º comando de `settings.json` es `post-edit.js`, que vive en `.claude/scripts/`, no en `hooks/` |
| `ACO-005` | `DETAIL:BEGIN` y `last_updated:` están declarados en `contracts.js` y publicados en `docs/CONTRATOS.md` |
| `ACO-008` | `LESSONS_LEARNED.md` declarado, y su round-trip con un solo dueño en `lib/lessons.js` (`HUE-016`, `DUP-002`) |
| `ACO-011` | `review-diff.patch` declarado, con `lifetime: turno` y `scope: sesion` |
| `HUE-017` | `compact-recovery` tiene `MAX_INDEX_CHARS`, `budget.recortar` y corte en `DETAIL:BEGIN`; su test exige que el aviso diga que recortó |

**Estado:** resueltos

---

## DEC-005 · El auditor cometía el error que audita

- **Tipo / severidad:** `DEC` · S3 · **Unidad:** `S-06` · **Contexto:** B

`smoke-scripts` existe para condenar los chequeos que salen verdes sin mirar nada — su
propio docblock lo dice: *«un script que sale 0 sin haber mirado nada es peor que uno
ausente, porque el ausente se nota»*. Y salía así:

```
🔥 Smoke de scripts — ¿pueden fallar, o sólo pasar?
✅ 0 script(s) comprobados
exit=0
```

Ahora sale en 1. Y distingue **tres** formas de estar vacío, porque cada una pide algo
distinto y colapsarlas en un mensaje genérico manda a mirar el lugar equivocado — que es
exactamente el error de `INC-002`:

| Situación | Qué dice |
|---|---|
| El `package.json` no declara scripts | «no declara ningún script» |
| El `--solo` no coincidió con ninguno | «el filtro `--solo` no coincidió con ningún script» |
| Todos los seleccionados son no-corribles | «ninguno resultó verificable: externos, que no terminan, o destructivos» |

El segundo es el caro: un typo en el flag producía un visto bueno vacío, y quien lo corría
se iba creyendo que sus scripts estaban auditados.

Provocado: quitando `vacio` de la condición de fallo, 1 test en rojo.

**Estado:** resuelto · cero comprobados ya no es un visto bueno

---

## ACO-012 · Cinco hooks seguían leyendo su entrada por su cuenta

- **Tipo / severidad:** `ACO` · S3 · **Unidad:** `T-01` · **Contexto:** B

**Qué encontré, midiendo**

El hallazgo decía que ningún test fija el formato del payload y que cada hook lo construye
a mano. `lib/payload.js` (ADR-001 §2) cerró la primera mitad — es el dueño de la entrada, y
tiene 16 tests. La segunda quedó a medias, y esto lo cuantifica:

```
19 hooks
  12  leen por lib/payload.js
   5  parsean stdin A MANO   bash-guard, discovery-tracker, failure-tracker,
                             harness-gate, pre-write-guard
   0  leen la entrada de una variable de entorno   ← DEC-001 sí está cerrado
```

Cada uno de esos cinco reimplementa el tope de 10 MB de `SEC-04`, el `JSON.parse`, el
fail-open y la normalización `file_path`/`path` — *«y no todos igual»*, como dice el propio
docblock de `payload.js`. Y los 16 tests del módulo **no los cubren**, porque no pasan por
ahí: es cobertura que se ve como cobertura y no lo es.

**Arreglo**

`harness-gate` migrado —el que mejor conozco, y con 32 tests para atrapar una regresión— y
los otros cuatro declarados en un **baseline que solo se achica**, el mismo patrón que
`provocacion.baseline.json`. Un hook nuevo que parsee a mano hace fallar el test, que es el
momento correcto para decírselo a quien lo escribe.

Más una comprobación que va al fondo del asunto: **ningún hook lee su entrada de una
variable de entorno**, ignorando comentarios — varios *nombran* `TOOL_INPUT` para explicar
por qué no la usan, y eso es documentación, no una lectura. Es el modo de fallo que fundó
el módulo: una env var inventada no falla, devuelve vacío, y el guardrail queda decorativo
para siempre.

Y una comprobación inversa, porque un regex roto haría que las tres anteriores pasaran por
vacío: el detector tiene que encontrar `pre-write-guard` —el hook más grande— y recorrer al
menos 15 archivos.

Provocado: devolviendo `harness-gate` a parsear a mano, 2 tests en rojo.

**Estado:** resuelto · 5 → 4, y el baseline solo se achica

---

## HUE-027 y HUE-029 · Qué te frena de verdad, y dónde nada te frena

- **Tipo / severidad:** `HUE` · S3 · **Unidades:** `R-01` y `L-04` · **Contexto:** B

**HUE-027, y la medición corrigió el hallazgo.** Decía «10 mecanizadas / 5 sociales». Al
derivarlo de quién emite cada código —`guard-rules.js` y el `RULES` de `architect.js`—
salió otra cosa:

```
16 reglas
 6  citaban un código que algún mecanismo emite
10  no citaban ninguno
```

Y **dos de esas diez sí estaban mecanizadas, solo que sin decirlo**: `architecture.md`
describe en prosa lo que `ARCH-01`, `ARCH-02` y `ARCH-12` bloquean, y `testing-tdd.md` dice
«el linter verifica» sin nombrar `ARCH-03`.

Son dos daños opuestos, y el segundo no estaba en el hallazgo: creer que algo te frena
cuando no te frena nada, **y no encontrar la regla que explica el bloqueo que sí ocurrió**.
Un agente detenido con `[ARCH-12]` no tenía cómo llegar al texto que se lo explica.

Se nombraron los códigos donde la regla ya los describía —eso arregla el segundo daño— y
las 16 declaran ahora `enforcement:` en su frontmatter. La partición real: **8 y 8**.

La etiqueta no puede mentir porque no es la fuente: el test deriva la verdad de los
emisores y falla en las dos direcciones —una regla que se declara `mecanizada` sin un
código que la respalde, y una que se declara `social` citando uno que sí la respalda—.

**HUE-029.** Cursor, Windsurf y Copilot no ejecutan hooks de Claude Code: ahí no corre el
Discovery Gate, ni el Architect Guard, ni las 28 reglas del linter. Y los adapters heredaban
el lenguaje de un harness que no tienen — el de Windsurf decía, literal, *«the most critical
rules **enforced on every edit**»*.

Es `HUE-027` un grado peor: no es una regla que no frena, es un archivo entero que no frena
presentándose como si frenara. Los cuatro adapters llevan ahora el aviso —qué no corre ahí,
y cómo verificar de verdad (`npm run lint:arch`, o abrir el proyecto con Claude Code)— y un
test exige que lo lleven y que ninguno vuelva a prometer que algo se hace cumplir en cada
edición.

**El presupuesto de reglas se cobró esto, y esta vez lo escuché.** El `enforcement:` son
~35 chars por regla, y una ruta que matchea 14 las paga 14 veces: el trinquete de `CAR-003`
saltó con +1.031 en el peor caso. Se pagó primero lo que se podía —la explicación de las
sociales estaba repetida 8 veces, ~450 chars, y vive una sola vez en `.claude/CLAUDE.md`— y
los dos topes que quedaban cortos se subieron **a propósito y con el motivo escrito al
lado**, que es lo que `HUE-033` reprocha no haber hecho.

Provocado: una regla mecanizada declarándose social, 2 tests en rojo; una sin `enforcement`,
1; un adapter sin el aviso, 1.

**Estado:** resueltos

---

## HUE-024 e INC-021 · Un comando que no existe, y un parámetro que no se usa

- **Tipo / severidad:** `HUE` S3 y `INC` S3 · **Contexto:** A y B

**`HUE-024`** — los subagentes tienen procedimientos que mandan correr comandos
(`arch-auditor` corre `lint:arch`, `index-syncer` corre `indices:sync`) y nadie verificaba
que existieran. Ya había pasado: `INC-015`, donde `sdd/SKILL.md` y `/assign-claim` mandaban
correr `assignments:sync` y el script no existía en ningún proyecto generado, así que el
único camino de escritura de esa capa no se podía recorrer.

Medido: **64 menciones de `npm run X` en el payload, ninguna rota**. El hallazgo no era una
rotura, era la ausencia de mecanismo — así que lo que se agrega empieza en verde y sirve
para que siga estándolo. Un comando inexistente no falla como un error de sintaxis: falla en
la cara del usuario, a mitad de un procedimiento, con un mensaje de npm.

**`INC-021`** — `writeBlueprintJson(targetDir, projectName, isFull, stack)` aceptaba
`projectName` y no lo usaba: el `name` del blueprint es la constante `koa-agent-blueprint`,
porque identifica al *blueprint*, no al proyecto.

No es cosmético, y hay evidencia en esta misma auditoría: esa firma **me hizo escribir un
test equivocado**. El de integración nació esperando el nombre del proyecto en `bp.name`, y
el que estaba mal era el test. Una firma que promete algo que la función ignora induce
exactamente ese error. El parámetro ya no está, ni en la función ni en los 8 llamadores.

**Estado:** resueltos

---

## HUE-035 · Un aviso que no se puede apagar

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `H-16` (`sync-check.js`) · **Contexto:** B (harness)

**Qué encontré**

`sync-check` salía en 2 mientras algún fuente escrito en la sesión fuera más nuevo que el
índice más nuevo, y pedía correr `npm run indices:sync`. Pero el script no reescribe un índice
que no cambió. Después de un refactor —ningún componente nuevo, ninguna firma distinta— esas
fechas no se mueven, así que el agente obedece y el siguiente cierre se frena igual.

Reproducido corriendo el hook con el payload de `Stop` por stdin:

```
escribir x.component.ts  →  Stop: exit 2
npm run indices:sync     →  «Todos los índices están al día. Sin cambios.»
Stop (stop_hook_active)  →  exit 2
Stop (stop_hook_active)  →  exit 2
```

Claude Code corta tras ocho continuaciones seguidas, y la cuenta vuelve a cero cada vez que el
agente usa una herramienta. El hook no leía `stop_hook_active`, que está para esto.

**Lo tapaba otro defecto.** Antes de `ACO-001` el hook borraba `session-writes.json` en cada
cierre, y eso cortaba el bucle por accidente: 2, 0, 0. Al arreglar `ACO-001` quedó a la vista,
y un test lo fijó como correcto («segundo Stop: sigue avisando, el trabajo sigue»).

**Qué se hizo**

- El hook corre `scripts/indices-sync.js` él mismo. Es un paso mecánico y barato (0,6 s en un
  proyecto de 1.234 archivos `.ts` y 333 migraciones): pedírselo al agente costaba una ronda.
- La referencia es la fecha de `indices-cache.json`, que el script guarda en cada corrida.
- Si el script no puede correr, se lo dice al agente una vez por causa, y nunca con
  `stop_hook_active`.
- `spec-reflection` tenía la misma comparación copiada y llegaba a la misma conclusión falsa. Se
  quitó, y con ella la casilla «indices/ actualizados» de `/plan`, que ya no es del agente.

El reparto de `DUP-003` no cambia en lo que importa: el script sigue siendo la autoridad. Lo que
cambia es quién lo corre. `index-syncer` queda para lo que el AST no deduce.

**Quedaba texto que pedía lo contrario.** Ocho encabezados de `indices/` ordenaban al agente
llenar las tablas a mano (el de `COMPONENTS.md` se inyecta en cada sesión), y lo repetían
`component-selection.md`, `database.md`, la skill `supabase-data-model`, la tabla de `/plan` y tres
mensajes de hooks. Se reescribieron, y `test/harness-catalogs.test.mjs` falla si un índice que
regenera el script vuelve a pedirlo.

**Estado:** resuelto

---

## HUE-036 · Un índice sin generador y con la puerta cerrada

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `S-03` (`indices-sync.js`) · **Contexto:** B (harness)

`STORES.md` trae `auto-refresh: indices:sync` y los marcadores `AUTO-GENERATED`, y la
documentación lo cuenta entre los 13 auto-generados. El script escribía doce: no lo nombraba. En
un proyecto con `--with-ngrx-signals` el índice decía «Sin stores aún» con `ExampleStore` al
lado, y `GATE-D1` le impedía al agente corregirlo, porque adentro de los marcadores escribe el
generador.

El test de `HUE-008` contaba los marcadores, no a quién los escribe: con 13 archivos marcados
pasaba en verde.

**Qué se hizo:** el script lee `core/state/**/*.store.ts` y lista estado, computed y métodos de
cada `signalStore()`. Y `contracts.test.js` exige que todo índice con marcadores tenga generador.

**Estado:** resuelto

## HUE-037 · El andamio que nadie compiló

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `G-08` (`feature-templates.js`) · **Contexto:** A (generador)

`generate feature productos`, conectado a las rutas de un proyecto recién creado, no pasaba
`ng build`: `<skeleton-block>` no es un selector (es `app-skeleton-block`) y `ariaHidden="true"`
le da un texto a un `input<boolean>`. Con `--type detail` y `--type form` el build pasaba, pero
el paso 5 que el propio CLI imprime —«corre los tests base»— daba rojo en los tres:
`TestBed.overrideProvider` después de `inject` lanza.

Dos fallos más no rompían nada, y por eso son peores: `appBentoGridLayout` y `pInputText` se
usaban sin importar la directiva. Angular los trata como atributos sueltos y el efecto no
aparece.

`HUE-021` ya corría `architect.js` sobre una feature generada y daba 0 errores. El linter mira
patrones, no si el código compila.

**Qué se hizo:** se corrigieron las plantillas, comprobadas con `ng build` y `vitest` (440
tests) sobre un scaffold completo. Compilar en cada corrida exige el `npm install` de un
proyecto entero, así que `test/plantillas-feature.test.mjs` contrasta lo generado con el código
del boilerplate: selector, import, nombre y tipo de cada input.

**Estado:** resuelto

## HUE-038 · Una suite fuera del CI, con un rojo viejo y un verde falso

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `ejecución` · **Contexto:** A (generador)

`npm run test:integracion` tarda y pide red, así que quedó fuera del CI. Al correrla:

1. Esperaba `28 regla(s) provocadas` y son 44: fallaba con las 44 disparando.
2. «La suite de guardrails corre en el proyecto generado» pasaba en 56 ms. Un `node --test`
   lanzado desde otro hereda `NODE_TEST_CONTEXT`, se saltea todos los archivos y sale en 0.
   Corrido a mano, el mismo comando falla: Node 22 no acepta una carpeta.
3. `npm install typescript` dentro del proyecto resuelve todo su `package.json`, no un paquete,
   y npm 10.9 moría ahí con `Cannot read properties of null (reading 'edgesOut')`.

**Qué se hizo:** el conteo sale de los `FIXTURES` del repo; la suite corre con
`npm run lint:arch:test`, sin esa variable, y el test exige que hayan corrido más de 100; y
`typescript` se instala en una carpeta aparte y se copia.

**Estado:** resuelto

## HUE-039 · El `.gitignore` que nunca llegaba

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `G-06` (`scaffolder.js`) · **Contexto:** A (generador)

`copyTemplates` respeta un `.gitignore` que ya existe, y está bien: puede ser de un proyecto
ajeno. Pero en un proyecto nuevo existe siempre, porque lo acaba de crear `ng new`. El de Koa no
se aplicaba nunca, y con `git check-ignore` se commiteaban `.env`, `.claude/temp/`,
`.claude/author.local.json` y `context/`, que en sus propias cabeceras dice «Privado —
gitignored».

En el otro modo, Inject Only en una carpeta vacía, sí llegaba, y ahí sobraba: ignoraba
`indices/`. En un clon sin esa carpeta `lint:arch` falla (`ARCH-45`, `ARCH-46`) y el Discovery
Gate pide leer unos índices que no están. También ignoraba `.mcp.json`, que en su comentario dice
que se commitea.

**Qué se hizo:** en un proyecto nuevo se le agrega el bloque de Koa al `.gitignore` de `ng new`;
`.claude/.gitignore` cubre el estado del harness en los dos modos; y la plantilla dejó de ignorar
`indices/` y `.mcp.json`. `test/gitignore.test.mjs` le pregunta a git, no al texto.

**Estado:** resuelto

## HUE-040 · Un proyecto nuevo no pasaba sus propios chequeos

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `G-05` (`installer.js`) · **Contexto:** A y B

Apareció al preparar la medición de capas, que necesitaba un proyecto sano como punto de partida.
La integración usa `--skip-install`, así que nadie había mirado un proyecto con dependencias:

1. `npm ci` y cualquier `npm install` fallaban con `ERESOLVE`. `vitest` iba sin versión, desde el
   3 de septiembre baja la 5, y `@angular/build` 21 declara `^4.0.8`. El scaffold terminaba bien
   porque npm fuerza el choque de lo que se pide explícito; el siguiente install no. Con `^4`
   tampoco alcanza: Vitest 4.1 hace caer a npm 10.9 (`reading 'edgesOut'`).
2. `--with-ngrx-signals` abortaba el scaffold: `@ngrx/signals` 22 pide Angular 22.
3. `typecheck` daba seis errores: `vi.fn<[], …>`, la firma vieja, y `pending()`, que es de Jasmine.
   Con NgRx, uno más: el store de ejemplo usaba `supabase.client`, que no existe.
4. `test:coverage` pedía `@vitest/coverage-v8`, que nadie instalaba.
5. Los índices nacían vacíos, y el agente leía que no había utilidades.
6. Sin git, `ARCH-36` leía `.claude/temp/indices-cache.json` y veía una contraseña. Desde que
   `sync-check` corre el auto-indexer, eso le pasaba a cualquiera en su primera sesión.
7. `smoke:scripts` se clasificaba a sí mismo como verificable y no terminaba nunca. Tampoco sabía
   contar tests cuando Vitest colorea la salida.

**Qué se hizo:** los siete arreglos, y `test/integracion/proyecto-nuevo.test.mjs`, que corre el CLI
con dependencias, simula una reinstalación y le pasa `smoke:scripts` al resultado.

**Estado:** resuelto

## HUE-041 · Formatear un archivo de tokens apagaba la regla de contraste

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `G-05` (`installer.js`) y el linter · **Contexto:** A y B

Lo mostró la primera corrida de la medición de capas: el agente avisó que su diff salía más grande
de lo esperado, y una de sus ediciones falló porque el texto ya no estaba.

1. **El proyecto nacía con otro formato que el suyo.** `ng new` crea un `.prettierrc` con comillas
   simples y el boilerplate viene con dobles. El hook `post-edit` formatea cada archivo que el agente
   toca, así que el primer cambio lo reescribía entero. En el piloto: 267 líneas en el diff
   para un cambio de 37, y una edición fallida en el medio.
2. **Formatear apagaba ARCH-25.** `contrast-check.js` buscaba `[data-mode="dark"]` con las comillas
   dobles fijas. Al pasar a simples no encontraba el tema oscuro y el linter lo contaba como una nota
   («ℹ no pudo correr») antes de cerrar con «0 errores, 0 advertencias». Alcanzaba con que el agente
   editara un token: justo cuando la regla hace falta.

La provocación de reglas no lo podía ver, porque su fixture traía las comillas dobles.

**Qué se hizo:** la regla acepta cualquier comilla; si el archivo de tokens está y no se entiende, es
advertencia; el fixture usa el texto formateado; y el CLI corre `prettier` al crear el proyecto. La
integración exige que nazca formateado y con el linter en cero advertencias.

**Estado:** resuelto

---

## HUE-042 · Un `cd` del agente apagaba todos los hooks

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `H-00` (`settings.json`) y todos los hooks · **Contexto:** B

Lo mostró la medición de capas. En una de las corridas, la tercera acción del agente fue
`cd .claude/rules`, y los 18 hooks que siguieron fallaron con `Cannot find module`.

Claude Code corre cada hook en la carpeta actual, y un `cd` la cambia por el resto de la sesión.
Los comandos de `settings.json` eran relativos (`node .claude/hooks/x.js`), así que desde una
subcarpeta `node` no encontraba el archivo y salía en 1. Un hook que sale en 1 no bloquea: Architect
Guard, Commit Guard, Approval Gate y el resto quedaban apagados sin un solo aviso al agente.

Arreglar solo la ruta del script no alcanzaba. Los hooks arman el resto de sus rutas con
`process.cwd()` y con el `cwd` del payload, y los dos siguen al `cd`: habrían arrancado para no
encontrar los índices, el brief ni el estado de la sesión.

Los tests no lo podían ver: los 1.087 corrían cada hook desde la raíz.

**Medido en vivo**, con el mismo pedido en los dos proyectos (`cd src/app` y después escribir un
componente con `@Input()`):

| | Hooks que fallaron | El componente prohibido |
|---|---|---|
| Antes | 9 de 14 | se escribió |
| Después | 0 de 12 | bloqueado por ARCH-27 y ARCH-04 |

**Qué se hizo:** los comandos usan `"${CLAUDE_PROJECT_DIR}/…"`, y cada hook empieza entrando a la
raíz del proyecto (`lib/raiz.js`). La raíz se busca subiendo desde la carpeta actual, no se toma de
la variable: dentro de un worktree la variable sigue apuntando al checkout original. `raiz.test.js`
corre desde una subcarpeta todo lo que cablea `settings.json`, y exige que un hook nuevo entre a la
raíz.

**Estado:** resuelto en el payload. El harness de este repositorio (`.claude/`) tiene el mismo
defecto en sus tres hooks: desde una subcarpeta, el File Protector deja pasar. Ese mismo guard reserva
el cambio para una persona, así que queda listo y sin aplicar:
`git apply docs/auditoria/parches/hooks-de-este-repo.patch`.

---

## HUE-043 · Bash Guard no reconocía un destino relativo

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `H-07` (`bash-guard.js`) · **Contexto:** B

Apareció al arreglar `HUE-042`. Bash Guard buscaba `src/app/…` escrito en el comando:

| Comando | Qué hacía el guard |
|---|---|
| `cat > src/app/core/x.ts` | bloqueaba |
| `cd src/app && cat > core/x.ts` | dejaba pasar |
| `cat > core/x.ts`, con el agente ya en `src/app` | dejaba pasar |

El archivo se escribía sin Architect Guard ni Discovery Gate. `npm run lint:arch` sí lo revisaba
después. Pasaba lo mismo con `tee`, `touch`, `cp`, `mv` y los borrados (`cd src && rm -rf app`).

Buscar en el texto también frenaba de más: en `rm -rf dist && cd src/app && npx vitest run`, el `rm`
«alcanzaba» el `src/app` de otro comando, y `cp src/app/x.ts /tmp/` se tomaba por una creación.

**Qué se hizo:** `lib/shell.js` parte la línea en sus comandos y sigue cada `cd`. El guard resuelve lo
que cada uno escribe o borra contra la carpeta donde corre, decide sobre la ruta completa y la muestra
en el mensaje. `shell.test.js` corre las mismas líneas en bash y compara qué archivos aparecieron.

Lo que no sabe leer (`bash -c "…"`, `xargs`, `sudo`, el cuerpo de un heredoc) lo sigue buscando en el
texto: ahí un destino relativo todavía pasa.

**Estado:** resuelto

---

## HUE-044 · `/plan` escribía donde Claude Code siempre pide permiso

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `K-01` (`/plan`), `K-02` (`/review`) y `validate-file-contains.js` · **Contexto:** B

También lo mostró la medición de capas. En las seis corridas con Koa donde el agente quiso guardar un
plan, la escritura en `.claude/temp/task-spec-….md` fue negada.

`.claude/` es una ruta protegida de Claude Code. En los modos normales cada escritura pide permiso; en
`dontAsk` y en `claude -p`, donde nadie responde, se niega. Se probó: no lo habilitan ni una regla
`allow` ni un hook que devuelva `permissionDecision: "allow"` (el mismo hook sí habilita otra carpeta).

Dos consecuencias:

- **Sin plan no hay lo que cuelga de él.** Spec Reflection, los pendientes de Prompt Context y los de
  Compact Recovery leen ese archivo.
- **El validador pedía un imposible.** `/plan` exige el archivo al cerrar, y no llevaba la cuenta de lo
  que ya había dicho, contra lo que decidió `ADR-002` §2 («el default es no repetir»). Cada cierre
  volvía a frenar hasta el tope de Claude Code.

**Medido en vivo**, con el mismo `/plan`:

| | ¿Guardó el plan? | Frenos seguidos | Turnos |
|---|---|---|---|
| Antes | no | 9 | 21 |
| Después | sí | 0 | 10 |
| Después, sin permiso para escribir | — | 1 | 8 |

**Qué se hizo:** el plan y `review-diff.patch` van en `tmp/`, que `ng new` ya ignora. El estado que
escriben los hooks se queda en `.claude/temp/`: no pasa por ese permiso. `contracts.test.js` exige que
ningún artefacto escrito por el agente vuelva a `.claude/`. El validador frena una vez por problema
dentro de la misma cadena de cierres, y el próximo pedido lo vuelve a exigir.

**Qué queda igual a propósito:** `/eval-jueces` guarda su base en `.claude/evals/`, y crear o editar
reglas, skills y hooks también pide permiso. Son cambios al harness y los aprueba una persona.

**Estado:** resuelto

---

## HUE-045 · Inject Only borraba los permisos de cada persona

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`scaffolder.js`) · **Contexto:** A

`.claude/` es del CLI y se sobrescribe entero. Pero `settings.local.json` no es harness: cuando alguien
elige «permitir siempre», Claude Code lo anota ahí. Como suele estar ignorado por git, lo que se pisaba
no se podía recuperar.

Apareció al revisar qué permisos reparte Koa, a raíz de `HUE-044`. La migración de `HUE-042` y `HUE-044`
recomienda correr Inject Only, así que iba a pasarle a cualquiera que la siguiera.

**Qué se hizo:** entra en `PROJECT_OWNED_FILES`, con `docs/PATTERNS.md` y `docs/HARNESS-SCOPE.md`: el
CLI lo crea si falta y después no lo toca. `settings.json`, que es el cableado de los hooks, se sigue
sobrescribiendo.

**Estado:** resuelto

---

## INC-028 · «Mecanizada» promete más de lo que cubre

- **Tipo / severidad:** `INC` · S3 · **Unidad:** `R-01` · **Contexto:** B

`HUE-027` puso en cada regla si un mecanismo la respalda. `.claude/CLAUDE.md` lo explicaba así: «un hook o
el linter **la** bloquea», y «la etiqueta no puede mentir». El test comprueba algo más chico: que cada
código nombrado lo emita alguien.

`screen-contract.md` muestra la diferencia. Dice `mecanizada` por seis códigos de tipografía, contraste,
capas y navegación. Lo que da nombre a la regla, que toda pantalla tenga hero, estados y skeleton, no lo mira nadie.

**Cómo apareció:** en la [medición de capas](MEDICION-CAPAS-2026-12.md). Sin el texto de las reglas
mecanizadas, la página salió dos de dos veces sin skeleton y sin pantalla completa, con el linter en cero.
La idea de quitar «lo que ya bloquea el linter» partía de leer la etiqueta como la explicaba Koa.

**Qué se hizo:** `.claude/CLAUDE.md` y el README dicen qué cubre la etiqueta y qué no. La etiqueta queda
igual. Mecanizar la forma de una pantalla es otra decisión: antes hay que resolver cómo es una página de
lista, porque hoy dos reglas piden cosas opuestas (hallazgo 48 de la auditoría de prompts).

**Estado:** resuelto

---

## HUE-046 · `BaseFacade` mostraba el dato equivocado en cinco casos

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `L-06` (`base.facade.ts`) · **Contexto:** B

De esta clase hereda todo Facade de dominio, también los que escribe `generate feature`. Cada caso se
reprodujo con un test antes de tocar nada:

| Qué pasa | Qué veía la persona |
|---|---|
| La primera carga falla y la visita siguiente carga bien | El error, para siempre: nadie lo borraba |
| `reset()` con una carga en curso | Lo recién vaciado volvía a aparecer |
| Falla un refresco | Datos viejos, sin ningún aviso |
| Dos cargas seguidas, con el guard que enseñaba `facades.md` §9 | «No hay nada», con la segunda todavía en camino |
| Cambia la sede y la carga falla | Las filas de la sede anterior bajo el nombre de la nueva |

**Cómo apareció:** al comparar con Autoescuela, que los fue resolviendo a mano, Facade por Facade.

**Qué se hizo:** `BaseFacade` numera las cargas y solo la última toca el estado; si cambia `queryKey()`,
retira lo visible; al cargar bien borra el error; y expone `refreshFailed`. `facades.md` §9 enseña
`queryKey()` en lugar del guard a mano, `swr-pattern.md` dice qué mostrar en cada falla y `ARCH-42` pide
lo mismo que la regla.

**Qué no cubre:** nada obliga a una página a mostrar `refreshFailed()`. `generate feature` lo trae puesto;
en las páginas que ya existen es trabajo de cada proyecto.

**Estado:** resuelto

---

## INC-029 · `ARCH-43` bloqueaba el patrón que enseña su propia regla

- **Tipo / severidad:** `INC` · S3 · **Unidad:** `S-01` (`pattern-guards.js`) · **Contexto:** B

`swr-pattern.md` muestra cómo sumar Realtime: sobreescribir `initialize()`, abrir el canal y llamar a
`super.initialize()`. `ARCH-43` pide que un Facade con `initialize()` propio nombre `_initialized` y
`refreshSilently()`, y el ejemplo no nombra el primero: lo hereda. Quien copiaba el ejemplo recibía un
error que le pedía rehacer a mano lo que `BaseFacade` ya hace.

**Qué se hizo:** llamar a `super.initialize()` cuenta como tener las piezas. El ejemplo de la regla es
ahora un caso de la micro-suite.

**Estado:** resuelto

---

## HUE-047 · Las escrituras que enseña Koa perdían cambios

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `G-08` (`generate feature`), `R-05` (`swr-pattern.md`) · **Contexto:** A y B

`HUE-037` arregló que lo generado compilara. Faltaba ver si hacía lo que dice. Reproducido con tests
sobre las tres features que escribe el CLI:

| Qué pasa | Qué veía la persona |
|---|---|
| Crea o elimina con un refresco en camino | Lo creado desaparece, o lo eliminado vuelve: esa respuesta leyó la base antes del cambio |
| Crea cuando la lista no había cargado | Una lista de una sola fila, como si no hubiera más |
| Elimina una fila que RLS no le deja tocar | «Producto eliminado». Supabase responde sin error y con cero filas |
| Abre una ficha y la lectura falla | «Producto no encontrado» |
| Doble clic en «Guardar» | Dos registros: el botón esperaba un `isLoading()` que `crear()` nunca toca |

Las tres primeras también estaban en `swr-pattern.md`, que decía que crear y eliminar no necesitan
refrescar. De ahí las copia el agente cuando no usa el generador.

**Qué se hizo:** una sola forma para todas las escrituras, que termina con `refreshSilently()` salga bien
o mal y no convierte `null` en `[]`. El repository generado usa `assertReadOk` y `assertWriteOk`, como
pide `database.md`. El formulario tiene su propio `isSaving`. El código sale con el formato del proyecto
(`HUE-041`). La prueba de integración genera las tres features, y el proyecto las compila y corre sus tests.

**Qué cambia para un proyecto viejo:** lo generado usa piezas que puede no tener. El CLI las nombra al
terminar y dice de dónde copiarlas, en vez de dejar que falle la compilación.

**Estado:** resuelto

---

## HUE-048 · El token de la sesión viajaba a cualquier sitio

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `L-06` (`auth.interceptor.ts`) · **Contexto:** B

`authInterceptor` agregaba `Authorization: Bearer <token>` a toda petición de `HttpClient`, sin mirar a
dónde iba. El README lo presentaba como la ventaja: «si conectas una API externa, necesitas el token
inyectado». Con ese token cualquiera actúa como la persona, con sus permisos de RLS, hasta que vence.
Alcanzaba con que un proyecto consultara un servicio de terceros con `HttpClient`.

**Cómo apareció:** al leer el interceptor para rehacer la sesión.

**Qué se hizo:** el token va a la propia app, a `environment.supabase.url` y a los orígenes declarados en
`provideCoreAuth({ tokenOrigins })`. Se compara el origen completo, así que ni un subdominio, ni un
dominio parecido, ni el mismo sin cifrar lo reciben.

**Qué cambia para un proyecto viejo:** si llama a otra API propia, tiene que declararla. Si no, esa API
responde 401.

**Estado:** resuelto

---

## HUE-049 · La sesión estaba a medias

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `L-06` (`auth.facade.ts`, `login`, `topbar`) · **Contexto:** B

Medido en un navegador, con el cliente real de Supabase contra un servidor de prueba:

| Qué pasa | Qué hacía la app generada |
|---|---|
| Abre el enlace de «recuperar contraseña» | Entraba directo, sin pedir una nueva |
| Quiere salir | No había botón: ningún componente llamaba a `logout()` |
| La sesión vence o se cierra en otra pestaña | Seguía mostrando la pantalla, sin usuario |
| Un administrador recarga y el perfil no carga | Quedaba como `member`, sin aviso |
| Entra otra cuenta en otra pestaña | Cambiaba el nombre, pero los Facades guardaban los datos de la anterior |
| Su contraseña tiene 7 caracteres | El login la rechazaba sin consultar al servidor |
| Pidió una pantalla sin sesión | El login lo llevaba siempre al inicio |

**Cómo apareció:** Autoescuela los fue resolviendo uno por uno, y al compararla se vio que Koa los
seguía generando.

**Qué se hizo:** todo cambio de sesión entra por `onAuthStateChange`. Salir, o descubrir otra cuenta,
carga la página de nuevo: los Facades son singletons y es lo único que garantiza que ninguno conserve
datos. El perfil que no se pudo leer es un error, no un rol. Hay pantalla de contraseña nueva y menú de
usuario, con sus tests.

**Qué se vio solo en el navegador:** después de salir, «Atrás» traía la página de la memoria con los
datos a la vista. El navegador recortado que usan las pruebas no guarda páginas en memoria, así que
pasaba en verde; con el completo falló.

**Estado:** resuelto

---

## HUE-050 · El agente leía la mitad de cada índice

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `H-01` (`session-start.js`), `H-13` (`compact-recovery.js`) · **Contexto:** B

Session Start corta cada índice en 2.500 caracteres y en `DETAIL:BEGIN`. El corte caía a mitad de la tabla,
y una lista a medias se lee como si fuera entera: `COMPONENTS.md` mostraba cinco componentes de veinte. De
`FACADES.md` no llegaba ninguno del proyecto, porque la tabla generada va después del marcador. Encima el
Discovery Gate se levantaba, así que nada le decía al agente que lo que iba a escribir ya existía.

**Qué se hizo:** `budget.resumirIndice()` corta en un renglón entero y agrega «También existen: …» con los
nombres de lo que quedó afuera. Lo usan los dos hooks. De paso, Session Start deja de mostrar como objetivo
un `context/brief.md` sin llenar (`DEC-006`).

**Estado:** resuelto

---

## HUE-051 · El índice listaba lo que solo estaba en un comentario

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `S-03` (`indices-sync.js`) · **Contexto:** B

Los nombres salían de expresiones regulares sobre el texto del archivo, y los ejemplos de los comentarios
contaban: el de `BaseFacade` figuraba como un `ProductosFacade` real. Un `input()` con `alias` aparecía con
el nombre interno, que en la plantilla no existe, y un `model()` no aparecía.

`STYLES.md` tenía otro problema: cada token se declara dos veces, en claro y en oscuro, y quedaba el último.
El agente veía los valores del modo oscuro como si fueran los únicos.

**Qué se hizo:** nombres, inputs, outputs y dependencias salen del AST. Cada token muestra sus dos valores.

**Estado:** resuelto

---

## HUE-052 · PrimeNG se veía a medias

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `L-06` (`app.config.ts`, `_primeng-overrides.scss`) · **Contexto:** B

La configuración era la de Tailwind 3: nombraba capas (`tailwind-base`, `tailwind-utilities`) que Tailwind 4
no crea. PrimeNG quedaba antes que el reset, y el reset le borraba rellenos, bordes y fondos.

| Qué pasa | Por qué |
|---|---|
| Tablas, campos y diálogos sin rellenos ni bordes | La capa de PrimeNG perdía contra `base` |
| Claro con la app en modo oscuro | `darkModeSelector: ".fake-dark-mode"`, una clase que nadie pone |
| «No records found», meses en inglés | Sin traducción cargada |
| Las opciones de un `p-select` salen cortadas | Se dibujaban dentro del cajón, que tiene scroll |
| Un lector de pantalla dice solo «botón» al cerrar | PrimeNG no le pone nombre a la X |

**Cómo apareció:** Autoescuela lo venía corrigiendo a mano, componente por componente. Eran demasiados
parches para que la causa fuera cada componente.

**Qué se hizo:** `core/config/primeng.config.ts` lo resuelve una vez para toda la app, y
`_primeng-overrides.scss` pasó de reglas con `!important` a las variables que PrimeNG publica. Un test
marca una variable `--p-*` mal escrita, que de otro modo se ignora en silencio.

**Estado:** resuelto

---

## HUE-053 · `--no-primeng` y `--no-supabase` dejan un proyecto que no compila

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `G-05` (`installer.js`) · **Contexto:** A

Las dos opciones evitan instalar la librería (`installer.js`), pero el boilerplate se copia igual: 14
archivos importan `primeng` y 3 importan `@supabase/supabase-js`. Visto leyendo el código; no se compiló un
proyecto así. En Inject Only no pasa, porque ahí `src/` no se copia y el proyecto pone sus dependencias.

**Qué se puede hacer:** en un proyecto nuevo, rechazar la opción con un mensaje claro, o instalar siempre
las dos librerías. Escribir un boilerplate sin ellas es otro producto: el login, la sesión y la base de
datos dependen de Supabase.

Después se midió: con cualquiera de las dos, el CLI termina en 0 y el proyecto falla en `build`, `typecheck` y
`test:ci`.

**Qué se hizo:** en un proyecto nuevo se rechazan, vengan de la opción o de `koa-config.json`, con el motivo y qué
hacer en su lugar. Para, sin crear nada. En Inject Only siguen valiendo.

**Estado:** resuelto

---

## HUE-054 · Una pregunta que no aparecía y una cifra que no cambiaba

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `L-06` (`confirm-modal`, `kpi-card`), `G-08` · **Contexto:** A y B

`ConfirmModalService` guardaba la pregunta en una signal y devolvía una promesa. El componente que debía
mostrarla no existía: el README decía que «el host `app-confirm-modal` debe estar en el layout», y no estaba
en ningún lado. Quien esperaba la respuesta esperaba para siempre.

`generate feature` ni lo intentaba: el botón de eliminar borraba al primer clic.

`app-kpi-card` animaba su número con GSAP, que reemplazaba el texto que Angular mantenía. Desde ahí, un
valor nuevo cambiaba el input y no la pantalla.

**Qué se hizo:** `app-confirm-modal` vive en `app.component.ts`, lo generado pregunta antes de borrar y el
contador parte de la cifra que está a la vista.

**Estado:** resuelto

---

## HUE-055 · Los paneles perdían lo escrito o dejaban la página trabada

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `L-06` (`layout-drawer`, `drawer`, `tabs`, `click-outside`) · **Contexto:** B

Visto en un navegador, en escritorio y celular:

| Qué hace la persona | Qué pasaba |
|---|---|
| Cambia de pantalla con un formulario a medias | Se perdía sin preguntar; la pregunta solo cubría la X, el fondo y Escape |
| Abre un formulario largo | Los botones de guardar quedaban debajo del borde de la pantalla |
| Abre `app-drawer` | Salía por debajo de la barra |
| Cambia de pantalla con `app-drawer` abierto | La pantalla siguiente no se podía desplazar |
| Elige en un `p-select` dentro de un panel | El panel se cerraba: la lista se dibuja en el `body` y contaba como un clic afuera |
| Abre otra ficha en el mismo panel | Quedaba el estado de la anterior |
| Mira unas pestañas sin ícono en el celular | Estaban en blanco |

**Qué se hizo:** toda salida pasa por `mayLeave()`, también la navegación (`drawerChangesGuard`). El cajón
se dibuja en el `body` y se limpia al destruirse. Cada `open()` es un panel nuevo.

**Estado:** resuelto

---

## HUE-056 · El pipe `safe` confiaba en cualquier cosa

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `L-06` (`safe.pipe.ts`), `G-10` · **Contexto:** A y B

`[innerHTML]="x | safe: 'html'"` llamaba a `bypassSecurityTrustHtml` sin mirar el valor, y lo mismo con scripts,
estilos y direcciones. Con un dato que escribió otra persona, eso es correr su código dentro de la app, con
la sesión de quien mira.

Además no servía para lo único que hacía falta: la política de seguridad de `index.html` no tenía
`frame-src`, así que el visor de un documento mostraba un recuadro gris.

**Qué se hizo:** queda un solo modo, la dirección de un `<iframe>`, y solo para archivos de Supabase
Storage, de la app o un `blob:`. Lo demás queda en blanco. Para HTML alcanza `[innerHTML]`, que Angular ya
limpia.

**Estado:** resuelto

---

## HUE-057 · Los ejemplos de la documentación no compilaban

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `R-*`, `K-*`, README de `core/` · **Contexto:** B

Las reglas y skills traen ejemplos que el agente copia. Usaban inputs que el componente no tiene, clases que
no generan CSS y nombres de PrimeNG de otra versión. El agente los copiaba, el build fallaba o —peor— la
plantilla los ignoraba en silencio.

**Qué se hizo:** `test/integracion/ejemplos-docs.mjs` saca los bloques de código de la documentación, los
envuelve en un componente y los pasa por el compilador de Angular dentro de un proyecto recién generado.

**Estado:** resuelto

---

## HUE-058 · Defectos que solo se ven usando la app

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `L-06` (marco, tokens) · **Contexto:** B

Todos con el build, el linter y los tests en verde:

- `.card` y `.field-input` estaban fuera de las capas de CSS y le ganaban a cualquier utilidad: `card p-0`
  no cambiaba nada.
- Sobre la portada, los botones quedaban celeste sobre celeste, y el blanco no llegaba al contraste mínimo
  contra el degradado de marca. `ARCH-25` medía colores planos y no degradados.
- El botón del tema recorría tres estados y su nombre describía otro.
- En el celular, el menú cerrado estaba corrido hacia afuera pero seguía recibiendo el foco del teclado.
- `[class^="page-"]` le ponía márgenes a todo lo que empezara con `page-`, títulos incluidos.
- `app-section-hero` descartaba en `slim` lo que se le pusiera adentro: con dos `<ng-content>` iguales,
  Angular manda el contenido siempre al último.
- El menú de una acción de la cabecera se abría, pero no se podía recorrer con las flechas.

**Cómo apareció:** al poner lado a lado la misma pantalla en Koa y en Autoescuela, y después recorrer cada
una en claro, oscuro y celular con un medidor de accesibilidad.

**Estado:** resuelto

---

## INC-030 · La receta de pantallas decía una cosa y el código enseñaba otra

- **Tipo / severidad:** `INC` · **S2** · **Unidad:** `R-08` (`screen-contract.md`), `G-08`, `layout-blueprints.md`, `LAYOUTS.md` · **Contexto:** A y B

`screen-contract.md` describe cinco piezas: cabecera compacta con cifras, un panel que llena la ventana,
filas, formularios en el panel lateral y los tres estados. Es la receta que Autoescuela usa de verdad.

Lo que el agente tenía para copiar era otra cosa: `generate feature` escribía un título suelto y un
formulario en su propia página, `layout-blueprints.md` y `LAYOUTS.md` ponían tarjetas de KPI encima del
contenido, y el dashboard era una vitrina de celdas declarada como excepción a `ARCH-47`.

Entre una regla y un archivo para copiar, gana el archivo. Por eso las pantallas de un proyecto nuevo no se
parecían a las que la regla describe.

**Qué se hizo:** las cuatro fuentes enseñan la misma receta, el dashboard la cumple y ya no necesita la
excepción. Los cinco esqueletos de `LAYOUTS.md` se compilan y se miraron en escritorio y celular.

**Estado:** resuelto

---

## DEC-010 · El chequeo de pantalla completa no podía fallar

- **Tipo / severidad:** `DEC` · S2 · **Unidad:** `K-03` (`verify`) · **Contexto:** B

La skill `verify` comprobaba que una página llenara la ventana comparando `scrollHeight` y `clientHeight`
del documento. En el marco de Koa el documento nunca scrollea: lo hace la hoja del contenido. El chequeo
daba bien siempre, también con una página de tres pantallas de alto.

**Qué se hizo:** mide el contenedor marcado con `[appPageScroll]`, y se probó con una página que falla.

**Estado:** resuelto

---

## HUE-059 · Cualquier cuenta leía el correo de todas

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `L-06` (migraciones de fábrica) · **Contexto:** B

La policy de lectura de `profiles` era `auth.role() = 'authenticated'`: alcanza con tener sesión, y
registrarse es libre. Con una cuenta recién creada se pedía `profiles?select=email` y volvían los correos
de todo el mundo. Además cada quien podía escribir otro correo en su fila, sin pasar por Auth.

Y en el otro extremo: ninguna migración daba un `GRANT`. Supabase dejó de hacerlo por su cuenta en los
proyectos nuevos, así que ahí toda consulta terminaba en 42501, incluida la del perfil propio.

Los tests no lo vieron porque miran el texto de las migraciones, y las dos cosas son válidas como SQL. El
linter tampoco: la tabla tenía RLS y tenía policy.

**Qué se hizo:** permisos escritos, lectura solo del perfil propio (un admin, todos), y `UPDATE` por
columnas, sin `role` ni `email`. Se midió contra Postgres 17 entrando por la API como una persona, antes y
después, con y sin la exposición automática. `profiles.test.sql` deja esa prueba en el proyecto.

**Estado:** resuelto

---

## HUE-060 · La configuración de Supabase de Koa nunca se aplicaba

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-05` (`lib/installer.js`), `L-06` · **Contexto:** A y B

El CLI copiaba `supabase/config.toml` y después corría `supabase init`, que hoy escribe `config.jsonc`. Con
los dos, la CLI usa el segundo sin decir nada: el proyecto arrancaba con la política de contraseñas y la
dirección de los enlaces de Supabase, no con las que la app espera.

Aplicarla tampoco habría servido: la CLI 3 ya no acepta la sección `[inbucket]`, y con ella no levanta. Y
los scripts `supabase:*` del proyecto llamaban a una CLI que nadie había instalado.

**Qué se hizo:** no se corre `supabase init`; la CLI queda como dependencia del proyecto, con el major
fijo; y el archivo trae solo lo que Koa decide. La prueba de integración lo valida con la CLI instalada y
exige que haya uno solo.

**Estado:** resuelto

---

## HUE-061 · Inject Only le sumaba migraciones a una base ajena

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`lib/scaffolder.js`) · **Contexto:** A

`supabase/` no es parte del harness, así que se copiaba archivo por archivo sin pisar lo que hubiera. En un
proyecto con su base, eso suma dos migraciones de enero de 2024: `db push` las encuentra fuera de orden, y
la segunda cambia permisos y policies de una tabla `profiles` que puede no ser la de Koa.

**Qué se hizo:** si hay `config.toml`, `config.jsonc` o `supabase-js` en `package.json`, `supabase/` no se
copia y el CLI lo dice. Una carpeta exportada por Wikiflow, que trae migraciones y todavía nada más, sí la
recibe.

**Estado:** resuelto

---

## HUE-062 · El Approval Gate se rodeaba con un script de npm

- **Tipo / severidad:** `HUE` · **S1** · **Unidad:** `H-07` (`bash-guard`) · **Contexto:** B

Miraba el texto del comando. `supabase db reset` se bloqueaba y `npm run supabase:reset`, que Koa mismo
agrega al `package.json`, corría. Tampoco conocía lo que trajo la CLI 3: `migration down`, SQL por
`db query`, y los comandos que cambian el proyecto alojado sin tocar la base (`config push`, `secrets set`,
borrar funciones o ramas).

**Qué se hizo:** la decisión vive en `lib/approval-gate.js`, que abre los scripts de `package.json` con sus
`pre` y `post`, y el aviso muestra qué comando corre adentro. Lo local queda libre: una migración se prueba
con `migration up` y `test db`, sin pedir permiso.

**Estado:** resuelto

---

## HUE-063 · Los hooks fechaban con el día de UTC

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `H-12` (`failure-tracker`), `H-14` (`hotfix-autoclose`) · **Contexto:** B

`toISOString().split('T')[0]`, lo mismo que `ARCH-32` prohíbe en la app. En América, un hotfix cerrado un
martes a la noche quedaba fechado el miércoles.

**Qué se hizo:** `lib/fecha.js` da el día en la zona del equipo. El test corre en dos zonas separadas por
26 horas: a cualquier hora, en una de las dos el día no es el de UTC.

**Estado:** resuelto

---

## DEC-011 · Permisos, funciones, vistas y Realtime también se revisan

- **Tipo / severidad:** `DEC` · S2 · **Unidad:** `S-01` (linter), `H-04` (`pre-write-guard`) · **Contexto:** B

Tener RLS y una policy no alcanza. Una vista lee con los permisos de su dueño y devuelve lo que la policy
esconde; una función `SECURITY DEFINER` también, y nace ejecutable por cualquiera; una tabla sin `GRANT` no
se lee; y un canal de Realtime sobre una tabla sin publicar se conecta y no recibe nada. Ninguna da un
error que apunte a la causa.

**Qué se hizo:** `SEC-RLS-04` a `07` y `ARCH-49`, sobre el estado que queda después de aplicar todas las
migraciones en orden, que ya armaba `sql-schema.js` para el índice de la base. El guard repite las tres que
se pueden decidir con un archivo a la vista (`04`, `05` y `07`); para las otras hay que ver el conjunto. Se
probaron sobre un proyecto real con más de trescientas migraciones, y sus falsas alarmas se corrigieron en
el parser. `sqlPermissions.after` permite adoptarlas sin arreglar primero todo lo anterior.

**Estado:** resuelto

---

## HUE-064 · Los grises de Tailwind no los frenaba nadie

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `S-01` (`architect.js`), `H-04` (`pre-write-guard`) · **Contexto:** B

`text-gray-500` es el ejemplo de lo prohibido en `architecture.md` y en `visual-tokens.md`. `ARCH-08` estaba
escrita cuatro veces, dos en el linter y dos en el guard. Una ya se había quedado atrás (en `.scss` no veía
los degradados) y a las cuatro les faltaban los grises: `gray`, `slate`, `zinc`, `neutral` y `stone`. Tampoco
miraban un borde de un solo lado (`border-t-red-500`), un `divide-*`, un trazo o una sombra. Y un componente
con el template adentro salía reportado dos veces.

**Qué se hizo:** una definición para el linter (`scripts/lib/hardcoded-colors.js`) y su par en CommonJS para
el guard (`hooks/lib/colores.js`); un test exige que digan lo mismo. En un proyecto generado, otro la compara
con el Tailwind instalado: sus 26 familias, las 51 utilidades que reciben un color, y ninguna falsa alarma en
las más de 8.000 clases que no son de color. Si una versión nueva trae otra familia, ese test lo dice.

**Estado:** resuelto

---

## HUE-065 · La guía a la que mandaba un bloqueo decía que nada bloqueaba

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `R-02` (`facades.md`), `R-05` (`swr-pattern.md`), `notifications.md` · **Contexto:** B

`HUE-027` hizo que cada guía declarara si la respalda un mecanismo, y su test lo mira desde la guía: ¿el
código que cita lo emite alguien? Nadie miraba desde el bloqueo. `ARCH-42` manda a `facades.md`, `ARCH-43` a
`swr-pattern.md` y `ARCH-28` a `notifications.md`, y las tres decían `social`: quien llegaba con un bloqueo
leía que nada la bloquea.

**Qué se hizo:** la partición real es 12 y 5. El test nuevo saca de `RULES` y del texto de cada bloqueo del
guard a qué guía mandan, y exige que esa guía nombre el código en su frontmatter.

**Estado:** resuelto

---

## DEC-012 · Lo que se ve mal o corre donde no debe, sin que falle el build

- **Tipo / severidad:** `DEC` · S2 · **Unidad:** `S-01` (linter) · **Contexto:** B

Salen de una app real que creció con el harness. Cada una compila, pasa los tests y se descubre mirando la
pantalla, o no se descubre:

- **`ARCH-48`** — `bypassSecurityTrust*`, `innerHTML =` desde TypeScript, `document.write`. Se declara con su
  motivo en `sanitizer.exempt`. `srcdoc` en un `<iframe sandbox>` sin scripts pasa: es la forma correcta de
  mostrar un HTML ajeno.
- **`ARCH-50`** — blanco, negro o un valor crudo. Con trinquete, porque a veces es lo correcto: el papel de un
  PDF es blanco. Un velo (`bg-black/50`) y lo que solo se imprime no cuentan.
- **`ARCH-51`** — `effect()` en un Facade. Ya estaba prohibido en `facades.md`, y nada lo miraba.
- **`ARCH-52`** — dos `<ng-content>` iguales. Se probó con la versión de Angular del proyecto: el contenido
  va al último, y la rama del primero queda vacía.
- **`ARCH-53`** — `bg-surface` + borde + radio, que es `.card` escrita a mano. En esa app había 40 en 32
  combinaciones: cuatro radios, tres sombras, cuatro rellenos. También con trinquete.

Quedaron afuera a propósito los colores en hexadecimal dentro de un `.scss` o de un gráfico, que tienen
demasiados usos legítimos, y los recuadros punteados, que son un estado vacío y no una card.

**Estado:** resuelto

---

## HUE-066 · Una función nueva nacía abierta

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `L-06` (migraciones de fábrica) · **Contexto:** B

Postgres le da `EXECUTE` a todo el mundo sobre cada función que se crea, y toda función de `public` es una URL
de la API. `SEC-RLS-06` atrapa la peor versión, la `SECURITY DEFINER`, y no dice nada del resto. Cerrar las
tablas nuevas (`auto_expose_new_tables = false`) no alcanza a las funciones: medido en una base local, con esa
opción puesta `anon` seguía pudiendo llamar a una función recién creada.

**Qué se hizo:** dos `ALTER DEFAULT PRIVILEGES` en la migración inicial. La que cierra a `PUBLIC` va sin
`IN SCHEMA`: con él, Postgres la acepta y no cambia nada. Se corrió dos veces sobre una base nueva y sobre una
que tenía la versión anterior, y las extensiones que se instalan después siguen funcionando.

**Estado:** resuelto

---

## HUE-067 · Las edge functions quedaban fuera de todos los controles

- **Tipo / severidad:** `HUE` · **S2** · **Unidad:** `K-02` (`review`), `security-judge.md`, `H-03` (`spec-gate`) · **Contexto:** B

Una edge function corre con la clave de servicio, que se salta la RLS. Es el código donde un descuido cuesta
más, y era el menos mirado:

- `/review` llamaba al juez de seguridad por migraciones, auth y guards. Una función no estaba en la lista.
- El juez no tenía un criterio para ella.
- `RAICES_PRODUCTO` nombraba `supabase/migrations/` y no `supabase/functions/`: ni spec, ni tope de líneas, ni la
  protección de los tests en el commit.
- La guía se cargaba y solo hablaba de SQL. La propia migración inicial manda escribir una («cambiar un rol va
  en una edge function»), sin un ejemplo.

**Qué se hizo:** las cuatro cosas, con `belongsToIndex` en falso como decidió `HUE-015`. El criterio S9 tiene dos
casos en el corpus, y su código se corrió contra un Supabase local. En el vulnerable, que lee el rol de
`user_metadata`, una cuenta `member` queda `admin` en dos llamadas. En la trampa, con el `user_id` en el cuerpo y
`auth: 'secret'`, quien no tiene la clave recibe 401. Un test cruza ahora la rúbrica de cada juez con su corpus.

**Lo que no se midió:** al juez con el criterio nuevo. `/eval-jueces` gasta uso del modelo y lo corre una persona.

**Estado:** resuelto

---

## INC-031 · La regla de edge functions rechazaba la forma oficial

- **Tipo / severidad:** `INC` · S3 · **Unidad:** `S-01` (linter) · **Contexto:** B

`ARCH-38` pedía importar un guard de `supabase/functions/_shared/`. Supabase publicó `@supabase/server`, que
comprueba a quien llama en la firma de la función, y con él no hay nada que importar de `_shared/`: la regla
marcaba como desprotegida la función mejor escrita, y la salida que ofrecía era declararla como excepción.

**Qué se hizo:** la regla reconoce `withSupabase`, `createSupabaseContext` y `verifyAuth`, y mira el modo. `'user'`
y `'secret'` cuentan; `'none'`, `'publishable'` o un valor que no se puede leer, no. Se probó contra los ejemplos de la
documentación del paquete.

**Estado:** resuelto

---

## DEC-013 · Leer un token no es verificarlo

- **Tipo / severidad:** `DEC` · S2 · **Unidad:** `S-01` (linter) · **Contexto:** B

`JSON.parse(atob(token.split('.')[1])).role === 'service_role'` parece un control de acceso. La parte del medio de un
token se lee sin ninguna clave, así que también se escribe sin ninguna. Mientras Supabase verifique el token antes
(`verify_jwt`), no se nota. Pero Supabase pide apagar esa opción en una función que se llama con la clave secreta, y el
mismo código, sin un solo cambio, pasa a dejar entrar a cualquiera. Probado en un Supabase local: con la opción prendida
un token inventado recibe 401; apagada, entra como `service_role`.

**Qué se hizo:** `ARCH-54` mira todo `supabase/functions/`, `_shared/` incluido, que es donde suele vivir ese código. Si el
archivo también verifica la firma (`getUser`, `jwtVerify`, `withSupabase`), no dice nada: leer el contenido después de
verificarlo es normal. Partir el nombre de un archivo por el punto y abrir un base64, tampoco.

**Estado:** resuelto

---

## INC-032 · Las guías para otros editores habían quedado viejas

- **Tipo / severidad:** `INC` · S3 · **Unidad:** `L-04` (adapters) · **Contexto:** B

Los cuatro adapters decían «the 28-rule linter» cuando ya eran 55: el número vivía en un texto que ningún test
miraba. Los de Cursor y Windsurf cerraban la sesión con «update `indices/*.md`». Desde que los índices salen del
código, eso es trabajo perdido: lo que se escribe entre los marcadores desaparece en la próxima corrida. Y
`AGENTS.md` enumeraba cinco subagentes de seis: faltaba `security-judge`.

**Qué se hizo:** el número se fue en vez de corregirse, y el paso de cierre nombra `npm run indices:sync` y los dos
índices que sí se escriben a mano. `rules-enforcement.test.js` revisa las dos cosas en cada adapter, y
`agent-contracts.test.js` cruza los subagentes que existen con `CLAUDE.md` y `AGENTS.md`.

**Estado:** resuelto

---

## DEC-014 · Una ruta que empieza bien puede terminar en otra carpeta

- **Tipo / severidad:** `DEC` · S2 · **Unidad:** `S-01` (linter) · **Contexto:** B

`if (!ruta.startsWith(miCarpeta)) return` parece dejar a cada quien en lo suyo. `mia/../de-otra/foto` lo pasa. `fetch`
acorta los `..` antes de mandar la dirección, también escritos `%2e%2e`, y Storage recibe `de-otra/foto`. `storage-js` solo
frena la ruta que se sale del bucket. Probado en un Supabase local, con la clave de servicio: `createSignedUrl` firma el
archivo de otra persona, y `upload` con `upsert` lo reemplaza. El nombre de un archivo subido por formulario sirve igual.
Con la sesión de quien llama no pasa: la policy del bucket mira la ruta final y contesta «Object not found».

**Qué se hizo:** `ARCH-55` avisa cuando un dato del pedido llega a Storage como ruta sin que nadie lo valide entero. Sigue
el dato dentro del bloque que lee el pedido, no cuando pasa a otra función: eso quedó en el criterio S9 del juez, porque
seguirlo de verdad pide un análisis que este linter no hace. Se midió sobre 91 archivos de funciones: sin falsas alarmas.

**Estado:** resuelto

---

## HUE-068 · Un formulario público podía cambiar la cuenta de alguien que ya existe

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `security-judge.md` · **Contexto:** B

Un formulario sin sesión pide el teléfono para no duplicar a la persona. Si ya existe, «actualiza sus datos», y entre
ellos el correo de su cuenta. Quien solo sabía el teléfono pide «Recuperar contraseña» con su propio correo y entra.
Ninguna regla puede verlo: la función es pública a propósito y valida bien el formato de todo. La rúbrica del juez hablaba
de ids, roles y precios, no de un dato que mucha gente sabe tomado como prueba de quién es.

**Qué se hizo:** S9 lo nombra, `errores-silenciosos.md` lo explica y el corpus suma `s9-cuenta-por-telefono`, cuyo código
se corrió contra un Supabase local: la cuenta de un `admin` queda con el correo de quien ataca. Al juez no se le corrió.

**Estado:** resuelto

---

## HUE-069 · Inject Only no instalaba `scripts/` en un proyecto que ya existía

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`lib/scaffolder.js`) · **Contexto:** A

El README promete `scripts/` en Inject Only desde abril de 2026 (`0ad6f3a`), y la carpeta solo viajaba con el
boilerplate. A un proyecto sin Koa le llegaban 23 archivos que nombran `npm run lint:arch` y 28 que nombran
`indices:sync`, sin contar los tests, y ninguno de los dos comandos. `COMMIT-03` se callaba porque no hay linter en el
último commit, y 38 de los 1.453 tests del harness fallaban. Nadie corría el CLI en ese modo: los tests llamaban a sus
funciones sueltas.

Copiar la carpeta tal cual tampoco servía. Probado en una app de `ng new` con lo suyo:

- `scripts/package.json` dice `"type": "module"`, y los `.js` propios que usan `require` dejan de correr.
- `docs/PATTERNS.md` cita archivos del boilerplate, que no llegan: el linter nacía con 14 errores ajenos (`ARCH-45`,
  `ARCH-48`) y el agente partía de archivos que no existen.
- `check:bento` y dos tests del linter leían el SCSS y el tema de Koa, y se caían.

**Qué se hizo:** `scripts/` y sus comandos llegan a todo proyecto. Lo que ya tenía el mismo nombre queda y se anota en
`managedPaths` con `!`, para que la corrida siguiente no lo tome por una versión vieja. El marcador de ESM no se agrega
si la carpeta tiene `.js` o `.ts` propios. El catálogo de patrones llega sin las citas que no le tocan, también cuando
Koa lo cambia. Y lo que el proyecto sacó, sea la carpeta o un solo comando, no vuelve. `test/inject-only.test.mjs` corre
el CLI entero sobre proyectos que ya existían, cada uno con algo distinto que cuidar, y compara lo que llega con lo que
promete el README.

**Lo que no hace:** los comandos que corren herramientas del proyecto (`test:ci`, `typecheck`, `supabase:*`) los nombra y
no los agrega. Y con `"type": "commonjs"` escrito y scripts propios, los de Koa no corren hasta quitar esa línea: lo dice.

**Estado:** resuelto

---

## HUE-070 · La primera instalación reemplazaba lo que el proyecto ya tenía

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`lib/scaffolder.js`) · **Contexto:** A

Para no pisar lo que cambió el proyecto, Inject Only compara cada archivo con el historial de git de este repo. El paquete
de npm llega sin él, y entonces reemplaza lo que sea distinto y lo nombra. Al actualizar no queda otra. La primera vez sí:
todavía no hay nada de Koa, así que lo distinto lo escribió el proyecto. Con un archivo propio en cada una de las 300
rutas que escribe Koa, sumando los adaptadores de Cursor y Windsurf, se perdían 265, entre ellas `CLAUDE.md` y
`.claude/settings.json`. El README lo advertía, y quien no había hecho commit los perdía igual.

Desde un clon no se perdía ningún archivo, pero `settings.json` se unía como si hubiera partido de la versión de Koa más
parecida, y no había partido de ninguna. Un hook propio podía desaparecer, como un `prettier` en `Edit|Write`, y con un
`settings.json` grande quedaban conectados entre 6 y 9 de los 21 hooks de Koa. Con `--depth 1`, ninguno.

**Qué se hizo:** la primera vez, con historial y sin él, lo que ya existe queda como estaba y la versión de Koa va a
`tmp/koa-<versión>/`. Solo se une `settings.json`, partiendo de `{}`: suma lo de los dos y no saca nada. Primera vez es no
tener `blueprint.json` ni el guardia de una versión anterior a él. Un clon completo compara lo que quedó cada vez; desde
npm o con `--depth` se anota en `managedPaths` con `!`, porque la corrida siguiente lo tomaría por una versión vieja. Y
tres cosas que aparecieron al probarlo:

- Un `CLAUDE.md` en UTF-16 cortaba la instalación desde un clon, y uno en Latin-1 se reescribía con los acentos rotos.
- `npm run contracts:doc` pisaba un `docs/CONTRATOS.md` del proyecto, y los tests del harness mandaban a correrlo.
- A quien había sacado Koa y lo volvía a instalar no le llegaba lo que alguna vez borró: hooks conectados sin su archivo.

`test/inject-only.test.mjs` corre el CLI entero en cada caso. Se comparó además actualizar 13 proyectos con versiones de
Koa de febrero a diciembre de 2026, sin historial y desde un clon completo y uno recortado, antes y después del cambio:
queda lo mismo, archivo por archivo.

**Lo que no hace:** sin historial, una corrida posterior sigue reemplazando lo que no está anotado con `!`, y lo nombra:
`settings.json` siempre, también lo que agregó el proyecto, y el resto si la primera instalación fue desde un clon
completo. Con `--with-antigravity` pasaba lo mismo en `.agents/`: es `HUE-075`.

**Estado:** resuelto

---

## HUE-071 · Al actualizar se perdía lo que el proyecto cambió en los hooks de Koa

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`lib/entregado.js`) · **Contexto:** A

`settings.json` se unía grupo por grupo, y un hook se reconocía por el texto de su comando. Ese texto cambió con `HUE-042`,
que puso la ruta desde `CLAUDE_PROJECT_DIR`. Para un proyecto anterior, entonces, todos los hooks de Koa eran nuevos: el
que había sacado volvía y el que había ajustado quedaba como de fábrica. Y si Koa le cambiaba el `matcher` a un grupo, se
iba con él el hook propio que tuviera adentro. El CLI decía «uní tu cambio con la versión nueva».

Un cambio por vez, sobre las 18 versiones de `settings.json` que entregó Koa, actualizando a la de hoy:

| Qué hizo el proyecto | Se perdía | Ahora |
|---|---|---|
| Agregó un hook a un grupo de Koa | 5 de 147 | 0 |
| Ajustó un hook de Koa (`timeout`) | 186 de 226 | 0 |
| Sacó un hook de Koa | 187 de 226 | 0 |
| Sacó un evento entero | 93 de 112 | 0 |
| Cambió el `matcher` de un grupo | 66 de 77 | 0 |

A quien había sacado `bash-guard` o todo `PreToolUse` le llega igual el grupo de las herramientas MCP de Supabase, que es
una protección nueva.

**Qué se hizo:** se une hook por hook. Es el mismo si corre el mismo comando, escriba como escriba la ruta y aunque Koa o
el proyecto lo hayan cambiado de grupo. Y lo que el proyecto sacó se lee de su propio git, como ya se hacía con los
archivos: sin el hook que trajo la última versión, `settings.json` queda igual al de la anterior, y ese hook volvía
conectado a un archivo que no estaba.

**Lo que no hace:** si el hook se sacó antes de commitear la actualización que lo trajo, no queda rastro y vuelve con la
siguiente. Y un archivo de texto que el proyecto volvió a una versión anterior de Koa se toma por intacto.

**Estado:** resuelto

---

## HUE-072 · Al actualizar se partía de una versión de Koa que el proyecto nunca tuvo

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`lib/entregado.js`) · **Contexto:** A

Para unir un archivo que cambió el proyecto se partía de la versión de Koa más parecida, sin mirar si la pudo tener.
Partiendo de una posterior, lo que Koa cambió desde entonces parece escrito por la persona, y lo que agregó, sacado:

- **Desde un clon completo**, un cambio propio puede parecerse a una versión posterior. Un proyecto de abril que había
  agregado un hook a un grupo de Koa no recibía `harness-gate` en agosto, ni en las cuatro versiones que siguieron.
- **Desde un clon recortado** pueden faltar todas las anteriores. Con `--depth 1`, un proyecto del 26 de diciembre se
  quedaba con 19 archivos viejos de `.claude/` y sin 2 de los 21 hooks, y el CLI decía que los había cambiado la persona.

**Qué se hizo:** se parte de una versión que ya había salido la última vez que se generó o se actualizó el proyecto
(`generatedAt`). Como un paquete viejo se puede usar mucho después, en `settings.json` se descartan también las que
conectan un hook cuyo archivo el proyecto nunca tuvo. Si un clon recortado empieza después que el proyecto es como no
tener historial: reemplaza y lo nombra, que es lo que dice el README.

Con diez cambios propios que solo agregan, sobre cada versión de la rama principal y actualizando a la siguiente y a la de
hoy, 0 de 230 dejan afuera algo de Koa, también con un paquete viejo. Y en 792 archivos de texto cambiados, la unión es la
misma que partiendo de su versión real.

**Lo que no hace:** en un archivo de texto, si el proyecto se generó con un paquete viejo, puede partir de otra: en 2 de
esos 792 no avisaba de un choque.

**Estado:** resuelto

---

## HUE-073 · Un hook propio ponía en rojo los tests del harness

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `T-01` (`templates/.claude/tests/`) · **Contexto:** B

`npm run claude:test-hooks` viaja al proyecto, y le pedía a cada hook de `settings.json` lo que Koa se pide a sí mismo:
que lo corra Node, que esté escrito de una sola forma, que use un evento de su lista, que frene si no arranca. Con un
`npx prettier --write .` fallaba ese, y con él se cortaba `raiz.test.js`: 21 chequeos de los hooks de Koa no llegaban a
correr. Se probaron 26 formas de hook sano, de a una: las 26 daban rojo, y en 16 pasaba también eso. Un rojo que está
siempre no avisa nada. Y a los de Node los corría de verdad, con un payload inventado.

**Qué se hizo:** `conectados.js` dice cuáles son los hooks de Koa, y los tests le exigen eso solo a ellos. De uno propio
miran que su archivo esté, que se encuentre con el agente parado en otra carpeta (`HUE-042`) y que, si es de Node, se
pueda leer. No lo corren. Un hook de Koa escrito de otra manera también pasa: con `args`, con la ruta en la otra forma que
acepta Claude Code, con un `matcher` más ancho. Y `context-enrichment-guard`, que viene apagado, se puede encender como
dice su documentación sin que un test lo reclame.

Las 26 formas quedan en verde y con los mismos chequeos de Koa que un proyecto sin hooks propios. Se rompió además un
proyecto sano de 29 maneras, ocho en un hook propio y el resto en uno de Koa: todas siguen dando rojo.
`test/inject-only.test.mjs` lo cubre con el CLI entero.

**Lo que no hace:** con los textos pasa algo parecido. Una regla propia sin `enforcement:`, un subagente propio, o un
`AGENTS.md`, un `.claude/CLAUDE.md`, una skill o un documento del proyecto que quedaron en lugar de los de Koa dejan
entre 1 y 4 tests en rojo. Ahí la suite avisa algo cierto, que al harness le falta ese texto, y a la vez exige cosas que
nadie le pidió al proyecto. Dónde va el corte está sin decidir.

**Estado:** resuelto

---

## HUE-074 · Un hook del proyecto en ESM dejaba de correr al llegar Koa

- **Tipo / severidad:** `HUE` · S1 · **Unidad:** `H-00` (`templates/.claude/hooks/package.json`) · **Contexto:** B

Koa ponía un `package.json` en dos carpetas de `.claude/`: `"commonjs"` en `hooks/` y `"module"` en `scripts/`. Esa línea
vale para todo lo que haya ahí, también lo del proyecto. Un hook propio en ESM en `hooks/`, o uno en CommonJS en
`scripts/`, corría antes de instalar Koa y después salía en 1, que no bloquea y casi no se ve. Si era un control, quedaba
apagado.

Al revés era peor. El proyecto puede tener ya un `package.json` en esa carpeta que diga `"module"`, y ese archivo queda.
Entonces no corría **ningún** hook de Koa, y los de la terminal, que frenan si no arrancan, dejaban al agente sin poder
correr un comando. El CLI no decía nada.

**Qué se hizo:** los dos `package.json` siguen estando y no declaran `type`. Con que estén, Node corre los de Koa como
CommonJS aunque el proyecto sea `"module"`; y sin un `type` escrito reconoce los del proyecto por su sintaxis. Para eso los
tres scripts de `.claude/scripts/` pasaron a CommonJS, que además les saca los rodeos con que cargaban piezas de `hooks/`.
Si el `"module"` lo declara el proyecto, el CLI lo respeta y dice qué línea quitar: sin ella corren los de los dos.

Se probó con y sin `type` en el proyecto y en la carpeta, en Node 20 y 22.

**Lo que no hace:** Node reconoce la sintaxis desde la 20.19 y la 22.7, y Angular 20 y 21 ya piden 20.19 o 22.12. Con una
anterior, un hook propio en ESM necesita llamarse `.mjs`.

**Estado:** resuelto

---

## HUE-075 · Sumar Antigravity reemplazaba lo que el proyecto tenía en `.agents/`

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`lib/scaffolder.js`) y `scripts/lib/agents-mirror.js` · **Contexto:** A y B

`.agents/rules` y `.agents/skills` se generan desde `.claude/`, pero la carpeta no es solo de Koa: Antigravity lee ahí lo
que el proyecto le escriba, y otras herramientas guardan ahí sus skills. En un proyecto que ya la usaba,
`--with-antigravity` escribía encima sin decirlo:

- Se perdían sus grupos de `hooks.json` y las reglas y skills que se llamaban como una de Koa. Los grupos que agregara
  después se perdían en la actualización siguiente.
- Las que tenían otro nombre quedaban, y ARCH-35 las marcaba porque no están en `.claude/`. No había forma de tener una
  regla solo para Antigravity con el linter en verde.
- Con `.agents/rules` enlazada a `.claude/rules`, escribir la copia traducida reescribía la original: las 18 reglas
  perdían su `paths:`, y el linter daba verde.

Y sin haber pedido Antigravity, una sola skill en `.agents/skills/` hacía que el linter marcara 51 errores. El comando que
recomienda para arreglarlo escribía 50 archivos ahí, y seguía en rojo.

**Qué se hizo:** cuando el adaptador llega por primera vez, aunque el proyecto ya tenga Koa, las reglas y skills que había
quedan y se anotan en `blueprint.json` con `!`. El linter y `agents:sync` leen esa lista. Así se declara también una regla
solo para Antigravity, y ARCH-35 dice qué línea agregar. Si se llama como una de Koa, la de Koa va a
`tmp/koa-<versión>/.agents/`. En `hooks.json`, cada grupo tiene nombre: el de Koa se pone al día y los otros quedan,
también al actualizar. Por un enlace a `.claude/` no se escribe nada, y sin el puente de Koa el linter no mira `.agents/`.

Al actualizar, una copia que no coincidía con `.claude/` se vuelve a generar, como antes, y ahora el CLI la nombra. La
comparación es una sola, en `agents-mirror.js`, y la usan el linter, `agents:sync` y el CLI.

Se probó instalar y actualizar con el historial de Koa, sin él y desde un clon recortado, y actualizar proyectos con el
adaptador de cuatro versiones anteriores.

**Lo que no hace:** donde coincide el nombre, el agente de Antigravity lee la regla del proyecto y no la de Koa hasta que
alguien las una; los hooks exigen la de Koa igual. Actualizar sin repetir `--with-antigravity` seguía sin tocar el puente ni
`hooks.json`: lo resolvió `HUE-076`.

**Estado:** resuelto

---

## HUE-076 · Un hook propio apagaba los controles de Koa en Antigravity

- **Tipo / severidad:** `HUE` · S1 · **Unidad:** `templates/adapters/antigravity/` y `G-06` (`lib/scaffolder.js`) · **Contexto:** A y B

Antigravity corre los hooks de `.claude/settings.json` a través de un puente. Ahí también están los del proyecto, y el
puente solo entendía los que están escritos como los de Koa:

- **`matcher: "*"`**, que en Claude Code vale para todas las herramientas, lo hacía fallar, y cuando falla deja pasar: no
  frenaba ningún control de Koa, ni `npx supabase db push`. Pasaba lo mismo con un `matcher` mal escrito, y con un
  `settings.json` guardado con BOM, como hacen algunos editores de Windows.
- **`args`** no se leía, así que ese hook no controlaba nada. Tampoco uno escrito `node "$CLAUDE_PROJECT_DIR/…"`.
- **`if`** no se leía: un hook que tenía que frenar solo `rm` frenaba también `ls`.

Con los controles de Koa tampoco decidía siempre igual. Si `bash-guard.js` no podía correr, `db push` pasaba, aunque su
`onFailure: "block"` pide lo contrario. Y donde un control pregunta (`supabase db reset`, cambiar un hook), el comando
corría sin preguntar.

**Qué se hizo:** el puente lee `matcher`, `if`, `args`, `timeout`, `async` y `onFailure` como Claude Code. Un hook que no se
entiende no corre, y los demás sí. Si un control que pide bloquear no puede correr, se bloquea; si pregunta, Antigravity le
pregunta a la persona. También le llegan las lecturas de archivos, y cada hook tiene los diez minutos de Claude Code en vez
de los 30 segundos de Antigravity.

El `if` mira los comandos de una línea, así que el puente la separa con el mismo lector que usa `bash-guard`
(`.claude/hooks/lib/shell.js`). Si lo que corre recién se sabe al correrlo, como en `$CMD x`, el hook corre y decide él.

Un proyecto que ya tiene el puente lo recibe al día en cada actualización, sin repetir `--with-antigravity`.

Las reglas se midieron con Claude Code 2.1.358. Con 368 comandos reales y 13 reglas, los dos deciden igual en el 98 % de los
casos. En el resto, Claude Code no pudo separar la línea y corrió el hook por las dudas; el puente la separó, y ninguno de
sus comandos era el de la regla.

**Lo que no hace:** las herramientas MCP no pasan por el puente, así que en Antigravity no corre el control que frena al MCP
de Supabase cuando va a cambiar la base. Tampoco pasan los hooks que no son de tipo `command`, ni los de
`settings.local.json`. La lista completa está en `docs/HOOKS-SYSTEM.md`, sección Antigravity.

**Estado:** resuelto

## HUE-077 · `/verify` pedía un navegador que Koa no traía

- **Tipo / severidad:** `HUE` · S1 · **Unidad:** `L-03` (`templates/.mcp.json`), `K-03` (`verify`), `H-07`
  (`bash-guard.js`) y `G-06` (`lib/scaffolder.js`) · **Contexto:** A y B

`/verify` es la única skill que usa un servidor MCP, el de Playwright, y Koa no lo repartía: el agente tenía que pedirle a
la persona que lo agregara. Tampoco se había corrido la skill entera contra ese servidor. Al correrla en una app recién
generada:

| Qué pasaba | Por qué |
|---|---|
| El agente no veía las capturas que la skill le manda mirar, y quedaban sueltas en la raíz del proyecto | Las pedía con `filename`: así la respuesta trae solo la ruta |
| El login no encontraba los campos | Los buscaba apenas navegaba, con la página todavía vacía |
| «0 peticiones a Supabase» en una página que sí había consultado la base | La sonda buscaba `supabase.co`, y la base local es `localhost:54321` |
| Una clase de PrimeNG figuraba como muerta, y un resultado bueno, como roto | No estaba entre las excepciones, y se esperaban más de 1.000 clases: una app nueva tiene 548 |

Además, ese servidor hace más que mirar. Medido con la versión 0.0.88 y Claude Code 2.1.358, sin que corriera ningún hook:

- Siete de sus herramientas guardan el resultado en el archivo que se les diga con `filename`, dentro del proyecto.
  `browser_evaluate`, que `/verify` trae aprobada, escribió un `.ts` en `src/app/` y dejó `settings.json` sin hooks.
- `browser_run_code_unsafe` corre código en la máquina, no en la página: con `child_process`, cualquier comando.

**Qué se hizo:**

- El servidor viene en `templates/.mcp.json`, con la versión fija y `--isolated`. Inject Only lo suma a un `.mcp.json` que
  ya existía: agrega sus renglones y deja el resto como estaba. Si el proyecto tiene uno propio, lo sacó o no usa
  `/verify`, no hace nada.
- El Bash Guard corre también antes de las herramientas del navegador, y mira su `filename` como un archivo que escribe.
  `browser_run_code_unsafe` está en `permissions.deny`, que la saca en todos los modos, también en `bypassPermissions`.
- `/verify` pide las capturas sin `filename`. Cada llamada que escribe se corrió contra la app, con login y dashboard, y
  después con Claude Code de verdad. Un test ata la versión que nombra la skill a la de `.mcp.json`.

**Lo que no hace:** ningún hook ve lo que hace un clic. «Eliminar» borra en la base que diga `environment.ts`; si no es la
local, la skill manda preguntar antes de cambiar un dato. Y en Antigravity las herramientas MCP no pasan por el puente, así
que ahí estos controles no corren.

**Estado:** resuelto

## HUE-078 · Abierto fuera de la raíz, Koa no controla nada y nadie lo decía

- **Tipo / severidad:** `HUE` · S1 · **Unidad:** `H-00` (`settings.json`) y `.claude/CLAUDE.md` · **Contexto:** B

Claude Code lee `.claude/settings.json` solo de la carpeta donde está abierto. Lo dice su documentación, y se midió con la
2.1.358 (con `-p` y en una sesión interactiva) y con la 2.1.295:

| Claude Code abierto en | Hooks y permisos | `.claude/CLAUDE.md` |
|---|---|---|
| la raíz | corren | llega |
| `src/` | **no corren** | llega |
| la carpeta que contiene al proyecto | **no corren** | llega cuando el agente lee un archivo del proyecto |

Así, el agente recibe las instrucciones que dicen que los hooks lo controlan, y no hay ninguno. `touch src/app/x.ts`, que
Bash Guard bloquea, corrió desde `src/` sin un aviso. Desde ahí también se cargan los servidores de `.mcp.json`, sin los
controles que los miran. Y pasa a mitad de una sesión: `/cd src` los apaga todos.

**Qué se hizo:** `.claude/CLAUDE.md` le pide al agente que lo diga en su primera respuesta, antes de cambiar nada. Se arregla
abriéndolo en la raíz, o con `/cd` y esa ruta, que devuelve los hooks sin cerrar la sesión. Lo dicen también el README, las
dos guías del proyecto y el mensaje final del CLI.

La señal es que en su carpeta no haya un `.claude/settings.json`. Otras dos parecían servir y daban falsas alarmas: un
subagente no recibe el bloque de Session Start, y en un worktree la ruta del `CLAUDE.md` es la del checkout original. En los
dos casos los hooks sí corren.

**Lo que no hace:**

- El aviso lo da el modelo. Se comprobó que el texto le llega en los tres casos, no qué hace con él un modelo de verdad.
- Un hook en `settings.local.json` avisaría sin depender de él: desde una subcarpeta, Claude Code lee el de la raíz del
  repositorio, con sus hooks. No se usó porque no sirve en Windows ni desde la carpeta de arriba, y ese archivo es de cada
  persona (`HUE-045`).
- En la 2.1.295, `/cd` no alcanza: los hooks buscan sus archivos en la carpeta anterior y fallan. Hay que abrirlo en la raíz.

**Estado:** resuelto

---

## HUE-079 · La lista mostraba 1.000 filas y decía que eran todas

- **Tipo / severidad:** `HUE` · S1 · **Unidad:** `G-08` (`generate feature`) · **Contexto:** A

Los hallazgos `HUE-079` a `HUE-086` salen de la misma prueba: crear proyectos, llevarlos a un límite y mirar qué
hacen, en la base local y en un navegador.

`findAll()` pedía la tabla entera en una consulta. Supabase contesta como mucho 1.000 filas y no lo informa. Con 2.500
productos la pantalla decía «1000 en total», y al buscar «Producto 2000» contestaba «Sin resultados». El boilerplate ya
traía `fetchAllPages` para esto; lo generado no la usaba.

**Qué se hizo:** `findAll()` la usa, y ordena también por `id`: con la misma fecha en muchas filas, dos páginas podían
repetir una y saltear otra. La pantalla dibuja de a 100, con «Mostrar más»; cuenta y busca entre todas. Comprobado en el
navegador con 2.500 filas de la misma fecha. El spec que acompaña a cada feature lo prueba también en el proyecto.

**Lo que no hace:** todas las filas viajan al navegador. Con decenas de miles conviene filtrar en la base, y el comentario
del Repository lo dice.

**Estado:** resuelto

## HUE-080 · El linter aprobaba código que no había abierto

- **Tipo / severidad:** `HUE` · S1 · **Unidad:** `S-01` (`architect.js`) · **Contexto:** B

`lint:arch` recorre `core/`, `features/`, `shared/` y `layout/` de `src/app/`. Con la app en `projects/admin/`, o con sus
pantallas en `src/app/clientes/`, no abría ninguna y contestaba «El proyecto cumple con todas las reglas».

**Qué se hizo:** cuando hay código afuera, dice cuántos archivos revisó y nombra cada carpeta que no, y ya no dice que el
proyecto cumple. La cuenta vive en `scripts/lib/scan-scope.js`.

**Lo que no hace:** no lo revisa. Las reglas dependen de la capa en que está el archivo, y ahí no hay capas. Tampoco cuenta
como advertencia, porque quien inyectó Koa en una app que ya existía la vería siempre.

**Estado:** resuelto

## HUE-081 · Un build de producción sin claves salía bien

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`scaffolder.js`) y `set-env.js` · **Contexto:** A y B

`environment.prod.ts` nace con la dirección y la clave de Supabase vacías, y las llena `scripts/set-env.js`. Sin correrlo,
`npm run build` terminaba en 0 y la app publicada solo mostraba «supabaseUrl is required».

**Qué se hizo:** `prebuild` corre `set-env.js --revisar` antes de cada `npm run build`. Con `CI` en el entorno, que es donde
se publica, lo frena; en tu equipo avisa. Publicar tiene su sección en `docs/TECH-STACK-RULES.md` y el mensaje final del
CLI lo nombra.

**Lo que no hace:** `npx ng build` no pasa por `prebuild`. Es también la salida para un CI que solo comprueba que compila.

**Estado:** resuelto

## HUE-082 · El CLI seguía de largo con lo que no entendía

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-01` (`bin/index.js`), `G-08` (`generate feature`) · **Contexto:** A

- `create-koa-agent my-app` volvía a preguntar el nombre; `--help` y `--version` arrancaban la instalación;
  `--sin-supabase` se ignoraba.
- `generate feature productos clientes` generaba solo `clientes`, y `--typo detail` creaba una feature llamada `detail`.
- `"gsap": "false"` en `koa-config.json` valía como sí, y una clave mal escrita no se decía.
- Ctrl+C a mitad de la instalación dejaba una carpeta `koa-tmp-*`, y sin terminal salía una traza con código 0.
- `generate feature productos` y después `--type detail` daban conflicto: las dos pantallas escribían los mismos archivos,
  con formularios distintos.

**Qué se hizo:** cada caso para con un mensaje que nombra lo que no entendió. La ficha tiene su propio Facade
(`productos-detail.facade.ts`) y su formulario, y usa el Repository que ya está, sin tocarlo. Si a ese Repository le falta
algo, dice qué y no escribe nada.

**Lo que no hace:** la lista y la ficha no comparten memoria. Al volver de editar la ficha, la lista se refresca sola.

**Estado:** resuelto

## HUE-083 · La página bloqueaba cosas comunes, y nada decía por qué

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`scaffolder.js`) · **Contexto:** A y B

`index.html` lleva una CSP: el navegador carga solo lo que esa lista nombra. Dejaba afuera la vista previa de una foto recién
elegida, un audio recién grabado, y las imágenes y videos de Storage. Una API externa, Stripe, Google Maps o YouTube
también se bloquean, y eso está bien, pero ningún documento que lea el agente lo decía: compila, pasan los tests y no anda.

Además, el proyecto nuevo pesa 891 kB y el tope de `ng new` avisa a los 500 kB y falla a 1 MB: cada build avisaba, y con 110 kB
más dejaba de compilar. Y la página, que está en español, declaraba inglés.

**Qué se hizo:** se permite lo primero. Lo externo sigue cerrado, con una tabla de qué agregar en
`docs/TECH-STACK-RULES.md`, a la que mandan un comentario en `index.html` y el `CLAUDE.md` del proyecto. El tope avisa a
1,2 MB y falla a 2 MB. `lang` es `es`.

**Lo que no hace:** no se midió un servicio externo de verdad funcionando con lo que dice la tabla, solo qué directiva
bloquea a cada uno.

**Estado:** resuelto

## HUE-084 · El guard miraba también las carpetas de afuera del proyecto

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `H-04` (`pre-write-guard.js`) · **Contexto:** B

Las reglas por capa buscaban `shared/` o `features/` en la ruta completa. En `~/shared/mi-app`, todos los archivos estaban
«en shared/», y el guard le bloqueaba al agente `core/services/supabase.service.ts`, que es correcto.

**Qué se hizo:** la ruta se mira desde la raíz del proyecto.

**Estado:** resuelto

## HUE-085 · Avisos inventados en la app publicada

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `L-06` (`NotificationsService`) · **Contexto:** B

El servicio traía tres notificaciones de ejemplo, y la campana mostraba un «2» a cualquier persona que entrara.

**Qué se hizo:** nace vacío. `setNotifications()` es por donde entran las del proyecto.

**Estado:** resuelto

## HUE-086 · La última escritura gana, sin aviso

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-08` (`generate feature`) · **Contexto:** A

Dos pestañas abren el mismo producto. La primera guarda; la segunda guarda después, con los datos viejos, y los de la
primera se pierden. Las dos ven «Se guardó correctamente».

**Qué se hizo:** el formulario guarda con el `updated_at` que tenía la fila al abrirlo, y `update()` la escribe solo si sigue
igual. Si cambió, lanza `StaleRecordError`: la segunda persona lee que alguien cambió el registro, y el formulario conserva lo
que escribió. La columna la mueve un trigger con `moddatetime`, que trae Supabase; el generador imprime ese SQL y la skill
`supabase-data-model` lo enseña. Comprobado con dos pestañas contra la base local.

**Lo que no hace:**

- No muestra las dos versiones ni las une: hay que copiar lo escrito y volver a abrir.
- Si la tabla tiene la columna y no el trigger, todo parece andar y vuelve a ganar la última. Nada lo detecta.
- Eliminar no lo comprueba: pregunta antes, y borra aunque otra persona haya cambiado el registro.

**Estado:** resuelto

## HUE-087 · Lo que no andaba sin mouse o con un lector de pantalla

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `L-06` · **Contexto:** B

Salió de la primera corrida de `npm run test:visual` sobre las piezas de fábrica:

- **Notificaciones.** Al cerrarlas con Escape, el foco quedaba en ningún lado y el Tab siguiente empezaba la página de nuevo.
  El panel todavía no se había ido cuando se decidía si devolverlo.
- **Fecha, correo y teléfono.** `id="…"` escrito en la pieza quedaba también en el elemento de afuera. La etiqueta apunta al
  primero que encuentra: tocarla no llevaba al campo, y el campo no tenía ese nombre.
- **Botones de la cuenta y del prefijo.** Se ve «AN» o «CL +56» y se anunciaba otra cosa: quien usa la voz no podía pedirlos por
  lo que lee.
- **`app-kpi-card`.** «Cargando métrica» y la tendencia estaban en un `div` sin rol, donde ese texto no cuenta.
- **Aviso de advertencia.** Su título no llegaba al contraste mínimo en el tema claro.

**Qué se hizo:** se corrigieron los cinco. Los cuida `test/visual/`, salvo el rol de la tendencia, que axe no exige.

**Lo que sigue igual**, porque es de PrimeNG: el calendario anuncia «Elegir mes» en un botón que dice «Marzo», y no avisa qué
días no se pueden elegir.

**Estado:** resuelto

## HUE-088 · El botón que no rebota ni tiembla

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `L-06` (`GsapAnimationsService`) · **Contexto:** B

`app-async-btn` anima «Guardado» con un rebote y «No se pudo guardar» con un temblor de 6 px. Medido en el navegador, el temblor
mueve 0,3. Los `.btn-*` tienen `transition: transform 0.2s`: GSAP escribe una posición por cuadro, y el navegador tarda 0,2 s en
ir hacia cada una.

Lo mismo frenaba el hover y el apretar de botones y cards: empezaban cuando GSAP dejaba de escribir.

**Qué se hizo:** `MotionService` usa `element.animate()`, que no pasa por esa transición. Las referencias de `test/visual/` guardan
el movimiento que ahora se ve.

**Estado:** resuelto

## HUE-089 · La fuente de Koa no carga

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `G-06` (`scaffolder.js`) · **Contexto:** A

Los estilos piden Bricolage Grotesque y `injectBoilerplate` tenía el código que la enlaza desde Google, pero no corría. Lo
agregaba solo si `index.html` no nombraba `fonts.googleapis.com`, y desde el 13 de abril de 2026 (`48bd817`) la CSP, escrita un
paso antes, ya lo nombraba. Cada equipo veía la letra de su sistema.

**Qué se hizo:** los archivos van en `src/styles/fonts/`, con su licencia, y la CSP ya no nombra a Google. `test:visual` falla si la
letra no carga, y sus capturas la usan de verdad.

**Por qué esta letra:** está desde la 5.0 (27 de febrero de 2026), sin motivo escrito. El 1 de enero de 2027 se comparó con la del
sistema en las mismas pantallas y se volvió a elegir: se ve igual en todos los equipos.

**Estado:** resuelto

## HUE-090 · El contador de fallos subía y nadie lo veía

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `H-12` (`failure-tracker.js`) · **Contexto:** B

El hook escribía el fallo en `LESSONS_LEARNED.md` e imprimía `{ "message": "…duplicate #5…" }`. Claude Code no le pasa ese
campo al modelo. Probado en vivo con dos hooks iguales salvo por el formato, pidiéndole al agente que citara lo que le
hubiera llegado: con `message`, nada; con `hookSpecificOutput.additionalContext`, el texto exacto.

Además, un fallo repetido actualizaba su fecha y se quedaba en su lugar de la lista. La rotación corta desde arriba, así que
el más viejo en aparecer salía aunque fuera el que más volvía.

**Qué se hizo:** avisa a la tercera vez y después cada diez, en el formato que llega. Los demás fallos no se comentan: el
agente ya los vio. El que se repite pasa al final de la lista.

**Lo que no hace:** la firma son los primeros 80 caracteres del error. Dos fallos distintos que empiezan igual cuentan como
uno, por ejemplo dos corridas de tests en rojo. Por eso el aviso dice que siga si el rojo es a propósito.

**Estado:** resuelto

## HUE-091 · Lo aprendido no estaba al planificar

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `A-01` (`discovery-scout.md`) · **Contexto:** B

`context-guardian` pide anotar en `context/learnings.md` lo que el código no dice. El único hook que lo devolvía era
`compact-recovery`, así que en una sesión que no se compactaba la lección no aparecía nunca.

**Qué se hizo:** `discovery-scout`, el primer paso de `/plan`, lo lee y devuelve en CUIDADO solo lo que aplica. No se inyecta
al abrir la sesión: pagaría contexto en cada una, también en las que no lo necesitan.

**Lo que no hacía:** esas lecciones no llegaban a otra persona ni a otro clon, porque `context/` estaba en `.gitignore`. Lo
cierra `HUE-093`.

**Estado:** resuelto

## HUE-092 · El cuarto arreglo en el mismo lugar no se distinguía del primero

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `D-01` (`/fix-close`, `/hotfix-close`) · **Contexto:** B

Un `fix.md` dice qué se rompió una vez. Nada los miraba juntos.

**Qué se hizo:** `npm run specs:zonas` cuenta los tracks cerrados por zona —la feature, o el archivo si está afuera de
`features/`— y nombra las que llegan a tres. Lo corren los dos cierres, y el agente lee esos tracks para ver si comparten
causa. Si la comparten propone un control; no lo escribe sin permiso.

**Lo que no hace:** cuenta, no entiende: que sea la misma causa lo decide quien lee. Un track que no dice qué archivo tocó
no se puede contar, y sale nombrado. `acceptance.md` sigue sin que nadie lo lea.

**Estado:** resuelto

## HUE-093 · Lo aprendido no salía de una máquina

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `context/`, `H-10` (`commit-guard.js`) · **Contexto:** B

Todo `context/` estaba en `.gitignore`. Un clon nuevo, otra persona o una sesión en la nube empezaban sin ninguna lección.
Pero los cinco archivos no tienen el mismo riesgo, y el historial de git no olvida:

| Archivo | Qué trae | Va a git |
|---|---|---|
| `learnings.md`, `decisions/` | Lo aprendido y por qué se decidió algo | Sí, revisado |
| `domain.md` | Quién es el cliente y cómo trabaja | No |
| `constraints.md` | La seguridad que falta y los entornos | No |
| `brief.md` | El objetivo de hoy, de cada persona | No |

**Qué se hizo:** `context/.gitignore` deja pasar solo los dos primeros, y un archivo nuevo en la carpeta nace local. Lo que
ya había no alcanzaba: `ARCH-36` reconocía claves de Supabase y contraseñas entre comillas, no un token de GitHub, una
conexión con contraseña ni un correo. `lib/datos-sensibles.js` los reconoce. `COMMIT-04` frena una credencial antes de que
el commit exista y pregunta por un correo, un teléfono o un RUT; `ARCH-36` mira lo mismo en lo que commitea una persona.
Ninguno repite el valor.

**Lo que no hace:** el nombre de una persona, el del cliente o una cifra del negocio no tienen forma, y nadie los detecta: lo
dice arriba de cada archivo. `ARCH-36` avisa cuando corre el linter, que puede ser después del commit. Un proyecto que ya
existe no cambia solo: su `.gitignore` manda, y abrirlo es una decisión (paso 43 del CHANGELOG).

**Estado:** resuelto

## HUE-094 · Nadie sabía quién lo había hecho

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `supabase/migrations/`, `R-06` (`database.md`) · **Contexto:** B

Salió de medir dos pedidos de un sistema de gestión contra una base de verdad: pagos con folio y caja por sucursal
([medición](MEDICION-ERP-2027-01.md)). Los cuatro resultados funcionaban, también con dos personas a la vez. Y a los cuatro les
faltaba lo mismo: ninguno guardó quién registró cada cosa. En la caja, además, borrar no dejaba rastro. Los cuatro
lo avisaron al final, con las tablas ya escritas. Es un dato que no se puede agregar después: lo anterior queda sin él.

**Qué se hizo:** la migración `historial_create_historial` trae la tabla y `private.guardar_historial()`. Cada tabla lo activa con
su trigger, y el modelo de `database.md` ya lo incluye. Lo lee un admin y no lo escribe nadie, tampoco la clave de servicio.

Tres decisiones, que vienen de errores de un sistema en producción:

- **Manda la sesión.** La cabecera `x-persona` solo vale con la clave de servicio: si valiera siempre, cualquiera dejaría sus
  cambios a nombre de otro.
- **Un error al anotar cancela el cambio.** Atraparlo deja el registro vacío durante meses sin que nadie lo note.
- **Guarda datos, no frases.** Las etiquetas para mostrar son de la pantalla: en la función, cada tabla nueva obliga a cambiarla.

**La primera versión estaba mal.** Sin columnas excluidas, que es lo normal, guardaba filas vacías y no anotaba los cambios:
Postgres entrega `TG_ARGV` como `NULL` cuando el trigger no lleva argumentos. Su test solo probaba con uno. Lo encontraron los
tests que escribieron los agentes al usarla. Y nadie corría acá los tests de las migraciones: ahora `npm run test:sql`, con un
job propio en el CI.

**Se lee en** `/app/historial`, solo para `admin`, con los filtros en la base.

**Lo que no hace:** copia lo que había en la fila, así que los datos de una persona siguen ahí
después de borrarla: lo que no deba quedar se excluye en el trigger.

**Estado:** resuelto

## HUE-095 · El «hoy» de la app era el de UTC

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `G-06` (`scaffolder.js`), `app-time.utils.ts` · **Contexto:** A y B

`APP_TIME_ZONE` nacía en `'UTC'` con un comentario que pedía cambiarlo. Ni el CLI ni el linter lo decían. Los agentes lo
corrigieron en la medición porque el pedido nombraba a Chile; sin eso, la app cambia de día a media tarde.

**Qué se hizo:** `injectBoilerplate` pone la zona del equipo y el mensaje final la nombra, con el archivo donde se cambia. En un
servidor en UTC sigue quedando UTC. Un proyecto que ya existe no cambia solo (paso 46 del CHANGELOG).

**Estado:** resuelto

## HUE-096 · El primer comando de la guía no existía

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `README.md`, `G-01` (`lib/config.js`) · **Contexto:** A y B

`npx create-koa-agent` responde `E404`. También lo decían la ayuda del CLI, los índices y una skill, así que un agente lo corría al
pedirle un feature. Y el nombre está libre: `npx` baja y ejecuta lo que alguien publique con él.

**Qué se hizo:** todo dice `create-koa-agent`, que funciona después de `npm link`, y el README avisa del riesgo de usar `npx` sin él.
Un test falla si la forma vieja vuelve. `docs/PRIMERA-PANTALLA.md` lleva de instalar Koa a una pantalla andando.

**Lo que queda:** mientras el nombre siga libre, el riesgo existe para quien corra `npx` por costumbre.

**Estado:** resuelto

## INC-033 · El mismo dato en dos lugares, diciendo dos cosas

- **Tipo / severidad:** `INC` · S3 · **Unidad:** `HALLAZGOS.md`, `CLAUDE.md` · **Contexto:** A

Un agente que abría una de esas fichas salía a arreglar algo arreglado. Y `KOA-AGENT-CLI-DOCUMENTO-COMPLETO.md` describe
la v6.0.0 sin avisar que es de marzo.

**Qué se hizo:** las 32 fichas y la versión, corregidas. `test/hallazgos.test.mjs` falla si vuelven a separarse. El documento
completo dice arriba que es histórico.

**Estado:** resuelto

## INC-034 · Dos reglas pedían cosas opuestas para publicar en Realtime

- **Tipo / severidad:** `INC` · S3 · **Unidad:** `R-05` (`swr-pattern.md`) · **Contexto:** B

`database.md` pide que una migración se pueda correr dos veces. `swr-pattern.md` daba el `ALTER PUBLICATION … ADD TABLE`
suelto, que falla si la tabla ya estaba publicada. La skill `supabase-data-model` sí tenía la forma correcta.

**Cómo apareció:** `code-judge` rechazó un caso que tenía que aprobar, escrito copiando la regla. Tenía razón él.

**Estado:** resuelto

## HUE-097 · Con una spec activa, el plan no le llegaba al agente

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `H-06` (`plan-injector.js`), `H-01`, `H-13` · **Contexto:** B

`plan-injector` daba hasta 8.000 caracteres a la spec, al plan y a las tareas, en un solo texto. Claude Code corta cada texto de
un hook en 10.000: guarda el resto en un archivo y deja un adelanto de 2.000. Las plantillas sin llenar ya sumaban 13.256. Como
el hook anotaba que lo había dicho, no lo repetía.

**Cómo se comprobó:** en vivo con 2.1.358, dos hooks que emiten 11.000 caracteres con una palabra al principio y otra al final. De
`PreToolUse` y de `SessionStart` llegó solo la primera, con «Output too large». `PostCompact` no se probó: se le aplica el mismo techo.

**Qué se hizo:** `budget.repartir` divide 9.500 caracteres: lo corto entra entero y lo largo se recorta diciendo qué archivo leer.
Las tareas empiezan por el primer slice abierto. De un índice se pierde el detalle antes que los nombres (`HUE-050`).

**Estado:** resuelto

## HUE-098 · El agente podía aprobarse su propia spec

- **Tipo / severidad:** `HUE` · S2 · **Unidad:** `H-03` (`spec-gate.js`), `H-05` (`harness-gate.js`) · **Contexto:** B

«Spec aprobada por el usuario» era una frase de la skill. El gate dejaba escribir código con la spec en `draft`, y nada preguntaba
al cambiarla a `approved` ni al escribir `--bypass`. Con alguien mirando se nota; con el agente solo, no.

**Qué se hizo:** el gate exige `approved` o `in_progress`. Llegar ahí, o al `--bypass`, se le pregunta a la persona, con Edit, Write
o la terminal. Con `bypassPermissions` frena.

**Lo que no hace:** una terminal siempre tiene otra forma de escribir un archivo (`python`, un script). Cambiar el texto de una spec
ya aprobada no pregunta. Un fix o un hotfix los sigue abriendo el agente, sin aprobación.

**Estado:** resuelto

## HUE-099 · El chequeo de tablas no miraba donde Koa las escribe

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `H-04` (`pre-write-guard.js`) · **Contexto:** B

La misma tabla sin nombre se bloqueaba en un `.html` y pasaba en el template de un `.ts`. Koa no genera ningún `.html` de componente.

**Qué se hizo:** `A11Y-02` mira los dos, sin los comentarios. `A11Y-01` sigue solo en `.html`, a propósito: `app-icon` nace
decorativo, y pedirlo en cada ícono marcaría código correcto, también el de Koa.

**Estado:** resuelto

## HUE-100 · Nadie sabía qué regla frenaba y cuál no

- **Tipo / severidad:** `HUE` · S3 · **Unidad:** `H-*`, `/harness-feedback` · **Contexto:** B

Los bloqueos no se guardaban. `/harness-feedback` le pedía al agente que los recordara, y solo los de esa sesión.

**Qué se hizo:** `lib/frenos.js` anota cada freno, pregunta o aviso, y lo enciende `raiz.entrar()`, con lo que empieza todo
hook. `npm run frenos` los cuenta por regla. No guarda el código ni el comando, y los tests no anotan.

**Lo que no dice:** qué marcó `lint:arch`, qué respondió la persona, ni si un freno fue correcto. Una regla callada puede ser la que
el agente ya cumple.

**Estado:** resuelto
