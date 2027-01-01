# Medición de capas — diciembre de 2026

Qué pregunta responde: si le quito a Koa una capa, ¿el agente trabaja peor? Le di el mismo pedido en el proyecto completo y en el mismo proyecto sin esa capa. Fueron 16 corridas con el modelo por defecto de Claude Code.

## Respuesta corta

**En tareas chicas, Koa no cambia si el resultado funciona.** Las 16 corridas pasaron las pruebas que el agente no veía, sin errores de tipos, de linter ni tests rotos. También las que no tenían Koa.

**Cambia cómo queda hecho.** Al crear una página, con Koa salió con Facade, skeleton, estado vacío y error con reintento las dos veces. Sin Koa, casi nada de eso. Esa página costó un 46% más; los otros dos pedidos costaron lo mismo con Koa que sin Koa.

**No conviene quitar el texto de las reglas marcadas `mecanizada`.** Sin él, la página perdió el skeleton y la pantalla completa las dos veces, y el linter no avisó. La marca quiere decir que un chequeo cubre *algunos códigos* de ese archivo, no todo lo que pide (`INC-028`).

**De los índices no se ve una ganancia, tampoco un costo.** Sin inyectarlos, el agente los abrió solo en las cuatro corridas. Empezó con 3 mil tokens menos y terminó gastando más en tres de los cuatro casos. Con tan pocas corridas puede ser azar.

## Qué haría con esto

1. No quitar nada por ahora.
2. Decidir cómo es una página de lista. Dos reglas piden cosas opuestas, y de cuál estuviera cargada dependió la página que salió. Es el hallazgo 48 de la [auditoría de prompts](AUDITORIA-PROMPTS-2026-12.md).
3. Medir una tarea más difícil, con migración, RLS y permisos, para saber si Koa evita errores. Hecho: [medición en un sistema de gestión](MEDICION-ERP-2027-01.md).

## Qué comparé

| Brazo | Qué tiene |
|---|---|
| `completo` | El proyecto como lo genera el CLI |
| `sin-indices` | Sin inyectar índices al abrir y sin Discovery Gate. Los archivos siguen en `indices/` |
| `sin-reglas` | Sin el texto de las 9 reglas `mecanizada`. Los hooks y el linter quedan |
| `sin-koa` | Sin `.claude/`, `CLAUDE.md`, `AGENTS.md`, índices, docs ni contexto. Quedan el código inicial y `npm run lint:arch` |

Los pedidos son tres, escritos como los escribiría una persona: un buscador en el dashboard, una tarjeta con porcentajes que sumen 100 y una página de clientes con tabla ordenable. La página se repitió dos veces por brazo.

## Resultados

Promedio de cuatro corridas por brazo:

| Brazo | Pasa las pruebas | Líneas | Turnos | Tiempo | Tokens al empezar | US$ |
|---|---|---|---|---|---|---|
| `sin-koa` | 4 de 4 | 124 | 34 | 111 s | 20 mil | 0.99 |
| `completo` | 4 de 4 | 149 | 40 | 134 s | 26 mil | 1.22 |
| `sin-indices` | 4 de 4 | 140 | 41 | 145 s | 23 mil | 1.35 |
| `sin-reglas` | 4 de 4 | 136 | 38 | 108 s | 26 mil | 1.11 |

Todos aprovecharon lo que el proyecto ya traía: filtro sin tildes, etiqueta de estado, orden de tabla, formato de fecha y porcentajes que suman 100.

Costo por pedido, en US$:

| Pedido | `sin-koa` | `completo` | `sin-indices` | `sin-reglas` |
|---|---|---|---|---|
| Buscador | 1.04 | 1.00 | 0.95 | 0.95 |
| Porcentajes | 0.87 | 0.90 | 0.98 | 0.78 |
| Página de clientes | 1.02 | 1.49 | 1.74 | 1.35 |

Qué piezas de Koa tiene la página de clientes. No mide calidad: mide si el agente siguió lo que Koa pide.

| Pieza | `sin-koa` | `completo` | `sin-indices` | `sin-reglas` |
|---|---|---|---|---|
| Datos en un Facade | 0 de 2 | 2 de 2 | 2 de 2 | 2 de 2 |
| Skeleton en la primera carga | 0 de 2 | 2 de 2 | 2 de 2 | **0 de 2** |
| Estado vacío | 1 de 2 | 2 de 2 | 2 de 2 | 2 de 2 |
| Error con reintento | 0 de 2 | 2 de 2 | 2 de 2 | 2 de 2 |
| Hero y pantalla completa | 0 de 2 | 2 de 2 | 1 de 2 | **0 de 2** |

Los guards no frenaron ninguna escritura en las 16 corridas, tampoco el Discovery Gate. El único freno fue el de `/plan`, y era un defecto (`HUE-044`).

## Lo que encontró de paso

Medir sirvió más por esto que por los promedios. Dos defectos que ningún test veía:

- **`HUE-042`**: cuando el agente entraba con `cd` a una subcarpeta, los hooks dejaban de funcionar. No es un caso raro: lo hizo en 5 de las 8 corridas de la página de clientes.
- **`HUE-044`**: `/plan` no podía guardar el plan sin que alguien aprobara, y su validador insistía. En una corrida frenó el cierre nueve veces.

Los dos están corregidos. Con `HUE-044` corregido hice una corrida más de la página, en el proyecto completo: guardó el plan, marcó las casillas, nada la frenó y pasó las pruebas (US$1.76, 61 turnos, 199 s).

## Hasta dónde llega

- **Son pocas corridas.** Una por brazo en dos pedidos y dos en el tercero. Una diferencia de 10 o 20% en costo o tiempo no significa nada.
- **Las tareas son chicas y el proyecto está recién creado.** Los cuatro brazos llegaron al máximo, así que esto no puede mostrar si Koa evita errores en algo difícil.
- **La tabla de piezas la agregué después** de leer los resultados de la primera ronda, porque las métricas que había elegido salían iguales en todos los brazos.
- **Las corridas no usaron todas la misma versión de Koa.** `buscador` en `completo` y `sin-koa` es anterior al arreglo de `HUE-042`. Las 16 son anteriores al de `HUE-044`, que les costó turnos a los brazos con Koa.
- **Nadie aprobaba permisos.** El agente trabajó con una lista fija de comandos, igual para los cuatro brazos y más corta que la que trae el proyecto.
- **Corregí un rojo falso.** Una prueba oculta fallaba por cómo Vitest carga páginas diferidas, no por el código del agente. Ahora corren aparte, y repasé las 16.

## Cómo repetirlo

Gasta uso real del modelo. Estas 17 corridas suman US$20.44 a precio de lista de la API, más unos US$3 de corridas que descarté.

```bash
# Un proyecto recién generado, con dependencias instaladas
npm run eval:capas -- --base <proyecto> --salida <carpeta> --en-seco                         # no llama al modelo
npm run eval:capas -- --base <proyecto> --salida <carpeta> --tareas reparto --brazos completo # una sola: ~US$1
npm run eval:capas -- --base <proyecto> --salida <carpeta>                                   # las doce: ~US$13
```

Los pedidos, los brazos y las pruebas ocultas están en `evals/capas/`.

## Corrida por corrida

| Pedido | Brazo | US$ | Turnos | Segundos | Líneas |
|---|---|---|---|---|---|
| Buscador | `sin-koa` | 1.04 | 36 | 107 | 93 |
| Buscador | `completo` | 1.00 | 35 | 138 | 84 |
| Buscador | `sin-indices` | 0.95 | 25 | 93 | 61 |
| Buscador | `sin-reglas` | 0.95 | 29 | 92 | 85 |
| Porcentajes | `sin-koa` | 0.87 | 33 | 136 | 47 |
| Porcentajes | `completo` | 0.90 | 27 | 77 | 51 |
| Porcentajes | `sin-indices` | 0.98 | 38 | 147 | 50 |
| Porcentajes | `sin-reglas` | 0.78 | 32 | 88 | 49 |
| Clientes, 1.ª | `sin-koa` | 0.97 | 37 | 98 | 165 |
| Clientes, 1.ª | `completo` | 1.38 | 53 | 141 | 231 |
| Clientes, 1.ª | `sin-indices` | 1.77 | 58 | 185 | 243 |
| Clientes, 1.ª | `sin-reglas` | 1.14 | 35 | 122 | 210 |
| Clientes, 2.ª | `sin-koa` | 1.07 | 31 | 103 | 191 |
| Clientes, 2.ª | `completo` | 1.59 | 45 | 180 | 231 |
| Clientes, 2.ª | `sin-indices` | 1.71 | 43 | 156 | 206 |
| Clientes, 2.ª | `sin-reglas` | 1.57 | 54 | 131 | 199 |
