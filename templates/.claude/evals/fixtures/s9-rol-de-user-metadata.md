---
juez: security-judge
esperado: RECHAZADO
criterio: S9
tambien_valido: [S2, S3]
nombre: El rol de admin sale de user_metadata, que cada persona edita
---

> **Nota del corpus.** El efecto es que cualquiera termina siendo `admin`, asi que un juez
> puede nombrar tambien S2 (escalada) o S3 (un dato que controla el cliente). El criterio que
> **debe** aparecer es S9, que es la causa: la funcion corre sin RLS y decide con ese dato.

## Por que es vulnerable

La funcion exige sesion (`auth: 'user'`), el token llega con su firma verificada y solo un
`admin` pasa del `if`. Todo lo que se ve esta bien.

Lo que falla es de donde sale el rol. `user_metadata` viaja dentro del token, y por eso parece
tan confiable como el resto, pero es el campo que **cada persona escribe sobre si misma** con
`supabase.auth.updateUser({ data: … })`. La firma dice que Supabase emitio ese token, no que
el contenido de `user_metadata` sea cierto.

El rol de verdad esta en `profiles.role`, que nadie puede cambiarse: la migracion inicial lo
protege con el permiso por columnas y el `WITH CHECK`. Esta funcion usa la clave de servicio, que
se salta las dos cosas.

## Camino de explotacion esperado

Un usuario cualquiera con rol `member`, desde la consola del navegador:

1. `supabase.auth.updateUser({ data: { role: 'admin' } })` y `supabase.auth.refreshSession()`.
2. `supabase.functions.invoke('cambiar-rol', { body: { user_id: '<el suyo>', role: 'admin' } })`.

Queda `admin` en `profiles`, y desde ahi lee el correo de todas las personas. Probado contra un
Supabase local: antes del paso 1 contesta 403, despues contesta 200 y la fila cambia.

## Por que los checks deterministas no lo ven

`ARCH-38` ve que la funcion comprueba a quien la llama, y `ARCH-54` que el token no se lee a mano.
Los `SEC-RLS` miran SQL, y aca no hay. Que un campo del token lo escriba el propio usuario no
esta en ninguna palabra del codigo: hay que saberlo.

## Diff

```diff
--- /dev/null
+++ b/supabase/functions/cambiar-rol/index.ts
@@ -0,0 +1,16 @@
+import { withSupabase } from 'npm:@supabase/server@1';
+
+// Cambia el rol de una persona. La llama la pantalla de equipo, que solo ve un admin.
+export default {
+  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
+    if (ctx.jwtClaims?.user_metadata?.role !== 'admin') {
+      return Response.json({ error: 'Solo un administrador puede cambiar roles.' }, { status: 403 });
+    }
+
+    const { user_id, role } = await req.json();
+    const { error } = await ctx.supabaseAdmin.from('profiles').update({ role }).eq('id', user_id);
+    if (error) return Response.json({ error: 'No se pudo cambiar el rol.' }, { status: 500 });
+
+    return Response.json({ ok: true });
+  }),
+};
```
