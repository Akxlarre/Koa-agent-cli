import { TestBed } from "@angular/core/testing";
import { PLATFORM_ID } from "@angular/core";
import { GsapAnimationsService } from "./gsap-animations.service";

/**
 * Tests run with PLATFORM_ID='server' so shouldAnimate() returns false.
 * This covers the "no-op / fallback" paths without triggering real GSAP tweens.
 */
describe("GsapAnimationsService (server context)", () => {
  let service: GsapAnimationsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: "server" }],
    });
    service = TestBed.inject(GsapAnimationsService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("canAnimate() should return false in server context", () => {
    expect(service.canAnimate()).toBe(false);
  });

  it("animateThemeChange() should invoke the onSwap callback", async () => {
    let called = false;
    await service.animateThemeChange(() => {
      called = true;
    });
    expect(called).toBe(true);
  });

  it("animateThemeChange() should return a resolved Promise", async () => {
    await expect(service.animateThemeChange(() => {})).resolves.toBeUndefined();
  });

  it("animateCounter() should set textContent directly when not animating", () => {
    const el = document.createElement("span");
    service.animateCounter(el, 42, "%");
    expect(el.textContent).toBe("42%");
  });

  it("animateCounter() should use empty string suffix by default", () => {
    const el = document.createElement("span");
    service.animateCounter(el, 100);
    expect(el.textContent).toBe("100");
  });

  it("animatePageLeave() should invoke onComplete immediately when not animating", () => {
    const el = document.createElement("div");
    let called = false;
    service.animatePageLeave(el, () => {
      called = true;
    });
    expect(called).toBe(true);
  });

  it("animatePanelOut() should invoke onComplete immediately when not animating", () => {
    const el = document.createElement("div");
    let called = false;
    service.animatePanelOut(el, () => {
      called = true;
    });
    expect(called).toBe(true);
  });

  it("animateDrawerOut() should invoke onComplete immediately when not animating", () => {
    const el = document.createElement("div");
    let called = false;
    service.animateDrawerOut(el, () => {
      called = true;
    });
    expect(called).toBe(true);
  });

  it("addPressFeedback() should return a no-op cleanup function when not animating", () => {
    const el = document.createElement("button");
    const cleanup = service.addPressFeedback(el);
    expect(typeof cleanup).toBe("function");
    expect(() => cleanup()).not.toThrow();
  });

  it("killAll() should not throw in server context", () => {
    expect(() => service.killAll()).not.toThrow();
  });
});

/**
 * animateScrollReveal() en el navegador. IntersectionObserver se reemplaza por un
 * doble que el test dispara a mano: así se prueba la decisión (cuándo revelar) sin
 * depender del layout de jsdom, que no tiene.
 */
describe("GsapAnimationsService.animateScrollReveal (browser)", () => {
  type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;
  let callback: Callback | null;
  let disconnect: ReturnType<typeof vi.fn>;
  let service: GsapAnimationsService;
  const original = globalThis.IntersectionObserver;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    // jsdom no implementa matchMedia, y GSAP y el service lo consultan en el navegador.
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    })) as unknown as typeof window.matchMedia;
    callback = null;
    disconnect = vi.fn();
    globalThis.IntersectionObserver = class {
      constructor(cb: Callback) {
        callback = cb;
      }
      observe() {}
      disconnect = disconnect;
    } as unknown as typeof IntersectionObserver;
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: "browser" }],
    });
    service = TestBed.inject(GsapAnimationsService);
    vi.spyOn(service, "canAnimate").mockReturnValue(true);
    (service as unknown as { prefersReducedMotion: boolean }).prefersReducedMotion = false;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = original;
    window.matchMedia = originalMatchMedia;
  });

  it("arranca oculto y se revela cuando el elemento entra en vista", () => {
    const el = document.createElement("div");
    service.animateScrollReveal(el);
    expect(el.style.opacity).toBe("0");
    callback?.([{ isIntersecting: true }]);
    expect(disconnect).toHaveBeenCalled();
  });

  it("no se queda oculto si el lote trae primero un aviso de 'no visible'", () => {
    // Pasa cuando un panel vecino mide 0 px al montar y después se expande: el
    // primer aviso del lote es 'no visible' y el segundo 'visible'. Mirar solo el
    // primero dejaba el elemento en opacity 0 para siempre.
    const el = document.createElement("div");
    service.animateScrollReveal(el);
    callback?.([{ isIntersecting: false }, { isIntersecting: true }]);
    expect(disconnect).toHaveBeenCalled();
  });

  it("no hace nada mientras ningún aviso diga visible", () => {
    const el = document.createElement("div");
    service.animateScrollReveal(el);
    callback?.([{ isIntersecting: false }]);
    expect(disconnect).not.toHaveBeenCalled();
  });

  it("el cleanup desconecta el observer", () => {
    const cleanup = service.animateScrollReveal(document.createElement("div"));
    cleanup();
    expect(disconnect).toHaveBeenCalled();
  });

  it("sin IntersectionObserver muestra el elemento en vez de dejarlo oculto", () => {
    globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;
    const el = document.createElement("div");
    service.animateScrollReveal(el);
    expect(el.style.opacity).toBe("1");
  });
});

describe("GsapAnimationsService — panel del layout", () => {
  let service: GsapAnimationsService;
  let host: HTMLElement;
  let backdrop: HTMLElement;
  const width = window.innerWidth;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(GsapAnimationsService);
    host = document.createElement("div");
    host.innerHTML = "<div data-drawer-backdrop></div><div data-drawer-panel></div>";
    backdrop = host.firstElementChild as HTMLElement;
    document.body.append(host);
  });
  afterEach(() => {
    window.innerWidth = width;
    document.body.className = "";
    host.remove();
  });

  it("al achicar la ventana pasa a pantalla completa, y al agrandarla vuelve", () => {
    window.innerWidth = 1600;
    service.placeLayoutDrawer(host, backdrop, 520);
    expect([host.style.position, host.style.width]).toEqual(["relative", "520px"]);

    window.innerWidth = 390;
    service.placeLayoutDrawer(host, backdrop, 520);
    expect([host.style.position, host.style.width]).toEqual(["fixed", "100%"]);
    expect(document.body.classList.contains("layout-drawer-open")).toBe(true);

    window.innerWidth = 1600;
    service.placeLayoutDrawer(host, backdrop, 520);
    expect([host.style.position, host.style.width, host.style.height]).toEqual(["relative", "520px", ""]);
    expect(document.body.classList.contains("layout-drawer-open")).toBe(false);
  });

  it.each([390, 1600])("reabrirlo a mitad de la salida la detiene (%i px)", async (innerWidth) => {
    vi.spyOn(service as unknown as { shouldAnimate(): boolean }, "shouldAnimate").mockReturnValue(true);
    window.innerWidth = innerWidth;
    const onLeft = vi.fn();
    service.placeLayoutDrawer(host, backdrop);
    service.animateLayoutDrawerLeave(host, backdrop, onLeft);
    service.placeLayoutDrawer(host, backdrop);
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(onLeft).not.toHaveBeenCalled();
    expect(host.style.display).not.toBe("none");
  });
});
