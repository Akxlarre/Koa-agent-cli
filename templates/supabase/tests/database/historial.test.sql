-- El historial anota de verdad, dice quién fue y nadie lo puede falsificar (migración 20240101000002).
--
-- Usa una tabla inventada. Para las tuyas basta una prueba por tabla: que cambiarla deje su fila.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(16);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'ana@ejemplo.test'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@ejemplo.test');
UPDATE public.profiles SET role = 'admin' WHERE email = 'beto@ejemplo.test';

CREATE TABLE public.cosas (local text, numero int, precio int, clave text, updated_at timestamptz, PRIMARY KEY (numero, local));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cosas TO authenticated, service_role;
CREATE TRIGGER cosas_historial AFTER INSERT OR UPDATE OR DELETE ON public.cosas
  FOR EACH ROW EXECUTE FUNCTION private.guardar_historial('clave');

-- Lo normal: sin excluir nada.
CREATE TABLE public.simples (id int PRIMARY KEY, nombre text);
CREATE TRIGGER simples_historial AFTER INSERT OR UPDATE OR DELETE ON public.simples
  FOR EACH ROW EXECUTE FUNCTION private.guardar_historial();
INSERT INTO public.simples VALUES (1, 'antes');
UPDATE public.simples SET nombre = 'después';
DELETE FROM public.simples;
SELECT results_eq(
  'SELECT accion, antes, despues FROM public.historial ORDER BY id',
  $$ VALUES ('INSERT', NULL::jsonb, '{"id": 1, "nombre": "antes"}'::jsonb),
            ('UPDATE', '{"nombre": "antes"}', '{"nombre": "después"}'),
            ('DELETE', '{"id": 1, "nombre": "después"}', NULL) $$,
  'sin excluir columnas anota las tres cosas, con sus datos');
SELECT is_empty('SELECT 1 FROM public.historial WHERE persona IS NOT NULL', 'y sin sesión no le inventa una persona');

-- ── Ana, con su sesión ───────────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
-- Una cabecera que mande el navegador no cambia quién fue.
SET LOCAL "request.headers" = '{"x-persona":"00000000-0000-0000-0000-00000000000b"}';
INSERT INTO public.cosas VALUES ('centro', 7, 100, 'secreta', now());
UPDATE public.cosas SET precio = 90;
UPDATE public.cosas SET updated_at = now() + interval '1 hour';
UPDATE public.cosas SET clave = 'otra';
DELETE FROM public.cosas;

SELECT is_empty('SELECT 1 FROM public.historial', 'quien no es admin no lo lee');
SELECT throws_ok(
  $$ INSERT INTO public.historial (tabla, fila, accion) VALUES ('cosas', '1', 'INSERT') $$, '42501', NULL,
  'nadie inventa un registro');
SELECT throws_ok($$ UPDATE public.historial SET persona = NULL $$, '42501', NULL, 'nadie lo cambia');
SELECT throws_ok('DELETE FROM public.historial', '42501', NULL, 'nadie lo borra');

-- ── Lo que quedó escrito ─────────────────────────────────────────────────────
RESET ROLE;
SELECT results_eq(
  'SELECT accion FROM public.historial WHERE tabla = ''cosas'' ORDER BY id', ARRAY['INSERT', 'UPDATE', 'DELETE'],
  'anota el alta, el cambio y el borrado, y no un cambio que solo movió updated_at o una columna excluida');
SELECT is(
  (SELECT count(*) FROM public.historial WHERE persona = '00000000-0000-0000-0000-00000000000a'), 3::bigint,
  'los tres son de Ana, aunque la cabecera decía Beto');
SELECT is((SELECT DISTINCT fila FROM public.historial WHERE tabla = 'cosas'), '7/centro', 'la fila es la clave primaria, en su orden');
SELECT is((SELECT antes FROM public.historial WHERE tabla = 'cosas' AND accion = 'UPDATE'), '{"precio": 100}'::jsonb, 'guarda lo que había');
SELECT is((SELECT despues FROM public.historial WHERE tabla = 'cosas' AND accion = 'UPDATE'), '{"precio": 90}'::jsonb, 'y lo que quedó');
SELECT is((SELECT antes ->> 'precio' FROM public.historial WHERE tabla = 'cosas' AND accion = 'DELETE'), '90', 'lo borrado se puede ver');
SELECT is_empty($$ SELECT 1 FROM public.historial WHERE antes ? 'clave' OR despues ? 'clave' $$, 'sin la columna excluida');

-- ── Una edge function, con la clave de servicio ──────────────────────────────
SET LOCAL ROLE service_role;
SET LOCAL "request.jwt.claims" = '{"role":"service_role"}';
INSERT INTO public.cosas VALUES ('norte', 1, 50, NULL, now());
SELECT is(
  (SELECT persona FROM public.historial WHERE fila = '1/norte'), '00000000-0000-0000-0000-00000000000b'::uuid,
  'la función dice por quién lo hizo');
SELECT throws_ok('DELETE FROM public.historial', '42501', NULL, 'ni la clave de servicio lo borra');

-- ── Un admin ─────────────────────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
SELECT results_eq('SELECT count(*) FROM public.historial', ARRAY[7::bigint], 'un admin lo lee entero');

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
