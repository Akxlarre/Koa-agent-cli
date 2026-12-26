import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PrimeNG, providePrimeNG } from 'primeng/config';
import { Dialog } from 'primeng/dialog';
import { Drawer } from 'primeng/drawer';
import { PRIMENG_CONFIG } from './primeng.config';
import { PRIMENG_ES } from './primeng-es';

/** Lee un archivo del proyecto. Con `as string`, TypeScript no pide los tipos de Node. */
const read = async (path: string): Promise<string> =>
  (await import('node:fs' as string)).readFileSync(path, 'utf8');

/** Las variables CSS que PrimeNG publica para un tema: `formField.paddingX` → `--p-form-field-padding-x`. */
function tokensOf(theme: object, path: string[] = []): string[] {
  const grouping =
    /^(primitive|semantic|components|directives|variables|colorScheme|light|dark|common|root|states|extend)$/;
  return Object.entries(theme).flatMap(([key, value]) => {
    const kebab = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    const here = grouping.test(key) ? path : [...path, kebab];
    return value && typeof value === 'object' ? tokensOf(value, here) : [`--p-${here.join('-')}`];
  });
}

@Component({
  imports: [Dialog, Drawer],
  template: `
    <p-dialog header="Editar" [visible]="true" />
    <p-dialog header="Nuevo" [visible]="true" closeAriaLabel="Cerrar sin guardar" />
    <p-drawer header="Filtros" [visible]="true" />
  `,
})
class OverlaysComponent {}

describe('PRIMENG_CONFIG', () => {
  it('los botones de cerrar tienen nombre, y se respeta el que ponga la pantalla', () => {
    TestBed.configureTestingModule({ providers: [providePrimeNG(PRIMENG_CONFIG)] });
    const fixture = TestBed.createComponent(OverlaysComponent);
    fixture.detectChanges();

    const names = [...document.querySelectorAll('.p-dialog button, .p-drawer button')].map((button) =>
      button.getAttribute('aria-label'),
    );
    expect(names).toEqual(['Cerrar', 'Cerrar sin guardar', 'Cerrar']);
    fixture.destroy();
  });

  it('_primeng-overrides.scss solo usa variables que PrimeNG conoce', async () => {
    const scss = await read('src/styles/vendors/_primeng-overrides.scss');
    const known = new Set(tokensOf(PRIMENG_CONFIG.theme.preset));
    const used = [...scss.matchAll(/--p-[\w-]+/g)].map(([name]) => name).filter((n) => !n.endsWith('-'));

    expect(used.length).toBeGreaterThan(100);
    // Si aparece un nombre acá, PrimeNG lo cambió o tiene un error de tipeo: esa línea no hace nada.
    expect(used.filter((name) => !known.has(name))).toEqual([]);
  });

  it('la capa de PrimeNG va entre `base` y `utilities` de Tailwind', async () => {
    const tailwind = await read('node_modules/tailwindcss/index.css');
    const layers = tailwind.match(/@layer ([^;{]+);/)![1].split(',').map((name) => name.trim());
    const order = PRIMENG_CONFIG.theme.options.cssLayer.order.split(',').map((name) => name.trim());

    // Una capa que Tailwind no tiene no ordena nada, y su reset le gana a los componentes.
    expect(order.filter((name) => name !== 'primeng' && !layers.includes(name))).toEqual([]);
    expect(order.indexOf('primeng')).toBeGreaterThan(order.indexOf('base'));
    expect(order).not.toContain('utilities');
  });

  it('no queda ningún texto de PrimeNG en inglés', () => {
    const { aria, ...texts } = TestBed.inject(PrimeNG).translation;

    expect(Object.keys(texts).filter((key) => !(key in PRIMENG_ES))).toEqual([]);
    expect(Object.keys(aria!).filter((key) => !(key in PRIMENG_ES.aria!))).toEqual([]);
  });
});
