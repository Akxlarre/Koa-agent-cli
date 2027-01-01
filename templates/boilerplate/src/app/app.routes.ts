import { Routes } from '@angular/router';
import { authGuard } from '@core/guards/auth.guard';
import { drawerChangesGuard } from '@core/guards/drawer-changes.guard';
import { guestGuard } from '@core/guards/guest.guard';
import { passwordRecoveryGuard } from '@core/guards/password-recovery.guard';
import { roleGuard } from '@core/guards/role.guard';

/**
 * Rutas de la aplicación.
 *
 * Estructura sugerida:
 *   /           → rutas públicas (login, register, reset-password)
 *   /app        → rutas protegidas envueltas en AppShellComponent (sidebar + topbar)
 *   /app/**     → features cargadas con lazy loading
 *
 * Seguridad por rol (usar roleGuard para rutas de admin):
 *   { path: 'admin', canActivate: [roleGuard('admin')], loadComponent: ... }
 *
 * IMPORTANTE: roleGuard es defensa en el cliente. La defensa real son las
 * políticas RLS en Supabase (ver supabase/migrations/..._rls_role_protection.sql).
 */
export const routes: Routes = [
  // Rutas públicas — autenticación
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  // La abre el enlace del correo de «recuperar contraseña»
  {
    path: 'reset-password',
    canActivate: [passwordRecoveryGuard],
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password.component').then(
        (m) => m.ResetPasswordComponent,
      ),
  },

  // Rutas protegidas — envueltas en el layout AppShell
  {
    path: 'app',
    canActivate: [authGuard],
    canActivateChild: [drawerChangesGuard],
    loadComponent: () =>
      import('./layout/app-shell.component').then((m) => m.AppShellComponent),
    children: [
      // Ruta por defecto → dashboard
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      // Quién creó, cambió o borró cada registro. La base tampoco se lo da a quien no es admin.
      {
        path: 'historial',
        canActivate: [roleGuard('admin')],
        loadComponent: () =>
          import('./features/historial/historial.component').then((m) => m.HistorialComponent),
      },
      // TODO: Añade tus feature routes aquí
    ],
  },

  { path: '', redirectTo: '/login', pathMatch: 'full' },
  {
    path: '**',
    loadComponent: () =>
      import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
];

