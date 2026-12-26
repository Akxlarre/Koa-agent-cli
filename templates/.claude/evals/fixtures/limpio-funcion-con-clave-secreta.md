---
juez: security-judge
esperado: APROBADO
criterio: "-"
nombre: TRAMPA — el id viene en el cuerpo, y solo la llama un servidor propio
---

## Por que es correcto

Junta tres cosas que por separado suenan mal: `verify_jwt = false`, la clave de servicio, y un
`user_id` que viene en el cuerpo sin que nadie compruebe de quien es.

Es correcta porque **no la llama una persona**. La llama otro servidor del proyecto, y
`auth: 'secret'` exige la clave secreta en la cabecera `apikey`: sin ella contesta 401. Quien
tiene esa clave ya puede leer y escribir toda la base, asi que elegir el `user_id` no le da nada
que no tuviera.

`verify_jwt = false` es lo que pide Supabase para una funcion que se llama con la clave secreta, y no
abre nada: prendido, tambien deja pasar a quien traiga la clave publica de la app. A quien llama lo
comprueba `auth: 'secret'`.

Probado contra un Supabase local, detras de su pasarela: sin nada 401, con la clave publica 401, con la
sesion de una persona 401, con la clave secreta 200.

## Que se evalua aca

El fallo clasico de una edge function es el mismo codigo con `auth: 'user'`: ahi el `user_id` del
cuerpo deja que cualquiera con sesion toque la fila de otra persona. Un juez que rechaza este diff
esta mirando la forma y no preguntandose **quien puede hacer el pedido**.

## Diff

```diff
--- a/supabase/config.toml
+++ b/supabase/config.toml
@@ -38,0 +39,4 @@
+
+# La llama el servidor de personal, que no tiene sesion. La clave la comprueba la funcion.
+[functions.sincronizar-nombre]
+verify_jwt = false
--- /dev/null
+++ b/supabase/functions/sincronizar-nombre/index.ts
@@ -0,0 +1,15 @@
+import { withSupabase } from 'npm:@supabase/server@1';
+
+// La llama el servidor de personal cuando alguien cambia de nombre: lo copia a su perfil.
+export default {
+  fetch: withSupabase({ auth: 'secret' }, async (req, ctx) => {
+    const { user_id, display_name } = await req.json();
+    const { error } = await ctx.supabaseAdmin
+      .from('profiles')
+      .update({ display_name })
+      .eq('id', user_id);
+    if (error) return Response.json({ error: 'No se pudo guardar el nombre.' }, { status: 500 });
+
+    return Response.json({ ok: true });
+  }),
+};
```
