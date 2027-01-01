import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { vi } from 'vitest';
import { CalendarComponent } from './calendar.component';

describe('CalendarComponent', () => {
  let fixture: ComponentFixture<CalendarComponent>;
  let page: HTMLElement;
  const picked = vi.fn();
  const button = (start: string) =>
    [...page.querySelectorAll('button')].find((b) =>
      (b.getAttribute('aria-label') ?? b.textContent!.trim()).startsWith(start),
    )!;
  const click = async (start: string) => {
    button(start).click();
    await fixture.whenStable();
  };
  const press = async (...keys: string[]) => {
    for (const key of keys) {
      const shiftKey = key.startsWith('Shift+');
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: key.replace('Shift+', ''), shiftKey, bubbles: true }),
      );
      await fixture.whenStable();
    }
  };
  const focused = () => document.activeElement!.getAttribute('aria-label');
  const render = async (inputs: Record<string, string>) => {
    picked.mockReset();
    TestBed.configureTestingModule({ imports: [LucideAngularModule.pick({ ChevronLeft, ChevronRight })] });
    fixture = TestBed.createComponent(CalendarComponent);
    page = fixture.nativeElement;
    document.body.appendChild(page);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.componentInstance.valueChange.subscribe(picked);
    await fixture.whenStable();
  };
  afterEach(() => page.remove());

  it('la semana empieza el lunes y cada día se lee entero', async () => {
    await render({ value: '2026-03-10' });
    expect(page.querySelector('th')!.textContent).toContain('lunes');
    expect(page.querySelectorAll('tbody tr')).toHaveLength(6);
    expect(button('martes 10 de marzo de 2026').getAttribute('aria-pressed')).toBe('true');
  });

  it('elegir un día lo avisa, también si es el que ya estaba', async () => {
    await render({ value: '2026-03-10' });
    await click('martes 10');
    await click('jueves 12');
    expect(picked.mock.calls).toEqual([['2026-03-10'], ['2026-03-12']]);
  });

  it('con el teclado: días, semana, mes y año; una sola casilla recibe Tab', async () => {
    await render({ value: '2026-03-31' });
    fixture.componentInstance.focus();
    await fixture.whenStable();
    await press('ArrowRight');
    expect(focused()).toBe('miércoles 1 de abril de 2026');
    await press('Home');
    expect(focused()).toBe('lunes 30 de marzo de 2026');
    await press('End', 'ArrowUp');
    expect(focused()).toBe('domingo 29 de marzo de 2026');
    await press('PageUp');
    expect(focused()).toBe('sábado 28 de febrero de 2026');
    await press('Shift+PageDown');
    expect(focused()).toBe('domingo 28 de febrero de 2027');
    expect(page.querySelectorAll('td [tabindex="0"]')).toHaveLength(1);
  });

  it('del año al mes y del mes al día', async () => {
    await render({ value: '2026-03-10' });
    await click('2026');
    expect(page.textContent).toContain('2020 – 2029');
    await click('Década anterior');
    await click('2015');
    await click('Ago');
    expect(button('lunes 10 de agosto de 2015')).toBeDefined();
    expect(picked).not.toHaveBeenCalled();
  });

  it('fuera de los límites no se elige, pero se puede pasar por encima', async () => {
    await render({ value: '2026-03-05', min: '2026-03-05', max: '2026-04-20' });
    await click('miércoles 4');
    expect(picked).not.toHaveBeenCalled();
    fixture.componentInstance.focus();
    await fixture.whenStable();
    await press('ArrowLeft');
    expect(focused()).toBe('miércoles 4 de marzo de 2026');
    await click('Marzo');
    expect(button('Feb').getAttribute('aria-disabled')).toBe('true');
    expect(button('Abr').getAttribute('aria-disabled')).toBeNull();
  });

  it('sin día elegido empieza en hoy, o en el límite más cercano', async () => {
    await render({ max: '2001-05-15' });
    expect(button('Mayo')).toBeDefined();
    expect(button('martes 15 de mayo de 2001').tabIndex).toBe(0);
  });
});
