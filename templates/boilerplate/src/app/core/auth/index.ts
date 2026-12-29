/**
 * CoreAuth — Módulo de autenticación y RBAC
 *
 * Abstracciones:
 * - AuthFacade: entrar, salir, recuperar la contraseña, quién está adentro (Signals)
 * - authGuard, guestGuard, roleGuard, passwordRecoveryGuard: quién ve cada ruta
 * - authInterceptor: token de HttpClient para la app, Supabase y los orígenes declarados
 * - HasRoleDirective: *appHasRole para ocultar UI por rol
 *
 * Uso en app.config.ts:
 *   import { provideCoreAuth } from '@core/auth';
 *   providers: [provideCoreAuth(), ...]
 */
export { AuthFacade } from "@core/services/auth.facade";
export { authGuard } from "@core/guards/auth.guard";
export { guestGuard } from "@core/guards/guest.guard";
export { passwordRecoveryGuard } from "@core/guards/password-recovery.guard";
export { roleGuard } from "@core/guards/role.guard";
export { HasRoleDirective } from "@core/directives/has-role.directive";
export { authInterceptor } from "@core/interceptors/auth.interceptor";
export { provideCoreAuth } from "./provide-core-auth";
