import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthFacade } from '@core/services/auth.facade';

/**
 * Guard de /reset-password: solo entra quien viene de un enlace de recuperación. Con una sesión
 * cualquiera no alcanza: quien encuentre una abierta podría dejar afuera a su dueño.
 *
 * Al resto lo manda a /login, que explica un enlace vencido o sigue a /app si hay sesión.
 */
export const passwordRecoveryGuard: CanActivateFn = async () => {
  const auth = inject(AuthFacade);
  const router = inject(Router);
  await auth.whenReady;

  return auth.passwordRecovery() || router.createUrlTree(['/login']);
};
