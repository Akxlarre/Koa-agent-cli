/**
 * Tamaño del panel lateral del layout (el drawer) según el ancho de la ventana.
 *
 * Lo usan la animación de entrada y cualquier ajuste posterior, para que los dos
 * calculen lo mismo: antes el 45 % y el piso de 400 px vivían como números sueltos
 * dentro del servicio de animaciones.
 */

/** Bajo este ancho de ventana el panel ocupa la pantalla completa. */
export const LAYOUT_DRAWER_MOBILE_BREAKPOINT = 768;

/** Fracción del viewport que ocupa el panel en escritorio, salvo ancho fijo. */
export const LAYOUT_DRAWER_DESKTOP_RATIO = 0.45;

/** Ancho mínimo del panel en escritorio. */
export const LAYOUT_DRAWER_MIN_WIDTH = 400;

export function isLayoutDrawerMobile(viewportWidth: number): boolean {
  return viewportWidth < LAYOUT_DRAWER_MOBILE_BREAKPOINT;
}

/**
 * Ancho del panel en escritorio: el fijo que pidió el panel al abrirse, o el 45 % de
 * la ventana con un piso de 400 px.
 */
export function layoutDrawerDesktopWidth(viewportWidth: number, widthOverride?: number): number {
  return widthOverride ?? Math.max(LAYOUT_DRAWER_MIN_WIDTH, viewportWidth * LAYOUT_DRAWER_DESKTOP_RATIO);
}
