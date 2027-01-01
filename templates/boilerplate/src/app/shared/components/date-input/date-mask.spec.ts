import { dateToText, maskDateText, nextDateMaskInput, parseDateText } from './date-mask';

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

describe('maskDateText', () => {
  it.each([
    ['15', '15/'],
    ['150', '15/0'],
    ['1503', '15/03/'],
    ['15/03', '15/03/'],
    ['15032026', '15/03/2026'],
    ['15/03/20261', '15/03/2026'],
    ['2026-03-15', '15/03/2026'],
    ['15-03-2026', '15/03/2026'],
    ['1/3/2026', '1/3/2026'],
    ['1', '1'],
    ['abc', ''],
  ])('«%s» queda «%s»', (text, expected) => {
    expect(maskDateText(text)).toBe(expected);
  });
});

describe('parseDateText', () => {
  it('solo acepta un día que existe, con el año entero', () => {
    expect(parseDateText('1/3/2026')).toBe('2026-03-01');
    expect(parseDateText('29/02/2028')).toBe('2028-02-29');
    for (const text of ['29/02/2026', '31/04/2026', '00/01/2026', '01/13/2026', '01/01/0026', '15/03/20', '']) {
      expect(parseDateText(text), text).toBeNull();
    }
  });

  it('es la vuelta de dateToText', () => {
    expect(parseDateText(dateToText('2026-03-10'))).toBe('2026-03-10');
    expect(dateToText('')).toBe('');
  });
});
