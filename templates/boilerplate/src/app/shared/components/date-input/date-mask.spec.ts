import { nextDateMaskInput } from './date-mask';

describe('nextDateMaskInput', () => {
  it('deja pasar teclas de navegación y borrado', () => {
    expect(nextDateMaskInput('12/', 3, 3, 'Backspace')).toBe('allow');
    expect(nextDateMaskInput('12/', 3, 3, 'Tab')).toBe('allow');
  });

  it('bloquea lo que no es dígito', () => {
    expect(nextDateMaskInput('', 0, 0, 'a')).toBe('block');
    expect(nextDateMaskInput('1', 1, 1, '-')).toBe('block');
  });

  it('pone la barra sola después del día y del mes', () => {
    expect(nextDateMaskInput('1', 1, 1, '5')).toEqual({ value: '15/', caret: 3 });
    expect(nextDateMaskInput('15/0', 4, 4, '6')).toEqual({ value: '15/06/', caret: 6 });
  });

  it('una barra tipeada a mano solo entra donde corresponde', () => {
    expect(nextDateMaskInput('15', 2, 2, '/')).toBe('allow');
    expect(nextDateMaskInput('1', 1, 1, '/')).toBe('block');
  });

  it('no pasa de 8 dígitos, salvo reemplazando una selección', () => {
    expect(nextDateMaskInput('15/06/2026', 10, 10, '1')).toBe('block');
    expect(nextDateMaskInput('15/06/2026', 6, 10, '1')).toBe('allow');
  });

  it('dentro del año escribe normal', () => {
    expect(nextDateMaskInput('15/06/20', 8, 8, '2')).toBe('allow');
  });

  it('no duplica la barra si ya está a la derecha del cursor', () => {
    expect(nextDateMaskInput('1/06/2026', 1, 1, '5')).toBe('allow');
  });
});
