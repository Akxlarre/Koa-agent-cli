# NotificationsService

## Propósito

Las notificaciones de la persona: la lista, los filtros, cuántas faltan leer y marcarlas como leídas. Nace vacía: cárgala desde tu Repository con `setNotifications()`.

## API pública

| Miembro | Tipo | Descripción |
|---------|------|-------------|
| `notifications` | `Signal<Notification[]>` | Lista completa |
| `filter` | `Signal<NotificationFilter>` | Filtro activo |
| `unreadCount` | `ComputedSignal<number>` | Cantidad de no leídas |
| `filteredNotifications` | `ComputedSignal<Notification[]>` | Lista filtrada y ordenada |
| `panelNotifications` | `ComputedSignal<Notification[]>` | Primeras 15 para el panel |
| `setNotifications(list)` | `void` | Reemplaza la lista |
| `setFilter(filter)` | `void` | Cambia el filtro |
| `markAsRead(id)` | `void` | Marca una como leída |
| `markAllAsRead()` | `void` | Marca todas como leídas |

### NotificationFilter

`'all' | 'unread' | NotificationType` (error, success, info, warning)

## Cuándo usarlo

- La barra superior: el número sobre la campana y `NotificationsPanelComponent`, que solo recibe datos
- Una pantalla propia con todas las notificaciones

## Cuándo no usarlo

- Para avisar que algo se guardó o falló → `ToastService`
- Para mensajes de validación → formularios

## Dependencias

- `Notification`, `NotificationType` de `@core/models/notification.model`
