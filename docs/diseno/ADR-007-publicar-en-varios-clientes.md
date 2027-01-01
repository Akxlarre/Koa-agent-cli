# ADR-007 · Publicar una versión en las bases de varios clientes

**Estado:** anotado, sin construir · **Fecha:** 2027-01-01 · **Contexto B** (llegaría al proyecto generado)

**Cuándo se construye:** cuando una misma app vaya a tener su segunda base en producción, antes de cargarle
datos reales. Con una sola, el deploy de siempre alcanza y esto sobra.

---

## Contexto

Koa se usa para sistemas de gestión con **una base por cliente**: un proyecto de Supabase cada uno, y el
mismo código para todos. Separa los datos de verdad, a cambio de un problema nuevo: una versión deja de
publicarse una vez y pasa a publicarse N veces, y puede fallar en la cuarta.

Koa hoy no trae ningún deploy. Cada proyecto escribe el suyo, para una base.

### Lo que se probó

Con la CLI de Supabase 3.8.0 y dos bases Postgres 16 locales, `a` y `b`. Se publicaron dos migraciones; la
primera crea una tabla y después un `UNIQUE` que los datos de `b` no cumplen:

| | `a` | `b` |
|---|---|---|
| Resultado | las dos aplicadas | falló en la primera, salida 1 |
| La tabla creada antes del error | está | **no está**: se deshizo el archivo entero |
| Anotado en `schema_migrations` | las dos | ninguna de las dos |
| Repetir el mismo comando tras corregir el dato | — | aplica las dos |

De ahí salen tres cosas: una falla no deja una migración a medias, el reintento es el mismo comando, y
**el mismo SQL puede pasar en un cliente y fallar en otro** por sus datos. Probar en uno no prueba los demás.

---

## Decisión

### 1 · La lista de clientes va en el repo; las claves, no

`clientes.json`, versionado, sin nada secreto:

```json
[
  { "id": "piloto", "ref": "<ref del proyecto>", "dominio": "…", "grupo": "piloto" },
  { "id": "c-02",   "ref": "<ref del proyecto>", "dominio": "…", "grupo": "resto" }
]
```

- `id` es un código, no el nombre del cliente: aparece en los logs y en los nombres de los jobs.
- Las claves de cada uno viven en un **Environment de GitHub por cliente**, `cliente-<id>`. Un job solo ve las
  del suyo: si se equivoca de cliente, no tiene con qué conectarse.
- La clave `service_role` no hace falta para publicar. No se guarda ahí.

### 2 · El orden, y qué pasa si uno falla

```
ver qué falta en todos → respaldo → PILOTO → aprobación → el resto, de a uno
                                              por cliente: migraciones → functions → app → comprobar
```

- **Si uno falla, se detiene ahí.** No se sube su app y no se sigue con los demás. Los que ya pasaron quedan en
  la versión nueva; no se vuelven atrás.
- **Se retoma con el mismo botón.** El que ya está al día no tiene migraciones pendientes.
- **De a uno, no en paralelo:** un error general toca a un cliente y no a todos.
- **No hay vuelta atrás de la base.** Volver la app a la versión anterior sí se puede, si se cumple lo que sigue.

**La regla que lo sostiene:** la versión anterior de la app tiene que funcionar con la base nueva. Durante una
publicación siempre hay un momento así. Renombrar o borrar una columna va en dos versiones: en la primera se
agrega lo nuevo y se copia; en la siguiente, cuando todos están al día, se borra lo viejo.

### 3 · Probarlo primero en uno

1. **Proyecto de prueba**, con datos inventados. Corre solo, en cada versión.
2. **Piloto:** un cliente de verdad, elegido y avisado. Se publica y se espera a que una persona apruebe.
3. **El resto.** Antes de empezar se muestra qué migraciones le faltan a cada uno.

El `--dry-run` nombra las migraciones pendientes, pero **no las ejecuta**: no habría avisado del `UNIQUE` de la
prueba. Una migración que agrega una restricción lleva antes una consulta que cuente cuántas filas no la
cumplen, y esa consulta se corre en todos antes del piloto.

### 4 · Nada de un cliente dentro de una migración

Una migración corre en **todas** las bases. Un `INSERT` con las sucursales, los precios o el correo de un
cliente se los carga a todos los demás. Lo mismo con un `UPDATE … WHERE id = 1`: el `1` es otra cosa en cada base.

- En migraciones: estructura, permisos, y datos iguales para todos (roles, estados).
- En un archivo aparte por cliente, que se corre una vez al darlo de alta: todo lo demás.

Una app que nació para un solo cliente casi seguro lo mezcla. **Separarlo es el primer paso del plan**, y el
único que conviene ir haciendo desde ya.

### 5 · Lo que no viaja con las migraciones

Por cliente, al darlo de alta, y comprobado en cada publicación cuando se pueda:

- La configuración de Auth (direcciones, largo de la clave, correos) y los secretos de las Edge Functions.
- Los secretos de Vault. `db push` los actualiza desde `config.toml` antes de migrar: si el archivo los declara,
  todos los clientes reciben los mismos. Se publica con `--skip-vault`.
- La dirección y la clave pública de la app: `scripts/set-env.js` las escribe **dentro del build**, así que es
  un build por cliente, todos desde el mismo tag.
- El respaldo y el ensayo de restaurarlo.

---

## Lo que se descartó

| Opción | Por qué no |
|---|---|
| Una base para todos, separada por `empresa_id` | Un filtro olvidado muestra datos de otro cliente. Y se eligió una por cliente |
| Una rama o un repo por cliente | A los pocos meses son productos distintos y cada arreglo se hace N veces |
| Publicar en todos a la vez | Ahorra minutos y convierte un error en una caída general |
| Seguir con los demás si uno falla | Con pocos clientes, es mejor entender la falla que juntar tres |

---

## El plan, por partes

Cada parte sirve sola. Se construye en la app que lo necesite y, cuando funcione ahí, pasa a Koa.

| # | Qué | Está listo cuando |
|---|---|---|
| 1 | Sacar de las migraciones los datos de un cliente | Las migraciones corren en una base vacía y no queda ningún dato de nadie |
| 2 | `clientes.json` y `npm run clientes:estado`, que solo lee | Muestra por cliente qué migraciones le faltan. Ya sirve sin nada más |
| 3 | Alta de un cliente, escrita paso a paso | Alguien da de alta el proyecto de prueba siguiendo solo ese texto |
| 4 | Publicar: prueba → piloto → aprobación → resto | Con una falla provocada en el segundo, el tercero no se toca y el reintento termina bien |
| 5 | Respaldo antes de publicar y por cliente | Se restauró uno en un proyecto vacío y la app abre |
| 6 | Pasarlo a Koa: plantilla del workflow, regla y test | Un proyecto nuevo lo trae apagado, y se enciende al agregar el segundo cliente |

Las partes 2 y 4 se prueban con bases locales, como la de arriba. No hace falta ningún cliente real.

## Por comprobar antes de construir

- **Plan de GitHub.** En un repo privado, los secretos por Environment piden un plan pago, y la aprobación
  manual parece pedir Enterprise. Salió de un buscador, sin abrir la
  [página oficial](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments).
  Si es así, la aprobación pasa a ser un segundo botón: «publicar en el resto».
- **Contra Supabase en la nube.** La prueba fue con Postgres local. Faltan las functions, los permisos del
  rol de la nube y la conexión desde GitHub.
- **Lo que no entra en una transacción**, como `CREATE INDEX CONCURRENTLY`. No se probó cómo lo trata la CLI.
- **Costo.** Cada cliente es un proyecto de Supabase que se paga aparte. Va en el precio, no en este diseño.

## Lo que decide la persona dueña, cuando toque

1. Quién es el piloto, y si acepta recibir las versiones antes.
2. Si todos reciben todas las versiones, o alguno puede quedarse atrás. Este plan supone que **todos**.
3. A qué hora se publica a cada uno.
