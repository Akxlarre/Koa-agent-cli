import { describe, expect, it, vi } from 'vitest';
import {
  addDaysIso,
  addMonthsIso,
  APP_TIME_ZONE,
  calendarDateToIso,
  createAppTime,
  diffDaysIso,
  endOfMonthIso,
  isoToCalendarDate,
  mondayOfIso,
  monthDays,
  startOfMonthIso,
  todayIso,
  toAppDate,
  weekdayOfIso,
} from './app-time.utils';

/**
 * Los tests que dependen de la zona usan `createAppTime` con una zona fija, no la del
 * proyecto ni la del equipo: un test que pasa en la zona de quien lo escribió y falla en
 * CI (que corre en UTC) es el bug que este módulo existe para evitar.
 *
 * America/Havana porque su cambio de horario ocurre A MEDIANOCHE: el 8-mar-2026 el reloj
 * salta de 23:59:59 a 01:00 (ese día no tiene medianoche y dura 23 horas) y el 1-nov-2026
 * vuelve de 00:59:59 a 00:00 (la medianoche ocurre dos veces y el día dura 25). Es el peor
 * caso para cualquier cálculo de "inicio del día". UTC−5 en invierno, UTC−4 en verano.
 */
const t = createAppTime('America/Havana', 'es');
const HOUR_MS = 3_600_000;

describe('configuración', () => {
  it('la API exportada está atada a APP_TIME_ZONE, no a la zona del equipo', () => {
    const now = new Date('2026-10-07T02:30:00.000Z');
    expect(todayIso(now)).toBe(createAppTime(APP_TIME_ZONE).todayIso(now));
    expect(toAppDate(now)).toBe(createAppTime(APP_TIME_ZONE).toAppDate(now));
  });
});

describe('toAppDate — día de negocio de un instante', () => {
  it.each([
    ['2026-10-06T18:00:00.000Z', '2026-10-06', '14:00 local, control'],
    ['2026-10-07T03:30:00.000Z', '2026-10-06', '23:30 local: en UTC ya es mañana'],
    ['2026-10-07T03:59:59.999Z', '2026-10-06', 'último milisegundo del día'],
    ['2026-10-07T04:00:00.000Z', '2026-10-07', 'medianoche de verano'],
    ['2026-12-01T04:30:00.000Z', '2026-11-30', '23:30 de invierno, fin de mes'],
    ['2027-01-01T04:30:00.000Z', '2026-12-31', '23:30 del 31 de diciembre'],
    ['2026-03-08T04:59:59.999Z', '2026-03-07', 'justo antes del salto de medianoche'],
    ['2026-03-08T05:00:00.000Z', '2026-03-08', 'primer instante de un día sin medianoche'],
  ])('%s → %s (%s)', (instant, date) => {
    expect(t.toAppDate(instant)).toBe(date);
    expect(t.toAppDate(new Date(instant))).toBe(date);
  });

  it('una fecha pura se devuelve tal cual, sin desplazarse', () => {
    expect(t.toAppDate('2026-10-06')).toBe('2026-10-06');
    expect(t.toAppDate('1990-01-01')).toBe('1990-01-01');
  });

  it('un instante sin zona se toma como hora de pared del negocio', () => {
    expect(t.toAppDate('2026-10-06T23:30:00')).toBe('2026-10-06');
    expect(t.toAppDate('2026-10-06 00:10:00')).toBe('2026-10-06');
  });

  it.each([null, undefined, '', 'no-es-fecha'])('%s → cadena vacía', (value) => {
    expect(t.toAppDate(value)).toBe('');
  });
});

describe('todayIso / currentMonthIso / currentYear', () => {
  it('a las 23:30 locales sigue siendo hoy', () => {
    const now = new Date('2026-10-07T03:30:00.000Z');
    expect(t.todayIso(now)).toBe('2026-10-06');
    expect(t.currentMonthIso(now)).toBe('2026-10');
    expect(t.currentYear(now)).toBe(2026);
  });

  it('a las 23:30 del 31 de diciembre el año no avanza', () => {
    const now = new Date('2027-01-01T04:30:00.000Z');
    expect(t.todayIso(now)).toBe('2026-12-31');
    expect(t.currentMonthIso(now)).toBe('2026-12');
    expect(t.currentYear(now)).toBe(2026);
  });

  it('sin argumento usa el reloj actual', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-07T03:30:00.000Z'));
    expect(t.todayIso()).toBe('2026-10-06');
    vi.useRealTimers();
  });
});

describe('wallParts / timeOfDay', () => {
  it('descompone un instante en hora de pared del negocio', () => {
    expect(t.wallParts('2026-10-07T03:30:15.000Z')).toEqual({
      year: 2026,
      month: 10,
      day: 6,
      hour: 23,
      minute: 30,
      second: 15,
      weekday: 2,
    });
  });

  it('la medianoche es la hora 0, no la 24', () => {
    expect(t.wallParts('2026-10-07T04:00:00.000Z').hour).toBe(0);
  });

  it('timeOfDay da HH:MM:SS en la zona del negocio, no en la del equipo', () => {
    expect(t.timeOfDay('2026-10-11T17:30:44.000Z')).toBe('13:30:44');
    expect(t.timeOfDay('2026-12-01T01:05:09.000Z')).toBe('20:05:09');
  });

  it('un instante inválido lanza en vez de inventar una hora', () => {
    expect(() => t.wallParts('no-es-fecha')).toThrow(RangeError);
  });
});

describe('dayRange — rango semiabierto de instantes de un día', () => {
  it.each([
    ['2026-10-06', '2026-10-06T04:00:00.000Z', '2026-10-07T04:00:00.000Z', 24],
    ['2026-12-01', '2026-12-01T05:00:00.000Z', '2026-12-02T05:00:00.000Z', 24],
    // Sin medianoche: el día empieza a la 01:00 local.
    ['2026-03-08', '2026-03-08T05:00:00.000Z', '2026-03-09T04:00:00.000Z', 23],
    // La medianoche ocurre dos veces: el día empieza en la primera.
    ['2026-11-01', '2026-11-01T04:00:00.000Z', '2026-11-02T05:00:00.000Z', 25],
  ])('%s → [%s, %s) dura %i horas', (date, start, endExclusive, hours) => {
    const range = t.dayRange(date);
    expect(range).toEqual({ start, endExclusive });
    expect((Date.parse(range.endExclusive) - Date.parse(range.start)) / HOUR_MS).toBe(hours);
  });

  it('los días consecutivos son contiguos: sin huecos ni solapes, todo un año', () => {
    let cursor = '2026-01-01';
    for (let i = 0; i < 366; i++) {
      const next = addDaysIso(cursor, 1);
      expect(t.dayRange(cursor).endExclusive).toBe(t.dayRange(next).start);
      cursor = next;
    }
  });

  it('el primer y el último milisegundo del día caen en ese día y en ningún otro', () => {
    for (const date of ['2026-03-08', '2026-11-01', '2026-06-15']) {
      const { start, endExclusive } = t.dayRange(date);
      expect(t.toAppDate(start)).toBe(date);
      expect(t.toAppDate(new Date(Date.parse(endExclusive) - 1))).toBe(date);
      expect(t.toAppDate(new Date(Date.parse(start) - 1))).toBe(addDaysIso(date, -1));
      expect(t.toAppDate(endExclusive)).toBe(addDaysIso(date, 1));
    }
  });
});

describe('dayRangeBetween / monthRange', () => {
  it('dayRangeBetween cubre desde el inicio del primer día hasta el fin del último', () => {
    expect(t.dayRangeBetween('2026-10-01', '2026-10-06')).toEqual({
      start: '2026-10-01T04:00:00.000Z',
      endExclusive: '2026-10-07T04:00:00.000Z',
    });
  });

  it('monthRange cubre el mes completo aunque cambie el horario dentro', () => {
    expect(t.monthRange('2026-03')).toEqual({
      start: '2026-03-01T05:00:00.000Z',
      endExclusive: '2026-04-01T04:00:00.000Z',
    });
    expect(t.monthRange('2026-11')).toEqual({
      start: '2026-11-01T04:00:00.000Z',
      endExclusive: '2026-12-01T05:00:00.000Z',
    });
  });
});

describe('wallTimeToInstant', () => {
  it('convierte una hora de pared con el desfase de ESE día', () => {
    expect(t.wallTimeToInstant('2026-10-06', '09:15')).toBe('2026-10-06T13:15:00.000Z');
    expect(t.wallTimeToInstant('2026-12-01', '09:15')).toBe('2026-12-01T14:15:00.000Z');
  });

  it('una hora repetida toma la primera vuelta', () => {
    expect(t.wallTimeToInstant('2026-11-01', '00:30')).toBe('2026-11-01T04:30:00.000Z');
  });

  it('una hora inexistente se corre al otro lado del salto, sin cambiar de día', () => {
    const instant = t.wallTimeToInstant('2026-03-08', '00:30');
    expect(t.toAppDate(instant)).toBe('2026-03-08');
    expect(t.wallParts(instant).hour).toBe(1);
  });
});

describe('aritmética de fechas puras (sin zona)', () => {
  it.each([
    ['2026-10-06', 1, '2026-10-07'],
    ['2026-10-31', 1, '2026-11-01'],
    ['2026-03-07', 1, '2026-03-08'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2026-03-01', -1, '2026-02-28'],
  ])('%s + %i = %s', (date, days, result) => {
    expect(addDaysIso(date, days)).toBe(result);
  });

  it.each([
    ['2026-10-05', 1, '2026-10-05'],
    ['2026-10-06', 2, '2026-10-05'],
    ['2026-10-11', 0, '2026-10-05'],
    ['2026-03-08', 0, '2026-03-02'],
  ])('%s es día %i; su lunes es %s', (date, weekday, monday) => {
    expect(weekdayOfIso(date)).toBe(weekday);
    expect(mondayOfIso(date)).toBe(monday);
  });

  it('diffDaysIso cuenta días de calendario, también a través del cambio de horario', () => {
    expect(diffDaysIso('2026-10-06', '2026-10-06')).toBe(0);
    expect(diffDaysIso('2026-10-06', '2026-10-09')).toBe(3);
    expect(diffDaysIso('2026-10-09', '2026-10-06')).toBe(-3);
    expect(diffDaysIso('2026-03-01', '2026-03-10')).toBe(9);
    expect(diffDaysIso('2026-10-28', '2026-11-06')).toBe(9);
  });

  it('addMonthsIso recorta al último día cuando el mes destino es más corto', () => {
    expect(addMonthsIso('2026-10-06', -3)).toBe('2026-07-06');
    expect(addMonthsIso('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonthsIso('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonthsIso('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('monthDays cuenta los días del mes, con febrero bisiesto', () => {
    expect(monthDays(2026, 2)).toBe(28);
    expect(monthDays(2028, 2)).toBe(29);
    expect(monthDays(2026, 12)).toBe(31);
    expect(monthDays(2026, 4)).toBe(30);
  });

  it('startOfMonthIso y endOfMonthIso aceptan una fecha pura o un mes', () => {
    expect(startOfMonthIso('2026-10-06')).toBe('2026-10-01');
    expect(startOfMonthIso('2026-10')).toBe('2026-10-01');
    expect(endOfMonthIso('2026-10-06')).toBe('2026-10-31');
    expect(endOfMonthIso('2026-02')).toBe('2026-02-28');
    expect(endOfMonthIso('2026-12-15')).toBe('2026-12-31');
  });
});

describe('fecha de calendario de un selector de fechas', () => {
  it('ida y vuelta sin desplazarse, en cualquier zona del equipo', () => {
    for (const iso of ['2000-03-15', '2026-03-08', '2026-11-01', '1920-01-01', '2026-12-31']) {
      expect(calendarDateToIso(isoToCalendarDate(iso)!)).toBe(iso);
    }
  });

  it('una medianoche local, como la que entrega un selector, conserva su día', () => {
    expect(calendarDateToIso(new Date(2026, 9, 6, 0, 0, 0))).toBe('2026-10-06');
    expect(calendarDateToIso(new Date(2026, 9, 6, 23, 59, 59))).toBe('2026-10-06');
  });

  it('isoToCalendarDate devuelve null si la fecha está vacía o no es válida', () => {
    expect(isoToCalendarDate('')).toBeNull();
    expect(isoToCalendarDate('no-es-fecha')).toBeNull();
  });
});

describe('formato', () => {
  const numeric: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' };

  it('una fecha pura no se desplaza al formatearla', () => {
    expect(t.formatDate('2026-10-06', numeric)).toBe('06/10/2026');
    expect(t.formatDate('1990-01-01', numeric)).toBe('01/01/1990');
    // Un día sin medianoche también conserva su fecha.
    expect(t.formatDate('2026-03-08', numeric)).toBe('08/03/2026');
  });

  it('un instante se formatea con su día de negocio', () => {
    expect(t.formatDate('2026-10-07T03:30:00.000Z', numeric)).toBe('06/10/2026');
  });

  it('formatTime da la hora de pared en 24 horas', () => {
    expect(t.formatTime('2026-10-07T03:30:00.000Z')).toBe('23:30');
    expect(t.formatTime('2026-10-07T04:05:00.000Z')).toBe('00:05');
  });

  it.each([null, undefined, '', 'no-es-fecha'])('%s → "—"', (value) => {
    expect(t.formatDate(value)).toBe('—');
    expect(t.formatTime(value)).toBe('—');
  });
});

describe('formatPattern — patrón de fecha con la zona del negocio fija', () => {
  // 23:30:15 del martes 6 de octubre en la zona del negocio; ya es día 7 en UTC.
  const instant = '2026-10-07T03:30:15.000Z';

  it.each([
    ['dd/MM/yyyy', '06/10/2026'],
    ['dd/MM/yyyy HH:mm', '06/10/2026 23:30'],
    ['yyyy-MM-dd HH:mm:ss', '2026-10-06 23:30:15'],
    ['HH:mm', '23:30'],
    ['dd MMM yyyy', '06 oct 2026'],
    ["EEEE d 'de' MMMM 'a las' HH:mm", 'martes 6 de octubre a las 23:30'],
  ])('%s → %s', (pattern, expected) => {
    expect(t.formatPattern(instant, pattern)).toBe(expected);
    expect(t.formatPattern(new Date(instant), pattern)).toBe(expected);
  });

  it('una fecha pura no se desplaza', () => {
    expect(t.formatPattern('2026-10-06', 'dd/MM/yyyy')).toBe('06/10/2026');
    expect(t.formatPattern('2026-01-01', 'EEEE d MMM yyyy')).toBe('jueves 1 ene 2026');
  });

  it('una comilla doble dentro de un literal escribe una comilla', () => {
    expect(t.formatPattern('2026-10-06', "d 'o''clock'")).toBe("6 o'clock");
  });

  it.each([null, undefined, '', 'no-es-fecha'])('%s → null', (value) => {
    expect(t.formatPattern(value, 'dd/MM/yyyy')).toBeNull();
  });
});
