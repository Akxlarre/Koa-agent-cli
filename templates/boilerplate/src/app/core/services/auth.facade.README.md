# AuthFacade

## Propósito

La sesión de Supabase, traducida a algo que la UI puede usar. Todo cambio de sesión llega por un solo
lugar, `onAuthStateChange`: el que hizo esta pantalla, el de otra pestaña y el del servidor.

## API pública

| Miembro | Tipo | Descripción |
|---------|------|-------------|
| `currentUser` | `Signal<User \| null>` | Quién está adentro: id, name, email, role, initials, avatarUrl. |
| `isAuthenticated` | `Signal<boolean>` | Hay alguien adentro. |
| `sessionError` | `Signal<string \| null>` | No se pudo cargar la sesión: el texto que se le muestra a la persona. |
| `passwordRecovery` | `Signal<boolean>` | Entró con el enlace de «recuperar contraseña» y todavía no eligió una nueva. |
| `whenReady` | `Promise<void>` | Ya se sabe si hay alguien, con su perfil y su rol. Resuelve siempre: a los 10 segundos sin respuesta queda en `sessionError`. |
| `login(email, password)` | `Promise<{ error }>` | Sin error, `currentUser` ya tiene perfil y rol. |
| `signUp(email, password, options?)` | `Promise<{ data, error }>` | `options.data` puede incluir `display_name`. Sin `data.session`, falta confirmar el correo. |
| `resetPasswordForEmail(email)` | `Promise<{ error }>` | Envía el enlace que abre `/reset-password`. No dice si el correo tiene cuenta. |
| `completePasswordRecovery(password)` | `Promise<{ error }>` | Fija la contraseña nueva y termina la recuperación. |
| `changePassword(current, next)` | `Promise<{ error }>` | Cambia la contraseña de quien está adentro. Comprueba primero la actual: es lo que usa «Mi cuenta». |
| `logout()` | `Promise<void>` | Cierra la sesión de este equipo y abre `/login` cargando la página de nuevo. |
| `setUser(user)` | `void` | Para tests. |

Los `error` ya traen un mensaje para la persona (`mapAuthError`): muéstralo tal cual.

## Qué tener en cuenta

- **Salir o cambiar de cuenta recarga la página.** Los Facades son singletons, y así ninguno le deja
  sus datos en memoria a la cuenta siguiente. Un Facade nuevo no necesita limpiarse al salir.
- **Si el perfil no se pudo leer, no hay sesión.** `role: 'member'` es solo para quien no tiene fila en
  `profiles`: un corte de red no le quita los permisos a un administrador sin avisarle.
- **El rol que ve la UI no protege nada**: decide qué se muestra. Los datos los protege RLS.

## Dependencias

- `SupabaseService`: llamadas de auth y eventos de sesión.
- `ProfilesRepository`: la fila de `profiles`.
- `PageService`: cargar la página de nuevo y reconocer los enlaces de correo.
