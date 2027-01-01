import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmModalComponent } from './layout/confirm-modal.component';
import { ToastsComponent } from './layout/toasts.component';

/**
 * AppComponent — raíz de la aplicación.
 *
 * Solo renderiza el router outlet y lo que cualquier pantalla puede abrir desde un servicio: los
 * avisos (`ToastService`) y la pregunta de confirmación (`ConfirmModalService`).
 * El layout (sidebar + topbar) vive en AppShellComponent,
 * que se carga únicamente para rutas protegidas (/app/**).
 */
@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, ToastsComponent, ConfirmModalComponent],
  template: `
    <router-outlet />
    <app-toasts />
    <app-confirm-modal />
  `,
})
export class AppComponent {}
