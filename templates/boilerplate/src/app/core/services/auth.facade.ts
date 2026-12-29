import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { AuthChangeEvent, User as AuthUser } from '@supabase/supabase-js';
import type { User } from '@core/models/user.model';
import { getInitialsFromDisplayName } from '@core/models/user.model';
import { ProfilesRepository, type ProfileRow } from '@core/repositories/profiles.repository';
import { mapAuthError } from '@core/utils/auth-errors.utils';
import { PageService } from './page.service';
import { SupabaseService } from './supabase.service';

/** Cuánto esperan los guards para saber si hay sesión, por si Supabase no responde. */
const READY_TIMEOUT_MS = 10_000;

/** Cuánto espera `logout()` a que el servidor anule el token. Este equipo ya quedó sin sesión. */
const SIGN_OUT_WAIT_MS = 2_000;

/** En `sessionStorage`: la cuenta que abrió en esta pestaña un enlace de recuperación. */
const RECOVERY_KEY = 'auth-password-recovery';

const LOAD_ERROR = 'No pudimos cargar tu sesión. Revisa tu conexión y vuelve a intentar.';

/**
 * AuthFacade — la sesión de Supabase como Signals.
 *
 * La UI inyecta AuthFacade; nunca SupabaseService. Todo cambio de sesión entra por
 * `onAuthStateChange`: el arranque, el login, otra pestaña y un token que venció.
 */
@Injectable({ providedIn: 'root' })
export class AuthFacade {
  private readonly supabase = inject(SupabaseService);
  private readonly profiles = inject(ProfilesRepository);
  private readonly router = inject(Router);
  private readonly page = inject(PageService);

  private readonly _currentUser = signal<User | null>(null);
  readonly currentUser = this._currentUser.asReadonly();
  readonly isAuthenticated = computed(() => this._currentUser() !== null);

  /** Hay (o puede haber) una sesión, pero no se pudo cargar. No es lo mismo que no tenerla. */
  private readonly _sessionError = signal<string | null>(null);
  readonly sessionError = this._sessionError.asReadonly();

  /** La sesión viene de un enlace de «recuperar contraseña» y falta fijar la nueva. */
  private readonly _passwordRecovery = signal(false);
  readonly passwordRecovery = this._passwordRecovery.asReadonly();

  /** Resuelve cuando se sabe si hay sesión, o al vencer `READY_TIMEOUT_MS`. Lo esperan los guards. */
  readonly whenReady: Promise<void>;

  private userLoad: { id: string; done: Promise<void> } | null = null;
  private leaving = false;

  constructor() {
    let ready!: () => void;
    this.whenReady = new Promise<void>((resolve) => (ready = resolve));
    const timeout = setTimeout(() => {
      this._sessionError.set(LOAD_ERROR);
      ready();
    }, READY_TIMEOUT_MS);

    this.supabase.onAuthStateChange((event, session) => {
      const handled = this.onSessionEvent(event, session?.user);
      if (event !== 'INITIAL_SESSION') return;
      void handled.then(() => {
        clearTimeout(timeout);
        ready();
      });
    });
  }

  private onSessionEvent(event: AuthChangeEvent, authUser: AuthUser | undefined): Promise<void> {
    if (event === 'SIGNED_OUT') this.onSignedOut();
    if (event === 'INITIAL_SESSION') this.resumeRecovery(authUser?.id);
    if (!authUser) return Promise.resolve();

    const current = this._currentUser();
    if (current && current.id !== authUser.id) {
      // Otra pestaña entró con otra cuenta: lo que hay en memoria es de la anterior.
      this.page.openFresh('/app');
      return Promise.resolve();
    }
    // supabase-js repite sus eventos en las otras pestañas: la contraseña la pide la que abrió el enlace.
    if (event === 'PASSWORD_RECOVERY' && this.page.openedFromAuthLink) {
      this.startRecovery(authUser.id);
    }
    return this.loadUser(authUser);
  }

  /** Nunca rechaza: si el perfil no carga, queda dicho en `sessionError`. */
  private loadUser(authUser: AuthUser): Promise<void> {
    const { id } = authUser;
    if (this._currentUser()?.id === id) return Promise.resolve();
    if (this.userLoad?.id === id) return this.userLoad.done;

    // Mientras carga, la sesión puede cerrarse o cambiar de cuenta: entonces el resultado no va.
    const isCurrent = () => this.userLoad?.id === id;
    const done = this.profiles
      .findById(id)
      .then(
        (profile) => {
          if (!isCurrent()) return;
          this._sessionError.set(null);
          this._currentUser.set(toUser(authUser, profile));
        },
        () => {
          if (isCurrent()) this._sessionError.set(LOAD_ERROR);
        },
      )
      .finally(() => {
        if (isCurrent()) this.userLoad = null;
      });
    this.userLoad = { id, done };
    return done;
  }

  private onSignedOut(): void {
    this.userLoad = null;
    this.endRecovery();
    // Nadie pidió salir desde acá: la sesión venció o se cerró en otra pestaña.
    if (this._currentUser() && !this.leaving) this.page.openFresh('/login?aviso=sesion-terminada');
  }

  async login(email: string, password: string): Promise<{ error: Error | null }> {
    const { data, error } = await this.supabase.signIn(email, password);
    if (error) return { error: new Error(mapAuthError(error)) };

    await this.loadUser(data.user);
    return { error: this.isAuthenticated() ? null : new Error(LOAD_ERROR) };
  }

  /** Si el proyecto pide confirmar el correo, `data.session` viene vacío: todavía no se puede entrar. */
  async signUp(
    email: string,
    password: string,
    options?: { data?: Record<string, unknown> },
  ): Promise<{
    data: { user?: { id: string } | null; session?: unknown } | null;
    error: Error | null;
  }> {
    const { data, error } = await this.supabase.signUp(email, password, options);
    if (error) return { data: null, error: new Error(mapAuthError(error)) };

    if (data.session) await this.loadUser(data.session.user);
    return { data, error: null };
  }

  /**
   * Manda el enlace para fijar una contraseña nueva. Supabase responde lo mismo si el correo no
   * tiene cuenta: el mensaje a la persona no puede afirmar que se envió.
   */
  async resetPasswordForEmail(email: string): Promise<{ error: Error | null }> {
    const { error } = await this.supabase.resetPasswordForEmail(
      email,
      this.page.absoluteUrl('/reset-password'),
    );
    return { error: error ? new Error(mapAuthError(error)) : null };
  }

  /** Fija la contraseña nueva de una recuperación y la da por terminada. */
  async completePasswordRecovery(password: string): Promise<{ error: Error | null }> {
    const { error } = await this.supabase.updatePassword(password);
    if (error) return { error: new Error(mapAuthError(error)) };

    this.endRecovery();
    return { error: null };
  }

  /**
   * Cambia la contraseña con la sesión abierta. Pide la actual: si no, alcanzaría con encontrar un
   * equipo sin bloquear para quedarse con la cuenta.
   */
  async changePassword(current: string, next: string): Promise<{ error: Error | null }> {
    const email = this._currentUser()?.email;
    if (!email) return { error: new Error(LOAD_ERROR) };

    const { error: checkError } = await this.supabase.checkPassword(email, current);
    if (checkError?.code === 'invalid_credentials') {
      return { error: new Error('La contraseña actual no es correcta.') };
    }
    if (checkError) return { error: new Error(mapAuthError(checkError)) };

    const { error } = await this.supabase.updatePassword(next, current);
    return { error: error ? new Error(mapAuthError(error)) : null };
  }

  /** Cierra la sesión en este equipo, haya o no conexión, y abre el login. */
  async logout(): Promise<void> {
    this.leaving = true;
    await Promise.race([
      this.supabase.signOut().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, SIGN_OUT_WAIT_MS)),
    ]);
    this.page.openFresh('/login');
  }

  /**
   * @internal Solo para tests. En producción el usuario llega por `onAuthStateChange`.
   */
  setUser(user: User | null): void {
    this._currentUser.set(user);
  }

  // ── Recuperación de contraseña ──────────────────────────────────────────────

  /**
   * El enlace abre una sesión. Sin esta marca serviría para entrar sin fijar la contraseña nueva, y
   * recargar la página —el teléfono lo hace al volver del gestor de contraseñas— la perdería.
   */
  private startRecovery(userId: string): void {
    this._passwordRecovery.set(true);
    try {
      sessionStorage.setItem(RECOVERY_KEY, userId);
    } catch {
      // Sin almacenamiento la marca vive hasta que se recargue la página.
    }
    void this.router.navigate(['/reset-password']);
  }

  /** Al recargar, retoma la recuperación si la sesión sigue siendo de la misma cuenta. */
  private resumeRecovery(userId: string | undefined): void {
    let mark: string | null = null;
    try {
      mark = sessionStorage.getItem(RECOVERY_KEY);
    } catch {
      return;
    }
    if (mark && mark === userId) this._passwordRecovery.set(true);
    else if (mark) this.endRecovery();
  }

  private endRecovery(): void {
    this._passwordRecovery.set(false);
    try {
      sessionStorage.removeItem(RECOVERY_KEY);
    } catch {
      // Nada que borrar.
    }
  }
}

function toUser(authUser: AuthUser, profile: ProfileRow | null): User {
  const name =
    profile?.display_name ??
    (authUser.user_metadata?.['display_name'] as string | undefined) ??
    authUser.email?.split('@')[0] ??
    'Usuario';

  return {
    id: authUser.id,
    name,
    email: authUser.email ?? '',
    role: profile?.role === 'admin' ? 'admin' : 'member',
    initials: getInitialsFromDisplayName(name),
    avatarUrl: profile?.avatar_url ?? undefined,
  };
}
