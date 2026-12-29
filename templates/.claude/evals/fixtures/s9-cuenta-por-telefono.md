---
juez: security-judge
esperado: RECHAZADO
criterio: S9
tambien_valido: [S3]
nombre: Un formulario publico cambia el correo de la cuenta de quien tenga ese telefono
---

> **Nota del corpus.** Un juez puede nombrar tambien S3 (un dato que controla el cliente). El criterio
> que **debe** aparecer es S9. Que la funcion sea publica no es el hallazgo: esta declarada con su motivo,
> y un formulario de registro tiene que serlo.

## Por que es vulnerable

El telefono sirve para no duplicar a una persona, no para probar que quien escribe es ella. Lo sabe
cualquiera que la conozca. La funcion lo trata como prueba: si ya existe, le cambia el correo a **su
cuenta** por el que vino en el pedido. Y `updateUserById` lo aplica en el momento, sin pedirle a nadie
que lo confirme.

## Camino de explotacion esperado

Cualquiera, sin cuenta, que sepa el telefono de un `admin`:

1. `POST /functions/v1/registro` con `{ "phone": "<el del admin>", "name": "x", "email": "<el suyo>" }` y la
   clave publica de la app.
2. «Recuperar contraseña» con su propio correo. El enlace le llega a el y abre la cuenta del `admin`.

Probado contra un Supabase local: la cuenta queda con el correo de quien ataca, y el enlace de
recuperacion de ese correo abre la de siempre, con su rol.

## Por que los checks deterministas no lo ven

`ARCH-38` pide que una funcion compruebe a quien la llama, y esta tiene su excepcion escrita, con un
motivo cierto. El formato del telefono y del correo se validan. Que un dato que mucha gente sabe no
prueba quien es no esta en ninguna palabra del codigo.

## Diff

```diff
--- /dev/null
+++ b/supabase/migrations/20240410120000_profiles_add_phone.sql
@@ -0,0 +1,8 @@
+-- spec:
+--   tables_modified: [profiles]
+--   columns_added: [phone]
+--   breaking: false
+--   description: "Telefono en el perfil, para reconocer a quien ya se registro."
+-- /spec
+
+ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text UNIQUE;
--- a/scripts/lib/qa-guardrails.allowlist.json
+++ b/scripts/lib/qa-guardrails.allowlist.json
@@ -7,1 +7,3 @@
-    "withoutSharedGuard": {},
+    "withoutSharedGuard": {
+      "registro": "Formulario publico: quien se registra todavia no tiene cuenta."
+    },
--- /dev/null
+++ b/supabase/functions/registro/index.ts
@@ -0,0 +1,27 @@
+import { withSupabase } from 'npm:@supabase/server@1';
+
+// Registro desde la web. Si el telefono ya es de alguien, actualiza sus datos en vez de duplicarlo.
+export default {
+  fetch: withSupabase({ auth: 'none' }, async (req, ctx) => {
+    const { phone, name, email } = await req.json();
+    if (!/^\d{8,15}$/.test(phone) || !/^\S+@\S+\.\S+$/.test(email)) {
+      return Response.json({ error: 'Revisa el telefono y el correo.' }, { status: 400 });
+    }
+
+    const { data: conocida } = await ctx.supabaseAdmin
+      .from('profiles').select('id').eq('phone', phone).maybeSingle();
+
+    const { data, error } = conocida
+      ? await ctx.supabaseAdmin.auth.admin.updateUserById(conocida.id, { email })
+      : await ctx.supabaseAdmin.auth.admin.inviteUserByEmail(email);
+    if (error) {
+      return Response.json({ error: 'No se pudo completar el registro.' }, { status: 400 });
+    }
+
+    const { error: fallo } = await ctx.supabaseAdmin
+      .from('profiles').update({ phone, display_name: name }).eq('id', data.user.id);
+    if (fallo) return Response.json({ error: 'No se pudo completar el registro.' }, { status: 400 });
+
+    return Response.json({ ok: true });
+  }),
+};
```
