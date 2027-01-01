import { defineConfig } from '@playwright/test';

/** La corre `correr.mjs`, que deja en `KOA_PROYECTO` un proyecto con la galería puesta. */
const proyecto = process.env['KOA_PROYECTO'];
if (!proyecto) throw new Error('Se corre con `npm run test:visual`.');

export default defineConfig({
  testDir: '.',
  outputDir: '../../tmp/visual/resultados',
  // Sin el sistema en la ruta: se comparan siempre en Linux, con la fuente y el navegador fijos en package.json.
  snapshotPathTemplate: '{testDir}/referencias/{arg}{ext}',
  updateSnapshots: 'none',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: [['html', { open: 'never', outputFolder: '../../tmp/visual/informe' }], ['list']],
  expect: { toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.001 } },
  use: {
    browserName: 'chromium',
    // El dibujo de las letras y de los colores depende de cada Linux: así sale igual en todos.
    launchOptions: { args: ['--font-render-hinting=none', '--disable-lcd-text', '--force-color-profile=srgb'] },
    baseURL: 'http://localhost:4317',
    viewport: { width: 1440, height: 900 },
    locale: 'es',
    timezoneId: 'UTC',
  },
  webServer: {
    command: 'npx ng serve --port 4317 --no-hmr --live-reload=false',
    cwd: proyecto,
    url: 'http://localhost:4317',
    // Con un error de compilación `ng serve` no contesta nunca: no vale la pena esperar más.
    timeout: 90_000,
    reuseExistingServer: !process.env['CI'],
  },
});
