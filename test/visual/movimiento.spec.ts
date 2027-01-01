import { expect, test, type Page } from '@playwright/test';
import { abrir } from './abrir';
import { comparar, contraReferencia, medir, PASO, terminar, type Curvas } from './medir';

const disparar = (page: Page, caso: string) => () =>
  page.evaluate((c) => document.querySelector<HTMLElement>(`[data-caso="${c}"]`)!.click(), caso);

/** Las que arrancan con un botón de la galería, y cuánto duran. */
const CON_BOTON: Record<string, { hasta?: number; selector?: string }> = {
  'grilla-entra': {},
  'grilla-cambia': { selector: '[data-mide^="celda"]' },
  aparece: {},
  'aparece-al-bajar': {},
  cabecera: { selector: 'app-section-hero > *' },
  contador: { hasta: 1_500 },
  exito: { selector: 'app-async-btn button' },
  error: { selector: 'app-async-btn button' },
  drawer: { selector: '[aria-hidden]:has(+ [data-drawer-panel]), [data-drawer-panel]' },
  modal: { selector: '.modal-overlay__wrapper [aria-hidden].fixed, [role="dialog"]' },
};

for (const [caso, opciones] of Object.entries(CON_BOTON)) {
  test(caso, async ({ page }, info) => {
    await abrir(page, '/galeria/movimiento', { movimiento: true });
    const curvas = await medir(page, disparar(page, caso), opciones);
    expect(Object.keys(curvas), 'no se movió nada').not.toEqual([]);
    expect(contraReferencia(info, caso, curvas)).toEqual([]);
  });
}

test('drawer-sale', async ({ page }, info) => {
  await abrir(page, '/galeria/movimiento', { movimiento: true });
  await disparar(page, 'drawer')();
  await terminar(page);
  const curvas = await medir(page, () => page.keyboard.press('Escape'), {
    hasta: 600,
    selector: CON_BOTON['drawer'].selector,
  });
  expect(contraReferencia(info, 'drawer-sale', curvas)).toEqual([]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('modal-sale', async ({ page }, info) => {
  await abrir(page, '/galeria/movimiento', { movimiento: true });
  await disparar(page, 'modal')();
  await terminar(page);
  const curvas = await medir(page, () => page.keyboard.press('Escape'), {
    hasta: 400,
    selector: CON_BOTON['modal'].selector,
  });
  expect(contraReferencia(info, 'modal-sale', curvas)).toEqual([]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

for (const pieza of ['tarjeta', 'boton', 'boton-press']) {
  test(`${pieza}: pasar por encima, apretar y soltar`, async ({ page }, info) => {
    await abrir(page, '/galeria/movimiento', { movimiento: true });
    const objetivo = page.locator(`[data-hover="${pieza}"]`);
    const selector = `[data-mide="${pieza}"]`;
    const pasos: [string, () => Promise<void>][] = [
      ['entra', () => objetivo.hover()],
      ['aprieta', () => page.mouse.down()],
      ['suelta', () => page.mouse.up()],
      ['sale', () => page.mouse.move(0, 0)],
    ];
    for (const [paso, accion] of pasos) {
      const curvas = await medir(page, accion, { hasta: 400, selector });
      expect.soft(contraReferencia(info, `${pieza}-${paso}`, curvas), paso).toEqual([]);
    }
  });
}

for (const [ancho, viewport] of Object.entries({
  celular: { width: 375, height: 812 },
  escritorio: { width: 1440, height: 900 },
})) {
  test(`panel lateral en ${ancho}`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await abrir(page, '/app/galeria', { movimiento: true });
    await page.getByRole('button', { name: /menú de ana/i }).click();
    await page.clock.runFor(600);
    const selector = 'app-layout-drawer, app-layout-drawer [data-drawer-panel], main';
    const entra = await medir(page, () => page.getByRole('menuitem', { name: 'Ajustes' }).click(), { selector });
    expect.soft(contraReferencia(info, `panel-${ancho}-entra`, entra)).toEqual([]);
    const sale = await medir(page, () => page.keyboard.press('Escape'), { hasta: 600, selector });
    expect.soft(contraReferencia(info, `panel-${ancho}-sale`, sale)).toEqual([]);
  });
}

test('campana', async ({ page }, info) => {
  await abrir(page, '/app/galeria', { movimiento: true });
  const campana = page.getByRole('button', { name: /^notificaciones/i });
  const curvas = await medir(page, () => campana.click(), {
    selector: '[data-llm-action="open-notifications-panel"] svg',
  });
  expect(Object.keys(curvas), 'no se movió nada').not.toEqual([]);
  expect(contraReferencia(info, 'campana', curvas)).toEqual([]);
});

test('con «reducir movimiento» no se mueve nada', async ({ page }) => {
  await abrir(page, '/galeria/movimiento');
  for (const caso of ['grilla-entra', 'aparece', 'aparece-al-bajar', 'cabecera', 'drawer']) {
    const selector = CON_BOTON[caso].selector;
    const curvas = await medir(page, disparar(page, caso), { hasta: 300, selector });
    expect.soft(curvas, caso).toEqual({});
  }
});

// Si el medidor no viera las animaciones de CSS, cualquiera daría «ya no se mueve»,
// o peor: una que el reloj no gobierna pasaría según lo rápida que fuera la máquina.
test('el medidor ve igual una animación de CSS, de element.animate() y de JavaScript', async ({ page }) => {
  const curvas: Curvas[] = [];
  for (const modo of ['css', 'waapi', 'js']) {
    await page.goto('about:blank');
    await page.clock.install();
    await page.setContent(`<style>@keyframes k { from { opacity: 0; translate: 100px } }</style>
      <div data-mide="a" style="width:50px;height:50px"></div>`);
    curvas.push(
      await medir(
        page,
        () =>
          page.evaluate((m) => {
            const el = document.querySelector<HTMLElement>('[data-mide]')!;
            if (m === 'css') el.style.animation = 'k 400ms linear';
            if (m === 'waapi') el.animate([{ opacity: 0, transform: 'translateX(100px)' }, {}], 400);
            if (m !== 'js') return;
            const inicio = performance.now();
            const cuadro = () => {
              const p = Math.min(1, (performance.now() - inicio) / 400);
              el.style.opacity = String(p);
              el.style.transform = `translateX(${100 * (1 - p)}px)`;
              if (p < 1) requestAnimationFrame(cuadro);
            };
            cuadro();
          }, modo),
        { hasta: 500 },
      ),
    );
  }
  expect(curvas[0]['a.opacidad'][200 / PASO]).toBeCloseTo((200 + PASO / 2) / 400, 2);
  expect(comparar(curvas[0], curvas[1])).toEqual([]);
  expect(comparar(curvas[0], curvas[2])).toEqual([]);
  // Y nota la diferencia: con la mitad de velocidad no son la misma.
  const lenta = { 'a.opacidad': curvas[0]['a.opacidad'].map((v) => v! / 2) };
  expect(comparar(curvas[0], lenta).length).toBeGreaterThan(0);
});
