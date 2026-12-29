# SupabaseService

## Propósito

El único cliente de Supabase de la app. Lo usan los Repositories (datos) y `AuthFacade` (sesión).

## API pública

| Miembro | Descripción |
|---------|-------------|
| `db` | El cliente, para las queries. **Solo en Repositories** (`core/repositories/`). |
| `onAuthStateChange(callback)` | Eventos de sesión. Solo para `AuthFacade`. |
| `signUp()`, `signIn()`, `resetPasswordForEmail()`, `checkPassword()`, `updatePassword()` | Cuentas. Los usa `AuthFacade`, que traduce sus errores. |
| `signOut()` | Cierra la sesión de este equipo, también sin red. Las de otros equipos siguen abiertas. |
| `getSession()`, `refreshSession()` | El token, para `authInterceptor`. |
| `getUser()` | El usuario confirmado por el servidor. |

## Cuándo no usarlo

- Para saber quién está adentro → `AuthFacade`.
- Desde un componente o un Facade de dominio → un Repository.

## Dependencias

- `@supabase/supabase-js` 2.119 o más: antes, `signOut()` sin red dejaba la sesión guardada.
- `environment.supabase.url`, `environment.supabase.anonKey`
