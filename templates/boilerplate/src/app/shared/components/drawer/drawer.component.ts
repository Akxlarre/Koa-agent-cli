import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { ModalFocusDirective } from '@core/directives/modal-focus.directive';
import { ModalOverlayDirective } from '@core/directives/modal-overlay.directive';
import { PressFeedbackDirective } from '@core/directives/press-feedback.directive';
import { GsapAnimationsService } from '@core/services/gsap-animations.service';
import { IconComponent } from '../icon/icon.component';

/**
 * DrawerComponent — panel lateral para ver un detalle o editar sin salir de la página.
 *
 * Tapa la pantalla entera, con la barra y el menú. El foco entra al abrir (al botón de cerrar, o al
 * control que tenga `data-modal-autofocus`) y vuelve a donde estaba al cerrar.
 *
 * `closed` avisa cuando el panel terminó de salir: ahí la página pone `isOpen` en `false`. También
 * puede ponerlo por su cuenta, por ejemplo después de guardar.
 */
@Component({
  selector: 'app-drawer',
  standalone: true,
  imports: [IconComponent, ModalFocusDirective, ModalOverlayDirective, PressFeedbackDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [appModalOverlay]="isOpen()">
      @if (isOpen()) {
        <!-- Backdrop (overlay) -->
        <div
          #backdrop
          class="fixed inset-0 z-40 bg-[var(--overlay-backdrop)] backdrop-blur-xs"
          (click)="close()"
          aria-hidden="true"
        ></div>

        <!-- Drawer Panel -->
        <div
          #panel
          data-drawer-panel
          class="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-surface shadow-2xl outline-none md:w-1/2"
          role="dialog"
          aria-modal="true"
          [attr.aria-labelledby]="titleId"
          appModalFocus
          (keydown.escape)="onEscape($event)"
        >
          <!-- Header -->
          <header class="flex shrink-0 items-center justify-between border-b border-border-subtle px-6 py-4">
            <div class="flex items-center gap-3">
              @if (icon(); as name) {
                <div
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-brand"
                  style="background: var(--color-primary-tint);"
                >
                  <app-icon [name]="name" [size]="18" />
                </div>
              }
              <h2 [id]="titleId" class="m-0 text-lg font-semibold text-text-primary">{{ title() }}</h2>
            </div>
            <button
              type="button"
              appPressFeedback
              (click)="close()"
              class="tap-area flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-text-muted transition-colors hover:bg-subtle hover:text-text-primary"
              aria-label="Cerrar panel"
              data-llm-action="close-drawer"
            >
              <app-icon name="x" [size]="20" />
            </button>
          </header>

          <!-- Body -->
          <div class="flex-1 overflow-y-auto px-6 py-6">
            <ng-content></ng-content>
          </div>

          <!-- Footer (opcional via select) -->
          @if (hasFooter()) {
            <footer class="shrink-0 border-t border-border-subtle bg-elevated px-6 py-4">
              <ng-content select="[drawer-footer]"></ng-content>
            </footer>
          }
        </div>
      }
    </div>
  `,
})
export class DrawerComponent {
  // Inputs
  readonly isOpen = input.required<boolean>();
  readonly title = input.required<string>();
  readonly icon = input<string>();
  readonly hasFooter = input<boolean>(false);

  // Outputs
  readonly closed = output<void>();

  // ElementRefs for GSAP
  private readonly backdropEl = viewChild<ElementRef<HTMLElement>>('backdrop');
  private readonly panelEl = viewChild<ElementRef<HTMLElement>>('panel');

  private readonly gsap = inject(GsapAnimationsService);

  /** Está saliendo. Si la página lo cierra o lo reabre antes de que termine, esa salida ya no cuenta. */
  private leaving = false;

  // A11y ID
  readonly titleId = `drawer-title-${Math.random().toString(36).substring(2, 9)}`;

  constructor() {
    effect(() => {
      const backdrop = this.backdropEl()?.nativeElement;
      const panel = this.panelEl()?.nativeElement;
      this.leaving = false;
      if (backdrop && panel) this.gsap.animateDrawerEnter(backdrop, panel);
    });
    inject(DestroyRef).onDestroy(() => (this.leaving = false));
  }

  close(): void {
    const backdrop = this.backdropEl()?.nativeElement;
    const panel = this.panelEl()?.nativeElement;
    if (!backdrop || !panel || this.leaving) return;
    this.leaving = true;
    this.gsap.animateDrawerLeave(backdrop, panel, () => {
      if (this.leaving) this.closed.emit();
    });
  }

  /** Escape cierra solo lo que está arriba: no sigue hacia lo de atrás ni pisa a un select abierto. */
  protected onEscape(event: Event): void {
    if (event.defaultPrevented) return;
    event.stopPropagation();
    this.close();
  }
}
