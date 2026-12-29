import { Pipe, PipeTransform, inject, isDevMode } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';

/**
 * De dónde puede salir lo que se muestra en un `<iframe>`, además de la propia app. Para otro sitio (un
 * mapa, un video) agrégalo acá y en `frame-src`, en `index.html`.
 */
const TRUSTED_SITES: readonly string[] = [environment.supabase.url];

function parse(address: string): URL | null {
  return URL.canParse(address, document.baseURI) ? new URL(address, document.baseURI) : null;
}

/**
 * La dirección de un documento en un `<iframe>`: `[src]="doc.url | safe: 'resourceUrl'"`.
 *
 * Angular no deja ponerla desde una variable, porque lo que carga un `<iframe>` puede correr código
 * dentro de la app. Este pipe levanta esa protección solo para un archivo de Supabase Storage, uno de
 * la app o un `blob:`. Cualquier otra dirección, como un `javascript:` guardado en una columna, queda
 * en blanco.
 *
 * Para mostrar HTML no hace falta: `[innerHTML]` ya le quita lo peligroso.
 */
@Pipe({
  name: 'safe',
  standalone: true,
})
export class SafePipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(value: string | null | undefined, _type: 'resourceUrl' = 'resourceUrl'): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(this.trusted(value) ?? 'about:blank');
  }

  private trusted(value: string | null | undefined): string | null {
    if (!value) return null;
    const url = parse(value);
    // El `origin` de un `blob:` es el de la página que lo creó.
    if (url && ['/', ...TRUSTED_SITES].some((site) => parse(site)?.origin === url.origin)) return url.href;
    if (isDevMode()) console.warn(`[safe] fuera de TRUSTED_SITES, queda en blanco: ${value}`);
    return null;
  }
}
