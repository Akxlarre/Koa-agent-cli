import {
  Directive,
  ElementRef,
  inject,
  afterNextRender,
} from '@angular/core';
import { MotionService } from '@core/services/motion.service';

/**
 * Animación de entrada automática para elementos que aparecen condicionalmente.
 * Usa `animateSkeletonToContent` para fade + slide suave cuando el elemento se crea.
 * Respeta `prefers-reduced-motion` vía el servicio.
 */
@Directive({
  selector: '[appAnimateIn]',
  standalone: true,
})
export class AnimateInDirective {
  private el = inject(ElementRef<HTMLElement>);
  private motion = inject(MotionService);

  constructor() {
    // Esperar al siguiente frame para asegurar que el elemento está en el DOM y renderizado
    afterNextRender(() => {
      this.motion.animateSkeletonToContent(this.el.nativeElement);
    });
  }
}
