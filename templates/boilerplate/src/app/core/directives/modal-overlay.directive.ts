import { DestroyRef, Directive, ElementRef, effect, inject, input } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { ModalOverlayService } from '@core/services/modal-overlay.service';

/**
 * Mientras `appModalOverlay` es `true`, saca el host de la página y lo pone al final del `<body>`.
 *
 * Hace falta porque la hoja del contenido tiene su propia capa: un `fixed inset-0 z-50` escrito en una
 * página queda igual debajo de la barra de arriba y del menú, que están fuera de ella.
 *
 * Va en un elemento fijo, con el `@if` adentro:
 *
 * @example
 * <div [appModalOverlay]="open()">
 *   @if (open()) {
 *     <div class="fixed inset-0 …" role="dialog" aria-modal="true" appModalFocus>…</div>
 *   }
 * </div>
 */
@Directive({
  selector: '[appModalOverlay]',
  standalone: true,
})
export class ModalOverlayDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly overlay = inject(ModalOverlayService);
  private readonly doc = inject(DOCUMENT);

  /** `true` mientras el modal está abierto. */
  readonly appModalOverlay = input<boolean>(false);

  /** Queda donde estaba el host, para devolverlo ahí al cerrar. */
  private readonly place = this.doc.createComment('modal');
  private wrapper: HTMLElement | null = null;

  constructor() {
    effect(() => {
      if (this.appModalOverlay()) this.moveOut(this.overlay.container() ?? this.doc.body);
      else this.moveBack();
    });
    // Angular borra la página, no lo que está en el <body>: sin esto, salir con el modal abierto
    // lo deja encima de la pantalla siguiente.
    inject(DestroyRef).onDestroy(() => this.moveBack());
  }

  private moveOut(container: HTMLElement): void {
    if (this.wrapper) return;
    this.host.replaceWith(this.place);
    // Los estilos están en styles.scss: a un elemento creado acá no lo alcanzan los del componente.
    this.wrapper = this.doc.createElement('div');
    this.wrapper.className = 'modal-overlay__wrapper';
    this.wrapper.appendChild(this.host);
    container.appendChild(this.wrapper);
    this.doc.body.classList.add('modal-open');
  }

  private moveBack(): void {
    if (!this.wrapper) return;
    this.place.replaceWith(this.host);
    this.wrapper.remove();
    this.wrapper = null;
    // Con otro modal todavía abierto, el fondo sigue sin scroll.
    if (!this.doc.querySelector('.modal-overlay__wrapper')) this.doc.body.classList.remove('modal-open');
  }
}
