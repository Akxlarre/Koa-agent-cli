import { Injectable, signal } from '@angular/core';
import {
  type ColorMode,
  paintColorMode,
  readColorMode,
  storeColorMode,
} from '@core/utils/color-mode.utils';

export type { ColorMode };

/**
 * ThemeService - Modo claro/oscuro
 *
 * El modo oscuro es el atributo [data-mode='dark'] en el documentElement: los colores los cambia el
 * CSS, con su propia transición.
 *
 * Uso:
 * ```typescript
 * protected readonly theme = inject(ThemeService);
 *
 * this.theme.toggleColorMode();        // el botón de la barra
 * this.theme.setColorMode('system');   // Ajustes
 * ```
 */
@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly _mode = signal<ColorMode>(readColorMode());
  private readonly _darkMode = signal(paintColorMode(this._mode()));

  /** Lo que eligió la persona: 'light' (por defecto), 'dark' o 'system'. */
  readonly mode = this._mode.asReadonly();
  /** Lo que se ve: con `mode` en 'system', lo decide el equipo. */
  readonly darkMode = this._darkMode.asReadonly();

  constructor() {
    if (typeof window === 'undefined') return;
    window
      .matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', () => this.paint());
  }

  setColorMode(mode: ColorMode): void {
    this._mode.set(mode);
    storeColorMode(mode);
    this.paint();
  }

  /** De claro a oscuro y al revés. Seguir al equipo se elige con `setColorMode('system')`. */
  toggleColorMode(): void {
    this.setColorMode(this.darkMode() ? 'light' : 'dark');
  }

  private paint(): void {
    this._darkMode.set(paintColorMode(this._mode()));
  }
}
