import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileText,
  LoaderCircle,
  Lock,
  LucideAngularModule,
  Plus,
} from 'lucide-angular';
import { vi } from 'vitest';
import type { SectionHeroAction, SectionHeroKpi } from '@core/models/section-hero.model';
import { GsapAnimationsService } from '@core/services/gsap-animations.service';
import { SectionHeroComponent } from './section-hero.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionHeroComponent],
  template: `<app-section-hero title="Ventas" [density]="density()">Este mes</app-section-hero>`,
})
class PageComponent {
  readonly density = input.required<'slim' | 'full'>();
}

describe('SectionHeroComponent', () => {
  let fixture: ComponentFixture<SectionHeroComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    const icons = { ArrowLeft, ChevronDown, ChevronRight, FileText, LoaderCircle, Lock, Plus };
    TestBed.configureTestingModule({
      imports: [SectionHeroComponent, LucideAngularModule.pick(icons)],
      providers: [
        provideRouter([]),
        {
          provide: GsapAnimationsService,
          useValue: { animateHero: vi.fn(), killTweensOf: vi.fn() },
        },
      ],
    });
    fixture = TestBed.createComponent(SectionHeroComponent);
    host = fixture.nativeElement;
  });

  function render(inputs: Record<string, unknown>): void {
    for (const [name, value] of Object.entries({ title: 'Clientes', density: 'slim', ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  const button = (text: string) =>
    [...host.querySelectorAll('button')].find((el) => el.textContent?.includes(text));

  describe('acciones', () => {
    function withActions(...actions: SectionHeroAction[]): string[] {
      const clicked: string[] = [];
      fixture.componentInstance.actionClick.subscribe((id) => clicked.push(id));
      render({ actions });
      return clicked;
    }

    it('cada una avisa con su id; la que está guardando no se puede volver a tocar', () => {
      const clicked = withActions(
        { id: 'nuevo', label: 'Agregar', icon: 'plus', primary: true },
        { id: 'guardar', label: 'Guardar', loading: true },
      );

      button('Agregar')!.click();
      button('Guardar')!.click();

      expect(clicked).toEqual(['nuevo']);
      expect(button('Guardar')!.disabled).toBe(true);
    });

    it('con ruta es un link; deshabilitada, un botón que no lleva a ningún lado', () => {
      withActions(
        { id: 'pedidos', label: 'Ver pedidos', route: '/app/pedidos' },
        { id: 'pagos', label: 'Ver pagos', route: '/app/pagos', disabled: true },
      );

      const links = [...host.querySelectorAll('a')].map((el) => el.getAttribute('href'));
      expect(links).toEqual(['/app/pedidos']);
      expect(button('Ver pagos')!.disabled).toBe(true);
    });

    it('con menú, avisa con el id de lo que se eligió', async () => {
      const clicked = withActions({
        id: 'exportar',
        label: 'Exportar',
        menu: [
          { id: 'pdf', label: 'PDF', icon: 'file-text' },
          { id: 'libro', label: 'Libro mensual', disabled: true, hint: 'Cierra el mes primero' },
        ],
      });

      button('Exportar')!.click();
      await fixture.whenStable();
      expect(button('Exportar')!.getAttribute('aria-expanded')).toBe('true');

      // PrimeNG lo dibuja en <body>, fuera del componente.
      document.querySelector<HTMLElement>('[data-llm-action="libro"]')!.click();
      document.querySelector<HTMLElement>('[data-llm-action="pdf"]')!.click();
      expect(clicked).toEqual(['pdf']);
    });
  });

  describe('volver', () => {
    it('con ruta es un link, y su nombre dice a dónde lleva', () => {
      render({ backRoute: '/app/clientes', backLabel: 'Clientes' });
      const back = host.querySelector('[data-llm-nav="back"]')!;
      expect(back.getAttribute('href')).toBe('/app/clientes');
      expect(back.getAttribute('aria-label')).toBe('Volver a Clientes');
    });

    it('sin ruta ni nombre, avisa y se llama «Volver»', () => {
      const clicked = vi.fn();
      fixture.componentInstance.backClicked.subscribe(clicked);
      render({ backClickable: true });
      const back = host.querySelector<HTMLButtonElement>('[data-llm-nav="back"]')!;
      back.click();
      expect(clicked).toHaveBeenCalledOnce();
      expect(back.getAttribute('aria-label')).toBe('Volver');
    });
  });

  describe('mientras carga', () => {
    const kpis: SectionHeroKpi[] = [{ id: 'activos', label: 'Activos', value: 12 }];

    it('deja a la vista lo que ya se sabe, y ninguna cifra', () => {
      render({ loading: true, kpis, actions: [{ id: 'nuevo', label: 'Agregar' }] });
      expect(host.textContent).toContain('Clientes');
      expect(host.textContent).toContain('Agregar');
      expect(host.textContent).toContain('Activos');
      expect(host.textContent).not.toContain('12');
    });

    it('sin título todavía, muestra solo la forma de la cabecera', () => {
      render({ title: '', loading: true, loadingKpiCount: 3 });
      expect(host.querySelector('[role="status"]')!.getAttribute('aria-label')).toBe('Cargando');
      expect(host.querySelector('h1')).toBeNull();
      expect(host.querySelectorAll('.kpi').length).toBe(3);
    });
  });

  it.each(['slim', 'full'])('%s: muestra lo que la pantalla le ponga adentro', (density) => {
    fixture.destroy(); // el de beforeEach no tiene título: se dibujaría junto con este
    const page = TestBed.createComponent(PageComponent);
    page.componentRef.setInput('density', density);
    page.detectChanges();
    expect(page.nativeElement.textContent).toContain('Este mes');
  });

  it('un KPI que se puede tocar avisa con su id; los demás son solo texto', () => {
    const clicked: string[] = [];
    fixture.componentInstance.kpiClick.subscribe((id) => clicked.push(id));
    render({
      kpis: [
        { id: 'total', label: 'Total', value: 1284500, prefix: '$' },
        { id: 'vencidas', label: 'Vencidas', value: 9, color: 'error', clickable: true },
      ],
    });

    const buttons = host.querySelectorAll<HTMLButtonElement>('button');
    expect(buttons.length).toBe(1);
    buttons[0].click();
    expect(clicked).toEqual(['vencidas']);
  });
});
