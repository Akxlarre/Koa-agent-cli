-- spec:
--   tables_added: [historial]
--   columns_added: [id, tabla, fila, accion, antes, despues, persona, cuando]
--   breaking: false
--   description: "Quién creó, cambió o borró cada fila de las tablas que lo activan. Lo lee un admin; no lo escribe nadie."
-- /spec

-- Migration: historial_create_historial
-- Idempotente: se puede volver a correr sin errores.
--
-- Una tabla del negocio lo activa con su trigger, en la misma migración que la crea:
--   DROP TRIGGER IF EXISTS pedidos_historial ON public.pedidos;
--   CREATE TRIGGER pedidos_historial AFTER INSERT OR UPDATE OR DELETE ON public.pedidos
--     FOR EACH ROW EXECUTE FUNCTION private.guardar_historial();
-- Una columna que no deba copiarse (un token, la foto de un documento) se nombra entre los paréntesis:
--   private.guardar_historial('clave_api', 'rut')

CREATE TABLE IF NOT EXISTS public.historial (
  id      bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  tabla   text        NOT NULL,
  -- La clave primaria de la fila. Si son varias columnas, unidas con «/».
  fila    text        NOT NULL,
  accion  text        NOT NULL CHECK (accion IN ('INSERT', 'UPDATE', 'DELETE')),
  -- En un UPDATE, solo las columnas que cambiaron.
  antes   jsonb,
  despues jsonb,
  -- NULL: no fue una persona (un cron, el SQL Editor). Sin FK: borrar una cuenta no borra lo que hizo.
  persona uuid,
  cuando  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS historial_tabla_fila_idx ON public.historial (tabla, fila);

-- Nadie lo escribe, tampoco la clave de servicio: un registro que se puede inventar no prueba nada.
REVOKE ALL ON TABLE public.historial FROM anon, authenticated, service_role;
GRANT SELECT ON TABLE public.historial TO authenticated, service_role;
ALTER TABLE public.historial ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS historial_select_admin ON public.historial;
CREATE POLICY historial_select_admin ON public.historial
  FOR SELECT TO authenticated USING ((SELECT private.current_user_role()) = 'admin');

-- Sin EXCEPTION WHEN OTHERS, a propósito: si no se puede anotar, el cambio tampoco se hace. Atrapar el
-- error dejaría el registro vacío sin que nadie se entere.
CREATE OR REPLACE FUNCTION private.guardar_historial()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_antes   jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_despues jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_fila    text;
  v_persona uuid := auth.uid();
  -- Sin argumentos TG_ARGV es NULL, y quitarle NULL a un jsonb lo borra entero.
  v_excluir text[] := COALESCE(TG_ARGV::text[], '{}');
BEGIN
  SELECT string_agg(COALESCE(v_despues, v_antes) ->> a.attname, '/' ORDER BY array_position(i.indkey::int2[], a.attnum))
    INTO v_fila
    FROM pg_catalog.pg_index i
    JOIN pg_catalog.pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
   WHERE i.indrelid = TG_RELID AND i.indisprimary;

  -- Una edge function escribe con la clave de servicio, sin sesión: dice por quién con la cabecera
  -- `x-persona`. Solo a ella se le cree; desde la app manda la sesión.
  IF v_persona IS NULL AND auth.role() = 'service_role' THEN
    v_persona := NULLIF(NULLIF(current_setting('request.headers', true), '')::jsonb ->> 'x-persona', '')::uuid;
  END IF;

  v_antes   := v_antes   - v_excluir;
  v_despues := v_despues - v_excluir;
  IF TG_OP = 'UPDATE' THEN
    SELECT jsonb_object_agg(k, v_antes -> k), jsonb_object_agg(k, v_despues -> k)
      INTO v_antes, v_despues
      FROM jsonb_object_keys(v_despues) AS k
     WHERE k <> 'updated_at' AND v_antes -> k IS DISTINCT FROM v_despues -> k;
    IF v_despues IS NULL THEN RETURN NULL; END IF;
  END IF;

  INSERT INTO public.historial (tabla, fila, accion, antes, despues, persona)
  VALUES (TG_TABLE_NAME, COALESCE(v_fila, ''), TG_OP, v_antes, v_despues, v_persona);
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.guardar_historial() FROM PUBLIC;
