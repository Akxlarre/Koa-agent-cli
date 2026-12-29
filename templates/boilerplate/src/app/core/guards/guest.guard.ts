import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthFacade } from '@core/services/auth.facade';
import { ToastService } from '@core/services/toast.service';
import { authLinkNotice, authNoticeText } from '@core/utils/auth-notices.utils';

/**
 * Guard para rutas públicas (login, register). Con sesión, lleva a /app.
 *
 * También explica un enlace de correo que no sirvió: Supabase vuelve con el error en la URL, que
 * mientras corre este guard sigue siendo la del enlace.
 */
export const guestGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthFacade);
  const router = inject(Router);
  const toast = inject(ToastService);
  const linkNotice = authLinkNotice(inject(DOCUMENT).location);
  await auth.whenReady;

  if (auth.passwordRecovery()) return router.createUrlTree(['/reset-password']);
  if (auth.isAuthenticated()) {
    // Un enlace que falla no cierra la sesión que ya estaba abierta.
    if (linkNotice) toast.warning(authNoticeText(linkNotice)!, 'Tu sesión sigue abierta.');
    return router.createUrlTree(['/app']);
  }
  if (linkNotice && !route.queryParamMap.has('aviso')) {
    return router.createUrlTree(['/login'], { queryParams: { aviso: linkNotice } });
  }
  return true;
};
