import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";

import type { Notification, NotificationType } from "@core/models/notification.model";
import { IconComponent } from "@shared/components/icon/icon.component";
import { RelativeTimePipe } from "@shared/pipes/relative-time.pipe";

const LOOK: Record<NotificationType, { icon: string; color: string }> = {
  info: { icon: "info", color: "text-info" },
  success: { icon: "check-circle", color: "text-success" },
  warning: { icon: "alert-triangle", color: "text-warning" },
  error: { icon: "alert-circle", color: "text-error" },
};

/**
 * NotificationsPanelComponent — lo que se ve al tocar la campana. Presentacional: los datos y las
 * acciones los pone la barra.
 */
@Component({
  selector: "app-notifications-panel",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, IconComponent, RelativeTimePipe],
  template: `
    <div #root tabindex="-1" class="flex w-80 flex-col outline-none max-sm:w-full">
      <div class="flex min-h-9 items-center justify-between gap-3 px-2">
        <h2 class="item-title m-0">Notificaciones</h2>
        @if (unreadCount() > 0) {
          <button
            type="button"
            class="btn-ghost btn-sm"
            data-llm-action="mark-all-notifications-read"
            (click)="onReadAll()"
          >
            Marcar todas como leídas
          </button>
        }
      </div>

      <ul class="m-0 mt-1 flex max-h-96 list-none flex-col gap-1 overflow-y-auto p-0" role="list">
        @for (item of notifications(); track item.id) {
          <li>
            @if (item.read) {
              <div class="flex gap-3 rounded-lg p-2">
                <ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ $implicit: item }" />
              </div>
            } @else {
              <button
                type="button"
                class="flex w-full cursor-pointer gap-3 rounded-lg border-none bg-transparent p-2 text-left transition-colors hover:bg-subtle"
                data-llm-action="mark-notification-read"
                (click)="onRead(item)"
              >
                <ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ $implicit: item }" />
              </button>
            }
          </li>
        } @empty {
          <li class="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-text-muted">
            <app-icon name="bell" [size]="20" [ariaHidden]="true" />
            No tienes notificaciones
          </li>
        }
      </ul>
    </div>

    <ng-template #content let-item>
      <app-icon
        [name]="look(item).icon"
        [size]="16"
        [ariaHidden]="true"
        class="mt-0.5 shrink-0"
        [class]="look(item).color"
      />
      <span class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="item-title">{{ item.title }}</span>
        <span class="text-sm text-text-secondary">{{ item.message }}</span>
        <span class="text-xs text-text-muted">{{ item.createdAt | relativeTime }}</span>
      </span>
      @if (!item.read) {
        <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand"></span>
        <span class="sr-only">Sin leer. Marcar como leída.</span>
      }
    </ng-template>
  `,
})
export class NotificationsPanelComponent {
  readonly notifications = input.required<Notification[]>();
  readonly unreadCount = input.required<number>();

  readonly read = output<string>();
  readonly readAll = output<void>();

  private readonly root = viewChild.required<ElementRef<HTMLElement>>("root");

  focus(): void {
    this.root().nativeElement.focus({ preventScroll: true });
  }

  protected look(item: Notification) {
    return LOOK[item.type ?? "info"];
  }

  // Al leerla, el botón deja de existir: el foco pasa antes al panel, o se perdería.
  protected onRead(item: Notification): void {
    this.focus();
    this.read.emit(item.id);
  }

  protected onReadAll(): void {
    this.focus();
    this.readAll.emit();
  }
}
