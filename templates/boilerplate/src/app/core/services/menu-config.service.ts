import { Injectable, computed, inject } from '@angular/core';
import { AuthFacade } from '@core/services/auth.facade';

/** Item de navegación lateral. `icon` es el nombre kebab-case de Lucide. */
export interface NavItem {
  label: string;
  /** Nombre kebab-case de lucide.dev (ej: 'layout-dashboard', 'settings') */
  icon: string;
  routerLink: string;
  /** Título bajo el que se agrupa. Las opciones con la misma `section` van juntas. */
  section?: string;
}

/**
 * MenuConfigService - Configuración del menú de navegación lateral.
 *
 * Para añadir rutas: agrega un NavItem a la lista.
 * Con muchas pantallas, dales una `section` ('Ventas', 'Configuración') y el menú las agrupa.
 * Íconos: usa el nombre kebab-case de lucide.dev.
 * Los íconos deben estar registrados en LucideAngularModule.pick() en app.config.ts.
 */
@Injectable({
  providedIn: 'root',
})
export class MenuConfigService {
  private readonly auth = inject(AuthFacade);

  readonly menuItems = computed<NavItem[]>(() => {
    const esAdmin = this.auth.currentUser()?.role === 'admin';
    return [
      {
        label: 'Inicio',
        icon: 'layout-dashboard',
        routerLink: '/app/dashboard',
      },
      // Su ruta tiene `roleGuard('admin')`: a los demás el menú no les ofrece una puerta cerrada.
      ...(esAdmin ? [{ label: 'Historial', icon: 'history', routerLink: '/app/historial' }] : []),
      // TODO: Añade tus rutas de feature aquí
      // Sólo va en el menú lo que TIENE ruta en app.routes.ts. Este archivo
      // nacía con una entrada a /app/settings que nunca existió: el usuario
      // hacía clic y caía en el not-found. NAV-01 ahora lo bloquea.
      //
      // Para agregar una sección: primero su ruta, después su NavItem.
    ];
  });
}
