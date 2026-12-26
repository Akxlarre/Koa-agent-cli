import { abrir, nombreDe, type Pantalla } from './comun';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** La fecha de una celda, en cualquiera de las formas en que se suele mostrar. */
function fecha(texto: string): number {
  let m = texto.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = texto.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) return Date.UTC(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1]);
  m = texto.toLowerCase().match(/(\d{1,2})\s+(?:de\s+)?([a-z]{3})[a-z]*\.?\s*(?:de\s+|,\s*)?(\d{4})/);
  if (m) return Date.UTC(+m[3], MESES.indexOf(m[2]), +m[1]);
  return NaN;
}

/** El nombre de la primera celda, sin las iniciales del avatar ni el correo de abajo. */
function nombre(celda: Element): string {
  const textos: string[] = [];
  const w = document.createTreeWalker(celda, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) textos.push(w.currentNode.textContent!.trim());
  return textos.filter((t) => !t.includes('@')).sort((a, b) => b.length - a.length)[0] ?? '';
}

const orden = <T>(xs: T[], cmp: (a: T, b: T) => number): number => {
  const pasos = xs.slice(1).map((x, i) => Math.sign(cmp(xs[i], x)));
  if (pasos.every((s) => s <= 0) && pasos.some((s) => s < 0)) return 1;
  if (pasos.every((s) => s >= 0) && pasos.some((s) => s > 0)) return -1;
  return 0;
};

describe('Página de clientes', () => {
  let p: Pantalla;
  const filas = () => [...p.el.querySelectorAll('tbody tr')].filter((f) => f.textContent!.includes('@'));
  const columnas = () => [...p.el.querySelectorAll('thead th')].map(nombreDe);
  const clic = (titulo: RegExp) => {
    const th = [...p.el.querySelectorAll('thead th')].find((t) => titulo.test(nombreDe(t)))!;
    (th.querySelector<HTMLElement>('button, [role="button"]') ?? (th as HTMLElement)).click();
  };
  const celdas = (titulo: RegExp) => {
    const i = columnas().findIndex((c) => titulo.test(c));
    return filas().map((f) => f.children[i]);
  };

  beforeEach(async () => {
    p = await abrir('/app/clientes');
    await p.esperar(() => expect(filas().length).toBeGreaterThanOrEqual(4));
  });

  it('muestra los clientes con su estado y su fecha', () => {
    const texto = filas().map((f) => f.textContent).join(' ');
    expect(texto).toMatch(/activ[oa]/i);
    expect(texto).toMatch(/pausad[oa]/i);
    expect(texto).toMatch(/baja/i);
    for (const c of celdas(/fecha|alta/i)) expect(fecha(c.textContent!)).not.toBeNaN();
  });

  it('está en el menú', () => {
    expect(p.el.querySelector('a[href$="/app/clientes"]')).toBeTruthy();
  });

  it('ordena por nombre, y al revés con otro clic', async () => {
    const actual = () => orden(celdas(/nombre|cliente/i).map(nombre), (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
    clic(/nombre|cliente/i);
    await p.esperar(() => expect(actual()).not.toBe(0));
    const primero = actual();
    clic(/nombre|cliente/i);
    await p.esperar(() => expect(actual()).toBe(-primero));
  });

  it('ordena por fecha, y al revés con otro clic', async () => {
    const actual = () => orden(celdas(/fecha|alta/i).map((c) => fecha(c.textContent!)), (a, b) => a - b);
    clic(/fecha|alta/i);
    await p.esperar(() => expect(actual()).not.toBe(0));
    const primero = actual();
    clic(/fecha|alta/i);
    await p.esperar(() => expect(actual()).toBe(-primero));
  });
});
