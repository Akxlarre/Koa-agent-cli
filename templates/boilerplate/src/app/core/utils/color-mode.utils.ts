export type ColorMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'app-color-mode';
const MODES: readonly ColorMode[] = ['light', 'dark', 'system'];

/**
 * El modo que la persona eligió, o `light`. Un valor fuera de la lista se descarta: otro script pudo
 * escribir en `localStorage`. Con el almacenamiento bloqueado, leerlo lanza.
 */
export function readColorMode(): ColorMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return MODES.find((mode) => mode === saved) ?? 'light';
  } catch {
    return 'light';
  }
}

export function storeColorMode(mode: ColorMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Sin almacenamiento, el modo dura lo que dure la página.
  }
}

/** Pone el modo en `<html>`, que es donde lo buscan los estilos y PrimeNG. Devuelve si quedó oscuro. */
export function paintColorMode(mode: ColorMode): boolean {
  if (typeof document === 'undefined') return false;
  const dark =
    mode === 'dark' ||
    (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.setAttribute('data-mode', 'dark');
  else document.documentElement.removeAttribute('data-mode');
  return dark;
}
