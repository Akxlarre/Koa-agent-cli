import { DOCUMENT } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type CanActivateFn,
  type RouterStateSnapshot,
  type UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { vi } from 'vitest';
import type { User } from '@core/models/user.model';
import { AuthFacade } from '@core/services/auth.facade';
import { ToastService } from '@core/services/toast.service';
import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';
import { passwordRecoveryGuard } from './password-recovery.guard';
import { roleGuard } from './role.guard';

const ANA: User = { id: 'ana', name: 'Ana', email: 'ana@ejemplo.com', role: 'member', initials: 'A' };

/** Corre un guard y devuelve `true` o la URL a la que manda. */
async function run(
  guard: CanActivateFn,
  options: { user?: User; recovering?: boolean; url?: string; hash?: string } = {},
) {
  const { user = null, recovering = false, url = '/login', hash = '' } = options;
  const warning = vi.fn();
  const auth = {
    whenReady: Promise.resolve(),
    currentUser: signal(user),
    isAuthenticated: () => user !== null,
    passwordRecovery: () => recovering,
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthFacade, useValue: auth },
      { provide: ToastService, useValue: { warning } },
    ],
  });
  // Solo el guard ve la URL del enlace: el Router de prueba usa el documento real.
  const { location } = TestBed.inject(DOCUMENT);
  const previous = location.hash;
  location.hash = hash;

  const query = new URL(url, 'https://app.test').searchParams;
  const route = { queryParamMap: convertToParamMap(Object.fromEntries(query)) };
  const result = TestBed.runInInjectionContext(() =>
    guard(route as unknown as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
  );
  location.hash = previous;

  const value = (await result) as boolean | UrlTree;
  return { goesTo: value === true ? true : decodeURIComponent(value.toString()), warning };
}

describe('authGuard', () => {
  it('sin sesión, manda al login y recuerda la pantalla pedida', async () => {
    const { goesTo } = await run(authGuard, { url: '/app/pedidos/12?vista=mes' });
    expect(goesTo).toBe('/login?returnUrl=/app/pedidos/12?vista=mes');
  });

  it('con sesión, deja pasar', async () => {
    expect((await run(authGuard, { user: ANA, url: '/app' })).goesTo).toBe(true);
  });

  it('con una recuperación a medias, primero la contraseña nueva', async () => {
    const { goesTo } = await run(authGuard, { user: ANA, recovering: true, url: '/app' });
    expect(goesTo).toBe('/reset-password');
  });
});

describe('roleGuard', () => {
  it('deja pasar al rol pedido y manda a /app al resto', async () => {
    expect((await run(roleGuard('member'), { user: ANA })).goesTo).toBe(true);
    expect((await run(roleGuard(['admin', 'member']), { user: ANA })).goesTo).toBe(true);
    expect((await run(roleGuard('admin'), { user: ANA })).goesTo).toBe('/app');
  });

  it('sin sesión, al login', async () => {
    const { goesTo } = await run(roleGuard('admin'), { url: '/app/admin' });
    expect(goesTo).toBe('/login?returnUrl=/app/admin');
  });
});

describe('passwordRecoveryGuard', () => {
  it('solo entra quien viene de un enlace: una sesión abierta no alcanza', async () => {
    expect((await run(passwordRecoveryGuard, { user: ANA, recovering: true })).goesTo).toBe(true);
    expect((await run(passwordRecoveryGuard, { user: ANA })).goesTo).toBe('/login');
  });
});

describe('guestGuard', () => {
  const EXPIRED = '#error=access_denied&error_code=otp_expired';

  it('sin sesión muestra el login; con sesión va a la app', async () => {
    expect((await run(guestGuard)).goesTo).toBe(true);
    expect((await run(guestGuard, { user: ANA })).goesTo).toBe('/app');
  });

  it('explica un enlace vencido, sin quedarse dando vueltas', async () => {
    expect((await run(guestGuard, { hash: EXPIRED })).goesTo).toBe('/login?aviso=enlace-vencido');
    const again = await run(guestGuard, { hash: EXPIRED, url: '/login?aviso=enlace-vencido' });
    expect(again.goesTo).toBe(true);
  });

  it('con la sesión abierta, un enlace vencido avisa y no la cierra', async () => {
    const { goesTo, warning } = await run(guestGuard, { user: ANA, hash: EXPIRED });
    expect(goesTo).toBe('/app');
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('venció'), expect.any(String));
  });
});
