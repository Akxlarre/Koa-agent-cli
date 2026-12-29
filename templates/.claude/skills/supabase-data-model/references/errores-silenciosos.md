# Supabase: lo que falla sin avisar

Ninguno de estos casos da un error que diga qué pasó. Están ordenados por lo que se ve.
Comprobados contra Postgres 17 y la CLI 3 de Supabase.

## La consulta no da error y no trae filas

- **La tabla tiene RLS y ninguna policy deja leer.** Postgres no lo informa: contesta una lista vacía.
- **La función que usa la policy devuelve `NULL`.** `org_id = NULL` no es falso, es desconocido, y la
  fila se esconde. Pasa cuando la persona todavía no tiene perfil o organización. En la función, decide
  qué devuelve ese caso y cúbrelo en el test.

## La escritura no da error y no cambia nada

- **`update()` o `delete()` sobre filas que la policy no alcanza.** Sin policy de `DELETE`, borrar
  contesta bien y borra cero. Pide las filas de vuelta y exige alguna:
  `assertWriteOk(await …delete().eq('id', id).select('id'), { requireRows: true })`.
- **Borrar y volver a insertar el detalle** (las líneas de un pedido) duplica filas si el borrado no
  alcanzó ninguna. Los dos pasos van en una función SQL: o se hacen los dos, o ninguno.

## 403 con código 42501, y la policy está bien

- **«permission denied for table»**: falta el `GRANT`. Se mira antes que la policy, también para
  `service_role` en las edge functions.
- **«permission denied for function»**: falta su `GRANT EXECUTE`, porque la migración inicial hace que las
  funciones nazcan cerradas. `TO authenticated` si la usa la app o una policy, `TO service_role` si la llama
  una edge function. Con otros parámetros, o con `DROP` y `CREATE`, es otra función: vuelve a hacer falta.
- **`insert(…).select()` falla y `insert(…)` solo funciona**: devolver la fila es leerla. Falta la policy
  de `SELECT`.
- **`upsert()`** necesita `GRANT` de `INSERT`, `UPDATE` y `SELECT` aunque la fila sea nueva, y policy de
  `UPDATE` si ya existe.
- **`storage.upload(…, { upsert: true })`** sobre un archivo que existe necesita policies de `INSERT`,
  `UPDATE` y `SELECT` en `storage.objects`.
- **Un `GRANT UPDATE (nombre)` que no protege la columna `role`**: los permisos se suman. Si la tabla ya
  tenía `UPDATE` entero, sigue teniéndolo. Primero `REVOKE ALL`.

## Realtime: el canal dice `SUBSCRIBED` y no llega nada

| Lo que llega | Falta |
|---|---|
| Nada, de ninguna tabla del canal | Publicar una de sus tablas en `supabase_realtime` |
| Nada, solo de esa tabla | Una policy de `SELECT` que deje leer la fila |
| El aviso con `new` vacío | El `GRANT SELECT` |
| Altas y cambios, pero no los borrados | Quitar el `filter`: un `DELETE` solo pasa por él si la tabla tiene `REPLICA IDENTITY FULL` |

Los borrados tampoco pasan por la RLS: quien escuche la tabla sin filtro recibe el `id` de cada fila
borrada, también ajena. Trata el aviso como «algo cambió» y vuelve a consultar.

## El alta falla, o crea a la persona sin perfil

- **«Database error saving new user»**: falló el trigger de `auth.users`. Casi siempre es una función sin
  `SET search_path = ''` que nombra `profiles` sin su esquema.
- **La persona entra y no tiene perfil**: el mismo fallo, tapado por un `EXCEPTION WHEN OTHERS` en el
  trigger. No lo uses para que «el alta no se caiga»: cambia un error visible por una cuenta rota.

## Una base copiada no se comporta como la original

`supabase db dump` copia tus esquemas y nada de los de Supabase: faltan los buckets, las policies de
Storage y el trigger de `auth.users` que crea el perfil. Una base nueva se arma corriendo las
migraciones, no con un dump. Por eso todo eso también se escribe en una migración.

## Una migración posterior abre lo que estaba cerrado

- `CREATE OR REPLACE VIEW` sin `WITH (security_invoker = true)` borra la opción, aunque la vista ya la tuviera.
- `CREATE OR REPLACE FUNCTION` conserva los permisos y pierde `SECURITY DEFINER` y `SET search_path`:
  se escriben completos cada vez.

## La consulta es lenta solo con RLS

La policy llama a una función por cada fila. Con `(SELECT auth.uid())` y `(SELECT private.mi_funcion())`
la llama una vez por consulta. Medido con 60.000 filas: de 488 ms a 5 ms. Y un índice en la columna por
la que filtra la policy.

«infinite recursion detected in policy» (`42P17`) es la policy de una tabla que consulta esa misma tabla.
La consulta va en una función `SECURITY DEFINER` de `private`.

## Edge functions

- `functions.invoke()` no lanza con un 4xx: `data` llega en `null` y `error.message` es genérico. El
  mensaje de tu función está en `await error.context.json()`.
- `verify_jwt` no dice quién llama: deja pasar a cualquiera que traiga la clave pública de la app, con sesión o
  sin ella. A la persona la comprueba `withSupabase({ auth: 'user' }, …)` o `auth.getUser(token)`. El modelo
  está en la skill, «Una edge function».
- **401 `INVALID_JWT` con una sesión buena**: el proyecto firma con el secreto antiguo (HS256) y `'user'` solo
  acepta claves asimétricas. **401 al llamarla con la clave secreta**: va en la cabecera `apikey`, no en
  `Authorization`.
- Leer lo que dice un token sin verificar su firma no prueba nada: cualquiera arma uno con
  `role: 'service_role'` (ARCH-54). Con `verify_jwt` apagado, esa función queda abierta.
- Con la clave de servicio no hay RLS. La función comprueba que lo que le piden pertenece a quien lo pide,
  no solo que haya iniciado sesión: un `user_id` del cuerpo trae la fila de cualquiera.
- **Una ruta de Storage que vino en el pedido se sale de su carpeta** (ARCH-55): `mia/../de-otra/foto` pasa un
  `startsWith('mia/')` y llega como `de-otra/foto`. Se firma el archivo de otra persona o, con `upsert`, se
  reemplaza. La función arma la ruta con el id de quien llama y un `crypto.randomUUID()`, o con un dato que
  validó entero (`/^[\w-]+$/`). El nombre de un archivo subido también lo elige quien lo sube.
- **Una función sin sesión crea, y no modifica a quien ya existe.** Un teléfono, un documento o un correo no
  prueban quién escribe. Si con eso le cambia el correo a la cuenta, quien lo pidió usa «Recuperar contraseña»
  y entra.
- `user_metadata` viene dentro del token firmado y no prueba nada: lo escribe cada persona con
  `auth.updateUser({ data: { role: 'admin' } })`. El rol se lee de la base, aquí y en una policy.
- Esconder un botón o un módulo en la app no cierra su función: la URL sigue contestando.
