import {
  afterNextRender,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

/** Separación con el botón: la de todo lo que se abre desde un control (`--space-1`). */
const GAP = 4;

/**
 * Un panel que se abre pegado a un botón, por encima de toda la página. Lo usan `app-menu`,
 * `app-popover` y `app-select`: antes de ponerlo a mano, mira si alcanza con uno de ellos.
 *
 * Va en un elemento dentro de un `@if`: nace abierto. Queda debajo del botón, o arriba si abajo no
 * entra, y avisa por `dismissed` con Escape, un clic afuera o si el botón se mueve con el scroll.
 * Al irse, devuelve el foco al botón, salvo que la persona ya esté en otro control.
 *
 * @example
 * @if (anchor(); as button) {
 *   <div [appFloatingPanel]="button" (dismissed)="anchor.set(null)" animate.leave="is-leaving">…</div>
 * }
 */
@Directive({
  selector: '[appFloatingPanel]',
  standalone: true,
  // El navegador lo dibuja sobre todo lo demás sin sacarlo de su lugar: ningún `overflow` ni capa lo
  // tapa, y Tab sigue el orden de la página. `manual`: cuándo se cierra lo decide esta directiva.
  host: { popover: 'manual', class: 'floating-panel' },
})
export class FloatingPanelDirective {
  /** El botón que lo abre. */
  readonly appFloatingPanel = input.required<HTMLElement>();

  /** Ya está a la vista y en su lugar: el momento de llevar el foco adentro. */
  readonly shown = output<void>();

  /** Hay que cerrarlo. Lo cierra quien lo abrió. */
  readonly dismissed = output<void>();

  private readonly panel = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly doc = inject(DOCUMENT);

  constructor() {
    const listening = new AbortController();

    afterNextRender(() => {
      if (listening.signal.aborted) return;
      // Sin esa función (jsdom, un navegador anterior a 2024) queda como un panel fijo común.
      if (this.panel.showPopover) this.panel.showPopover();
      else this.panel.removeAttribute('popover');
      this.place();
      this.listen(listening.signal);
      this.shown.emit();
    });

    inject(DestroyRef).onDestroy(() => {
      listening.abort();
      if (this.focusIsOurs()) this.appFloatingPanel().focus({ preventScroll: true });
    });
  }

  private place(): void {
    const button = this.appFloatingPanel().getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height, style } = this.panel;
    const { clientWidth, clientHeight } = this.doc.documentElement;

    const below = clientHeight - button.bottom;
    const above = height + GAP > below && button.top > below;
    const fits = button.left + width <= clientWidth;

    // Arriba se ancla por abajo: si el panel se achica (una búsqueda), sigue pegado al botón.
    const roomAbove = above && height + GAP <= button.top;
    style.top = roomAbove ? 'auto' : above ? '0px' : `${button.bottom + GAP}px`;
    style.bottom = roomAbove ? `${clientHeight - button.top + GAP}px` : 'auto';
    style.left = `${fits ? button.left : Math.max(0, button.right - width)}px`;
    style.transformOrigin = above ? 'bottom' : 'top';
  }

  private listen(signal: AbortSignal): void {
    const capture = { capture: true, signal };
    const view = this.doc.defaultView;
    const openedAt = this.appFloatingPanel().getBoundingClientRect().top;

    this.doc.addEventListener('click', (event) => {
      // Al botón no: ya lo cierra él, y cerrarlo acá haría que lo vuelva a abrir.
      if (!this.owns(event.target as Node)) this.dismissed.emit();
    }, capture);

    this.doc.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.focusIsOurs()) return;
      // Cierra solo el panel, no el drawer o el modal que tenga debajo.
      event.stopPropagation();
      this.dismissed.emit();
    }, capture);

    view?.addEventListener('scroll', () => {
      const moved = this.appFloatingPanel().getBoundingClientRect().top - openedAt;
      if (Math.abs(moved) <= 1) return;
      // Al escribir adentro, el teclado del celular puede correr la página: no es irse.
      const writing = this.panel.contains(this.doc.activeElement) && this.doc.activeElement?.matches('input, textarea');
      if (writing) this.place();
      else this.dismissed.emit();
    }, capture);

    view?.addEventListener('resize', () => this.place(), { signal });
  }

  private owns(node: Node | null): boolean {
    return this.panel.contains(node) || this.appFloatingPanel().contains(node);
  }

  private focusIsOurs(): boolean {
    const active = this.doc.activeElement;
    return !active || active === this.doc.body || this.owns(active);
  }
}
