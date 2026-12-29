import { Injectable } from "@angular/core";
import {
  createClient,
  type AuthChangeEvent,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { environment } from "../../../environments/environment";

@Injectable({
  providedIn: "root",
})
export class SupabaseService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = createClient(
      environment.supabase.url,
      environment.supabase.anonKey,
    );
  }

  /**
   * Acceso al cliente Supabase para queries de base de datos.
   * SOLO para uso en Repositories (core/repositories/).
   * Los Facades nunca llaman .db directamente — inyectan un Repository.
   */
  get db(): SupabaseClient {
    return this.supabase;
  }

  /**
   * Suscribe a los cambios de estado de autenticación.
   * Solo para uso en AuthFacade — las Facades de dominio no necesitan este método.
   */
  onAuthStateChange(
    callback: (event: AuthChangeEvent, session: Session | null) => void,
  ) {
    return this.supabase.auth.onAuthStateChange(callback);
  }

  // ── Auth convenience methods ────────────────────────────────────────────

  async signUp(
    email: string,
    password: string,
    options?: { data?: Record<string, unknown> },
  ) {
    return await this.supabase.auth.signUp({ email, password, options });
  }

  async signIn(email: string, password: string) {
    return await this.supabase.auth.signInWithPassword({ email, password });
  }

  /**
   * Cierra la sesión de este equipo. Con `local`, supabase-js (2.119 o más) la borra antes de
   * llamar al servidor, así que sirve también sin red. Su valor por defecto, `global`, cierra
   * además las de todos los otros equipos de la persona.
   */
  async signOut() {
    return await this.supabase.auth.signOut({ scope: "local" });
  }

  async getUser() {
    return await this.supabase.auth.getUser();
  }

  /** Sesión actual (para interceptor HTTP). Refresca si está expirada. */
  async getSession() {
    return await this.supabase.auth.getSession();
  }

  /** Refresca la sesión con el refresh token (para interceptor en 401). */
  async refreshSession() {
    return await this.supabase.auth.refreshSession();
  }

  /** `redirectTo`: la pantalla que abre el enlace del correo. */
  async resetPasswordForEmail(email: string, redirectTo: string) {
    return await this.supabase.auth.resetPasswordForEmail(email, { redirectTo });
  }

  /**
   * Prueba si es la contraseña de la cuenta. En un cliente aparte: iniciar sesión en el de siempre
   * reemplazaría la sesión abierta, y con ella el segundo factor ya verificado.
   */
  async checkPassword(email: string, password: string) {
    const probe = createClient(environment.supabase.url, environment.supabase.anonKey, {
      auth: {
        storageKey: "password-check",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { error } = await probe.auth.signInWithPassword({ email, password });
    if (!error) void probe.auth.signOut({ scope: "local" });
    return { error };
  }

  /**
   * Cambia la contraseña de la sesión actual. Supabase cierra las otras sesiones de la cuenta.
   * `current` hace falta si el proyecto pide la contraseña actual para cambiarla.
   */
  async updatePassword(password: string, current?: string) {
    return await this.supabase.auth.updateUser({ password, current_password: current });
  }
}
