# CoreAuth — autenticación y roles

| Artefacto | Qué hace |
|-----------|----------|
| `AuthFacade` | La sesión: entrar, salir, recuperar la contraseña, quién está adentro (`currentUser`, `isAuthenticated`). Ver `core/services/auth.facade.README.md` |
| `authGuard` | Rutas que necesitan sesión. Recuerda la pantalla pedida y vuelve a ella después del login |
| `roleGuard('admin')` | Rutas de un rol |
| `guestGuard` | `/login`: con sesión, manda a la app; con un enlace de correo vencido, lo explica |
| `passwordRecoveryGuard` | `/reset-password`: solo entra quien abrió el enlace del correo |
| `authInterceptor` | Token en las peticiones de `HttpClient`. Ver `core/interceptors/auth.interceptor.README.md` |
| `HasRoleDirective` | `*appHasRole="'admin'"` muestra algo según el rol |

Los guards y la directiva deciden qué se ve. Lo que protege los datos es RLS.

## Configuración

`provideCoreAuth()` en `app.config.ts` ya registra `HttpClient` con el interceptor: no agregues otro
`provideHttpClient()`, que lo reemplazaría.

```typescript
providers: [provideCoreAuth()]

// Con otra API propia que recibe el token de la sesión:
providers: [provideCoreAuth({ tokenOrigins: ['https://api.miempresa.com'] })]
```

En Supabase, `site_url` tiene que ser la dirección de la app: si no coincide, el enlace de «recuperar
contraseña» no vuelve a ella. En local está en `supabase/config.toml`; en el proyecto hospedado, en
Authentication → URL Configuration.

## Directiva `*appHasRole`

```html
<button *appHasRole="'admin'">Solo administradores</button>
<div *appHasRole="['admin', 'member']">Admin o member</div>
```

El componente la importa desde `@core/auth`.
