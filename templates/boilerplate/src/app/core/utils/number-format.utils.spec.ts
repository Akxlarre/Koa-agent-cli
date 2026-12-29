import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { formatCount } from './number-format.utils';

describe('formatCount', () => {
  beforeAll(() => registerLocaleData(localeEs));

  it('separa los miles, también con cuatro cifras', () => {
    expect(formatCount(24819, 'es')).toBe('24.819');
    expect(formatCount(1204, 'es')).toBe('1.204');
  });

  it('muestra un decimal cuando el número los tiene', () => {
    expect(formatCount(4.7, 'es')).toBe('4,7');
    expect(formatCount(4, 'es')).toBe('4');
  });

  it('los pasos de una animación llevan los mismos decimales que el valor final', () => {
    expect(formatCount(2, 'es', 4.7)).toBe('2,0');
    expect(formatCount(812.33, 'es', 1204)).toBe('812');
  });
});
