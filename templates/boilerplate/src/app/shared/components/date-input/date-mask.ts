/**
 * Máscara dd/mm/aaaa al tipear. Función pura: decide qué hacer con una tecla dado el
 * texto y la selección del input, sin tocar el DOM. La aplica `app-date-input`.
 */

const NAVIGATION_KEYS = ['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
/** dd + mm + aaaa. */
const MAX_DIGITS = 8;
/** Posiciones donde va una barra: después del día y del mes. */
const SLASH_POSITIONS = [2, 5];

export type DateMaskResult = 'allow' | 'block' | { value: string; caret: number };

/**
 * @param value texto actual del input
 * @param start inicio de la selección (o posición del cursor)
 * @param end fin de la selección
 * @param key `KeyboardEvent.key`
 */
export function nextDateMaskInput(value: string, start: number, end: number, key: string): DateMaskResult {
  if (NAVIGATION_KEYS.includes(key)) return 'allow';
  if (key === '/') return SLASH_POSITIONS.includes(start) ? 'allow' : 'block';
  if (!/^\d$/.test(key)) return 'block';

  const digits = value.replace(/\D/g, '').length;
  const selectedDigits = value.slice(start, end).replace(/\D/g, '').length;
  if (digits - selectedDigits >= MAX_DIGITS) return 'block';

  // Posición del cursor después de escribir esta tecla sobre la selección.
  const caret = start + 1;
  if (SLASH_POSITIONS.includes(caret) && value[end] !== '/') {
    return { value: value.slice(0, start) + key + '/' + value.slice(end), caret: caret + 1 };
  }
  return 'allow';
}
