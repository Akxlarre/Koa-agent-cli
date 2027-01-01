-- La lista de tablas del historial la ve un admin y nadie más (migración 20240101000003).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(4);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'ana@ejemplo.test'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@ejemplo.test');
UPDATE public.profiles SET role = 'admin' WHERE email = 'beto@ejemplo.test';

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
SELECT is_empty('SELECT public.historial_tablas()', 'sin nada anotado, no hay tablas');

RESET ROLE;
INSERT INTO public.historial (tabla, fila, accion)
VALUES ('pagos', '1', 'INSERT'), ('facturas', '1', 'INSERT'), ('pagos', '1', 'DELETE'), ('facturas', '2', 'INSERT');

SET LOCAL ROLE authenticated;
SELECT results_eq('SELECT public.historial_tablas()', ARRAY['facturas', 'pagos'], 'un admin ve cada tabla una vez');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
SELECT is_empty('SELECT public.historial_tablas()', 'quien no es admin no ve ninguna');

SET LOCAL ROLE anon;
SELECT throws_ok('SELECT public.historial_tablas()', '42501', NULL, 'sin sesión no se puede llamar');

SELECT * FROM finish();
ROLLBACK;
