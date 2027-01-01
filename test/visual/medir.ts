import fs from 'node:fs';
import path from 'node:path';
import type { Page, TestInfo } from '@playwright/test';

/** Cada cuánto se mira, en ms. */
export const PASO = 20;

/** Lo que una animación puede cambiar, en números. Lo que no cambia no se guarda. */
type Medida = Record<string, number>;
/** `elemento.propiedad` → su valor en cada paso, o `null` si en ese momento no está a la vista. */
export type Curvas = Record<string, (number | null)[]>;

/** Diferencias que no se ven. Para el resto se acepta un 3 % de lo que recorre la propiedad. */
const IMPERCEPTIBLE: Record<string, number> = { opacidad: 0.02, escala: 0.005, giro: 0.5 };
const PARTE = 0.03;

/**
 * Lee `[data-mide]` en la página. Mira el resultado (dónde está, cuánto mide, qué tan opaco es) y no
 * cómo se logró: da lo mismo con `transform`, con `translate` o desde JavaScript.
 */
function leer(page: Page, selector: string): Promise<Record<string, Medida>> {
  return page.evaluate((sel) => {
    const salida: Record<string, Medida> = {};
    const suma = (texto: string) => (texto.match(/-?[\d.]+(?:e-?\d+)?px/g) ?? []).reduce((s, n) => s + parseFloat(n), 0);
    [...document.querySelectorAll<HTMLElement>(sel)].forEach((el, i) => {
      const caja = el.getBoundingClientRect();
      if (!caja.width && !caja.height) return;
      const estilo = getComputedStyle(el);
      const m = new DOMMatrix(estilo.transform === 'none' ? undefined : estilo.transform);
      salida[el.dataset['mide'] || String(i + 1)] = {
        x: caja.x + caja.width / 2,
        y: caja.y + caja.height / 2,
        ancho: caja.width,
        alto: caja.height,
        opacidad: Number(estilo.opacity),
        giro: (Math.atan2(m.b, m.a) * 180) / Math.PI + (parseFloat(estilo.rotate) || 0),
        desenfoque: suma(estilo.filter),
        sombra: suma(estilo.boxShadow),
        numero: Number(((el.innerText ?? '').match(/\d[\d.]*/)?.[0] ?? '0').replace(/\./g, '')),
      };
    });
    return salida;
  }, selector) as Promise<Record<string, Medida>>;
}

/**
 * Adelanta las animaciones del navegador (CSS, `element.animate()`), que no siguen al reloj de
 * Playwright: las pausa apenas nacen y las mueve a mano, al mismo paso que las de JavaScript. Nacieron
 * en algún momento del último paso: se cuenta la mitad.
 */
function adelantarNavegador(page: Page, ms: number): Promise<void> {
  return page.evaluate(([dt, NACIO_HACE]) => {
    const w = window as unknown as { __medidas?: WeakSet<Animation> };
    const conocidas = (w.__medidas ??= new WeakSet());
    for (const a of document.getAnimations()) {
      if (!conocidas.has(a)) {
        conocidas.add(a);
        a.pause();
        a.currentTime = NACIO_HACE;
        continue;
      }
      const t = Number(a.currentTime) + dt;
      if (t >= Number(a.effect?.getComputedTiming().endTime)) a.finish();
      else a.currentTime = t;
    }
  }, [ms, PASO / 2]);
}

/** Deja terminar lo que está en marcha: las de JavaScript siguen al reloj, las del navegador no. */
export async function terminar(page: Page, ms = 1_000): Promise<void> {
  await page.clock.runFor(ms);
  await adelantarNavegador(page, 0);
  await adelantarNavegador(page, ms);
  await page.clock.runFor(PASO);
}

/** Detiene el reloj, arranca la animación y la mira paso a paso. */
export async function medir(
  page: Page,
  arrancar: () => Promise<void>,
  { hasta = 1_000, selector = '[data-mide]' }: { hasta?: number; selector?: string } = {},
): Promise<Curvas> {
  const ahora = await page.evaluate(() => Date.now());
  // En un segundo par: los cuadros van cada 16 ms, que entra justo en 2 s y no en 1. Si no, la curva
  // saldría corrida medio cuadro según lo que tardó la máquina en llegar hasta acá.
  await page.clock.pauseAt(Math.ceil(ahora / 2_000) * 2_000 + 6_000);
  await arrancar();
  // Dos cuadros de verdad: los avisos de «ya está a la vista» no siguen al reloj de Playwright.
  await page.clock.runFor(PASO);
  await new Promise((listo) => setTimeout(listo, 60));
  await adelantarNavegador(page, 0);

  const pasos: Record<string, Medida>[] = [await leer(page, selector)];
  for (let t = PASO; t <= hasta; t += PASO) {
    // Primero las del navegador: lo que pasa al terminar una (quitar un panel) corre con el reloj.
    await adelantarNavegador(page, PASO);
    await page.clock.runFor(PASO);
    await adelantarNavegador(page, 0);
    pasos.push(await leer(page, selector));
  }

  const curvas: Curvas = {};
  const elementos = new Set(pasos.flatMap((p) => Object.keys(p)));
  for (const elemento of elementos) {
    const primera = pasos.find((p) => p[elemento])![elemento];
    for (const propiedad of Object.keys(primera)) {
      const valores = pasos.map((p) => (p[elemento] ? Math.round(p[elemento][propiedad] * 1000) / 1000 : null));
      if (recorridoDe(valores) > 0.001) curvas[`${elemento}.${propiedad}`] = valores;
    }
  }
  return curvas;
}

const numeros = (valores: (number | null)[]) => valores.filter((v) => v !== null);
const recorridoDe = (valores: (number | null)[]) => Math.max(...numeros(valores)) - Math.min(...numeros(valores));

/** En qué se diferencian, una línea por propiedad. Acepta un paso de adelanto o de atraso. */
export function comparar(referencia: Curvas, actual: Curvas): string[] {
  const salida: string[] = [];
  for (const clave of new Set([...Object.keys(referencia), ...Object.keys(actual)])) {
    const ref = referencia[clave];
    const act = actual[clave];
    const propiedad = clave.split('.').pop()!;
    const recorrido = recorridoDe(ref ?? act);
    const margen = Math.max(IMPERCEPTIBLE[propiedad] ?? 1, recorrido * PARTE);
    if (!ref || !act) {
      if (recorrido > margen) salida.push(`${clave}: ${ref ? 'ya no se mueve' : 'se mueve y antes no'} (${recorrido})`);
      continue;
    }
    let peor = { exceso: 0, texto: '' };
    for (let i = 0; i < ref.length; i++) {
      const cerca = ref.slice(Math.max(0, i - 1), i + 2);
      const valor = act[i];
      // Antes de la primera mirada no hay con qué comparar: vale venir un poco más atrás. Más adelante
      // no, que sería un parpadeo.
      const [primero, segundo] = ref;
      if (i === 0 && valor !== null && primero !== null && segundo != null && (valor - primero) * (segundo - primero) < 0) continue;
      const valores = numeros(cerca);
      const exceso =
        valor === null || valores.length === 0
          ? cerca.includes(valor) ? 0 : Infinity
          : Math.max(Math.min(...valores) - valor, valor - Math.max(...valores)) - margen;
      if (exceso > peor.exceso) peor = { exceso, texto: `a los ${i * PASO} ms vale ${act[i] ?? 'nada, no está'}, y era ${ref[i] ?? 'nada, no estaba'}` };
    }
    if (peor.exceso > 0) salida.push(`${clave}: ${peor.texto}`);
  }
  return salida;
}

/** Compara con la referencia, o la guarda si se corrió para aprobar. */
export function contraReferencia(info: TestInfo, caso: string, actual: Curvas): string[] {
  const archivo = path.join(info.project.testDir, 'referencias', 'movimiento', `${caso}.json`);
  if (info.config.updateSnapshots === 'changed' || info.config.updateSnapshots === 'all') {
    const anterior = fs.existsSync(archivo) ? (JSON.parse(fs.readFileSync(archivo, 'utf8')) as Curvas) : null;
    if (anterior && comparar(anterior, actual).length === 0) return [];
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    const lineas = Object.entries(actual).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
    fs.writeFileSync(archivo, `{\n${lineas.join(',\n')}\n}\n`);
    return [];
  }
  if (!fs.existsSync(archivo)) return [`no hay referencia de «${caso}»: npm run test:visual:aprobar`];
  return comparar(JSON.parse(fs.readFileSync(archivo, 'utf8')) as Curvas, actual);
}
