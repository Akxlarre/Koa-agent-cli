# authInterceptor

## Propósito

Agrega `Authorization: Bearer <token>` a las peticiones de `HttpClient`. Ante un **401** renueva la
sesión y reintenta una sola vez.

El SDK de Supabase no pasa por `HttpClient` y ya manda su token: esto es para llamar a tu propia API o a
una Edge Function con `HttpClient`.

## A quién se lo manda

Con el token de la sesión se puede actuar como la persona, así que viaja solo a:

- la propia app (rutas relativas),
- el proyecto de Supabase (`environment.supabase.url`),
- los orígenes declarados en `provideCoreAuth({ tokenOrigins: ['https://api.miempresa.com'] })`.

A cualquier otro sitio la petición sale sin tocar. Si tu API responde 401 y la petición no lleva
`Authorization`, falta declarar su origen.

## Registro

Lo registra `provideCoreAuth()` en `app.config.ts`.
