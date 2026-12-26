-- Permisos de `profiles` (migraciones 20240101000000 y 20240101000001).
--
-- Correr con `npm run supabase:test`, con Supabase local levantado. Es el modelo para los tests de
-- tus tablas (ARCH-39 pide uno por migración que toque permisos):
--   · entra como una persona real: el mismo rol y el mismo token que manda la app;
--   · prueba lo prohibido, no solo lo permitido;
--   · todo pasa dentro de una transacción que termina en ROLLBACK, así que no deja datos.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(12);

-- Dos cuentas. Sus perfiles los crea el trigger, igual que en la app.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'ana@ejemplo.test'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@ejemplo.test');

-- ── Ana, con su sesión ───────────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

SELECT results_eq(
  'SELECT email FROM public.profiles', ARRAY['ana@ejemplo.test'],
  'lee su perfil y ningún otro');
SELECT lives_ok(
  $$ UPDATE public.profiles SET display_name = 'Nombre nuevo' $$,
  'cambia su nombre');
SELECT throws_ok(
  $$ UPDATE public.profiles SET role = 'admin' $$, '42501', NULL,
  'no se da el rol de admin');
SELECT throws_ok(
  $$ UPDATE public.profiles SET email = 'otro@ejemplo.test' $$, '42501', NULL,
  'no cambia su correo por fuera de Auth');
SELECT throws_ok(
  $$ DELETE FROM public.profiles $$, '42501', NULL,
  'no borra perfiles');

-- ── Sin sesión ───────────────────────────────────────────────────────────────
SET LOCAL ROLE anon;
SET LOCAL "request.jwt.claims" = '{"role":"anon"}';
SELECT throws_ok(
  'SELECT email FROM public.profiles', '42501', NULL,
  'sin sesión no se lee ningún perfil');

-- ── Lo que quedó escrito ─────────────────────────────────────────────────────
-- RLS no da error al tocar una fila ajena: la ignora. Por eso se mira la fila, no el error.
RESET ROLE;
SELECT is(
  (SELECT display_name FROM public.profiles WHERE email = 'ana@ejemplo.test'), 'Nombre nuevo',
  'el nombre de Ana cambió');
SELECT is(
  (SELECT display_name FROM public.profiles WHERE email = 'beto@ejemplo.test'), 'beto',
  'y el de Beto no, aunque el UPDATE no llevaba WHERE');

-- ── Un admin ─────────────────────────────────────────────────────────────────
UPDATE public.profiles SET role = 'admin' WHERE email = 'beto@ejemplo.test';
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
SELECT results_eq(
  $$ SELECT email FROM public.profiles WHERE email LIKE '%@ejemplo.test' ORDER BY email $$,
  ARRAY['ana@ejemplo.test', 'beto@ejemplo.test'],
  'un admin lee todos los perfiles');
SELECT throws_ok(
  $$ UPDATE public.profiles SET role = 'member' $$, '42501', NULL,
  'ni un admin cambia roles desde la app');

-- ── Lo que se cree de acá en adelante ────────────────────────────────────────
RESET ROLE;
CREATE FUNCTION public.funcion_nueva() RETURNS int LANGUAGE sql AS 'SELECT 1';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.funcion_nueva()', '42501', NULL,
  'una función nueva no la llama nadie hasta que tenga su GRANT');
RESET ROLE;
GRANT EXECUTE ON FUNCTION public.funcion_nueva() TO authenticated;
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  'SELECT public.funcion_nueva()',
  'y con él la llama quien inició sesión');

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
