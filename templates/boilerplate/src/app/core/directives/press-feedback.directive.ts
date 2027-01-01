import {
  Directive,
  ElementRef,
  DestroyRef,
  inject,
  input,
  afterNextRender,
} from '@angular/core';
import { MotionService } from '@core/services/motion.service';

/**
 * Feedback al pasar y apretar sobre cualquier elemento.
 * Respeta `prefers-reduced-motion` vía MotionService.
 *
 * Modos:
 * - `'full'` (default): hover (scale 1.02, y: -1) + press (scale 0.98)
 * - `'press'`: solo press, sin hover — para un botón que ya tiene hover por CSS
 *
 * @example
 * <div appPressFeedback>Elemento con hover + press</div>
 * <button type="button" class="btn-primary" appPressFeedback="press">Solo press</button>
 */
@Directive({
  selector: '[appPressFeedback]',
  standalone: true,
})
export class PressFeedbackDirective {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly motion = inject(MotionService);
  private readonly destroyRef = inject(DestroyRef);

  /** 'press' = solo press; cualquier otro valor o vacío = full (hover + press) */
  readonly appPressFeedback = input<string>('full');

  constructor() {
    afterNextRender(() => {
      const mode = this.appPressFeedback() === 'press' ? 'press' : 'full';
      const cleanup =
        mode === 'press'
          ? this.motion.addPressFeedback(this.el.nativeElement)
          : this.motion.addInteractiveFeedback(this.el.nativeElement);

      // Defensivo: si el servicio está mockeado sin honrar el contrato
      // (los métodos add* devuelven una función de cleanup), destruir la vista
      // lanzaría "cleanup is not a function" y tumbaría el test entero.
      if (typeof cleanup === 'function') {
        this.destroyRef.onDestroy(cleanup);
      }
    });
  }
}
