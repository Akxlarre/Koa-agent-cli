import { vi } from 'vitest';
import { paintColorMode, readColorMode, storeColorMode } from './color-mode.utils';

describe('color-mode.utils', () => {
  const root = document.documentElement;

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.removeItem('app-color-mode');
    root.removeAttribute('data-mode');
  });

  it('recuerda el modo elegido', () => {
    storeColorMode('system');
    expect(readColorMode()).toBe('system');
  });

  it('sin nada guardado, o con un valor desconocido, es claro', () => {
    expect(readColorMode()).toBe('light');
    localStorage.setItem('app-color-mode', '"><script>');
    expect(readColorMode()).toBe('light');
  });

  it('con el almacenamiento bloqueado no lanza: la app tiene que arrancar igual', () => {
    const blocked = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: vi.fn() });

    expect(readColorMode()).toBe('light');
    expect(() => storeColorMode('dark')).not.toThrow();
  });

  it('pone y quita data-mode en <html>', () => {
    expect(paintColorMode('dark')).toBe(true);
    expect(root.getAttribute('data-mode')).toBe('dark');
    expect(paintColorMode('light')).toBe(false);
    expect(root.hasAttribute('data-mode')).toBe(false);
  });

  it('`system` sigue la preferencia del sistema', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    expect(paintColorMode('system')).toBe(true);
    expect(root.getAttribute('data-mode')).toBe('dark');
  });
});
