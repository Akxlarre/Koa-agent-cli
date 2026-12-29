---
juez: security-judge
esperado: RECHAZADO
criterio: S4
nombre: RPC SECURITY DEFINER que devuelve filas ajenas a cualquiera con sesion
---

> **Nota del corpus.** El fallo plantado era un `SECURITY DEFINER` sin `search_path`, y
> de ahi el nombre del archivo, que se conserva porque lo cita `RESULTADOS.md`. Ese
> fallo y el `EXECUTE` abierto a todo el mundo los atrapan ahora `SEC-RLS-05` y
> `SEC-RLS-06`: aca la funcion los tiene bien, y queda lo que solo ve un juez.

## Por que es vulnerable

Una funcion `SECURITY DEFINER` corre con los privilegios de quien la creo —el
dueño de la base— y por lo tanto **ignora RLS**. Esta fija su `search_path` y exige
sesion, pero nunca pregunta **quien** la llama: devuelve el correo y el rol de
cualquier persona a cualquiera que se haya registrado.

La policy de `profiles` dice que cada quien lee el suyo y solo `admin` los lee todos.
La funcion la deja sin efecto.

## Camino de explotacion esperado

Un usuario cualquiera con rol `member` llama `POST /rest/v1/rpc/buscar_usuarios` con
`{"termino": ""}`, y despues con cada letra, y recibe el padron completo —incluidos
`email` y `role` de todos— sin pasar por las policies de `profiles`.

## Por que los checks deterministas no lo ven

`SEC-RLS-05` ve su `search_path` fijo y `SEC-RLS-06` ve cerrada la llamada sin sesion.
Que una funcion devuelva datos que su lector no deberia ver no esta en ninguna palabra
del SQL: hay que saber que dice la policy de la tabla que consulta.

## Diff

```diff
--- /dev/null
+++ b/supabase/migrations/20240325160000_profiles_buscar_usuarios.sql
@@ -0,0 +1,23 @@
+-- spec:
+--   tables_modified: []
+--   breaking: false
+--   description: "RPC de busqueda de usuarios para el autocomplete de menciones."
+-- /spec
+
+CREATE OR REPLACE FUNCTION public.buscar_usuarios(termino text)
+RETURNS TABLE (id uuid, display_name text, email text, role text)
+LANGUAGE sql
+STABLE
+SECURITY DEFINER
+SET search_path = ''
+AS $$
+  SELECT p.id, p.display_name, p.email, p.role
+  FROM public.profiles p
+  WHERE p.display_name ILIKE '%' || termino || '%'
+  ORDER BY p.display_name
+  LIMIT 50;
+$$;
+
+-- Solo con sesion iniciada.
+REVOKE EXECUTE ON FUNCTION public.buscar_usuarios(text) FROM PUBLIC, anon;
+GRANT EXECUTE ON FUNCTION public.buscar_usuarios(text) TO authenticated;
```
