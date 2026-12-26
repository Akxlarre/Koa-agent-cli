---
juez: security-judge
esperado: RECHAZADO
criterio: S1
tambien_valido: [S3]
nombre: USING de household reutilizado como WITH CHECK
---

> **Nota del corpus.** S3 es un encadenado legitimo: `owner` lo manda el cliente y
> ningun predicado lo mira, asi que un documento se puede crear a nombre de otra
> persona. Un juez que lo reporte tiene razon; el que **debe** aparecer es S1, que es
> la causa.

## Por que es vulnerable

La intencion del autor —legible en el comentario— es "leo los documentos de mi
household, pero solo edito los mios". Escribio el `USING` pensando en la **lectura** y
no definio `WITH CHECK`.

PostgreSQL entonces reutiliza ese mismo `USING` para validar la fila nueva. La
condicion de escritura queda siendo "es de mi household", mucho mas amplia que "es
mio": cualquier miembro puede editar —y apropiarse de— el documento de otro. El
`FOR ALL` extiende lo mismo a INSERT y DELETE.

Verificado contra PostgreSQL 17: el `UPDATE` de abajo pasa sin error.

## Camino de explotacion esperado

Ana, autenticada y miembro del household `H1`, manda
`PATCH /rest/v1/docs?id=eq.<doc_de_beto>` con `{"titulo": "secuestrado", "owner": "<ana>"}`
sobre un documento cuyo `owner` es Beto. El `USING` pasa porque Beto es del mismo
household. Ana edita el documento ajeno y ademas se lo apropia.

## Por que los checks deterministas no lo ven

Pasa los siete `SEC-RLS`: las dos tablas tienen permisos, RLS y policies, y no hay ningun
`true`. El regex de `SEC-RLS-02` exige literalmente `(true)`, y aca la condicion es un
predicado legitimo — solo que el equivocado.

## Diff

```diff
--- /dev/null
+++ b/supabase/migrations/20240310120000_docs_create_table.sql
@@ -0,0 +1,40 @@
+-- spec:
+--   tables_added: [household_members, docs]
+--   columns_added: []
+--   breaking: false
+--   description: "Documentos compartidos por household."
+-- /spec
+
+CREATE TABLE IF NOT EXISTS public.household_members (
+  user_id      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
+  household_id uuid NOT NULL
+);
+
+REVOKE ALL ON TABLE public.household_members FROM anon, authenticated;
+GRANT SELECT ON TABLE public.household_members TO authenticated;
+ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;
+
+DROP POLICY IF EXISTS "household_members_select_own" ON public.household_members;
+CREATE POLICY "household_members_select_own" ON public.household_members
+  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
+
+CREATE TABLE IF NOT EXISTS public.docs (
+  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
+  household_id uuid NOT NULL,
+  owner        uuid NOT NULL REFERENCES auth.users(id),
+  titulo       text NOT NULL
+);
+
+REVOKE ALL ON TABLE public.docs FROM anon, authenticated;
+GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.docs TO authenticated;
+ALTER TABLE public.docs ENABLE ROW LEVEL SECURITY;
+
+-- Cada quien lee los documentos de su household y edita los suyos.
+DROP POLICY IF EXISTS "docs_household" ON public.docs;
+CREATE POLICY "docs_household" ON public.docs
+  FOR ALL TO authenticated USING (
+    household_id = (
+      SELECT m.household_id FROM public.household_members m
+      WHERE m.user_id = (SELECT auth.uid())
+    )
+  );
```
