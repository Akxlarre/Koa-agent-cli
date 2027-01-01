import {
  Directive,
  ElementRef,
  DestroyRef,
  inject,
  output,
  input,
} from '@angular/core';

/** Un menú o una lista que se abrió por encima, aunque esté fuera del host: elegir ahí no es salir. */
const FLOATING_PANELS =
  '.floating-panel, .p-overlay, .p-datepicker-panel, .p-popover, .p-menu-overlay, .p-tieredmenu-overlay';

/**
 * Emite `clickOutside` cuando el usuario hace clic fuera del elemento host.
 * Útil para cerrar panels, dropdowns y menús custom sin depender de PrimeNG.
 *
 * Soporta activación condicional con `clickOutsideEnabled` para evitar
 * registrar listeners cuando el panel está cerrado.
 *
 * Si el botón que abre el panel está fuera del host, pásalo en `clickOutsideExclude`: sin eso, el
 * clic que quiere cerrar lo cierra y el botón lo vuelve a abrir.
 *
 * @example
 * <button type="button" data-export-toggle (click)="open.set(!open())">Exportar</button>
 * <div
 *   class="card"
 *   appClickOutside
 *   clickOutsideExclude="[data-export-toggle]"
 *   [clickOutsideEnabled]="open()"
 *   (clickOutside)="open.set(false)"
 * ></div>
 */
@Directive({
  selector: '[appClickOutside]',
  standalone: true,
})
export class ClickOutsideDirective {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);

  /** Activa o desactiva el listener. Pasar `panelOpen()` para no escuchar en cerrado. */
  readonly clickOutsideEnabled = input<boolean>(true);

  /** Selector CSS de lo que tampoco cuenta como «afuera». */
  readonly clickOutsideExclude = input<string>('');

  /** Emite cuando se detecta un clic fuera del host. */
  readonly clickOutside = output<void>();

  private readonly listener = (event: MouseEvent) => {
    if (!this.clickOutsideEnabled()) return;
    const target = event.target as Element;
    if (this.el.nativeElement.contains(target)) return;
    const inside = [FLOATING_PANELS, this.clickOutsideExclude()].filter(Boolean).join(', ');
    if (!target.closest(inside)) this.clickOutside.emit();
  };

  constructor() {
    // capture:true intercepta antes que los listeners internos del panel
    document.addEventListener('click', this.listener, true);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('click', this.listener, true);
    });
  }
}
