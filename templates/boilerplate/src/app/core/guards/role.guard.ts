import { inject } from "@angular/core";
import { Router, type CanActivateFn } from "@angular/router";
import { AuthFacade } from "@core/services/auth.facade";
import type { UserRole } from "@core/models/user.model";
import { sessionRedirect } from "./auth.guard";

/**
 * roleGuard — factory de guard de autorización por rol.
 *
 * Verifica que el usuario autenticado tenga el rol requerido.
 * Úsalo después de authGuard, o de forma independiente (incluye check de autenticación).
 *
 * IMPORTANTE: Este guard es una segunda línea de defensa en el cliente.
 * La protección real de datos DEBE implementarse en RLS de Supabase.
 * Un usuario motivado puede eludir guards de frontend — RLS no puede eludirse.
 *
 * @example
 * // Solo administradores
 * { path: 'admin', canActivate: [roleGuard('admin')], loadComponent: ... }
 *
 * @example
 * // Múltiples roles permitidos
 * { path: 'reports', canActivate: [roleGuard(['admin', 'member'])], loadComponent: ... }
 */
export const roleGuard = (
  requiredRole: UserRole | UserRole[],
): CanActivateFn =>
  async (_route, state) => {
    const auth = inject(AuthFacade);
    const router = inject(Router);

    const redirect = await sessionRedirect(auth, router, state.url);
    if (redirect) return redirect;

    const allowed = [requiredRole].flat();
    const role = auth.currentUser()?.role;

    // Rol insuficiente → redirigir al dashboard (no revelar que la ruta existe)
    return (role && allowed.includes(role)) || router.createUrlTree(["/app"]);
  };
