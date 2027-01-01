import type { Page, Route } from '@playwright/test';

/** Filas por nombre de tabla, o el resultado de una función por su nombre. */
export type Respuestas = Record<string, unknown>;
export type Tema = 'light' | 'dark';

export interface Persona {
  id: string;
  email: string;
  [campo: string]: unknown;
}

/** Las fechas de las pantallas se calculan desde acá: «hace 5 minutos» dice siempre lo mismo. */
export const AHORA = new Date('2026-03-02T12:00:00Z');

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};

const base64url = (valor: unknown) => Buffer.from(JSON.stringify(valor)).toString('base64url');

function sesionDe(persona: Persona) {
  const vence = 4_102_444_800; // año 2100
  const user = {
    id: persona.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: persona.email,
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  };
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: persona.id, exp: vence, role: 'authenticated' }, 'firma'];
  return {
    access_token: token.map(base64url).join('.'),
    refresh_token: 'de-prueba',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: vence,
    user,
  };
}

/** Contesta como PostgREST, con los datos de la pantalla y sin filtrarlos. */
function responder(route: Route, persona: Persona, datos: Respuestas) {
  const pedido = route.request();
  if (pedido.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS });

  const ruta = new URL(pedido.url()).pathname;
  if (ruta.endsWith('/auth/v1/user')) return route.fulfill({ headers: CORS, json: sesionDe(persona).user });
  if (ruta.includes('/auth/v1/')) return route.fulfill({ headers: CORS, json: {} });

  const nombre = ruta.split('/').pop() ?? '';
  const valor = datos[nombre] ?? [];
  if (!Array.isArray(valor)) return route.fulfill({ headers: CORS, json: valor });

  if (pedido.headers()['accept']?.includes('vnd.pgrst.object')) {
    // Lo que contesta Supabase cuando un `.single()` no encuentra la fila.
    if (valor.length === 0) {
      return route.fulfill({ status: 406, headers: CORS, json: { code: 'PGRST116', message: 'Sin filas' } });
    }
    return route.fulfill({ headers: CORS, json: valor[0] });
  }
  const rango = valor.length ? `0-${valor.length - 1}/${valor.length}` : '*/0';
  return route.fulfill({ headers: { ...CORS, 'content-range': rango }, json: valor });
}

export interface Opciones {
  tema: Tema;
  supabaseUrl: string;
  persona: Persona;
  conSesion?: boolean;
  datos?: Respuestas;
  /** Dónde está la app. Por defecto, `localhost:4200`. */
  app?: string;
}

/**
 * Deja la página lista para abrir: hora fija, tema, sesión y Supabase simulado. **Nada llega a la base
 * de verdad**, aunque `environment.ts` apunte a la de producción: lo que no es la app ni la fuente, se corta.
 *
 * @returns Los problemas que vaya teniendo la página: errores en la consola y pedidos que fallan.
 */
export async function preparar(page: Page, opciones: Opciones): Promise<string[]> {
  const { tema, supabaseUrl, persona, conSesion = false, datos = {} } = opciones;
  const app = opciones.app ?? 'localhost:4200';
  const problemas: string[] = [];
  const esFuente = (url: string) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url);

  page.on('pageerror', (error) => problemas.push(`error: ${error.message}`));
  page.on('console', (mensaje) => {
    if (mensaje.type() !== 'error' || esFuente(mensaje.location().url)) return;
    problemas.push(`consola: ${mensaje.text()} ${mensaje.location().url}`.trim());
  });

  const supabase = new URL(supabaseUrl);
  const filas = { profiles: [persona], ...datos };
  await page.context().route(
    (url) => url.protocol.startsWith('http') && url.host !== app,
    (route) => {
      const url = route.request().url();
      if (esFuente(url)) return route.continue();
      if (new URL(url).host === supabase.host) return responder(route, persona, filas);
      problemas.push(`pedido a otro servicio, cortado: ${url}`);
      return route.abort();
    },
  );
  // Tiempo real: se acepta la conexión y no llega nada.
  await page.routeWebSocket((url) => url.host === supabase.host, () => undefined);

  await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' });
  await page.clock.install({ time: AHORA });
  await page.addInitScript(
    ([modo, clave, sesion]) => {
      localStorage.setItem('app-color-mode', modo);
      if (sesion) localStorage.setItem(clave, sesion);
    },
    [
      tema,
      `sb-${supabase.hostname.split('.')[0]}-auth-token`,
      conSesion ? JSON.stringify(sesionDe(persona)) : '',
    ] as const,
  );
  return problemas;
}

/** Espera a que la página deje de cambiar: pedidos, fuentes e imágenes. */
export async function asentar(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
  });
  await page.clock.runFor(1_000);
  // La transición de página va con el reloj de verdad, y mientras dura no recibe clics.
  while (await page.evaluate(() => document.documentElement.matches(':active-view-transition'))) {
    await new Promise((listo) => setTimeout(listo, 20));
  }
}
