import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  const root = document.documentElement;

  /** El modo oscuro del equipo, con el aviso de cuando cambia. */
  function deviceDark(dark: boolean) {
    let notify = () => {};
    const query = { matches: dark, addEventListener: (_: string, fn: () => void) => (notify = fn) };
    vi.spyOn(window, 'matchMedia').mockReturnValue(query as unknown as MediaQueryList);
    return (next: boolean) => {
      query.matches = next;
      notify();
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem('app-color-mode');
    root.removeAttribute('data-mode');
  });

  it('arranca en claro si la persona no eligió nada', () => {
    const theme = TestBed.inject(ThemeService);
    expect([theme.mode(), theme.darkMode()]).toEqual(['light', false]);
  });

  it('al crearse aplica el modo guardado', () => {
    localStorage.setItem('app-color-mode', 'dark');
    expect(TestBed.inject(ThemeService).darkMode()).toBe(true);
    expect(root.getAttribute('data-mode')).toBe('dark');
  });

  it('lo elegido se ve al momento y queda guardado', () => {
    TestBed.inject(ThemeService).setColorMode('dark');
    expect(root.getAttribute('data-mode')).toBe('dark');
    expect(localStorage.getItem('app-color-mode')).toBe('dark');
  });

  it('en «sistema» sigue al equipo cuando cambia', () => {
    const setDevice = deviceDark(false);
    const theme = TestBed.inject(ThemeService);
    theme.setColorMode('system');
    expect(theme.darkMode()).toBe(false);

    setDevice(true);

    expect([theme.mode(), theme.darkMode()]).toEqual(['system', true]);
  });

  it('si la persona eligió claro, que el equipo pase a oscuro no cambia nada', () => {
    const setDevice = deviceDark(false);
    const theme = TestBed.inject(ThemeService);

    setDevice(true);

    expect(theme.darkMode()).toBe(false);
  });

  it('el botón pasa siempre a lo contrario de lo que se ve', () => {
    deviceDark(true);
    const theme = TestBed.inject(ThemeService);
    theme.setColorMode('system');

    theme.toggleColorMode();
    expect([theme.mode(), theme.darkMode()]).toEqual(['light', false]);

    theme.toggleColorMode();
    expect([theme.mode(), theme.darkMode()]).toEqual(['dark', true]);
  });
});
