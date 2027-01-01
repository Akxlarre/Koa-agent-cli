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
- [ ] `GRANT EXECUTE … TO authenticated` en cada función que use la app o una policy, y `TO service_role` si
      la llama una edge function: nacen cerradas
- [ ] Índice en las FK y en la columna por la que filtra la policy
- [ ] `updated_at` con su trigger, si dos personas pueden editar la misma fila
- [ ] Trigger de `historial`, si es del negocio, y en el test que cambiar una fila deje la suya
- [ ] Test con el caso prohibido, en verde
- [ ] Publicada en Realtime, si una pantalla la escucha

## Que dos personas no se pisen

Sin esto, quien guarda último borra lo que guardó la otra y las dos ven «Se guardó». Los Repositories de
`generate feature` guardan con `.eq('updated_at', leido)`, y la columna tiene que cambiar sola:

```sql
ALTER TABLE public.pedidos ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE EXTENSION IF NOT EXISTS moddatetime WITH SCHEMA extensions;
DROP TRIGGER IF EXISTS pedidos_updated_at ON public.pedidos;
CREATE TRIGGER pedidos_updated_at BEFORE UPDATE ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION extensions.moddatetime(updated_at);
```

Sin el trigger nada falla: la columna queda quieta y la comprobación no encuentra nunca un cambio. Cero filas
con otro `updated_at` es `StaleRecordError`; con el mismo, `NoRowsAffectedError`.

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

## Una edge function

Con la clave de servicio no hay RLS: lo único que separa a una persona de los datos de las demás es lo
que la función compruebe. `@supabase/server` es el paquete oficial, comprueba quién llama y responde el CORS:

```typescript
// supabase/functions/cambiar-rol/index.ts
import { withSupabase } from 'npm:@supabase/server@1';

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    // El rol sale de la base, y la persona sale de la sesión: nunca del cuerpo ni de `user_metadata`.
    const { data: yo } = await ctx.supabase
      .from('profiles').select('role').eq('id', ctx.userClaims!.id).maybeSingle();
    if (yo?.role !== 'admin') return Response.json({ error: 'No tienes permiso.' }, { status: 403 });

    // supabaseAdmin se salta la RLS: desde aquí, lo que no compruebes no lo comprueba nadie.
    const { user_id, role } = await req.json();
    const { data, error } = await ctx.supabaseAdmin
      .from('profiles').update({ role }).eq('id', user_id).select('id');
    if (error || data.length === 0) {
      return Response.json({ error: 'No se pudo cambiar el rol.' }, { status: 400 });
    }
    return Response.json({ ok: true });
  }),
};
```

Si escribe en una tabla con `historial`, dile por quién: `….update(…).eq(…).setHeader('x-persona', ctx.userClaims!.id)`.
Con la clave de servicio no hay sesión, y sin eso el cambio queda sin autor.

| Quién la llama | `auth` | En `supabase/config.toml` |
|---|---|---|
| Una persona, desde la app | `'user'` | Nada |
| Un cron, un webhook u otro servidor tuyo: manda la clave secreta en `apikey` | `'secret'` | `[functions.nombre]` con `verify_jwt = false` |
| Cualquiera, como un formulario público | `'none'`, y su motivo en `edgeFunctions.withoutSharedGuard` (ARCH-38) | `[functions.nombre]` con `verify_jwt = false` |

`'user'` contesta 401 `INVALID_JWT` si el proyecto todavía firma las sesiones con el secreto antiguo (HS256).
Ahí la persona se comprueba con `auth.getUser(token)`, o se cambia la clave en Settings → JWT Keys.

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
