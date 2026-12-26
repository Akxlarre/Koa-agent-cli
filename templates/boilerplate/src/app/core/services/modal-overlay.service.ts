import { Injectable, signal } from '@angular/core';

/**
 * Dónde pone `[appModalOverlay]` los modales abiertos. Sin nada registrado es el `<body>`, que sirve
 * para casi todo; `setContainer()` es para un layout que tiene su propio elemento para eso.
 */
@Injectable({
  providedIn: 'root',
})
export class ModalOverlayService {
  private _container = signal<HTMLElement | null>(null);

  /** Contenedor registrado, o `null` para usar el `<body>`. */
  readonly container = this._container.asReadonly();

  setContainer(container: HTMLElement): void {
    this._container.set(container);
  }

  clearContainer(): void {
    this._container.set(null);
  }
}
