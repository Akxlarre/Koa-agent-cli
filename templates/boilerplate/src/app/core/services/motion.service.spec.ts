import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type Mock, vi } from 'vitest';
import { MotionService } from './motion.service';

/** jsdom no anima. Este doble recuerda qué se pidió, y cada prueba decide cuándo termina. */
interface FakeAnimation {
  el: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  cancel: Mock;
  finish: () => void;
}

describe('MotionService', () => {
  let started: FakeAnimation[];
  let reduced: boolean;
  let el: HTMLElement;
  const width = window.innerWidth;
  const originalMatchMedia = window.matchMedia;
  const last = () => started[started.length - 1];
  const create = (platform = 'browser') => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
    return TestBed.inject(MotionService);
  };

  beforeEach(() => {
    started = [];
    reduced = false;
    window.matchMedia = ((media: string) => ({ media, matches: reduced })) as unknown as typeof window.matchMedia;
    Element.prototype.animate = function (this: Element, keyframes, options) {
      let finish = () => {};
      const finished = new Promise<void>((resolve) => (finish = resolve));
      const animation: FakeAnimation & { finished: Promise<void> } = {
        el: this,
        keyframes: keyframes as Keyframe[],
        options: options as KeyframeAnimationOptions,
        cancel: vi.fn(),
        finish: () => finish(),
        finished,
      };
      started.push(animation);
      return animation as unknown as Animation;
    };
    el = document.createElement('div');
    document.body.append(el);
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    window.innerWidth = width;
    delete (Element.prototype as Partial<Element>).animate;
    document.body.className = '';
    el.remove();
  });

  describe('cuando no se anima, el resultado es el mismo', () => {
    it.each([
      ['en el servidor', 'server', false],
      ['con «reducir movimiento»', 'browser', true],
    ])('%s', (_caso, platform, reduce) => {
      reduced = reduce;
      const motion = create(platform);
      expect(motion.canAnimate()).toBe(false);

      motion.animateCounter(el, 42, '%');
      expect(el.textContent).toBe('42%');

      const grid = document.createElement('div');
      grid.className = 'is-reveal-pending';
      grid.append(document.createElement('div'));
      motion.animateBentoGrid(grid);
      expect(grid.className).toBe('');

      const closed = vi.fn();
      motion.animateDrawerLeave(el, document.createElement('div'), closed);
      expect(closed).toHaveBeenCalled();

      const changed = vi.fn();
      const settled = vi.fn();
      motion.animateBentoLayoutChange(grid, changed, settled);
      expect([changed.mock.calls.length, settled.mock.calls.length]).toEqual([1, 1]);

      motion.animateScrollReveal(el)();
      motion.addCardHover(el)();
      expect(el.getAttribute('style')).toBeNull();
      expect(started).toEqual([]);
    });
  });

  it('las celdas entran una tras otra, y el corte las detiene', () => {
    el.append(document.createElement('p'), document.createElement('p'));
    const stop = create().animateBentoGrid(el);
    expect(started.map((a) => a.options.delay)).toEqual([0, 60]);
    // Mientras esperan su turno tienen que seguir ocultas.
    expect(started.every((a) => a.options.fill === 'backwards')).toBe(true);
    stop();
    expect(started.every((a) => a.cancel.mock.calls.length === 1)).toBe(true);
  });

  it('con una View Transition no funde dos veces', () => {
    el.append(document.createElement('p'));
    create().animateBentoGrid(el, { skipOpacity: true });
    expect(last().keyframes[0]).not.toHaveProperty('opacity');
  });

  it('pasar el mouse por una card que está entrando no corta la entrada', () => {
    const motion = create();
    motion.addCardHover(el);
    motion.animateSkeletonToContent(el);
    const entrance = last();
    el.dispatchEvent(new Event('mouseenter'));
    expect(last()).not.toBe(entrance);
    expect(entrance.cancel).not.toHaveBeenCalled();
  });

  it('al sacar los listeners, el mouse ya no mueve nada', () => {
    const remove = create().addPressFeedback(el);
    el.dispatchEvent(new Event('mousedown'));
    const pressed = last();
    remove();
    expect(pressed.cancel).toHaveBeenCalled();
    el.dispatchEvent(new Event('mousedown'));
    expect(started).toHaveLength(1);
  });

  it('cortar el contador deja de escribir', async () => {
    const stop = create().animateCounter(el, 1000);
    expect(el.textContent).toBe('0');
    stop();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(el.textContent).toBe('0');
  });

  describe('animateScrollReveal', () => {
    type Notify = (entries: { isIntersecting: boolean }[]) => void;
    const original = globalThis.IntersectionObserver;
    const disconnect = vi.fn();
    let notify: Notify;

    beforeEach(() => {
      disconnect.mockReset();
      globalThis.IntersectionObserver = class {
        constructor(callback: Notify) {
          notify = callback;
        }
        observe = vi.fn();
        disconnect = disconnect;
      } as unknown as typeof IntersectionObserver;
    });
    afterEach(() => (globalThis.IntersectionObserver = original));

    it('espera oculto, y al entrar en vista se anima y no deja estilos', () => {
      create().animateScrollReveal(el);
      expect(el.style.opacity).toBe('0');
      notify([{ isIntersecting: false }]);
      expect(started).toHaveLength(0);

      // Un panel que medía 0 px manda los dos avisos juntos: mirar solo el primero lo dejaba oculto.
      notify([{ isIntersecting: false }, { isIntersecting: true }]);
      expect(started).toHaveLength(1);
      expect([el.style.opacity, el.style.transform]).toEqual(['', '']);
      expect(disconnect).toHaveBeenCalled();
    });

    it('sin IntersectionObserver no queda oculto', () => {
      globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;
      create().animateScrollReveal(el);
      expect(el.style.opacity).toBe('');
    });
  });

  describe('panel lateral', () => {
    let backdrop: HTMLElement;
    beforeEach(() => {
      el.innerHTML = '<div data-drawer-backdrop></div><div data-drawer-panel></div>';
      backdrop = el.firstElementChild as HTMLElement;
    });

    it('al achicar la ventana pasa a pantalla completa, y al agrandarla vuelve', () => {
      const motion = create();
      const place = (innerWidth: number) => {
        window.innerWidth = innerWidth;
        motion.placeLayoutDrawer(el, backdrop, 520);
        return [el.style.position, el.style.width, el.style.height, document.body.className];
      };
      expect(place(1600)).toEqual(['relative', '520px', '', '']);
      expect(place(390)).toEqual(['fixed', '100%', '100%', 'layout-drawer-open']);
      expect(place(1600)).toEqual(['relative', '520px', '', '']);
    });

    it.each([390, 1600])('reabrirlo a mitad de la salida la detiene (%i px)', (innerWidth) => {
      window.innerWidth = innerWidth;
      const motion = create();
      const left = vi.fn();
      motion.placeLayoutDrawer(el, backdrop);
      motion.animateLayoutDrawerLeave(el, backdrop, left);
      const exit = last();
      expect(left).not.toHaveBeenCalled();
      motion.placeLayoutDrawer(el, backdrop);
      expect(exit.cancel).toHaveBeenCalled();
      expect(el.style.display).not.toBe('none');
    });

    it('al terminar la salida queda oculto y avisa', async () => {
      const motion = create();
      const left = vi.fn();
      motion.placeLayoutDrawer(el, backdrop);
      motion.animateLayoutDrawerLeave(el, backdrop, left);
      last().finish();
      await Promise.resolve();
      expect(el.style.display).toBe('none');
      expect(left).toHaveBeenCalledTimes(1);
    });
  });
});
