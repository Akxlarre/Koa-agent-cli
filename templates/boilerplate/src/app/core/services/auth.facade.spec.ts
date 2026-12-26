import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import type { AuthChangeEvent } from '@supabase/supabase-js';
import { ProfilesRepository } from '@core/repositories/profiles.repository';
import { AuthFacade } from './auth.facade';
import { PageService } from './page.service';
import { SupabaseService } from './supabase.service';

const ANA = { id: 'ana', email: 'ana@ejemplo.com' };
const LUIS = { id: 'luis', email: 'luis@ejemplo.com' };

describe('AuthFacade', () => {
  let emit: (event: AuthChangeEvent, user?: typeof ANA) => void;
  let supabase: Record<string, ReturnType<typeof vi.fn>>;
  let findById: ReturnType<typeof vi.fn>;
  let page: { openFresh: ReturnType<typeof vi.fn>; openedFromAuthLink: boolean };

  /** Cada llamada equivale a cargar la página: `sessionStorage` queda, la memoria no. */
  function loadPage(options: { openedFromAuthLink?: boolean } = {}): AuthFacade {
    TestBed.resetTestingModule();
    supabase = {
      onAuthStateChange: vi.fn((listener) => {
        emit = (event, user) => listener(event, user ? { user } : null);
      }),
      signIn: vi.fn(async () => ({ data: { user: ANA }, error: null })),
      signUp: vi.fn(async () => ({ data: { user: ANA, session: null }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ error: null })),
      checkPassword: vi.fn(async () => ({ error: null })),
      updatePassword: vi.fn(async () => ({ error: null })),
    };
    findById = vi.fn(async () => ({ display_name: 'Ana Rojas', avatar_url: null, role: 'admin' }));
    page = { openFresh: vi.fn(), openedFromAuthLink: options.openedFromAuthLink ?? false };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SupabaseService, useValue: supabase },
        { provide: ProfilesRepository, useValue: { findById } },
        {
          provide: PageService,
          useValue: { ...page, absoluteUrl: (url: string) => `https://app.test${url}` },
        },
      ],
    });
    return TestBed.inject(AuthFacade);
  }

  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.useRealTimers());

  describe('al arrancar', () => {
    it('sin sesión guardada, queda lista y sin usuario', async () => {
      const auth = loadPage();
      emit('INITIAL_SESSION');
      await auth.whenReady;
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.sessionError()).toBeNull();
    });

    it('con sesión, whenReady espera al perfil: los guards ya ven el rol', async () => {
      const auth = loadPage();
      emit('INITIAL_SESSION', ANA);
      await auth.whenReady;
      expect(auth.currentUser()).toEqual({
        id: 'ana',
        name: 'Ana Rojas',
        email: 'ana@ejemplo.com',
        role: 'admin',
        initials: 'AR',
        avatarUrl: undefined,
      });
    });

    it('sin perfil, usa los datos de la cuenta y el rol con menos permisos', async () => {
      const auth = loadPage();
      findById.mockResolvedValue(null);
      emit('INITIAL_SESSION', ANA);
      await auth.whenReady;
      expect(auth.currentUser()).toMatchObject({ name: 'ana', role: 'member' });
    });

    it('si el perfil no carga, no entra como `member`: dice que no se pudo cargar', async () => {
      const auth = loadPage();
      findById.mockRejectedValue(new Error('Failed to fetch'));
      emit('INITIAL_SESSION', ANA);
      await auth.whenReady;
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.sessionError()).toContain('Revisa tu conexión');
    });

    it('si Supabase no responde, whenReady no cuelga a los guards', async () => {
      vi.useFakeTimers();
      const auth = loadPage();
      await vi.advanceTimersByTimeAsync(10_000);
      await expect(auth.whenReady).resolves.toBeUndefined();
      expect(auth.sessionError()).not.toBeNull();
    });

    it('una sesión que llega tarde entra igual y borra el error', async () => {
      vi.useFakeTimers();
      const auth = loadPage();
      await vi.advanceTimersByTimeAsync(10_000);
      emit('TOKEN_REFRESHED', ANA);
      await vi.advanceTimersByTimeAsync(0);
      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.sessionError()).toBeNull();
    });
  });

  describe('cuando la sesión cambia', () => {
    async function signedInAs(user: typeof ANA): Promise<AuthFacade> {
      const auth = loadPage();
      emit('INITIAL_SESSION', user);
      await auth.whenReady;
      return auth;
    }

    it('volver a la pestaña no recarga el perfil ni cambia el usuario', async () => {
      const auth = await signedInAs(ANA);
      const user = auth.currentUser();
      emit('SIGNED_IN', ANA);
      expect(findById).toHaveBeenCalledTimes(1);
      expect(auth.currentUser()).toBe(user);
    });

    it('otra cuenta en otra pestaña abre la app de nuevo, sin los datos de la anterior', async () => {
      const auth = await signedInAs(ANA);
      emit('SIGNED_IN', LUIS);
      expect(page.openFresh).toHaveBeenCalledWith('/app');
      expect(auth.currentUser()?.id).toBe('ana');
    });

    it('si la sesión termina sin que nadie salga, lleva al login y dice por qué', async () => {
      await signedInAs(ANA);
      emit('SIGNED_OUT');
      expect(page.openFresh).toHaveBeenCalledWith('/login?aviso=sesion-terminada');
    });

    it('sin nadie adentro, un SIGNED_OUT no recarga nada', async () => {
      loadPage();
      emit('SIGNED_OUT');
      expect(page.openFresh).not.toHaveBeenCalled();
    });

    it('si la sesión termina mientras carga el perfil, no entra', async () => {
      const auth = loadPage();
      emit('INITIAL_SESSION', ANA);
      emit('SIGNED_OUT');
      await auth.whenReady;
      expect(auth.isAuthenticated()).toBe(false);
    });
  });

  describe('login()', () => {
    it('no termina hasta tener el perfil, y lo pide una sola vez', async () => {
      const auth = loadPage();
      supabase['signIn'].mockImplementation(async () => {
        emit('SIGNED_IN', ANA);
        return { data: { user: ANA }, error: null };
      });
      expect(await auth.login('ana@ejemplo.com', 'clave')).toEqual({ error: null });
      expect(auth.currentUser()?.role).toBe('admin');
      expect(findById).toHaveBeenCalledTimes(1);
    });

    it('devuelve un mensaje para la persona, no el de Supabase', async () => {
      const auth = loadPage();
      supabase['signIn'].mockResolvedValue({
        data: { user: null },
        error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
      });
      const { error } = await auth.login('ana@ejemplo.com', 'mal');
      expect(error?.message).toBe('Correo o contraseña incorrectos.');
    });

    it('si el perfil no carga, lo dice en vez de devolver éxito', async () => {
      const auth = loadPage();
      findById.mockRejectedValue(new Error('Failed to fetch'));
      const { error } = await auth.login('ana@ejemplo.com', 'clave');
      expect(error).not.toBeNull();
    });
  });

  describe('logout()', () => {
    it('cierra la sesión y abre el login con la memoria limpia', async () => {
      const auth = loadPage();
      supabase['signOut'].mockImplementation(async () => {
        emit('SIGNED_OUT');
        return { error: null };
      });
      emit('INITIAL_SESSION', ANA);
      await auth.whenReady;

      await auth.logout();
      expect(page.openFresh.mock.calls).toEqual([['/login']]);
    });

    it('no se queda esperando a un servidor que no responde', async () => {
      vi.useFakeTimers();
      const auth = loadPage();
      supabase['signOut'].mockReturnValue(new Promise(() => {}));
      void auth.logout();
      await vi.advanceTimersByTimeAsync(2_000);
      expect(page.openFresh).toHaveBeenCalledWith('/login');
    });
  });

  describe('changePassword()', () => {
    async function signedIn(): Promise<AuthFacade> {
      const auth = loadPage();
      emit('INITIAL_SESSION', ANA);
      await auth.whenReady;
      return auth;
    }

    it('comprueba la actual y después guarda la nueva', async () => {
      const auth = await signedIn();
      expect(await auth.changePassword('la-de-antes', 'la-nueva-27')).toEqual({ error: null });
      expect(supabase['checkPassword']).toHaveBeenCalledWith('ana@ejemplo.com', 'la-de-antes');
      expect(supabase['updatePassword']).toHaveBeenCalledWith('la-nueva-27', 'la-de-antes');
    });

    it('si la actual no es esa, lo dice y no cambia nada', async () => {
      const auth = await signedIn();
      supabase['checkPassword'].mockResolvedValue({ error: { code: 'invalid_credentials' } });
      const { error } = await auth.changePassword('mala', 'la-nueva-27');
      expect(error?.message).toBe('La contraseña actual no es correcta.');
      expect(supabase['updatePassword']).not.toHaveBeenCalled();
    });

    it('sin conexión, no culpa a la contraseña', async () => {
      const auth = await signedIn();
      const offline = { name: 'AuthRetryableFetchError', message: 'Failed to fetch' };
      supabase['checkPassword'].mockResolvedValue({ error: offline });
      const { error } = await auth.changePassword('la-de-antes', 'la-nueva-27');
      expect(error?.message).not.toContain('contraseña actual');
      expect(supabase['updatePassword']).not.toHaveBeenCalled();
    });
  });

  describe('recuperar contraseña', () => {
    async function openRecoveryLink(): Promise<AuthFacade> {
      const auth = loadPage({ openedFromAuthLink: true });
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      emit('INITIAL_SESSION', ANA);
      emit('PASSWORD_RECOVERY', ANA);
      await auth.whenReady;
      return auth;
    }

    it('el correo lleva a la pantalla que pide la contraseña nueva', async () => {
      await loadPage().resetPasswordForEmail('ana@ejemplo.com');
      expect(supabase['resetPasswordForEmail']).toHaveBeenCalledWith(
        'ana@ejemplo.com',
        'https://app.test/reset-password',
      );
    });

    it('el enlace abre esa pantalla y queda pendiente', async () => {
      const auth = await openRecoveryLink();
      expect(auth.passwordRecovery()).toBe(true);
      expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/reset-password']);
    });

    it('recargar la página no la da por hecha', async () => {
      await openRecoveryLink();
      const auth = loadPage();
      emit('INITIAL_SESSION', ANA);
      expect(auth.passwordRecovery()).toBe(true);
    });

    it('si al recargar la sesión es de otra cuenta, no se la pide', async () => {
      await openRecoveryLink();
      const auth = loadPage();
      emit('INITIAL_SESSION', LUIS);
      expect(auth.passwordRecovery()).toBe(false);
    });

    it('las otras pestañas no cambian de pantalla', () => {
      const auth = loadPage();
      emit('PASSWORD_RECOVERY', ANA);
      expect(auth.passwordRecovery()).toBe(false);
    });

    it('termina al guardar la nueva, también para la próxima carga', async () => {
      const auth = await openRecoveryLink();
      expect(await auth.completePasswordRecovery('una-clave-nueva-1')).toEqual({ error: null });
      expect(auth.passwordRecovery()).toBe(false);

      const reloaded = loadPage();
      emit('INITIAL_SESSION', ANA);
      expect(reloaded.passwordRecovery()).toBe(false);
    });

    it('si Supabase la rechaza, sigue pendiente y dice qué falló', async () => {
      const auth = await openRecoveryLink();
      supabase['updatePassword'].mockResolvedValue({ error: { code: 'same_password' } });
      const { error } = await auth.completePasswordRecovery('la-misma-de-antes-1');
      expect(error?.message).toContain('diferente');
      expect(auth.passwordRecovery()).toBe(true);
    });
  });
});
