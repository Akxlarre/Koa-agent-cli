import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { HistorialFacade } from '@core/facades/historial.facade';
import type { Cambio } from '@core/models/ui/historial.model';
import { LayoutDrawerFacadeService } from '@core/services/layout-drawer.facade.service';
import { DrawerFormComponent } from '@shared/components/drawer-form/drawer-form.component';
import { AppDatePipe } from '@shared/pipes/app-date.pipe';

/** Un cambio completo, en el panel lateral: quién, cuándo y cada dato con lo que había y lo que quedó. */
@Component({
  selector: 'app-historial-detalle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DrawerFormComponent, AppDatePipe],
  template: `
    @let c = cambio();
    <app-drawer-form>
      <p class="text-sm text-text-secondary">
        {{ c.quien }} {{ verbo[c.accion] }} el
        <time [attr.datetime]="c.cuando">{{
          c.cuando | appDate: "dd/MM/yyyy 'a las' HH:mm:ss"
        }}</time>.
      </p>

      <dl class="mt-4 flex flex-col">
        @for (campo of c.campos; track $index) {
          <div class="border-t border-border-subtle py-3">
            <dt class="micro-label">{{ campo.nombre }}</dt>
            @if (campo.antes !== null) {
              <dd class="mt-1 text-sm wrap-anywhere text-text-muted">
                @if (campo.despues !== null) {
                  <span>Antes: </span>
                }
                {{ campo.antes }}
              </dd>
            }
            @if (campo.despues !== null) {
              <dd class="mt-1 text-sm wrap-anywhere text-text-primary">
                @if (campo.antes !== null) {
                  <span class="text-text-muted">Después: </span>
                }
                {{ campo.despues }}
              </dd>
            }
          </div>
        }
      </dl>

      <ng-container ngProjectAs="[drawer-form-footer]">
        <button
          type="button"
          class="btn-secondary"
          data-llm-action="ver-registro-completo"
          (click)="verRegistro()"
        >
          Ver todo lo de este registro
        </button>
      </ng-container>
    </app-drawer-form>
  `,
})
export class HistorialDetalleComponent {
  private readonly facade = inject(HistorialFacade);
  private readonly drawer = inject(LayoutDrawerFacadeService);

  readonly cambio = input.required<Cambio>();

  protected readonly verbo = { INSERT: 'lo creó', UPDATE: 'lo cambió', DELETE: 'lo borró' };

  protected verRegistro(): void {
    this.facade.verRegistro(this.cambio());
    this.drawer.close();
  }
}
