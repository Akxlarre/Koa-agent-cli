/**
 * Lo que comparten las pruebas ocultas. Se copia al proyecto cuando el agente ya terminó.
 *
 * Navegan la app real (rutas, menú, íconos registrados) y miran lo que ve una persona: texto,
 * roles y clics. No nombran ni un archivo ni una clase, para no premiar una forma de resolverlo.
 */
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { appConfig } from '../app.config';
import { AuthFacade } from '@core/services/auth.facade';

const usuario = { id: 'u1', name: 'Ana Pérez', email: 'ana@ejemplo.com', role: 'admin', initials: 'AP' };

export interface Pantalla {
  el: HTMLElement;
  esperar: (comprobacion: () => void) => Promise<void>;
}

export async function abrir(ruta: string): Promise<Pantalla> {
  TestBed.configureTestingModule({
    providers: [
      ...appConfig.providers,
      {
        provide: AuthFacade,
        useValue: {
          currentUser: signal(usuario), isAuthenticated: signal(true), isLoading: signal(false),
          user: signal(usuario), whenReady: Promise.resolve(), whenAuthReady: () => Promise.resolve(),
          logout: () => Promise.resolve(),
        },
      },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(ruta);
  const fixture = harness.fixture as ComponentFixture<unknown>;
  // Con margen: la solución puede esperar unos milisegundos antes de filtrar o simular una carga.
  const esperar = (comprobacion: () => void) =>
    vi.waitFor(() => { fixture.detectChanges(); comprobacion(); }, { timeout: 4000, interval: 40 });
  await esperar(() => undefined);
  return { el: fixture.nativeElement as HTMLElement, esperar };
}

export const nombreDe = (e: Element): string =>
  `${e.getAttribute('aria-label') ?? ''} ${e.textContent ?? ''}`.replace(/\s+/g, ' ').trim();
