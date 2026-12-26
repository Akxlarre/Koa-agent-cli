import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthFacade } from '@core/services/auth.facade';
import { evaluatePassword } from '@core/utils/password-policy.utils';
import { PasswordRequirementsComponent } from '@shared/components/password-requirements/password-requirements.component';

/**
 * ResetPasswordComponent — la pantalla que abre el enlace de «recuperar contraseña».
 *
 * El enlace ya inició la sesión: acá solo falta fijar la contraseña nueva. Hasta entonces los
 * guards no dejan pasar a /app.
 */
@Component({
  selector: 'app-reset-password',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, PasswordRequirementsComponent],
  template: `
    <div
      class="flex min-h-[100dvh] items-center justify-center bg-canvas bg-[image:var(--gradient-subtle)] p-4"
    >
      <div
        class="w-full max-w-[420px] rounded-xl border border-border-subtle bg-surface p-8 shadow-lg"
      >
        <h1 class="m-0 mb-2 text-center font-display text-2xl font-bold text-text-primary">
          Crea una contraseña nueva
        </h1>
        @if (auth.currentUser(); as user) {
          <p class="m-0 mb-6 break-words text-center text-sm text-text-muted">
            Es para la cuenta <strong class="text-text-primary">{{ user.email }}</strong>
          </p>
        }

        <form class="flex flex-col gap-4" (ngSubmit)="onSubmit()" data-llm-form="reset-password">
          <!-- Con el correo a la vista del gestor de contraseñas, guarda la nueva en la cuenta correcta. -->
          <input
            type="email"
            class="hidden"
            name="username"
            autocomplete="username"
            [value]="auth.currentUser()?.email ?? ''"
            readonly
          />

          <div class="flex flex-col gap-2">
            <label for="new-password" class="field-label">Contraseña nueva</label>
            <input
              id="new-password"
              type="password"
              class="field-input"
              data-llm-description="New password for the account"
              [(ngModel)]="password"
              name="password"
              required
              autocomplete="new-password"
              aria-describedby="new-password-requirements"
            />
            <app-password-requirements
              id="new-password-requirements"
              [requirements]="check().requirements"
              [strength]="check().strength"
            />
          </div>

          <div class="flex flex-col gap-2">
            <label for="confirm-password" class="field-label">Repite la contraseña</label>
            <input
              id="confirm-password"
              type="password"
              class="field-input"
              data-llm-description="Same new password, typed again"
              [(ngModel)]="confirm"
              name="confirm"
              required
              autocomplete="new-password"
            />
            @if (confirm() && confirm() !== password()) {
              <span class="field-error" role="alert">Las contraseñas no coinciden.</span>
            }
          </div>

          @if (errorMsg()) {
            <p class="field-error m-0" role="alert">{{ errorMsg() }}</p>
          }

          <button
            type="submit"
            class="btn-primary w-full justify-center"
            data-llm-action="save-new-password"
            [disabled]="!canSubmit() || loading()"
          >
            {{ loading() ? 'Guardando…' : 'Guardar y entrar' }}
          </button>
          <!-- Quien abrió el enlace de otra cuenta necesita una salida. -->
          <button
            type="button"
            class="btn-ghost w-full justify-center"
            data-llm-action="sign-out"
            (click)="auth.logout()"
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    </div>
  `,
  host: { style: 'display: contents;' },
})
export class ResetPasswordComponent {
  protected readonly auth = inject(AuthFacade);
  private readonly router = inject(Router);

  readonly password = signal('');
  readonly confirm = signal('');
  readonly loading = signal(false);
  readonly errorMsg = signal('');

  readonly check = computed(() => {
    const user = this.auth.currentUser();
    return evaluatePassword(this.password(), { name: user?.name, email: user?.email });
  });
  readonly canSubmit = computed(() => this.check().valid && this.confirm() === this.password());

  async onSubmit(): Promise<void> {
    if (!this.canSubmit() || this.loading()) return;
    this.errorMsg.set('');
    this.loading.set(true);

    try {
      const { error } = await this.auth.completePasswordRecovery(this.password());
      if (error) this.errorMsg.set(error.message);
      else await this.router.navigateByUrl('/app');
    } catch {
      this.errorMsg.set('Ocurrió un error inesperado. Intenta de nuevo.');
    } finally {
      this.loading.set(false);
    }
  }
}
