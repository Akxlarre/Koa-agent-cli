import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChild,
} from "@angular/core";
import { RouterLink } from "@angular/router";

import type { MenuOption } from "@core/models/menu.model";
import type { User } from "@core/models/user.model";
import { AuthFacade } from "@core/services/auth.facade";
import { BreadcrumbService } from "@core/services/breadcrumb.service";
import { MotionService } from "@core/services/motion.service";
import { LayoutDrawerFacadeService } from "@core/services/layout-drawer.facade.service";
import { LayoutService } from "@core/services/layout.service";
import { NotificationsService } from "@core/services/notifications.service";
import { ThemeService } from "@core/services/theme.service";
import { AvatarComponent } from "@shared/components/avatar/avatar.component";
import { IconComponent } from "@shared/components/icon/icon.component";
import { MenuComponent } from "@shared/components/menu/menu.component";
import { PopoverComponent } from "@shared/components/popover/popover.component";
import { AccountDrawerComponent, type AccountTab } from "./account-drawer.component";
import { NotificationsPanelComponent } from "./notifications-panel.component";

/**
 * TopbarComponent — barra superior: dónde estás, el tema, las notificaciones y tu cuenta.
 *
 * Las opciones del menú de usuario están en `userMenu`, y lo que hace cada una en `onUserMenu()`.
 */
@Component({
  selector: "app-topbar",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AvatarComponent,
    IconComponent,
    MenuComponent,
    PopoverComponent,
    NotificationsPanelComponent,
  ],
  host: { class: "block shrink-0" },
  template: `
    <header class="flex h-14 items-center gap-1 bg-surface px-4 lg:px-8" role="banner">
      <button
        type="button"
        class="btn-icon -ml-2 lg:hidden"
        aria-label="Abrir menú de navegación"
        [attr.aria-expanded]="layout.sidebarOpen()"
        data-llm-action="toggle-mobile-sidebar"
        (click)="layout.toggleSidebar()"
      >
        <app-icon name="menu" [size]="18" [ariaHidden]="true" />
      </button>

      <!-- Ruta actual — alimentada por BreadcrumbService desde el menú -->
      <nav class="min-w-0 flex-1" aria-label="Ruta de navegación">
        <ol class="m-0 flex list-none items-center gap-1.5 p-0 text-sm">
          <li>
            <a
              [routerLink]="breadcrumb.breadcrumb().home.routerLink"
              class="tap-area -m-1.5 flex items-center p-1.5 text-text-muted transition-colors hover:text-text-primary"
              [attr.aria-label]="breadcrumb.breadcrumb().home.label"
            >
              <app-icon name="home" [size]="14" [ariaHidden]="true" />
            </a>
          </li>
          @for (item of breadcrumb.breadcrumb().items; track item.label; let last = $last) {
            <li class="flex min-w-0 items-center gap-1.5">
              <app-icon name="chevron-right" [size]="12" [ariaHidden]="true" class="text-text-muted" />
              <span
                class="truncate font-medium text-text-secondary"
                [attr.aria-current]="last ? 'page' : null"
                >{{ item.label }}</span
              >
            </li>
          }
        </ol>
      </nav>

      <button
        type="button"
        class="btn-icon"
        [attr.aria-label]="theme.darkMode() ? 'Usar el modo claro' : 'Usar el modo oscuro'"
        data-llm-action="toggle-theme"
        (click)="theme.toggleColorMode()"
      >
        <app-icon [name]="theme.darkMode() ? 'sun' : 'moon'" [size]="18" [ariaHidden]="true" />
      </button>

      <button
        #bell
        type="button"
        class="btn-icon relative"
        [attr.aria-label]="bellLabel()"
        aria-haspopup="dialog"
        [attr.aria-expanded]="notificationsPopover.isOpen()"
        data-llm-action="open-notifications-panel"
        (click)="notificationsPopover.toggle($event)"
      >
        <app-icon name="bell" [size]="18" [ariaHidden]="true" />
        @if (notifications.unreadCount() > 0) {
          <span class="badge-count absolute right-0 top-0" aria-hidden="true">{{
            notifications.unreadCount()
          }}</span>
        }
      </button>
      <app-popover
        #notificationsPopover
        ariaLabel="Notificaciones"
        (opened)="onNotificationsShown()"
      >
        <app-notifications-panel
          [notifications]="notifications.panelNotifications()"
          [unreadCount]="notifications.unreadCount()"
          (read)="notifications.markAsRead($event)"
          (readAll)="notifications.markAllAsRead()"
        />
      </app-popover>

      @if (auth.currentUser(); as user) {
        <button
          type="button"
          class="btn-icon ml-1"
          [attr.aria-label]="userMenuLabel(user)"
          aria-haspopup="menu"
          [attr.aria-expanded]="menu.isOpen()"
          data-llm-action="open-user-profile-menu"
          (click)="menu.toggle($event)"
        >
          <app-avatar [initials]="user.initials" [image]="user.avatarUrl" />
        </button>
        <app-menu
          #menu
          [ariaLabel]="'Menú de ' + user.name"
          [options]="userMenu"
          (selected)="onUserMenu($event)"
        >
          <div class="flex items-center gap-3 border-b border-border-subtle p-4">
            <app-avatar [initials]="user.initials" [image]="user.avatarUrl" size="lg" />
            <div class="min-w-0">
              <p class="item-title m-0 truncate">{{ user.name }}</p>
              <p class="m-0 truncate text-xs text-text-muted">{{ user.email }}</p>
            </div>
          </div>
        </app-menu>
      }
    </header>
  `,
})
export class TopbarComponent {
  protected readonly layout = inject(LayoutService);
  protected readonly auth = inject(AuthFacade);
  protected readonly notifications = inject(NotificationsService);
  protected readonly breadcrumb = inject(BreadcrumbService);
  protected readonly theme = inject(ThemeService);
  private readonly drawer = inject(LayoutDrawerFacadeService);
  private readonly motion = inject(MotionService);

  private readonly bell = viewChild.required<ElementRef<HTMLButtonElement>>("bell");
  private readonly notificationsPanel = viewChild(NotificationsPanelComponent);

  protected readonly userMenu: MenuOption[] = [
    { id: "open-profile", label: "Mi perfil", icon: "user" },
    { id: "open-settings", label: "Ajustes", icon: "settings" },
    { id: "sign-out", label: "Cerrar sesión", icon: "log-out", danger: true, separator: true },
  ];

  /** Con las iniciales a la vista van primero: quien usa la voz dice lo que lee en el botón. */
  protected userMenuLabel(user: User): string {
    return `${user.avatarUrl ? "" : `${user.initials}, `}menú de ${user.name}`;
  }

  protected bellLabel(): string {
    const unread = this.notifications.unreadCount();
    return unread > 0 ? `Notificaciones: ${unread} sin leer` : "Notificaciones";
  }

  protected onNotificationsShown(): void {
    this.motion.animateBell(this.bell().nativeElement);
    this.notificationsPanel()?.focus();
  }

  protected onUserMenu(id: string): void {
    if (id === "open-profile") void this.openAccount("profile");
    if (id === "open-settings") void this.openAccount("settings");
    if (id === "sign-out") void this.auth.logout();
  }

  private async openAccount(tab: AccountTab): Promise<void> {
    // Ya abierto, se reemplaza: apilado, «Volver» llevaría de mi cuenta a mi cuenta.
    if (this.drawer.isOpen() && this.drawer.component() === AccountDrawerComponent) {
      await this.drawer.requestClose();
      if (this.drawer.isOpen()) return;
    }
    this.drawer.open(AccountDrawerComponent, "Mi cuenta", "user", undefined, { tab }, 480);
  }
}
