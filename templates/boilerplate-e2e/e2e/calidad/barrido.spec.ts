import { expect, test } from '@playwright/test';
import { environment } from '../../src/environments/environment';
import { PANTALLAS, PERFIL } from './pantallas';
import { problemasDeAccesibilidad } from './soporte/accesibilidad';
import { asentar, preparar, type Tema } from './soporte/navegador';

const ANCHOS = { celular: { width: 375, height: 812 }, escritorio: { width: 1440, height: 900 } };
const TEMAS: Tema[] = ['light', 'dark'];
const comun = { supabaseUrl: environment.supabase.url, persona: PERFIL };

for (const pantalla of PANTALLAS) {
  for (const [ancho, viewport] of Object.entries(ANCHOS)) {
    for (const tema of TEMAS) {
      test(`${pantalla.nombre} · ${ancho} · ${tema}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        const problemas = await preparar(page, { ...comun, ...pantalla, tema });
        await page.goto(pantalla.ruta);
        await asentar(page);

        // Una guarda que redirige dejaría revisando otra pantalla, en verde.
        expect(new URL(page.url()).pathname, 'terminó en otra ruta').toBe(pantalla.ruta);

        // `soft`: con una que falle, igual se ven las demás.
        expect.soft(problemas, 'errores al abrirla').toEqual([]);
        const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect.soft(sobra, 'px que se salen del ancho de la pantalla').toBeLessThanOrEqual(0);
        expect
          .soft(await problemasDeAccesibilidad(page, pantalla.a11yPendiente), 'accesibilidad')
          .toEqual([]);
        await expect.soft(page).toHaveScreenshot(`${pantalla.nombre}-${ancho}-${tema}.png`);
      });
    }
  }
}

// El menú está en las pantallas con sesión: sin ninguna, no hay menú que revisar.
const conMenu = PANTALLAS.find((p) => p.conSesion);
if (conMenu) {
  test('todo lo que está en el menú está en `pantallas.ts`', async ({ page }) => {
    await preparar(page, { ...comun, ...conMenu, tema: 'light' });
    await page.goto(conMenu.ruta);
    await asentar(page);

    const menu = page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link');
    const rutas = await menu.evaluateAll((links) =>
      links.map((a) => new URL((a as HTMLAnchorElement).href).pathname),
    );
    expect(rutas.length, 'no encontró el menú').toBeGreaterThan(0);
    const revisadas = PANTALLAS.map((p) => p.ruta);
    expect(rutas.filter((ruta) => !revisadas.includes(ruta)), 'pantallas que nadie revisa').toEqual([]);
  });
}
