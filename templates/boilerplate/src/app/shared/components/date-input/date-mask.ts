/**
 * Máscara dd/mm/aaaa al tipear. Función pura: decide qué hacer con una tecla dado el
 * texto y la selección del input, sin tocar el DOM. La aplica `app-date-input`.
 */
import { monthDays } from '@core/utils/app-time.utils';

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
  // «Backspace», «Enter», «ArrowLeft»…: no escriben nada.
  if (key.length > 1) return 'allow';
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

/**
 * Las barras en un texto que entró sin pasar por las teclas: pegado, autocompletado o escrito con el
 * teclado de un celular, que no avisa qué tecla fue. Entiende también `2026-03-15`.
 */
export function maskDateText(text: string): string {
  const iso = /^\s*(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;

  const clean = text.replace(/[.-]/g, '/').replace(/[^\d/]/g, '');
  // «1/3/2026»: ya trae sus barras, en otro lugar.
  if (!/^\d{2}(\/?\d{2}(\/?\d*)?|\/?\d?)$/.test(clean)) return clean.slice(0, 10);

  const digits = clean.replace(/\D/g, '');
  const day = `${digits.slice(0, 2)}/`;
  return digits.length < 4 ? day + digits.slice(2) : `${day}${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
}

/** `dd/mm/aaaa` → `aaaa-mm-dd`, o `null` si está a medio escribir o ese día no existe. */
export function parseDateText(text: string): string | null {
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!parts) return null;
  const [day, month, year] = parts.slice(1).map(Number);
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > monthDays(year, month)) return null;
  return `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
}

/** `aaaa-mm-dd` → `dd/mm/aaaa`. */
export function dateToText(iso: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : '';
}
