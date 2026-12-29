import type { SectionHeroKpi } from '@core/models/section-hero.model';
import { kpiDisplay, trendDisplay } from './section-hero.tokens';

describe('section-hero.tokens', () => {
  const kpi = (value: string | number): SectionHeroKpi => ({ id: 'a', label: 'A', value });

  it('un KPI numérico sale con separador de miles; un texto, como llega', () => {
    expect(kpiDisplay(kpi(24819), 'en-US')).toBe('24,819');
    expect(kpiDisplay(kpi('12 de 30'), 'en-US')).toBe('12 de 30');
  });

  it('la variación va sin signo: la dirección la dicen el color y la flecha', () => {
    expect(trendDisplay(-3.14, 'en-US')).toBe('3.1');
  });
});
