import { inject } from '@angular/core';
import { Router, type CanActivateFn, type UrlTree } from '@angular/router';
import { AuthFacade } from '@core/services/auth.facade';

/** Adónde mandar a quien todavía no puede entrar a `url`, o `null` si su sesión está lista. */
export async function sessionRedirect(
  auth: AuthFacade,
  router: Router,
  url: string,
): Promise<UrlTree | null> {
  await auth.whenReady;

  // El enlace de «recuperar contraseña» abre una sesión: primero hay que fijar la nueva.
  if (auth.passwordRecovery()) return router.createUrlTree(['/reset-password']);
  if (auth.isAuthenticated()) return null;
  // Al entrar, el login vuelve a la pantalla que se pidió.
  return router.createUrlTree(['/login'], { queryParams: { returnUrl: url } });
}

/**
 * Guard para rutas protegidas. Redirige a /login si no hay sesión activa.
 * Para protección adicional por rol, usar roleGuard() de role.guard.ts.
 */
export const authGuard: CanActivateFn = async (_route, state) =>
  (await sessionRedirect(inject(AuthFacade), inject(Router), state.url)) ?? true;
