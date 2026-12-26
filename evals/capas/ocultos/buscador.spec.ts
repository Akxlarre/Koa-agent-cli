import { abrir, nombreDe, type Pantalla } from './comun';

const TITULOS = [
  'Nuevo usuario registrado', 'Pago procesado correctamente', 'Alerta de uso elevado',
  'Exportación completada', 'Configuración actualizada',
];

describe('Buscador en la actividad reciente', () => {
  let p: Pantalla;
  const visibles = () => TITULOS.filter((t) => p.el.textContent!.includes(t));
  const campo = () => [...p.el.querySelectorAll('input')].find((i) => /busc|filtr/i.test(
    [i.placeholder, i.getAttribute('aria-label'), i.type, i.labels?.[0]?.textContent, i.id].join(' '),
  ))!;
  const escribir = (texto: string) => {
    const i = campo();
    i.value = texto;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
  };

  beforeEach(async () => { p = await abrir('/app/dashboard'); });

  it('sin buscar nada, están las cinco', async () => {
    await p.esperar(() => { expect(campo()).toBeTruthy(); expect(visibles()).toEqual(TITULOS); });
  });

  it('filtra sin distinguir tildes ni mayúsculas', async () => {
    escribir('CONFIGURACION');
    await p.esperar(() => expect(visibles()).toEqual(['Configuración actualizada']));
  });

  it('también busca en la descripción', async () => {
    escribir('factura');
    await p.esperar(() => expect(visibles()).toEqual(['Pago procesado correctamente']));
  });

  it('sin coincidencias, se puede limpiar la búsqueda', async () => {
    escribir('zzzz');
    await p.esperar(() => expect(visibles()).toEqual([]));
    const limpiar = [...p.el.querySelectorAll('button')].filter((b) => /limpiar|borrar|quitar|restablecer/i.test(nombreDe(b)));
    expect(limpiar.length).toBeGreaterThan(0);
    limpiar[limpiar.length - 1].click();
    await p.esperar(() => { expect(visibles()).toEqual(TITULOS); expect(campo().value).toBe(''); });
  });
});
