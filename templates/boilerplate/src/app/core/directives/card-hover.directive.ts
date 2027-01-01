import {
  Directive,
  DestroyRef,
  ElementRef,
  inject,
  afterNextRender,
} from '@angular/core';
import { MotionService } from '@core/services/motion.service';

/**
 * Aplica el efecto hover de card: sombra elevada + y: -2px al hacer hover.
 * Usa tokens del design system (`--card-shadow-hover`, `--border-strong`).
 * Respeta `prefers-reduced-motion` vía MotionService.
 *
 * Aplicar sobre cualquier elemento `.card` para consistencia visual automática,
 * sin necesidad de inyectar MotionService en cada componente.
 *
 * @example
 * <div class="card" appCardHover>
 *   <h3>KPI Title</h3>
 * </div>
 */
@Directive({
  selector: '[appCardHover]',
  standalone: true,
})
export class CardHoverDirective {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly motion = inject(MotionService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const cleanup = this.motion.addCardHover(this.el.nativeElement);
      this.destroyRef.onDestroy(() => cleanup?.());
    });
  }
}
