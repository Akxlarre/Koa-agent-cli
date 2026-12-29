-- spec:
--   tables_modified: [profiles]
--   columns_added: [role]
--   breaking: false
--   description: "Roles que nadie puede darse a sí mismo, lectura para admin, alta automática del perfil y funciones que nacen cerradas."
-- /spec

-- Migration: auth_rls_role_protection
-- Idempotente: se puede volver a correr sin errores.
--
-- El primer admin se nombra a mano, en el SQL Editor del proyecto (ahí no rige RLS):
--   UPDATE public.profiles SET role = 'admin' WHERE email = 'persona@ejemplo.com';
-- Desde la app nadie cambia un rol: va en una edge function con la clave de servicio.

-- 1. El rol
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'member'
                           CHECK (role IN ('admin', 'member'));

-- 2. Una función nueva nace cerrada. Postgres se la abre a todo el mundo al crearla, y si está en
--    `public` además es una URL: POST /rest/v1/rpc/nombre, también para quien no inició sesión.
--    La que usa la app o una policy lleva su GRANT EXECUTE … TO authenticated en la misma migración;
--    la que llama una edge function, TO service_role.
--    A la primera línea no se le agrega IN SCHEMA: Postgres la aceptaría y no cambiaría nada.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;

-- 3. El rol de quien consulta. Las funciones internas viven en `private`, que la API no expone.
--    SECURITY DEFINER porque una policy de `profiles` que consulta `profiles` a secas se llama a
--    sí misma y Postgres corta («infinite recursion detected in policy»). Con el search_path
--    vacío, nadie puede cambiarle a qué tabla apunta.
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role FROM public.profiles WHERE id = (SELECT auth.uid());
$$;

-- El REVOKE es para la base que ya tenía la función: CREATE OR REPLACE conserva sus permisos.
REVOKE EXECUTE ON FUNCTION private.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, service_role;

-- 4. Un admin lee todos los perfiles; el resto, solo el suyo. Es UNA policy y no dos: varias para la
--    misma operación se suman con OR (gana la más abierta) y Postgres las evalúa todas.
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT TO authenticated
  USING (
    (SELECT auth.uid()) = id
    OR (SELECT private.current_user_role()) = 'admin'
  );

-- 5. Cada quien edita su perfil, y de él solo estas columnas.
--    RLS acota la fila, nunca la columna: con UPDATE sobre toda la tabla, cualquiera se pone
--    role = 'admin' en la suya. Una columna nueva que la persona pueda cambiar se agrega a este
--    GRANT; `role` y `email`, nunca.
GRANT UPDATE (display_name, avatar_url) ON TABLE public.profiles TO authenticated;

--    El rol va además congelado en el WITH CHECK: si alguien amplía el GRANT a toda la tabla (es
--    lo que sugiere el mensaje del error 42501), sigue sin poder cambiarse.
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK (
    (SELECT auth.uid()) = id
    AND role = (SELECT private.current_user_role())
  );

-- INSERT y DELETE no tienen GRANT ni policy: la fila entra por el trigger de abajo y sale con la
-- cuenta (ON DELETE CASCADE).

-- 6. Alta: el perfil se crea con la cuenta. El rol es SIEMPRE 'member': lo que viaja en
--    raw_user_meta_data lo escribe quien se registra.
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    'member'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.handle_new_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- 7. Cambio de correo: se hace en Auth y el perfil lo sigue. Sin esto, la copia queda vieja.
CREATE OR REPLACE FUNCTION private.sync_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles SET email = NEW.email WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.sync_profile_email() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_email_changed ON auth.users;
CREATE TRIGGER on_auth_user_email_changed
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION private.sync_profile_email();
