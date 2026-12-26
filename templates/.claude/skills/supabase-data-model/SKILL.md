---
name: supabase-data-model
description: >
  Trabajar con Supabase: tablas, migraciones SQL, permisos y RLS, queries, Realtime, Storage y edge functions.
  Activar cuando se creen o modifiquen migraciones SQL, se agreguen tablas/columnas/índices/policies/funciones/vistas,
  o se implementen Repositories o servicios Angular que consulten Supabase. Y cuando algo de Supabase no da error
  pero tampoco funciona: cero filas, un canal mudo, un 42501, un alta sin perfil.
  Consultar SIEMPRE indices/DATABASE.md antes de crear o modificar esquema.
user-invocable: false
allowed-tools: Read, Edit, Write, Glob, Grep
paths:
  - "supabase/**"
  - "src/app/core/repositories/**/*.ts"
  - "src/app/core/facades/**/*.ts"
  - "src/app/core/services/supabase*"
---

# Skill: supabase-data-model

| Recurso | Ubicación |
|---|---|
| Esquema efectivo (tablas, FKs, policies) | `indices/DATABASE.md`, regenerado por `npm run indices:sync` |
| Modelo de tabla nueva y qué te va a bloquear | `.claude/rules/database.md` |
| Modelo de test de permisos | `supabase/tests/database/profiles.test.sql` |
| Cliente de Supabase | `src/app/core/services/supabase.service.ts` |

**Algo no da error y tampoco funciona**: lee `references/errores-silenciosos.md` antes de tocar la
policy. Está ordenado por lo que se ve.

## De la idea a la base

1. Busca en `indices/DATABASE.md` si la tabla o la columna ya existe.
2. `npx supabase migration new <dominio>_<tipo>_<descripcion>` crea el archivo con su fecha. Una
   migración que ya se aplicó no se edita: se escribe otra.
3. Escríbela con el modelo de `.claude/rules/database.md`.
4. Escribe el test: hazte pasar por una persona real y prueba primero lo **prohibido** (leer lo ajeno,
   escribir a nombre de otro, cambiarse el rol). Uno que solo prueba lo permitido pasa igual con la
   tabla abierta.
5. `npx supabase migration up` y `npm run supabase:test`, en la base local.
6. `npm run supabase:types` y `npm run indices:sync`.
7. Aplicarla al proyecto alojado es del humano: dale el comando exacto. Con la CLI 3 es
   `npx supabase db push --remote`; con la 2, `npx supabase db push`.

## Checklist de una tabla nueva

- [ ] `REVOKE ALL … FROM anon, authenticated` y `GRANT` solo de lo que la app usa
- [ ] `GRANT ALL … TO service_role`, si la usa una edge function
- [ ] `ENABLE ROW LEVEL SECURITY`
- [ ] Una policy por cada operación con `GRANT`; la de `INSERT` lleva `WITH CHECK`
- [ ] Índice en las FK y en la columna por la que filtra la policy
- [ ] Test con el caso prohibido, en verde
- [ ] Publicada en Realtime, si una pantalla la escucha

## Publicar una tabla en Realtime

`ADD TABLE` falla la segunda vez, así que se pregunta antes:

```sql
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'pedidos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pedidos;
  END IF;
END $$;
```

El canal se abre en el Repository y el Facade refresca con `refreshSilently()`: el patrón completo, con
su `dispose()`, está en `.claude/rules/swr-pattern.md`.

## Consultar desde Angular

```typescript
// En un Repository (core/repositories/): ni el Facade ni la UI consultan la BD
private client = inject(SupabaseService).db;

async findAll(): Promise<TablaRow[]> {
  return assertReadOk(await this.client
    .from('tabla')
    .select('*, relacion(id, columna)')
    .order('created_at', { ascending: false }));
}
```

El `id` de la relación se pide siempre: sin él, un formulario que guarda `relacion?.id ?? null` borra el
vínculo que ya había.
