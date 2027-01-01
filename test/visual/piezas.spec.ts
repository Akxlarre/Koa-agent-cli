import { expect, test, type Page } from '@playwright/test';
import { problemasDeAccesibilidad } from '../../templates/boilerplate-e2e/e2e/calidad/soporte/accesibilidad';
import type { Tema } from '../../templates/boilerplate-e2e/e2e/calidad/soporte/navegador';
import { abrir } from './abrir';

const ANCHOS = { celular: { width: 375, height: 812 }, escritorio: { width: 1440, height: 900 } };
const TEMAS: Tema[] = ['light', 'dark'];

const SIN_ARREGLO = [
  // «Excel. Sin permiso»: la pausa entre los dos renglones es para quien lo escucha, y axe la cuenta
  // como otro texto.
  '[role="menuitem"][aria-disabled="true"]',
];

/** Lo que se abre por encima de la página, y cómo se llega. */
const ABIERTAS: Record<string, { ruta: string; abrir: (page: Page) => Promise<void> }> = {
  'menu-de-usuario': { ruta: '/app/galeria', abrir: (p) => p.getByRole('button', { name: /menú de ana/i }).click() },
  notificaciones: { ruta: '/app/galeria', abrir: (p) => p.getByRole('button', { name: /^notificaciones/i }).click() },
  avisos: { ruta: '/app/galeria', abrir: (p) => p.getByRole('button', { name: 'Mostrar avisos' }).click() },
  pregunta: { ruta: '/app/galeria', abrir: (p) => p.getByRole('button', { name: 'Preguntar' }).click() },
  'pedir-motivo': { ruta: '/app/galeria', abrir: (p) => p.getByRole('button', { name: 'Pedir motivo' }).click() },
  drawer: { ruta: '/app/galeria', abrir: (p) => p.getByRole('button', { name: 'Abrir drawer' }).click() },
  modal: { ruta: '/app/galeria', abrir: (p) => p.getByRole('button', { name: 'Ver comprobante' }).click() },
  'mi-cuenta': {
    ruta: '/app/galeria',
    abrir: async (p) => {
      await p.getByRole('button', { name: /menú de ana/i }).click();
      await p.getByRole('menuitem', { name: 'Ajustes' }).click();
    },
  },
  calendario: {
    ruta: '/galeria/piezas',
    abrir: (p) => p.locator('[data-pieza="date-input"]').getByRole('button').first().click(),
  },
  'calendario-meses': {
    ruta: '/galeria/piezas',
    abrir: async (p) => {
      await p.locator('[data-pieza="date-input"]').getByRole('button').first().click();
      await p.getByRole('dialog').getByRole('button', { name: /^Marzo/ }).click();
    },
  },
  'lista-para-ordenar': {
    ruta: '/galeria/piezas',
    abrir: (p) => p.locator('[data-pieza="sort-control"]').getByRole('combobox').last().click(),
  },
  'lista-con-buscador': {
    ruta: '/galeria/piezas',
    abrir: (p) => p.getByRole('combobox', { name: 'Cliente' }).click(),
  },
  'menu-de-fila': {
    ruta: '/galeria/piezas',
    abrir: (p) => p.locator('[data-pieza="menu"]').getByRole('button').click(),
  },
  ayuda: {
    ruta: '/galeria/piezas',
    abrir: (p) => p.locator('[data-pieza="popover"]').getByRole('button').click(),
  },
  'menu-de-acciones': {
    ruta: '/galeria/piezas',
    abrir: (p) => p.locator('[data-pieza="section-hero-slim"]').getByRole('button', { name: 'Más' }).click(),
  },
};

for (const [ancho, viewport] of Object.entries(ANCHOS)) {
  for (const tema of TEMAS) {
    test.describe(`${ancho} · ${tema}`, () => {
      test.use({ viewport });

      test('piezas', async ({ page }) => {
        const problemas = await abrir(page, '/galeria/piezas', { tema });
        expect.soft(problemas, 'errores al abrirla').toEqual([]);
        expect.soft(await problemasDeAccesibilidad(page, {}, SIN_ARREGLO), 'accesibilidad').toEqual([]);
        for (const pieza of await page.locator('[data-pieza]').all()) {
          const nombre = await pieza.getAttribute('data-pieza');
          await expect.soft(pieza).toHaveScreenshot(`${nombre}-${ancho}-${tema}.png`);
        }
      });

      for (const [nombre, caso] of Object.entries(ABIERTAS)) {
        test(nombre, async ({ page }) => {
          const problemas = await abrir(page, caso.ruta, { tema });
          await caso.abrir(page);
          await page.clock.runFor(600);
          expect.soft(problemas, 'errores al abrirla').toEqual([]);
          expect.soft(await problemasDeAccesibilidad(page, {}, SIN_ARREGLO), 'accesibilidad').toEqual([]);
          await expect.soft(page).toHaveScreenshot(`abierta-${nombre}-${ancho}-${tema}.png`);
        });
      }
    });
  }
}
