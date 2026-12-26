import {
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { AuthFacade } from "@core/services/auth.facade";
import { authNoticeText, evaluatePassword, validateEmail } from "@core/utils";
import { IconComponent } from "@shared/components/icon/icon.component";
import { PasswordRequirementsComponent } from "@shared/components/password-requirements/password-requirements.component";

const DISPLAY_NAME_MAX_LENGTH = 100;

type LoginMode = "login" | "register" | "reset";

/**
 * LoginComponent — Página pública de inicio de sesión.
 *
 * Genérico y reutilizable. Usa design tokens del sistema
 * y AuthFacade para autenticación con Supabase.
 *
 * Modos disponibles: login | register | reset
 */
@Component({
  selector: "app-login",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent, PasswordRequirementsComponent],
  template: `
    <div
      class="flex min-h-[100dvh] items-center justify-center bg-canvas bg-[image:var(--gradient-subtle)] p-4"
    >
      <div
        class="w-full max-w-[420px] rounded-xl border border-border-subtle bg-surface p-8 shadow-lg"
      >
        <!-- Logo / Brand -->
        <div class="mb-6 text-center">
          <div
            class="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-lg bg-[image:var(--gradient-primary)] text-[var(--color-primary-text)]"
          >
            <app-icon name="lock" [size]="24" />
          </div>
          <h1
            class="m-0 mb-2 font-display text-2xl font-bold text-text-primary"
          >
            @switch (mode()) {
              @case ("register") {
                Crear Cuenta
              }
              @case ("reset") {
                Recuperar Contraseña
              }
              @default {
                Iniciar Sesión
              }
            }
          </h1>
          <p class="m-0 text-sm text-text-muted">
            @switch (mode()) {
              @case ("register") {
                Completa los campos para registrarte
              }
              @case ("reset") {
                Ingresa tu correo para recibir un enlace
              }
              @default {
                Ingresa tus credenciales para continuar
              }
            }
          </p>
        </div>

        <!-- Aviso: por qué llegó acá -->
        @if (notice(); as text) {
          <div
            class="mb-4 flex items-center gap-2 rounded-md border border-[var(--state-warning-border)] bg-[var(--state-warning-bg)] px-4 py-3 text-sm text-text-primary"
            role="status"
          >
            <app-icon name="info" [size]="16" class="text-warning" />
            {{ text }}
          </div>
        }

        <!-- Error message -->
        @if (errorMsg()) {
          <div
            class="mb-4 flex items-center gap-2 rounded-md border border-[var(--state-error-border)] bg-[var(--state-error-bg)] px-4 py-3 text-sm text-error"
            role="alert"
          >
            <app-icon name="alert-circle" [size]="16" />
            {{ errorMsg() }}
          </div>
        }

        <!-- Success message -->
        @if (successMsg()) {
          <div
            class="mb-4 flex items-center gap-2 rounded-md border border-[var(--state-success-border)] bg-[var(--state-success-bg)] px-4 py-3 text-sm text-success"
            role="status"
          >
            <app-icon name="check-circle" [size]="16" />
            {{ successMsg() }}
          </div>
        }

        <!-- Form -->
        <form
          class="flex flex-col gap-4"
          (ngSubmit)="onSubmit()"
          data-llm-form="auth-form"
        >
          <!-- Email -->
          <div class="flex flex-col gap-2">
            <label for="email" class="field-label"
              >Correo electrónico</label
            >
            <input
              id="email"
              type="email"
              data-llm-description="User email address for authentication"
              class="field-input"
              placeholder="tu@correo.com"
              [(ngModel)]="email"
              name="email"
              required
              autocomplete="email"
            />
          </div>

          <!-- Password (not in reset mode) -->
          @if (mode() !== "reset") {
            <div class="flex flex-col gap-2">
              <label
                for="password"
                class="field-label"
                >Contraseña</label
              >
              <input
                id="password"
                type="password"
                data-llm-description="User password for authentication"
                class="field-input"
                placeholder="••••••••"
                [(ngModel)]="password"
                name="password"
                required
                [autocomplete]="mode() === 'register' ? 'new-password' : 'current-password'"
              />
              @if (mode() === "register") {
                <app-password-requirements
                  [requirements]="passwordCheck().requirements"
                  [strength]="passwordCheck().strength"
                />
              }
            </div>
          }

          <!-- Display name (register only) -->
          @if (mode() === "register") {
            <div class="flex flex-col gap-2">
              <label
                for="displayName"
                class="field-label"
                >Nombre para mostrar</label
              >
              <input
                id="displayName"
                type="text"
                data-llm-description="Display name shown on user profile"
                class="field-input"
                placeholder="Tu nombre"
                [(ngModel)]="displayName"
                name="displayName"
                autocomplete="name"
              />
            </div>
          }

          <!-- Submit button -->
          <button
            type="submit"
            data-llm-action="submit-auth-form"
            class="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--btn-primary-radius)] border-none bg-[var(--btn-primary-bg)] px-[var(--btn-primary-padding-x)] py-[var(--btn-primary-padding-y)] font-body text-base font-semibold text-[var(--btn-primary-text)] shadow-[var(--btn-primary-shadow)] [transition:var(--transition-btn)] hover:enabled:bg-[var(--btn-primary-bg-hover)] hover:enabled:shadow-[var(--btn-primary-shadow-hover)] active:enabled:scale-[var(--btn-press-scale-value)] disabled:cursor-not-allowed disabled:opacity-70"
            [disabled]="loading()"
          >
            @if (loading()) {
              <span
                class="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[rgba(255,255,255,0.3)] border-t-current"
              ></span>
            }
            @switch (mode()) {
              @case ("register") {
                Crear Cuenta
              }
              @case ("reset") {
                Enviar Enlace
              }
              @default {
                Iniciar Sesión
              }
            }
          </button>
        </form>

        <!-- Footer links -->
        <div class="mt-6 flex items-center justify-center gap-2">
          @switch (mode()) {
            @case ("login") {
              <button
                class="cursor-pointer border-none bg-transparent p-0 font-body text-sm text-brand [transition:var(--transition-color)] hover:text-brand-hover"
                data-llm-action="switch-to-password-reset-mode"
                (click)="switchMode('reset')"
              >
                ¿Olvidaste tu contraseña?
              </button>
              <span class="text-sm text-text-muted">·</span>
              <button
                class="cursor-pointer border-none bg-transparent p-0 font-body text-sm text-brand [transition:var(--transition-color)] hover:text-brand-hover"
                data-llm-action="switch-to-register-mode"
                (click)="switchMode('register')"
              >
                Crear cuenta
              </button>
            }
            @case ("register") {
              <button
                class="cursor-pointer border-none bg-transparent p-0 font-body text-sm text-brand [transition:var(--transition-color)] hover:text-brand-hover"
                data-llm-action="switch-to-login-mode"
                (click)="switchMode('login')"
              >
                ¿Ya tienes cuenta? Inicia sesión
              </button>
            }
            @case ("reset") {
              <button
                class="cursor-pointer border-none bg-transparent p-0 font-body text-sm text-brand [transition:var(--transition-color)] hover:text-brand-hover"
                data-llm-action="switch-to-login-mode"
                (click)="switchMode('login')"
              >
                Volver a iniciar sesión
              </button>
            }
          }
        </div>
      </div>
    </div>
  `,
  host: { style: "display: contents;" },
})
export class LoginComponent {
  private readonly auth = inject(AuthFacade);
  private readonly router = inject(Router);

  /** Query params de la URL, que llegan por `withComponentInputBinding()`. */
  readonly returnUrl = input<string>();
  readonly aviso = input<string>();

  /** Con un enlace vencido, lo que sigue es pedir otro. */
  readonly mode = linkedSignal<LoginMode>(() =>
    this.aviso()?.startsWith("enlace-") ? "reset" : "login",
  );
  readonly loading = signal(false);
  readonly errorMsg = signal("");
  readonly successMsg = signal("");
  /** Por qué está acá sin haberlo pedido. Lo que responda el formulario lo reemplaza. */
  readonly notice = computed(() =>
    this.errorMsg() || this.successMsg()
      ? null
      : (this.auth.sessionError() ?? authNoticeText(this.aviso())),
  );

  readonly email = signal("");
  readonly password = signal("");
  readonly displayName = signal("");

  readonly passwordCheck = computed(() =>
    evaluatePassword(this.password(), { name: this.displayName(), email: this.email() }),
  );

  constructor() {
    // Todas las formas de entrar pasan por acá: este formulario, el registro, otra pestaña y una
    // sesión guardada que tardó en cargar.
    effect(() => {
      if (!this.auth.isAuthenticated() || this.auth.passwordRecovery()) return;
      void this.router.navigateByUrl(this.destination()).finally(() => this.loading.set(false));
    });
  }

  /** Solo pantallas de la app: la URL la escribe cualquiera. */
  private destination(): string {
    const url = this.returnUrl();
    return url?.startsWith("/app") ? url : "/app";
  }

  switchMode(newMode: LoginMode): void {
    this.mode.set(newMode);
    this.errorMsg.set("");
    this.successMsg.set("");
  }

  async onSubmit(): Promise<void> {
    // El segundo clic de un doble clic llega antes de que el botón se vea deshabilitado.
    if (this.loading()) return;
    this.successMsg.set("");

    // SEC-T01: Client-side validation — fail fast before hitting the network.
    this.errorMsg.set(this.validate() ?? "");
    if (this.errorMsg()) return;

    this.loading.set(true);
    const email = this.email().trim();

    try {
      switch (this.mode()) {
        case "login": {
          const { error } = await this.auth.login(email, this.password());
          if (error) this.errorMsg.set(error.message);
          break;
        }

        case "register": {
          const { data, error } = await this.auth.signUp(email, this.password(), {
            data: { display_name: this.displayName().trim() || undefined },
          });
          if (error) this.errorMsg.set(error.message);
          else if (!data?.session) {
            this.switchMode("login");
            // Supabase no avisa si el correo ya tenía cuenta: el mensaje cubre los dos casos.
            this.successMsg.set(
              "Revisa tu correo para confirmar tu cuenta. Si ya tenías una, inicia sesión.",
            );
          }
          break;
        }

        case "reset": {
          const { error } = await this.auth.resetPasswordForEmail(email);
          if (error) this.errorMsg.set(error.message);
          else {
            this.successMsg.set(
              "Si ese correo tiene una cuenta, te enviamos un enlace para crear una contraseña nueva.",
            );
          }
          break;
        }
      }
    } catch {
      this.errorMsg.set("Ocurrió un error inesperado. Intenta de nuevo.");
    } finally {
      // Si entró, el botón sigue ocupado hasta que cambie la pantalla.
      this.loading.set(this.auth.isAuthenticated());
    }
  }

  /** SEC-T01: Validates form fields before any network call. Returns error string or null. */
  private validate(): string | null {
    const email = this.email().trim();
    if (!email) return "El correo es obligatorio.";
    if (!validateEmail(email)) return "El correo no tiene un formato válido.";
    if (this.mode() === "reset") return null;

    if (!this.password()) return "La contraseña es obligatoria.";
    if (this.mode() === "login") return null;

    if (!this.passwordCheck().valid) return "La contraseña no cumple los requisitos.";
    if (this.displayName().trim().length > DISPLAY_NAME_MAX_LENGTH)
      return `El nombre no puede superar los ${DISPLAY_NAME_MAX_LENGTH} caracteres.`;

    return null;
  }
}
