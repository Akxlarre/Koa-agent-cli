import { Directive, ElementRef, Injector, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

const withoutQuery = (url: string) => url.split(/[?#]/)[0];

/**
 * PageScrollDirective — el scroll de la página cuando el que scrollea es un elemento.
 *
 * El navegador, y `withInMemoryScrolling()` de Angular, solo recuerdan el scroll de la ventana. En
 * el shell scrollea la zona de contenido, que además es la misma para todas las pantallas: sin esto,
 * la pantalla nueva aparece a la altura en que quedó la anterior.
 *
 * - Pantalla nueva: empieza arriba.
 * - «Atrás» y «Adelante»: vuelve a donde estaba.
 * - Cambian solo los `?filtros`: no se mueve.
 *
 * Va en el elemento con `overflow-y-auto` que envuelve al `<router-outlet>`.
 */
@Directive({
  selector: '[appPageScroll]',
  standalone: true,
})
export class PageScrollDirective {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  constructor() {
    /** Dónde quedó cada pantalla, por el id de la navegación que la abrió. */
    const positions = new Map<number, number>();
    let shown = 0;
    let leaving = '';
    let restored: number | undefined;

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        positions.set(shown, this.el.scrollTop);
        leaving = this.router.url;
        restored = event.restoredState ? positions.get(event.restoredState.navigationId) : undefined;
      } else if (event instanceof NavigationEnd) {
        shown = event.id;
        if (withoutQuery(event.urlAfterRedirects) !== withoutQuery(leaving)) this.scrollTo(restored ?? 0);
      }
    });
  }

  /** Después de pintar: antes, el contenido nuevo todavía no tiene alto. */
  private scrollTo(top: number): void {
    afterNextRender(
      {
        write: () => {
          this.el.scrollTop = top;
        },
      },
      { injector: this.injector },
    );
  }
}
