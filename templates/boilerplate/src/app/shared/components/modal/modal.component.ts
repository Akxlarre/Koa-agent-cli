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
import { MotionService } from '@core/services/motion.service';
import { IconComponent } from '../icon/icon.component';

const WIDTH = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-3xl' } as const;
let nextId = 0;

/**
 * ModalComponent — un cuadro en el centro de la pantalla, para mostrar algo que hay que cerrar antes de
 * seguir.
 *
 * Para un formulario está el panel lateral (`app-drawer-form`), y para preguntar «¿seguro?»,
 * `ConfirmModalService`. Se usa igual que `app-drawer`: `closed` avisa cuando terminó de salir, y ahí la
 * página pone `isOpen` en `false`.
 *
 * @example
 * <app-modal title="Comprobante" [isOpen]="open()" [hasFooter]="true" (closed)="open.set(false)">
 *   …
 *   <ng-container ngProjectAs="[modal-footer]">
 *     <button type="button" class="btn-primary">Descargar</button>
 *   </ng-container>
 * </app-modal>
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, ModalFocusDirective, ModalOverlayDirective],
  template: `
    <div [appModalOverlay]="isOpen()">
      @if (isOpen()) {
        <div
          #backdrop
          class="fixed inset-0 bg-[var(--overlay-backdrop)]"
          aria-hidden="true"
        ></div>
        <div class="fixed inset-0 flex items-center justify-center p-4" (mousedown)="onOutside($event)">
          <div
            #panel
            class="flex max-h-full w-full flex-col rounded-xl bg-surface shadow-lg outline-none"
            [class]="width[size()]"
            role="dialog"
            aria-modal="true"
            [attr.aria-labelledby]="titleId"
            appModalFocus
            (keydown.escape)="onEscape($event)"
          >
            <header class="flex shrink-0 items-center justify-between gap-4 px-6 pb-4 pt-5">
              <h2 [id]="titleId" class="m-0 text-lg font-semibold text-text-primary">{{ title() }}</h2>
              <button
                type="button"
                class="btn-icon -mr-2"
                aria-label="Cerrar"
                data-llm-action="close-modal"
                (click)="close()"
              >
                <app-icon name="x" [size]="20" [ariaHidden]="true" />
              </button>
            </header>
            <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
              <ng-content />
            </div>
            @if (hasFooter()) {
              <footer class="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border-subtle px-6 py-4">
                <ng-content select="[modal-footer]" />
              </footer>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class ModalComponent {
  readonly isOpen = input.required<boolean>();
  readonly title = input.required<string>();
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly hasFooter = input<boolean>(false);

  /** Terminó de salir. */
  readonly closed = output<void>();

  protected readonly width = WIDTH;
  protected readonly titleId = `modal-title-${nextId++}`;

  private readonly backdrop = viewChild<ElementRef<HTMLElement>>('backdrop');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly motion = inject(MotionService);

  /** Está saliendo. Si la página lo cierra o lo reabre antes de que termine, esa salida ya no cuenta. */
  private leaving = false;

  constructor() {
    effect(() => {
      const backdrop = this.backdrop()?.nativeElement;
      const panel = this.panel()?.nativeElement;
      this.leaving = false;
      if (backdrop && panel) this.motion.animateModalEnter(backdrop, panel);
    });
    inject(DestroyRef).onDestroy(() => (this.leaving = false));
  }

  close(): void {
    const backdrop = this.backdrop()?.nativeElement;
    const panel = this.panel()?.nativeElement;
    if (!backdrop || !panel || this.leaving) return;
    this.leaving = true;
    this.motion.animateModalLeave(backdrop, panel, () => {
      if (this.leaving) this.closed.emit();
    });
  }

  /** Con `mousedown` y no `click`: marcar un texto de adentro y soltar afuera no lo cierra. */
  protected onOutside(event: Event): void {
    if (event.target === event.currentTarget) this.close();
  }

  /** Escape cierra solo lo que está arriba: no sigue hacia lo de atrás. */
  protected onEscape(event: Event): void {
    if (event.defaultPrevented) return;
    event.stopPropagation();
    this.close();
  }
}
