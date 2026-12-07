import { AppDatePipe } from './app-date.pipe';
import { createAppTime, APP_TIME_ZONE } from '@core/utils/app-time.utils';

describe('AppDatePipe', () => {
  const pipe = new AppDatePipe();
  const app = createAppTime(APP_TIME_ZONE);

  it('formatea con la zona del negocio, igual que formatAppPattern', () => {
    const instant = '2026-10-07T03:30:15.000Z';
    expect(pipe.transform(instant, 'dd/MM/yyyy HH:mm')).toBe(
      app.formatPattern(instant, 'dd/MM/yyyy HH:mm'),
    );
  });

  it('acepta un timestamp numérico', () => {
    const ms = Date.parse('2026-10-07T03:30:15.000Z');
    expect(pipe.transform(ms, 'yyyy-MM-dd')).toBe(app.formatPattern(new Date(ms), 'yyyy-MM-dd'));
  });

  it('una fecha pura no se desplaza', () => {
    expect(pipe.transform('2026-10-06')).toBe('06/10/2026');
  });

  it.each([null, undefined, ''])('%s → null, para componer con ?? "—"', (value) => {
    expect(pipe.transform(value)).toBeNull();
  });
});
