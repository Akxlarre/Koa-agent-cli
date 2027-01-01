import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChevronDown, LucideAngularModule, User } from 'lucide-angular';
import { afterEach, vi } from 'vitest';
import { TabsComponent, type TabOption } from './tabs.component';

const TABS: TabOption[] = [
  { id: 'a', label: 'Datos generales' },
  { id: 'b', label: 'Movimientos', disabled: true },
  { id: 'c', label: 'Historial', count: 3 },
];

describe('TabsComponent', () => {
  let fixture: ComponentFixture<TabsComponent>;
  let chosen: string[];

  const create = (inputs: Record<string, unknown> = {}) => {
    TestBed.configureTestingModule({
      imports: [TabsComponent, LucideAngularModule.pick({ ChevronDown, User })],
    });
    fixture = TestBed.createComponent(TabsComponent);
    document.body.appendChild(fixture.nativeElement);
    chosen = [];
    for (const [name, value] of Object.entries({ tabs: TABS, activeId: 'a', ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    // Como la página que lo usa: guarda lo elegido y se lo devuelve.
    fixture.componentInstance.activeIdChange.subscribe((id) => {
      chosen.push(id);
      fixture.componentRef.setInput('activeId', id);
    });
    fixture.detectChanges();
  };
  const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const press = (key: string) => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  };
  const focused = () => document.activeElement!.textContent!.trim();

  afterEach(() => vi.restoreAllMocks());

  it.each(['line', 'segmented', 'pill'])('%s: elige con un clic y no envía el formulario que la contenga', (variant) => {
    create({ variant });
    buttons()[2].click();
    expect(chosen).toEqual(['c']);
    expect(buttons().map((button) => button.type)).toEqual(['button', 'button', 'button']);
  });

  it('las flechas pasan a la siguiente que se pueda usar y dan la vuelta', () => {
    create();
    buttons()[0].focus();
    press('ArrowRight');
    expect([chosen.at(-1), focused().startsWith('Historial')]).toEqual(['c', true]);
    press('ArrowRight');
    expect([chosen.at(-1), focused()]).toEqual(['a', 'Datos generales']);
    press('End');
    expect(chosen.at(-1)).toBe('c');
    press('Home');
    expect(chosen.at(-1)).toBe('a');
    press('x');
    expect(chosen).toHaveLength(4);
  });

  it('con la flecha apretada avanza de a una, aunque la página todavía no haya cambiado', () => {
    create({ tabs: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id })) });
    const right = () =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    buttons()[0].focus();
    right();
    right();
    expect(chosen).toEqual(['b', 'c']);
    expect(focused()).toBe('c');
  });

  it('Tab entra una sola vez al grupo, aunque la activa no exista', () => {
    create();
    expect(buttons().map((button) => button.tabIndex)).toEqual([0, -1, -1]);
    fixture.componentRef.setInput('activeId', 'otra');
    fixture.detectChanges();
    expect(buttons().map((button) => button.tabIndex)).toEqual([0, -1, -1]);
  });

  it('con idPrefix une cada pestaña a su panel', () => {
    create({ idPrefix: 'ficha', ariaLabel: 'Secciones' });
    expect(buttons()[2].id).toBe('ficha-tab-c');
    expect(buttons()[2].getAttribute('aria-controls')).toBe('ficha-panel-c');
    expect(document.querySelector('[role="tablist"]')!.getAttribute('aria-label')).toBe('Secciones');
  });

  describe('cuando no entran', () => {
    /** jsdom no mide: cada celda ocupa 10 px por letra, más el ícono. */
    const narrow = (available: number) => {
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(available);
      vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
        return this.textContent!.trim().length * 10 + (this.querySelector('app-icon') ? 16 : 0);
      });
    };

    it('sin íconos pasan a un desplegable, no a pestañas en blanco', () => {
      narrow(100);
      create();
      fixture.detectChanges();
      expect(buttons()).toEqual([]);
      expect(document.querySelector('app-select')).not.toBeNull();
    });

    it('con ícono en todas quedan los íconos, con su nombre', () => {
      narrow(100);
      create({ tabs: TABS.map(({ id, label }) => ({ id, label, icon: 'user' })) });
      fixture.detectChanges();
      expect(buttons().map((button) => button.textContent!.trim())).toEqual(['', '', '']);
      expect(buttons()[0].getAttribute('aria-label')).toBe('Datos generales');
    });

    it('con lugar para la abreviada, la abrevia', () => {
      narrow(150);
      create({ tabs: [{ id: 'a', label: 'Datos generales', shortLabel: 'Datos' }, { id: 'c', label: 'Pagos' }] });
      fixture.detectChanges();
      expect(buttons().map((button) => button.textContent!.trim())).toEqual(['Datos', 'Pagos']);
      expect(buttons()[0].title).toBe('Datos generales');
    });
  });
});
