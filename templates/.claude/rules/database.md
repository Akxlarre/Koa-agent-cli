---
enforcement: mecanizada  # ARCH-13, ARCH-49, SQL-01, SEC-RLS-01, SEC-RLS-02, SEC-RLS-03, SEC-RLS-04, SEC-RLS-05, SEC-RLS-06, SEC-RLS-07
paths:
  - "supabase/**"
  - "src/app/core/services/supabase*"
  - "src/app/core/services/*facade*"
  - "src/app/core/services/*service*"
  - "src/app/core/repositories/**"
---

# Reglas de Base de Datos (Supabase)

## Migraciones

- Todo DDL en `supabase/migrations/`, como `YYYYMMDDHHMMSS_<dominio>_<tipo>_<descripcion>.sql`.
- **NUNCA** cambiar la BD desde el panel de Supabase ni pegando SQL en su editor: nada lo registra.
- Idempotentes: correrlas dos veces no falla.
- Se prueban en la base local (`npx supabase migration up`, `npm run supabase:test`). Al proyecto alojado las aplica un humano.
- Las tablas que ya existen se leen en `indices/DATABASE.md` (`npm run indices:sync`).

## Una tabla nueva, completa

```sql
-- spec:
--   tables_added: [pedidos]
--   columns_added: []
--   breaking: false
--   description: "Pedidos de cada persona"
-- /spec
CREATE TABLE IF NOT EXISTS public.pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles (id)
);
-- La policy filtra por esta columna, y Postgres no indexa las FK
CREATE INDEX IF NOT EXISTS pedidos_user_id_idx ON public.pedidos (user_id);

-- Qué operaciones. Sin GRANT, toda consulta falla con 42501
REVOKE ALL ON TABLE public.pedidos FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.pedidos TO authenticated;

-- Qué filas. Con RLS y sin policies, ninguna: ni tu app lee la tabla
ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pedidos_select_own ON public.pedidos;
CREATE POLICY pedidos_select_own ON public.pedidos
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS pedidos_insert_own ON public.pedidos;
CREATE POLICY pedidos_insert_own ON public.pedidos
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
```

- El bloque `spec` va en toda migración.
- `(SELECT auth.uid())`: una llamada por consulta, no una por fila.
- Por rol: `(SELECT private.current_user_role()) = 'admin'`. Tus funciones `SECURITY DEFINER` van en `private`, con `SET search_path = ''`. La que use la app o una policy lleva `GRANT EXECUTE`.
- La policy elige filas, no columnas. Para que nadie se cambie el `role`, el `UPDATE` se da por columnas y sin ella: `GRANT UPDATE (nombre, telefono) ON …`.
- Un cambio de permisos lleva test en `supabase/tests/database/`, con el caso prohibido.
- Edge functions: skill `supabase-data-model`.

**`USING (true)` no es el arreglo** cuando la app no lee la tabla: pasa de inaccesible a abierta en un
commit, y sin cláusula `FOR` vale para `ALL`. Solo es defendible en `FOR SELECT` de un catálogo público.

### Qué te va a bloquear

| Check | Cuándo salta |
|---|---|
| `SEC-RLS-01` · `03` | Tabla sin policy · sin RLS |
| `SEC-RLS-02` | `true` en una policy de ALL/INSERT/UPDATE/DELETE |
| `SEC-RLS-04` | Tabla sin `GRANT` ni `REVOKE` |
| `SEC-RLS-05` · `06` | `SECURITY DEFINER` sin `search_path` · que se llama sin iniciar sesión |
| `SEC-RLS-07` | Vista sin `WITH (security_invoker = true)` |
| `ARCH-49` | Realtime sobre una tabla sin `ALTER PUBLICATION supabase_realtime ADD TABLE` |

El hook lo exige al escribir la migración (menos 06 y ARCH-49); `npm run lint:arch` mira todas juntas.
Detalle: `docs/TECH-STACK-RULES.md#sec-rls-01`.

## Tipos TypeScript

- `npm run supabase:types` después de cada migración (con `supabase start`) regenera
  `core/models/supabase.types.ts`: no se edita a mano (`ARCH-13`).
- Los DTO de `core/models/dto/` lo **extienden**, no redefinen campos:
  `interface ProfileDto extends Database['public']['Tables']['profiles']['Row']`.

## Patrón de query — supabase-js no lanza

Un `{ data, error }` suelto convierte una caída de red o de RLS en "lista vacía", y un
UPDATE filtrado por RLS en éxito con 0 filas. Envolver siempre (`@core/utils/db-error.utils`):

```typescript
const rows = assertReadOk(await this.client.from('tabla').select('*').order('id'));
assertWriteOk(await this.client.from('tabla').update(p).eq('id', id).select('id'), { requireRows: true });
```

Más de 1.000 filas (reportes, exportaciones): `fetchAllPages`, PostgREST trunca sin avisar.
