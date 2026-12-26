import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Toast } from 'primeng/toast';
import { ConfirmModalComponent } from './layout/confirm-modal.component';

/**
 * AppComponent — raíz de la aplicación.
 *
 * Solo renderiza el router outlet y lo que cualquier pantalla puede abrir desde un servicio: el
 * toast (`ToastService`) y la pregunta de confirmación (`ConfirmModalService`).
 * El layout (sidebar + topbar) vive en AppShellComponent,
 * que se carga únicamente para rutas protegidas (/app/**).
 */
@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Toast, ConfirmModalComponent],
  template: `
    <router-outlet />
    <p-toast
      position="bottom-right"
      [breakpoints]="{ '768px': { width: 'auto', right: '1rem', left: '1rem' } }"
    />
    <app-confirm-modal />
  `,
})
export class AppComponent {}
