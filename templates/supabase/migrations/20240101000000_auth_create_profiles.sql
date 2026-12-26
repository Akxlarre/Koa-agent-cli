-- spec:
--   tables_added: [profiles]
--   columns_added: [id, email, display_name, avatar_url, created_at]
--   breaking: false
--   description: "Un perfil por cuenta de auth.users. Cada quien lee solo el suyo."
-- /spec

-- Migration: auth_create_profiles
-- Idempotente: se puede volver a correr sin errores.

CREATE TABLE IF NOT EXISTS public.profiles (
  id           uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Copia de auth.users.email. La mantiene un trigger (migración siguiente), no la app.
  email        text,
  display_name text,
  avatar_url   text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Dos llaves, y hacen falta las dos:
--   1. GRANT abre la TABLA a un rol. Supabase dejó de hacerlo por su cuenta en los proyectos
--      nuevos: sin esto la app recibe «permission denied for table profiles» (42501).
--   2. RLS decide qué FILAS de esa tabla ve y toca cada quien.
-- El REVOKE va primero porque un proyecto anterior a ese cambio abre toda tabla nueva a
-- cualquiera: así la migración deja lo mismo en los dos.
REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Cada quien lee su fila y ninguna otra: ahí está el correo de las demás personas.
-- `(SELECT auth.uid())` se evalúa una vez por consulta; `auth.uid()` a secas, una por fila.
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);
