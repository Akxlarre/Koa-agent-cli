import { inject } from '@angular/core';
import { CanActivateChildFn } from '@angular/router';
import { LayoutDrawerService } from '@core/services/layout-drawer.service';

/**
 * Ir a otra pantalla cierra el panel del layout. Si lo que hay abierto registró una pregunta con
 * `setCloseGuard()`, se hace antes: si la respuesta es que no, el usuario se queda donde está.
 *
 * Va en la ruta del `AppShellComponent`, como `canActivateChild`. No pregunta al salir del layout:
 * ahí se va porque cerró la sesión o la perdió.
 */
export const drawerChangesGuard: CanActivateChildFn = () => inject(LayoutDrawerService).mayLeave();
