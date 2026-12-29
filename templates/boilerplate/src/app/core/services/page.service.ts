import { DOCUMENT, Location } from '@angular/common';
import { Injectable, inject } from '@angular/core';

/** La página del navegador: lo que el Router no controla. Los tests la reemplazan. */
@Injectable({ providedIn: 'root' })
export class PageService {
  private readonly document = inject(DOCUMENT);
  private readonly location = this.document.location;
  private readonly paths = inject(Location);

  /**
   * La página se abrió desde un enlace de correo de Supabase. Se mira al arrancar porque supabase-js
   * borra esos datos de la URL.
   */
  readonly openedFromAuthLink = /[#?&](access_token|code)=/.test(
    this.location.search + this.location.hash,
  );

  /**
   * Abre una pantalla cargando la página de nuevo. Los Facades son singletons: es lo que garantiza
   * que los datos que una cuenta dejó en memoria no los vea la siguiente.
   */
  openFresh(url: string): void {
    // «Atrás» puede traer esta página de la memoria del navegador, tal como quedó: vuelve oculta y
    // se carga de nuevo.
    const window = this.document.defaultView;
    window?.addEventListener('pagehide', () => {
      this.document.documentElement.style.display = 'none';
    });
    window?.addEventListener('pageshow', () => this.location.reload());

    this.location.assign(this.paths.prepareExternalUrl(url));
  }

  /** La dirección completa de una pantalla, para un enlace que se abre desde afuera. */
  absoluteUrl(url: string): string {
    return this.location.origin + this.paths.prepareExternalUrl(url);
  }
}
