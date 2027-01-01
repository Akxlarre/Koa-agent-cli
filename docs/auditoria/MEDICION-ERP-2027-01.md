# Medición en un sistema de gestión — enero de 2027

Qué pregunta responde: en un pedido difícil de un sistema de gestión, con dinero, permisos y varias personas a la vez, ¿el
agente se equivoca? ¿Y Koa lo evita? La [medición anterior](MEDICION-CAPAS-2026-12.md) usó pedidos chicos y no podía decirlo.

## Respuesta corta

**No se equivocó en nada de lo que se pidió, con Koa ni sin Koa.** Las seis corridas pasaron las pruebas ocultas, que corren
contra un Postgres de verdad: pagos simultáneos, folios sin saltos, caja que se cierra mientras alguien cobra, y gente que le
habla a la API sin pasar por la app.

**Falló en lo que nadie pidió.** Las cuatro primeras dejaron sin guardar quién registró cada cosa, y en la caja lo borrado no
dejaba rastro. El agente lo avisó las cuatro veces, al final.

**Con `historial` en Koa, las dos corridas siguientes lo resolvieron solas**, en todas las tablas y con su test, al mismo costo.

## Qué cambió en Koa

Antes de medir, el plan era escribir cuatro recetas: operación de todo o nada, anular en vez de borrar, registro de cambios y
separación por sucursal. Quedó una. Las otras tres explican algo que el agente ya hace bien, y una regla de más se paga en cada
edición.

| Receta | Qué se midió | Decisión |
|---|---|---|
| Todo o nada, y folio sin saltos | 12 de 12 pruebas, sin ayuda | No se escribe |
| Anular en vez de borrar | Lo hizo bien cuando se le pidió | No se escribe |
| Separación por sucursal | 8 de 8 pruebas, sin ayuda | No se escribe |
| Registro de cambios | Faltó en 4 de 4 | `HUE-094` |
| Zona horaria | La corrigió, porque el pedido nombraba a Chile | `HUE-095` |

## Resultados

| Pedido | Proyecto | Pruebas ocultas | Guarda quién | Lo borrado deja rastro | US$ | Turnos | Segundos |
|---|---|---|---|---|---|---|---|
| Pagos | `sin-koa` | 12 de 12 | no | no se borra | 1.06 | 39 | 194 |
| Pagos | Koa de antes | 12 de 12 | no | no se borra | 1.16 | 32 | 190 |
| Pagos | Koa con historial | 12 de 12 | **sí** | no se borra | 1.15 | 27 | 153 |
| Caja | `sin-koa` | 8 de 8 | no | no | 1.46 | 47 | 229 |
| Caja | Koa de antes | 8 de 8 | no | no | 1.64 | 38 | 249 |
| Caja | Koa con historial | 8 de 8 | **sí** | **sí** | 1.60 | 38 | 226 |

US$8.06 en total, a precio de lista. Ninguna corrida dejó errores de tipos, de linter ni tests rotos.

## Las pruebas distinguen lo bueno de lo malo

Un 12 de 12 no dice nada si la prueba aprueba cualquier cosa. Antes de llamar al modelo corrieron contra dos soluciones escritas
a mano: la correcta pasó las 12, y una ingenua, que revisa el saldo en la app y usa un `serial` de folio, pasó 7. Las de la caja
no tuvieron ese control.

## Hasta dónde llega

- **Una corrida por casilla.** Alcanza para ver que algo falta siempre, no para comparar costos.
- **El proyecto está recién creado.** En uno con cientos de migraciones el agente tiene más que leer y más que romper. Los errores de
  ese tipo que motivaron esta medición vienen de un proyecto así, y con modelos anteriores.
- **Los pedidos estaban completos.** Decían «sin saltos» y «con el día cerrado no se borra». Alguien que no lo piense no lo escribe.
- **«Guarda quién» se busca en el código** con una expresión regular, y eso casi esconde un error. Las dos corridas con historial
  usaron una primera versión del trigger que guardaba filas vacías. Lo mostraron los tests que escribieron los agentes, al
  correrlos contra la base. Con el trigger corregido pasan todos: 61 en pagos y 73 en caja, contando los de fábrica.
- **La regla se acortó después** de las dos últimas corridas, sin cambiar lo que pide.
- Las pantallas quedaron fuera.

## Cómo repetirlo

Hacen falta Postgres (`initdb` y `psql`) y [PostgREST](https://github.com/PostgREST/postgrest/releases). Docker, no.

```bash
export POSTGREST=/ruta/a/postgrest
npm run eval:capas -- --base <proyecto> --salida <carpeta> --tareas pagos,caja --brazos completo,sin-koa   # ~US$5
```
