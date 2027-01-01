import type { Page } from '@playwright/test';
import {
  asentar,
  preparar,
  type Tema,
} from '../../templates/boilerplate-e2e/e2e/calidad/soporte/navegador';

const PERSONA = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ana@ejemplo.com',
  display_name: 'Ana Prueba',
  role: 'member',
  avatar_url: null,
};

export async function abrir(
  page: Page,
  ruta: string,
  { tema = 'light', movimiento = false }: { tema?: Tema; movimiento?: boolean } = {},
): Promise<string[]> {
  const problemas = await preparar(page, {
    app: 'localhost:4317',
    supabaseUrl: 'http://localhost:54321',
    persona: PERSONA,
    conSesion: ruta.startsWith('/app'),
    tema,
  });
  // Antes de abrir: la app lo lee al empezar.
  if (movimiento) await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(ruta);
  await asentar(page);
  // `document.fonts.check()` dice que sí aunque la letra no exista.
  const cargada = await page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded'));
  if (!cargada) throw new Error('la letra no cargó: las capturas saldrían con otra');
  return problemas;
}
