import { DOCUMENT, Location } from '@angular/common';
import { Injector } from '@angular/core';
import { vi } from 'vitest';
import { PageService } from './page.service';

/** jsdom no deja navegar ni reemplazar `location`: se arma una página de mentira. */
function openPage(url: string) {
  const { origin, search, hash } = new URL(url);
  const window = new EventTarget();
  const document = {
    defaultView: window,
    documentElement: { style: { display: '' } },
    location: { origin, search, hash, assign: vi.fn(), reload: vi.fn() },
  };
  const page = Injector.create({
    providers: [
      { provide: PageService },
      { provide: DOCUMENT, useValue: document },
      { provide: Location, useValue: { prepareExternalUrl: (path: string) => `/base${path}` } },
    ],
  }).get(PageService);
  return { page, window, document };
}

describe('PageService', () => {
  it('reconoce los enlaces de correo de Supabase, y nada más', () => {
    const opened = (url: string) => openPage(url).page.openedFromAuthLink;
    expect(opened('https://app.test/reset-password#access_token=x&type=recovery')).toBe(true);
    expect(opened('https://app.test/reset-password?code=x')).toBe(true);
    expect(opened('https://app.test/app?vista=mes')).toBe(false);
    expect(opened('https://app.test/reset-password#error_code=otp_expired')).toBe(false);
  });

  it('absoluteUrl() respeta la ruta base con la que se publicó la app', () => {
    const { page } = openPage('https://app.test/base/login');
    expect(page.absoluteUrl('/reset-password')).toBe('https://app.test/base/reset-password');
  });

  it('openFresh() navega con el navegador, no con el Router', () => {
    const { page, document } = openPage('https://app.test/base/app');
    page.openFresh('/login');
    expect(document.location.assign).toHaveBeenCalledWith('/base/login');
    expect(document.location.reload).not.toHaveBeenCalled();
  });

  it('si «Atrás» la trae de la memoria, no muestra lo que tenía', () => {
    const { page, window, document } = openPage('https://app.test/app');
    page.openFresh('/login');
    window.dispatchEvent(new Event('pagehide'));
    expect(document.documentElement.style.display).toBe('none');
    window.dispatchEvent(new Event('pageshow'));
    expect(document.location.reload).toHaveBeenCalled();
  });
});
