-- Permisos de `facturas` (migración 20260105120000).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(3);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
SELECT lives_ok($$ INSERT INTO public.facturas (cliente, total) VALUES ('Ana', 1000) $$, 'crea una factura');
SELECT throws_ok($$ UPDATE public.facturas SET total = 1 $$, '42501', NULL, 'no cambia una emitida');

SET LOCAL ROLE anon;
SELECT throws_ok('SELECT * FROM public.facturas', '42501', NULL, 'sin sesión no se ven');

SELECT * FROM finish();
ROLLBACK;
