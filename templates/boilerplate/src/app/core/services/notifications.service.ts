import { Injectable, signal, computed } from '@angular/core';
import type { Notification, NotificationType } from '@core/models/notification.model';

export type NotificationFilter = 'all' | 'unread' | NotificationType;

@Injectable({
  providedIn: 'root',
})
export class NotificationsService {
  // Vacía hasta que la conectes a tus datos: lo que se ponga acá lo ve cualquier persona que entre.
  private _notifications = signal<Notification[]>([]);

  private _filter = signal<NotificationFilter>('all');

  readonly notifications = this._notifications.asReadonly();
  readonly filter = this._filter.asReadonly();
  readonly unreadCount = computed(() =>
    this._notifications().filter((n) => !n.read).length
  );

  private sortedNotifications = computed(() =>
    [...this._notifications()].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    )
  );

  readonly filteredNotifications = computed(() => {
    const list = this.sortedNotifications();
    const f = this._filter();
    if (f === 'all') return list;
    if (f === 'unread') return list.filter((n) => !n.read);
    return list.filter((n) => (n.type ?? 'info') === f);
  });

  readonly panelNotifications = computed(() =>
    this.filteredNotifications().slice(0, 15)
  );

  /** Reemplaza la lista: es la entrada para lo que traiga tu Repository. */
  setNotifications(list: Notification[]): void {
    this._notifications.set(list);
  }

  setFilter(filter: NotificationFilter): void {
    this._filter.set(filter);
  }

  markAsRead(id: string): void {
    this._notifications.update((list) =>
      list.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }

  markAllAsRead(): void {
    this._notifications.update((list) =>
      list.map((n) => ({ ...n, read: true }))
    );
  }
}
