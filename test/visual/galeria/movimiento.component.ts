import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { AnimateInDirective } from '@core/directives/animate-in.directive';
import { BentoGridLayoutDirective } from '@core/directives/bento-grid-layout.directive';
import { BentoRevealDirective } from '@core/directives/bento-reveal.directive';
import { CardHoverDirective } from '@core/directives/card-hover.directive';
import { PressFeedbackDirective } from '@core/directives/press-feedback.directive';
import { ScrollRevealDirective } from '@core/directives/scroll-reveal.directive';
import { AsyncBtnComponent } from '@shared/components/async-btn/async-btn.component';
import { DrawerComponent } from '@shared/components/drawer/drawer.component';
import { ModalComponent } from '@shared/components/modal/modal.component';
import { KpiCardComponent } from '@shared/components/kpi-card/kpi-card.component';
import { SectionHeroComponent } from '@shared/components/section-hero/section-hero.component';

/** Una animación por vez: `data-caso` la arranca y `data-mide` es lo que se mueve. */
@Component({
  selector: 'app-galeria-movimiento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnimateInDirective,
    AsyncBtnComponent,
    BentoGridLayoutDirective,
    BentoRevealDirective,
    CardHoverDirective,
    DrawerComponent,
    ModalComponent,
    KpiCardComponent,
    PressFeedbackDirective,
    ScrollRevealDirective,
    SectionHeroComponent,
  ],
  template: `
    <div class="flex flex-wrap gap-2 p-4">
      @for (c of casos; track c) {
        <button type="button" class="btn-secondary" [attr.data-caso]="c" (click)="caso.set(c)">{{ c }}</button>
      }
      <button type="button" class="btn-secondary" data-caso="grilla-cambia" (click)="cambiar()">grilla-cambia</button>
      <button type="button" class="btn-secondary" data-caso="exito" (click)="exito.set(true)">exito</button>
      <button type="button" class="btn-secondary" data-caso="error" (click)="error.set(true)">error</button>
    </div>

    <!-- La grilla responde al ancho de «layoutmain», que en la app es <main>. -->
    <div class="p-8" style="height: 420px; container: layoutmain / inline-size">
      @switch (caso()) {
        @case ('grilla-entra') {
          <div class="bento-grid" appBentoReveal>
            @for (i of [1, 2, 3]; track i) {
              <div class="card bento-square p-4" data-mide>{{ i }}</div>
            }
          </div>
        }
        @case ('aparece') {
          <div class="card p-4" appAnimateIn data-mide>Contenido</div>
        }
        @case ('aparece-al-bajar') {
          <div class="card p-4" appScrollReveal data-mide>Contenido</div>
        }
        @case ('cabecera') {
          <app-section-hero title="Panel" contextLine="Lunes" data-mide />
        }
        @case ('contador') {
          <app-kpi-card [value]="1000" label="Ventas" data-mide />
        }
        @default {
          <div class="flex flex-wrap items-start gap-8">
            <div class="card w-64 p-4" appCardHover data-hover="tarjeta" data-mide="tarjeta">Tarjeta</div>
            <button type="button" class="btn-primary" appPressFeedback data-hover="boton" data-mide="boton">Botón</button>
            <button type="button" class="btn-primary" appPressFeedback="press" data-hover="boton-press" data-mide="boton-press">Press</button>
            <app-async-btn data-mide="guardar" label="Guardar" [success]="exito()" [error]="error()" />
          </div>
          <div class="bento-grid mt-8" appBentoGridLayout>
            <div class="card p-4" [class]="ancha() ? 'bento-wide' : 'bento-square'" data-mide="celda-1">1</div>
            <div class="card bento-square p-4" data-mide="celda-2">2</div>
          </div>
        }
      }
    </div>
    <app-drawer [isOpen]="caso() === 'drawer'" title="Detalle" (closed)="caso.set('')">Hola</app-drawer>
    <app-modal [isOpen]="caso() === 'modal'" title="Comprobante" (closed)="caso.set('')">Hola</app-modal>
  `,
})
export class GaleriaMovimientoComponent {
  protected readonly casos = ['grilla-entra', 'aparece', 'aparece-al-bajar', 'cabecera', 'contador', 'drawer', 'modal'];
  protected readonly caso = signal('');
  protected readonly ancha = signal(false);
  protected readonly exito = signal(false);
  protected readonly error = signal(false);
  private readonly grilla = viewChild(BentoGridLayoutDirective);

  protected cambiar(): void {
    this.grilla()?.runLayoutChange(() => this.ancha.update((v) => !v));
  }
}
