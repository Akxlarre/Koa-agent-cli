import { TestBed } from '@angular/core/testing';
import { DashboardFacade } from './dashboard.facade';

describe('DashboardFacade', () => {
  it('trae las cifras y la actividad, de lo más nuevo a lo más viejo', async () => {
    const facade = TestBed.inject(DashboardFacade);

    await facade.initialize();

    const summary = facade.data()!;
    expect(summary.kpis.length).toBeGreaterThan(0);
    const dates = summary.activity.map((item) => item.at);
    expect(dates).toEqual([...dates].sort().reverse());
  });
});
