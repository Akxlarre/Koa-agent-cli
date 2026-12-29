import { abrir, type Pantalla } from './comun';

const PLANES = ['Gratis', 'Básico', 'Pro', 'Empresa'];

describe('Tarjeta de usuarios por plan', () => {
  let p: Pantalla;
  /** El elemento más chico que tiene el título y los cuatro planes. */
  const tarjeta = () => [...p.el.querySelectorAll('*')]
    .filter((e) => [/usuarios por plan/i, ...PLANES.map((n) => new RegExp(n))].every((r) => r.test(e.textContent!)))
    .pop();
  const porcentajes = () => [...(tarjeta()?.textContent ?? '').matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => m[1]);

  beforeEach(async () => { p = await abrir('/app/dashboard'); });

  it('muestra los cuatro planes con un porcentaje entero cada uno', async () => {
    await p.esperar(() => {
      expect(tarjeta()).toBeTruthy();
      expect(porcentajes()).toHaveLength(4);
      for (const n of porcentajes()) expect(n).toMatch(/^\d+$/);
    });
  });

  it('los porcentajes suman 100', async () => {
    await p.esperar(() => expect(porcentajes().reduce((s, n) => s + Number(n), 0)).toBe(100));
  });
});
