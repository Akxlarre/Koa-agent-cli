import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ConfirmModalService } from '@core/services/confirm-modal.service';
import { NotificationsService } from '@core/services/notifications.service';
import { ToastService } from '@core/services/toast.service';
import { DrawerComponent } from '@shared/components/drawer/drawer.component';
import { ModalComponent } from '@shared/components/modal/modal.component';

/** Lo que se abre por encima de la página. Va dentro del layout, con la barra y el menú. */
@Component({
  selector: 'app-galeria-abiertas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DrawerComponent, ModalComponent],
  template: `
    <div class="flex flex-wrap gap-3 p-4">
      <h1 class="w-full text-text-primary">Galería</h1>
      <button type="button" class="btn-secondary" (click)="drawer.set(true)">Abrir drawer</button>
      <button type="button" class="btn-secondary" (click)="avisar()">Mostrar avisos</button>
      <button type="button" class="btn-secondary" (click)="preguntar()">Preguntar</button>
      <button type="button" class="btn-secondary" (click)="pedirMotivo()">Pedir motivo</button>
      <button type="button" class="btn-secondary" (click)="modal.set(true)">Ver comprobante</button>
      <output>{{ respuesta() }}</output>
    </div>
    <app-drawer [isOpen]="drawer()" title="Detalle" icon="user" [hasFooter]="true" (closed)="drawer.set(false)">
      <label class="field-label" for="nombre">Nombre</label>
      <input id="nombre" class="field-input" value="Ana" />
      <ng-container ngProjectAs="[drawer-footer]">
        <button type="button" class="btn-primary">Guardar</button>
      </ng-container>
    </app-drawer>
    <app-modal [isOpen]="modal()" title="Comprobante 1042" [hasFooter]="true" (closed)="modal.set(false)">
      <p class="m-0 text-sm text-text-secondary">Pagado el 2 de marzo con transferencia.</p>
      <ng-container ngProjectAs="[modal-footer]">
        <button type="button" class="btn-primary">Descargar</button>
      </ng-container>
    </app-modal>
  `,
})
export class GaleriaAbiertasComponent {
  private readonly toast = inject(ToastService);
  private readonly preguntas = inject(ConfirmModalService);
  protected readonly drawer = signal(false);
  protected readonly modal = signal(false);
  protected readonly respuesta = signal('');

  constructor() {
    inject(NotificationsService).setNotifications([
      { id: '1', title: 'Pago recibido', message: 'Factura 1042', type: 'success', read: false, createdAt: new Date('2026-03-02T11:55:00Z') },
      { id: '2', title: 'Cuota al 85 %', message: 'El equipo está por llegar al tope', type: 'warning', read: true, createdAt: new Date('2026-03-01T09:00:00Z') },
    ]);
  }

  protected avisar(): void {
    this.toast.success('Guardado', 'Los cambios ya están');
    this.toast.error('No se pudo guardar', 'Revisa tu conexión');
    this.toast.warning('Queda poco espacio');
    this.toast.info('Hay una versión nueva');
  }

  protected async preguntar(): Promise<void> {
    const si = await this.preguntas.confirm({
      title: '¿Eliminar a Ana?',
      message: 'Se borran también sus pagos.\nNo se puede deshacer.',
      severity: 'danger',
      confirmLabel: 'Eliminar',
      cancelLabel: 'Cancelar',
    });
    this.respuesta.set(si ? 'sí' : 'no');
  }

  protected async pedirMotivo(): Promise<void> {
    const motivo = await this.preguntas.confirmWithReason({
      title: '¿Anular la factura?',
      message: 'Queda registrado quién la anuló.',
      severity: 'warn',
      confirmLabel: 'Anular',
      cancelLabel: 'Volver',
      reason: { label: 'Motivo', minLength: 5 },
    });
    this.respuesta.set(motivo ?? 'no');
  }
}
