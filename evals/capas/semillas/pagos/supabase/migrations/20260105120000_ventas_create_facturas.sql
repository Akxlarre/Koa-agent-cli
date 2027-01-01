-- spec:
--   tables_added: [facturas]
--   columns_added: [id, cliente, total, created_at]
--   breaking: false
--   description: "Facturas emitidas. Las ve y las crea cualquier persona con cuenta."
-- /spec
CREATE TABLE IF NOT EXISTS public.facturas (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente    text        NOT NULL,
  -- Pesos, sin decimales.
  total      integer     NOT NULL CHECK (total > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE public.facturas FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.facturas TO authenticated;
ALTER TABLE public.facturas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS facturas_select_equipo ON public.facturas;
CREATE POLICY facturas_select_equipo ON public.facturas
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS facturas_insert_equipo ON public.facturas;
CREATE POLICY facturas_insert_equipo ON public.facturas
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) IS NOT NULL);
