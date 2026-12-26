---
name: supabase-data-model
description: >
  Trabajar con Supabase: tablas, migraciones SQL, RLS, queries, servicios que accedan a la BD.
  Activar cuando se creen o modifiquen migraciones SQL, se agreguen tablas/columnas/índices/policies,
  se implementen servicios Angular que consulten Supabase, o se configure Realtime.
  Consultar SIEMPRE indices/DATABASE.md antes de crear o modificar esquema.
  Respetar RLS en TODAS las tablas nuevas.
user-invocable: false
allowed-tools: Read, Edit, Write, Glob, Grep
paths:
  - "supabase/**"
  - "src/app/core/repositories/**/*.ts"
  - "src/app/core/facades/**/*.ts"
  - "src/app/core/services/supabase*"
---

# Skill: supabase-data-model

## Cuándo activar

- Crear o modificar migraciones SQL en `supabase/migrations/`
- Añadir tablas, columnas, índices o políticas RLS
- Implementar servicios Angular que consulten Supabase
- Configurar Realtime subscriptions

## Referencias del proyecto

| Recurso | Ubicación |
|---|---|
| Esquema efectivo (tablas, FKs, policies) | `indices/DATABASE.md`, regenerado por `npm run indices:sync` |
| SupabaseService | `src/app/core/services/supabase.service.ts` |
| Migraciones | `supabase/migrations/` |

## Convención de migraciones

```
YYYYMMDDHHMMSS_<dominio>_<tipo>_<descripcion>.sql

Ejemplos:
20250301120000_auth_create_profiles.sql
20250301130000_products_add_category_column.sql
```

Scripts deben ser **idempotentes**:

```sql
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Policy (CREATE POLICY no acepta IF NOT EXISTS: sin el DROP, la segunda corrida falla)
DROP POLICY IF EXISTS "Users can read own profile" ON profiles;
CREATE POLICY "Users can read own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);
```

## Patrón de query en Angular

```typescript
// En un Repository (core/repositories/): ni el Facade ni la UI consultan la BD
private client = inject(SupabaseService).db;

async findAll(): Promise<TablaRow[]> {
  return assertReadOk(await this.client
    .from('tabla')
    .select('*, relacion(columna)')
    .order('created_at', { ascending: false }));
}
```

## Realtime

El canal se abre en el Repository y el Facade refresca con `refreshSilently()`. El patrón
completo, con su `dispose()`, está en `.claude/rules/swr-pattern.md`.

## RLS — Checklist para tabla nueva

- [ ] `ALTER TABLE x ENABLE ROW LEVEL SECURITY;`
- [ ] Policy SELECT definida
- [ ] Policy INSERT definida con `WITH CHECK`
- [ ] Policy UPDATE definida
- [ ] Policy DELETE definida (o bloqueada explícitamente)
- [ ] `npm run indices:sync` corrido: la tabla figura en `indices/DATABASE.md`
