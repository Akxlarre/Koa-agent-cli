import { defineConfig, devices } from '@playwright/test';

/**
 * Revisión visual y de accesibilidad: `npm run qa:visual`. Qué pantallas mira, en `e2e/calidad/pantallas.ts`.
 * Aparte de `playwright.config.ts` porque corre en un solo navegador: una captura no se compara entre dos.
 */
export default defineConfig({
  testDir: './e2e/calidad',
  // Cada sistema dibuja las letras a su manera: Linux, Mac y Windows llevan cada uno sus capturas.
  snapshotPathTemplate: '{testDir}/referencias/{platform}/{arg}{ext}',
  // Una captura nueva no se aprueba sola: la mira una persona y corre `npm run qa:visual:aprobar`.
  updateSnapshots: 'none',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  // Sin reintentos: lo que falla una vez de cada dos es un problema, no mala suerte.
  retries: 0,
  reporter: [['html', { open: 'never' }], ['list']],
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.001 },
  },
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:4200',
    // El dibujo de las letras y de los colores cambia entre tu equipo y el CI: así sale igual en los dos.
    launchOptions: { args: ['--font-render-hinting=none', '--disable-lcd-text', '--force-color-profile=srgb'] },
    locale: 'es',
    timezoneId: 'UTC',
  },
  webServer: {
    command: 'npx ng serve',
    url: 'http://localhost:4200',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
