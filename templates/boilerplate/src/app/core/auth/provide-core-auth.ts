import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { AUTH_TOKEN_ORIGINS, authInterceptor } from '@core/interceptors/auth.interceptor';

/**
 * Provee el módulo CoreAuth: HttpClient con interceptor de autenticación.
 * Registra authInterceptor automáticamente (token en headers, refresh en 401).
 *
 * Úsalo en app.config.ts como reemplazo de provideHttpClient():
 * ```ts
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideCoreAuth(),
 *   ]
 * };
 * ```
 *
 * Si ya tienes provideHttpClient() en app.config.ts, elimínalo y usa solo este.
 *
 * El token viaja a la propia app y a Supabase. Si tienes otra API propia que lo necesita, declárala:
 * `provideCoreAuth({ tokenOrigins: ['https://api.miempresa.com'] })`.
 */
export function provideCoreAuth(
  options: { tokenOrigins?: readonly string[] } = {},
): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: AUTH_TOKEN_ORIGINS, useValue: options.tokenOrigins ?? [] },
  ]);
}
