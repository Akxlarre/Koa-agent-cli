-- spec:
--   tables_added: []
--   columns_added: []
--   breaking: false
--   description: "Lo que necesita la pantalla del historial: índices para filtrar y qué tablas tienen algo anotado."
-- /spec

-- Migration: historial_add_consulta
-- Idempotente: se puede volver a correr sin errores.

-- El historial crece con cada cambio de toda la app: sin estos, filtrar lo recorre entero.
CREATE INDEX IF NOT EXISTS historial_persona_idx ON public.historial (persona, id);
CREATE INDEX IF NOT EXISTS historial_cuando_idx ON public.historial (cuando);

-- Las tablas que tienen algo anotado. Salta de una a la siguiente por el índice, así que cuesta lo mismo
-- con mil filas que con un millón. Corre con los permisos de quien la llama: si no es admin, no ve ninguna.
CREATE OR REPLACE FUNCTION public.historial_tablas()
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH RECURSIVE t AS (
    (SELECT h.tabla FROM public.historial h ORDER BY h.tabla LIMIT 1)
    UNION ALL
    SELECT (SELECT h.tabla FROM public.historial h WHERE h.tabla > t.tabla ORDER BY h.tabla LIMIT 1)
      FROM t WHERE t.tabla IS NOT NULL
  )
  SELECT t.tabla FROM t WHERE t.tabla IS NOT NULL;
$$;

REVOKE EXECUTE ON FUNCTION public.historial_tablas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.historial_tablas() TO authenticated;
