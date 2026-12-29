import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  model,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Avatar } from "primeng/avatar";
import { SelectButton } from "primeng/selectbutton";

import type { ColorMode } from "@core/utils/color-mode.utils";
import { evaluatePassword } from "@core/utils/password-policy.utils";
import { AuthFacade } from "@core/services/auth.facade";
import { LayoutDrawerFacadeService } from "@core/services/layout-drawer.facade.service";
import { ThemeService } from "@core/services/theme.service";
import { ToastService } from "@core/services/toast.service";
import { BadgeComponent } from "@shared/components/badge/badge.component";
import { IconComponent } from "@shared/components/icon/icon.component";
import { PasswordRequirementsComponent } from "@shared/components/password-requirements/password-requirements.component";
import { TabsComponent, type TabOption } from "@shared/components/tabs/tabs.component";

export type AccountTab = "profile" | "settings";

/**
 * AccountDrawerComponent — «Mi cuenta»: el perfil, la contraseña y los ajustes de la persona.
 *
 * Lo abre la barra en el panel lateral. Para sumar un ajuste, agrega una fila en la pestaña
 * «Ajustes».
 */
@Component({
  selector: "app-account-drawer",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    Avatar,
    SelectButton,
    BadgeComponent,
    IconComponent,
    PasswordRequirementsComponent,
    TabsComponent,
  ],
  host: { class: "flex flex-col gap-4" },
  template: `
    <app-tabs
      variant="segmented"
      idPrefix="account"
      ariaLabel="Mi cuenta"
      [tabs]="tabs"
      [activeId]="tab()"
      (activeIdChange)="tab.set($any($event))"
    />

    <!-- Las dos quedan en la página: cambiar de pestaña no borra una contraseña a medio escribir. -->
    <section
      role="tabpanel"
      id="account-panel-profile"
      aria-labelledby="account-tab-profile"
      class="card flex flex-col gap-6 p-6"
      [class.hidden]="tab() !== 'profile'"
    >
      @if (auth.currentUser(); as user) {
        <div class="flex flex-col items-center gap-2 text-center">
          <p-avatar
            [label]="user.avatarUrl ? undefined : user.initials"
            [image]="user.avatarUrl"
            shape="circle"
            size="xlarge"
            styleClass="ring-2 ring-brand"
            aria-hidden="true"
          />
          <h3 class="m-0 mt-2 text-lg font-bold text-text-primary">{{ user.name }}</h3>
          <app-badge variant="brand">{{ user.role === "admin" ? "Administración" : "Miembro" }}</app-badge>
          <p class="m-0 flex items-center gap-1.5 text-sm text-text-muted">
            <app-icon name="mail" [size]="14" [ariaHidden]="true" />
            <span class="break-all">{{ user.email }}</span>
          </p>
        </div>

        <div class="rounded-xl border border-border-subtle">
          <button
            type="button"
            class="flex w-full cursor-pointer items-center gap-3 rounded-xl border-none bg-transparent p-4 text-left text-text-primary transition-colors hover:bg-elevated"
            aria-controls="change-password"
            [attr.aria-expanded]="passwordOpen()"
            data-llm-action="toggle-change-password"
            (click)="passwordOpen.set(!passwordOpen())"
          >
            <app-icon name="lock" [size]="16" [ariaHidden]="true" class="text-text-muted" />
            <span class="item-title flex-1">Cambiar contraseña</span>
            <app-icon
              [name]="passwordOpen() ? 'chevron-up' : 'chevron-down'"
              [size]="16"
              [ariaHidden]="true"
              class="text-text-muted"
            />
          </button>

          <form
            id="change-password"
            class="flex flex-col gap-4 border-t border-border-subtle p-4"
            [class.hidden]="!passwordOpen()"
            (ngSubmit)="onChangePassword()"
            data-llm-form="change-password"
          >
            <!-- Con el correo a la vista del gestor de contraseñas, guarda la nueva en la cuenta correcta. -->
            <input type="email" class="hidden" name="username" autocomplete="username" [value]="user.email" readonly />

            <div class="flex flex-col gap-1.5">
              <label for="account-current-password" class="field-label">Contraseña actual</label>
              <input
                id="account-current-password"
                type="password"
                class="field-input"
                name="current"
                autocomplete="current-password"
                data-llm-description="Current password, to confirm it is the account owner"
                [(ngModel)]="current"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="account-new-password" class="field-label">Contraseña nueva</label>
              <input
                id="account-new-password"
                type="password"
                class="field-input"
                name="password"
                autocomplete="new-password"
                aria-describedby="account-password-requirements"
                data-llm-description="New password for the account"
                [(ngModel)]="password"
              />
              <app-password-requirements
                id="account-password-requirements"
                [requirements]="check().requirements"
                [strength]="check().strength"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="account-confirm-password" class="field-label">Repite la contraseña nueva</label>
              <input
                id="account-confirm-password"
                type="password"
                class="field-input"
                name="confirm"
                autocomplete="new-password"
                data-llm-description="Same new password, typed again"
                [(ngModel)]="confirm"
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
              class="btn-primary self-end"
              data-llm-action="save-password"
              [disabled]="!canSubmit() || saving()"
            >
              {{ saving() ? "Guardando…" : "Cambiar contraseña" }}
            </button>
          </form>
        </div>
      }
    </section>

    <section
      role="tabpanel"
      id="account-panel-settings"
      aria-labelledby="account-tab-settings"
      class="card flex flex-col gap-4 p-6"
      [class.hidden]="tab() !== 'settings'"
    >
      <h3 class="micro-label m-0">Mis preferencias</h3>
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p id="account-theme" class="item-title m-0">Tema</p>
          <p class="m-0 text-sm text-text-muted">«Sistema» usa el que tenga tu equipo.</p>
        </div>
        <p-selectbutton
          ariaLabelledBy="account-theme"
          [options]="themes"
          optionLabel="label"
          optionValue="value"
          [allowEmpty]="false"
          [ngModel]="theme.mode()"
          (ngModelChange)="theme.setColorMode($event)"
          data-llm-description="light, dark or system color theme"
        />
      </div>
    </section>
  `,
})
export class AccountDrawerComponent {
  protected readonly auth = inject(AuthFacade);
  protected readonly theme = inject(ThemeService);
  private readonly toast = inject(ToastService);

  readonly tab = model<AccountTab>("profile");

  protected readonly tabs: TabOption[] = [
    { id: "profile", label: "Mi perfil", icon: "user" },
    { id: "settings", label: "Ajustes", icon: "settings" },
  ];

  protected readonly themes: { label: string; value: ColorMode }[] = [
    { label: "Claro", value: "light" },
    { label: "Oscuro", value: "dark" },
    { label: "Sistema", value: "system" },
  ];

  protected readonly passwordOpen = signal(false);
  protected readonly current = signal("");
  protected readonly password = signal("");
  protected readonly confirm = signal("");
  protected readonly saving = signal(false);
  protected readonly errorMsg = signal("");

  protected readonly check = computed(() => {
    const user = this.auth.currentUser();
    return evaluatePassword(this.password(), { name: user?.name, email: user?.email });
  });
  protected readonly canSubmit = computed(
    () => this.current().length > 0 && this.check().valid && this.confirm() === this.password(),
  );

  constructor() {
    inject(LayoutDrawerFacadeService).guardUnsavedChanges(
      () => !!(this.current() || this.password() || this.confirm()),
      "Tu contraseña sigue siendo la de antes.",
    );
  }

  protected async onChangePassword(): Promise<void> {
    if (!this.canSubmit() || this.saving()) return;
    this.errorMsg.set("");
    this.saving.set(true);

    try {
      const { error } = await this.auth.changePassword(this.current(), this.password());
      if (error) {
        this.errorMsg.set(error.message);
        return;
      }
      this.current.set("");
      this.password.set("");
      this.confirm.set("");
      this.passwordOpen.set(false);
      this.toast.success("Contraseña cambiada");
    } catch {
      this.errorMsg.set("Ocurrió un error inesperado. Intenta de nuevo.");
    } finally {
      this.saving.set(false);
    }
  }
}
