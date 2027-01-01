import { Injectable, Injector, LOCALE_ID, PLATFORM_ID, afterNextRender, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { isLayoutDrawerMobile, layoutDrawerDesktopWidth } from '@core/utils/layout-drawer-size.utils';
import { formatCount } from '@core/utils/number-format.utils';

/** Curvas. Las que dependen del tema salen de los tokens `--ease-*`. */
const EASE = {
  /** Frena al llegar: lo que responde a la persona. */
  out: 'cubic-bezier(0.333, 1, 0.667, 1)',
  in: 'cubic-bezier(0.333, 0, 0.667, 0)',
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  /** Frena más: paneles y celdas que recorren mucho. */
  strongOut: 'cubic-bezier(0.25, 1, 0.5, 1)',
  strongIn: 'cubic-bezier(0.5, 0, 0.75, 0)',
  /** Casi todo el camino al principio: la cabecera. */
  expoOut: 'cubic-bezier(0.16, 1, 0.3, 1)',
  /** Se pasa y vuelve. */
  backOut: 'cubic-bezier(0.333, 1.833, 0.667, 1)',
} as const;

type Options = Pick<KeyframeAnimationOptions, 'duration' | 'easing' | 'delay' | 'fill'>;

/**
 * MotionService — las animaciones de la app, con `element.animate()` del navegador.
 *
 * - No deja estilos puestos: al terminar, el elemento vuelve a lo que dice su CSS.
 * - Una animación nueva sobre el mismo elemento sigue desde donde iba la anterior.
 * - Con «reducir movimiento» no anima, y el resultado es el mismo.
 *
 * En una plantilla, primero las directivas (`appBentoReveal`, `appCardHover`, `appPressFeedback`…), y
 * para lo que entra o sale de un `@if`, `animate.enter` y `animate.leave` con una clase de
 * `_animations.scss`. Este servicio es para lo que eso no cubre.
 */
@Injectable({ providedIn: 'root' })
export class MotionService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly injector = inject(Injector);
  private readonly locale = inject(LOCALE_ID);
  private readonly reducedMotion = this.isBrowser
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  /** Las que empezó este servicio. No toca las de CSS ni las de otro. */
  private readonly running = new WeakMap<Element, Animation>();
  /** Las del mouse, aparte: pasar por encima de una card que está entrando no corta la entrada. */
  private readonly feedback = new WeakMap<Element, { animation: Animation; to: Keyframe }>();

  /** `false` con «reducir movimiento», en el servidor o donde el navegador no anima. */
  canAnimate(): boolean {
    return this.isBrowser && !this.reducedMotion?.matches && typeof Element.prototype.animate === 'function';
  }

  /** Corta la animación de un elemento, que vuelve a lo que dice su CSS. */
  stop(el: Element | null | undefined): void {
    if (!el) return;
    this.running.get(el)?.cancel();
    this.running.delete(el);
    this.feedback.get(el)?.animation.cancel();
    this.feedback.delete(el);
  }

  // ── Entradas ──────────────────────────────────────────────────────────────

  /**
   * Las celdas de un bento entran una tras otra. Usar `[appBentoReveal]`, que ya las oculta antes.
   *
   * @param options.skipOpacity Cuando una View Transition ya funde la página, para no fundir dos veces.
   * @returns Corta lo que falte.
   */
  animateBentoGrid(
    container: HTMLElement | null | undefined,
    { skipOpacity = false }: { skipOpacity?: boolean } = {},
  ): () => void {
    if (!container) return () => undefined;
    const cells = Array.from(container.children);
    if (this.canAnimate()) {
      const duration = this.tokenMs('--duration-reveal-cell', 520);
      const stagger = this.tokenMs('--stagger-reveal', 60);
      const easing = this.token('--ease-spring') || EASE.backOut;
      cells.forEach((cell, i) =>
        this.play(
          cell,
          [{ transform: 'translateY(30px) scale(0.9)', ...(skipOpacity ? {} : { opacity: 0 }) }, {}],
          { duration, easing, delay: i * stagger },
        ),
      );
    }
    // La animación ya las tiene en su punto de partida: no parpadean.
    container.classList.remove('is-reveal-pending');
    return () => cells.forEach((cell) => this.stop(cell));
  }

  /** La cabecera de una pantalla: aparece, crece un poco y se enfoca. */
  animateHero(el: HTMLElement | null | undefined): void {
    if (!el) return;
    this.play(el, [{ opacity: 0, transform: 'scale(0.95)', filter: 'blur(8px)' }, { filter: 'blur(0)' }], {
      duration: 700,
      easing: EASE.expoOut,
    });
  }

  /** El contenido que reemplaza a un skeleton. */
  animateSkeletonToContent(el: HTMLElement): void {
    this.play(el, [{ opacity: 0, transform: 'translateY(8px)' }, {}], { duration: 280, easing: EASE.strongOut });
  }

  /**
   * Aparece al entrar en vista. Usar `[appScrollReveal]`.
   *
   * @returns Deja de mirar. Hay que llamarla al destruir.
   */
  animateScrollReveal(
    el: HTMLElement,
    { y = 32, delay = 0, threshold = 0.15 }: { y?: number; delay?: number; threshold?: number } = {},
  ): () => void {
    // Sin el observer nunca se sabría que ya está a la vista: no puede quedar oculto.
    if (!this.canAnimate() || typeof IntersectionObserver === 'undefined') return () => undefined;

    const from = { opacity: '0', transform: `translateY(${y}px)` };
    Object.assign(el.style, from);
    const observer = new IntersectionObserver(
      (entries) => {
        // Un mismo lote puede traer varios avisos del elemento: «no visible» mientras un panel medía
        // 0 px, y después «visible». Mirar solo el primero lo dejaba oculto.
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        this.play(el, [from, {}], {
          duration: this.tokenMs('--duration-slow', 450),
          easing: this.token('--ease-out') || EASE.strongOut,
          delay: delay * 1000,
        });
        Object.assign(el.style, { opacity: '', transform: '' });
      },
      { threshold },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }

  // ── Respuesta al mouse ────────────────────────────────────────────────────

  /**
   * Hover de una card: sube y se le marca la sombra. Usar `[appCardHover]`.
   *
   * @returns Saca los listeners.
   */
  addCardHover(el: HTMLElement | null | undefined): () => void {
    if (!el) return () => undefined;
    return this.listen(el, {
      // Los tokens se leen cada vez: el tema puede cambiar con la card ya puesta.
      mouseenter: () =>
        this.press(
          el,
          {
            transform: 'translateY(-2px)',
            boxShadow: this.token('--card-shadow-hover-glow') || this.token('--card-shadow-hover'),
            borderColor: this.token('--border-strong'),
          },
          { duration: 220, easing: EASE.out },
        ),
      mouseleave: () => this.release(el, { duration: 320, easing: EASE.inOut }),
    });
  }

  /** Se hunde al apretar. Usar `appPressFeedback="press"`. */
  addPressFeedback(el: HTMLElement): () => void {
    const up = () => this.release(el, { duration: 200, easing: EASE.out });
    return this.listen(el, {
      mousedown: () => this.press(el, { transform: 'scale(0.98)' }, { duration: 100, easing: EASE.out }),
      mouseup: up,
      mouseleave: up,
    });
  }

  /** Sube al pasar por encima y se hunde al apretar. Usar `appPressFeedback`. */
  addInteractiveFeedback(el: HTMLElement): () => void {
    const over = () =>
      this.press(el, { transform: 'translateY(-1px) scale(1.02)' }, { duration: 200, easing: EASE.out });
    return this.listen(el, {
      mouseenter: over,
      mouseleave: () => this.release(el, { duration: 250, easing: EASE.inOut }),
      mousedown: () =>
        this.press(el, { transform: 'translateY(0) scale(0.98)' }, { duration: 100, easing: EASE.out }),
      mouseup: over,
    });
  }

  // ── Avisos ────────────────────────────────────────────────────────────────

  /** «Guardado»: se encoge, se pasa y vuelve. */
  animateSuccessFeedback(el: HTMLElement): void {
    this.play(
      el,
      [
        { transform: 'scale(1)', easing: EASE.in },
        { transform: 'scale(0.94)', offset: 0.167, easing: EASE.backOut },
        { transform: 'scale(1.06)', offset: 0.542, easing: EASE.out },
        { transform: 'scale(1)' },
      ],
      { duration: 480 },
    );
  }

  /** «No se pudo guardar»: tiembla. */
  animateFormError(el: HTMLElement): void {
    const at = (x: number, offset: number) => ({ transform: `translateX(${x}px)`, offset, easing: EASE.out });
    this.play(el, [at(0, 0), at(6, 0.146), at(-5, 0.39), at(5, 0.634), at(-3, 0.829), at(0, 1)], {
      duration: 410,
    });
  }

  /** La campana se balancea. Se mueve el ícono y no el fondo del botón. */
  animateBell(el: HTMLElement): void {
    const at = (deg: number, offset: number, easing: string = EASE.inOut) => ({
      transform: `rotate(${deg}deg)`,
      transformOrigin: '50% 0',
      offset,
      easing,
    });
    this.play(
      el.querySelector('svg') ?? el,
      [at(0, 0, EASE.out), at(20, 0.14), at(-16, 0.351), at(13, 0.526), at(-9, 0.684), at(5, 0.825, EASE.out), at(0, 1)],
      { duration: 570 },
    );
  }

  /**
   * Cuenta hasta un número, en el formato del idioma.
   *
   * @param from Desde dónde: al actualizar un KPI, el valor que ya se veía.
   * @returns La corta. Hay que llamarla al destruir: si no, sigue escribiendo en un nodo que ya no está.
   */
  animateCounter(el: HTMLElement, target: number, suffix = '', from = 0): () => void {
    const show = (value: number) => {
      el.textContent = formatCount(value, this.locale, target) + suffix;
    };
    if (!this.canAnimate() || from === target) {
      show(target);
      return () => undefined;
    }

    const start = performance.now();
    let frame = 0;
    const step = () => {
      const left = 1 - Math.min((performance.now() - start) / 1200, 1);
      show(left ? target - (target - from) * left ** 3 : target);
      if (left) frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }

  // ── Cambios de layout ─────────────────────────────────────────────────────

  /**
   * Cambia el layout de una grilla y lleva cada celda de donde estaba a donde quedó. Usar
   * `[appBentoGridLayout]`.
   */
  animateBentoLayoutChange(grid: HTMLElement, onLayoutChange: () => void, onComplete?: () => void): void {
    const cells = Array.from(grid.children) as HTMLElement[];
    if (!this.canAnimate() || cells.length === 0) {
      onLayoutChange();
      onComplete?.();
      return;
    }

    const before = cells.map((cell) => cell.getBoundingClientRect());
    onLayoutChange();
    // Después de que Angular aplique el cambio y antes de que se vea.
    afterNextRender(
      () => {
        cells.forEach((cell) => this.stop(cell));
        const after = cells.map((cell) => cell.getBoundingClientRect());
        const moves = cells.map((cell, i) => {
          const [a, b] = [before[i], after[i]];
          const from: Keyframe = { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` };
          const to: Keyframe = { transform: 'none' };
          if (Math.abs(a.width - b.width) > 1) [from['width'], to['width']] = [`${a.width}px`, `${b.width}px`];
          if (Math.abs(a.height - b.height) > 1) [from['height'], to['height']] = [`${a.height}px`, `${b.height}px`];
          if (from['width'] || from['height']) from['overflow'] = to['overflow'] = 'hidden';
          return this.play(cell, [from, to], { duration: 450, easing: EASE.strongOut });
        });
        void Promise.allSettled(moves.map((move) => move?.finished)).then(() => onComplete?.());
      },
      { injector: this.injector },
    );
  }

  // ── Paneles ───────────────────────────────────────────────────────────────

  /** `app-drawer`: el fondo aparece y el panel entra desde la derecha. */
  animateDrawerEnter(backdrop: HTMLElement, panel: HTMLElement): void {
    this.play(backdrop, [{ opacity: 0 }, {}], { duration: 350, easing: EASE.out });
    this.play(panel, [{ transform: 'translateX(100%)' }, {}], { duration: 450, easing: EASE.strongOut });
  }

  animateDrawerLeave(backdrop: HTMLElement, panel: HTMLElement, onComplete: () => void): void {
    this.leave(backdrop, { opacity: 0 }, { duration: 300, easing: EASE.in });
    const exit = this.leave(panel, { transform: 'translateX(100%)' }, { duration: 350, easing: EASE.strongIn });
    this.whenDone(exit, onComplete);
  }

  /** `app-modal`: el fondo aparece y el cuadro crece un poco. */
  animateModalEnter(backdrop: HTMLElement, panel: HTMLElement): void {
    this.play(backdrop, [{ opacity: 0 }, {}], { duration: 300, easing: EASE.out });
    this.play(panel, [{ opacity: 0, transform: 'scale(0.93)' }, {}], { duration: 300, easing: EASE.expoOut });
  }

  animateModalLeave(backdrop: HTMLElement, panel: HTMLElement, onComplete: () => void): void {
    this.leave(backdrop, { opacity: 0 }, { duration: 200, easing: EASE.in });
    const exit = this.leave(panel, { opacity: 0, transform: 'scale(0.93)' }, { duration: 200, easing: EASE.in });
    this.whenDone(exit, onComplete);
  }

  /**
   * El panel lateral de la app, en su lugar y sin animar: también al cambiar el tamaño de la ventana.
   * En un celular tapa la pantalla; en escritorio le quita ancho al contenido.
   */
  placeLayoutDrawer(drawer: HTMLElement, backdrop: HTMLElement | null, widthOverride?: number): void {
    const panel = drawer.querySelector('[data-drawer-panel]');
    [drawer, backdrop, panel].forEach((el) => this.stop(el));

    const isMobile = isLayoutDrawerMobile(window.innerWidth);
    document.body.classList.toggle('layout-drawer-open', isMobile); // sin scroll detrás
    Object.assign(
      drawer.style,
      isMobile
        ? { position: 'fixed', inset: '0', width: '100%', height: '100%', display: 'block', zIndex: '60' }
        : {
            position: 'relative',
            inset: '',
            width: `${layoutDrawerDesktopWidth(window.innerWidth, widthOverride)}px`,
            height: '',
            display: 'flex',
            flexDirection: 'column',
            zIndex: '',
          },
      { overflow: 'hidden' },
    );
    if (backdrop) {
      Object.assign(backdrop.style, { display: isMobile ? 'block' : 'none', opacity: isMobile ? '0.5' : '0' });
    }
  }

  animateLayoutDrawerEnter(drawer: HTMLElement, backdrop: HTMLElement | null, widthOverride?: number): void {
    this.placeLayoutDrawer(drawer, backdrop, widthOverride);
    if (isLayoutDrawerMobile(window.innerWidth)) {
      if (backdrop) this.play(backdrop, [{ opacity: 0 }, {}], { duration: 300, easing: EASE.out });
      const panel = drawer.querySelector('[data-drawer-panel]');
      if (panel) this.play(panel, [{ transform: 'translateX(100%)' }, {}], { duration: 400, easing: EASE.strongOut });
      return;
    }
    this.play(drawer, [{ width: 0, opacity: 0 }, {}], { duration: 450, easing: EASE.strongOut });
  }

  animateLayoutDrawerLeave(drawer: HTMLElement, backdrop: HTMLElement | null, onComplete: () => void): void {
    const panel = drawer.querySelector('[data-drawer-panel]');
    document.body.classList.remove('layout-drawer-open');

    const exit = { duration: 350, easing: EASE.strongIn };
    let leaving: Animation | null;
    if (isLayoutDrawerMobile(window.innerWidth)) {
      if (backdrop) this.leave(backdrop, { opacity: 0 }, { duration: 250, easing: EASE.in });
      leaving = this.leave(panel ?? drawer, { transform: 'translateX(100%)' }, exit);
    } else {
      leaving = this.leave(drawer, { width: '0px', opacity: 0 }, exit);
    }
    this.whenDone(leaving, () => {
      Object.assign(drawer.style, { display: 'none', position: '', inset: '', height: '', zIndex: '' });
      if (backdrop) Object.assign(backdrop.style, { display: 'none', opacity: '0' });
      [drawer, backdrop, panel].forEach((el) => this.stop(el));
      onComplete();
    });
  }

  // ── Por dentro ────────────────────────────────────────────────────────────

  private play(el: Element, keyframes: Keyframe[], options: Options): Animation | null {
    this.running.get(el)?.cancel();
    if (!this.canAnimate()) return null;
    const animation = this.start(el, keyframes, options);
    this.running.set(el, animation);
    return animation;
  }

  /** Lo lleva a `to` desde como se ve ahora, y se queda ahí: para una salida que después se desmonta. */
  private leave(el: Element, to: Keyframe, options: Options): Animation | null {
    return this.play(el, [this.current(el, to), to], { ...options, fill: 'both' });
  }

  /** Como `leave`, para el mouse. `release` lo devuelve. */
  private press(el: Element, to: Keyframe, options: Options): void {
    const from = this.current(el, to);
    this.feedback.get(el)?.animation.cancel();
    this.feedback.set(el, { animation: this.start(el, [from, to], { ...options, fill: 'both' }), to });
  }

  private release(el: Element, options: Options): void {
    const pressed = this.feedback.get(el);
    if (!pressed) return;
    const from = this.current(el, pressed.to);
    pressed.animation.cancel();
    this.feedback.set(el, { animation: this.start(el, [from, {}], options), to: pressed.to });
  }

  private start(el: Element, keyframes: Keyframe[], options: Options): Animation {
    const animation = el.animate(keyframes, { fill: 'backwards', ...options });
    // Cortarla rechaza la promesa, y acá no es un error.
    animation.finished.catch(() => undefined);
    return animation;
  }

  /** Cómo se ve ahora, en las propiedades de `to`. */
  private current(el: Element, to: Keyframe): Keyframe {
    const style = getComputedStyle(el) as unknown as Record<string, string>;
    return Object.fromEntries(Object.keys(to).map((property) => [property, style[property]]));
  }

  /** Avisa al terminar, no si la cortan: reabrir un panel a mitad de la salida la cancela. */
  private whenDone(animation: Animation | null, done: () => void): void {
    if (animation) animation.finished.then(done, () => undefined);
    else done();
  }

  private listen(el: HTMLElement, handlers: Record<string, () => void>): () => void {
    if (!this.canAnimate()) return () => undefined;
    const entries = Object.entries(handlers);
    entries.forEach(([event, handler]) => el.addEventListener(event, handler));
    return () => {
      entries.forEach(([event, handler]) => el.removeEventListener(event, handler));
      this.stop(el);
    };
  }

  private token(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  private tokenMs(name: string, fallback: number): number {
    const value = this.token(name);
    const amount = parseFloat(value);
    if (!amount) return fallback;
    return value.endsWith('ms') ? amount : amount * 1000;
  }
}
