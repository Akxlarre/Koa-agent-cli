import { clampPage, pageCount, pageRows, pageSteps } from './pagination.utils';

describe('pagination.utils', () => {
  const rows = Array.from({ length: 45 }, (_, i) => i + 1);

  it('cuenta las páginas, y una lista vacía tiene una', () => {
    expect([0, 1, 20, 21].map((total) => pageCount(total, 20))).toEqual([1, 1, 1, 2]);
  });

  it('corta la página pedida; la última puede venir incompleta', () => {
    expect(pageRows(rows, 2, 20)).toEqual(rows.slice(20, 40));
    expect(pageRows(rows, 3, 20)).toHaveLength(5);
  });

  it('si al filtrar la página ya no existe, muestra la última y no una vacía', () => {
    expect(pageRows(rows.slice(0, 5), 3, 20)).toEqual([1, 2, 3, 4, 5]);
    expect(clampPage(0, 45, 20)).toBe(1);
  });

  it('los números ocupan siempre siete lugares y tienen la primera, la última y la actual', () => {
    expect(pageSteps(1, 3)).toEqual([1, 2, 3]);
    for (let page = 1; page <= 20; page++) {
      const steps = pageSteps(page, 20);
      expect(steps).toHaveLength(7);
      expect(steps).toEqual(expect.arrayContaining([1, page, 20]));
    }
    expect(pageSteps(10, 20)).toEqual([1, null, 9, 10, 11, null, 20]);
  });
});
