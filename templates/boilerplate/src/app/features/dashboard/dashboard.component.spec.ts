import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  Activity as ActivityIcon,
  AlertCircle,
  AlertTriangle,
  Info,
  LayoutDashboard,
  LucideAngularModule,
  User,
} from 'lucide-angular';
import { vi } from 'vitest';
import type { Activity, DashboardSummary } from '@core/models/ui/dashboard.model';
import { DashboardFacade } from '@core/facades/dashboard.facade';
import { AuthFacade } from '@core/services/auth.facade';
import { DashboardComponent } from './dashboard.component';

const activity = (id: string, kind: Activity['kind'], title: string): Activity => ({
  id,
  kind,
  title,
  tone: 'neutral',
  icon: 'user',
  description: `Detalle de ${title}`,
  at: new Date().toISOString(),
});

const SUMMARY: DashboardSummary = {
  kpis: [{ id: 'usuarios', label: 'Usuarios', value: 1204 }],
  activity: [
    activity('1', 'team', 'Se sumó Luis'),
    activity('2', 'billing', 'Pago recibido'),
    activity('3', 'billing', 'Factura enviada'),
  ],
};

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let host: HTMLElement;
  let facade: ReturnType<typeof fakeFacade>;

  function fakeFacade() {
    const data = signal<DashboardSummary | null>(null);
    return {
      data,
      hasData: () => data() !== null,
      isLoading: signal(false),
      error: signal<string | null>(null),
      refreshFailed: signal(false),
      initialize: vi.fn(),
      retryLoad: vi.fn(),
    };
  }

  beforeEach(() => {
    facade = fakeFacade();
    const icons = {
      Activity: ActivityIcon,
      AlertCircle,
      AlertTriangle,
      Info,
      LayoutDashboard,
      User,
    };
    TestBed.configureTestingModule({
      imports: [DashboardComponent, LucideAngularModule.pick(icons)],
      providers: [
        provideRouter([]),
        { provide: DashboardFacade, useValue: facade },
        { provide: AuthFacade, useValue: { currentUser: signal({ name: 'Ana Rojas' }) } },
      ],
    });
    fixture = TestBed.createComponent(DashboardComponent);
    host = fixture.nativeElement;
  });

  const rows = () => [...host.querySelectorAll('li .item-title')].map((el) => el.textContent);
  const button = (text: string) =>
    [...host.querySelectorAll('button')].find((el) => el.textContent?.includes(text))!;

  it('saluda a la persona y pide los datos al entrar', () => {
    fixture.detectChanges();
    expect(host.querySelector('h1')!.textContent).toContain('Hola, Ana');
    expect(facade.initialize).toHaveBeenCalledOnce();
  });

  it('mientras carga, muestra la forma de la lista y ninguna fila', () => {
    facade.isLoading.set(true);
    fixture.detectChanges();
    expect(host.querySelectorAll('app-skeleton-block').length).toBeGreaterThan(0);
    expect(rows()).toEqual([]);
  });

  it('muestra las cifras y la actividad, y cada pestaña filtra la suya', () => {
    facade.data.set(SUMMARY);
    fixture.detectChanges();
    expect(host.querySelector('app-section-hero')!.textContent).toContain('Usuarios');
    expect(rows()).toEqual(['Se sumó Luis', 'Pago recibido', 'Factura enviada']);

    button('Pagos').click();
    fixture.detectChanges();
    expect(rows()).toEqual(['Pago recibido', 'Factura enviada']);
  });

  it('si no pudo cargar, lo dice y deja reintentar', () => {
    facade.error.set('No pudimos cargar tus datos.');
    fixture.detectChanges();
    expect(host.textContent).toContain('No pudimos cargar tus datos.');

    button('Reintentar').click();
    expect(facade.retryLoad).toHaveBeenCalledOnce();
  });

  it('si solo falló el refresco, deja lo que había y avisa que puede estar viejo', () => {
    facade.data.set(SUMMARY);
    facade.refreshFailed.set(true);
    fixture.detectChanges();
    expect(rows().length).toBe(3);
    expect(host.textContent).toContain('pueden estar desactualizados');
  });

  it('sin actividad, lo dice en vez de dejar el panel en blanco', () => {
    facade.data.set({ ...SUMMARY, activity: [] });
    fixture.detectChanges();
    expect(host.textContent).toContain('Todavía no hay actividad');
  });
});
