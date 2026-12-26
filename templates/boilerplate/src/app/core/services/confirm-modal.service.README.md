# ConfirmModalService

## Propósito

Modal de confirmación con promesa. Muestra un diálogo confirmar/cancelar y devuelve `Promise<boolean>` (true = confirmado, false = cancelado).

## API pública

| Miembro | Tipo | Descripción |
|---------|------|-------------|
| `config` | `Signal<ConfirmConfig \| null>` | Configuración actual (null = cerrado) |
| `isOpen` | `ComputedSignal<boolean>` | true si el modal está visible |
| `confirm(config)` | `Promise<boolean>` | Muestra el modal y devuelve la promesa |
| `confirmWithReason(config)` | `Promise<string \| null>` | Igual, con un motivo obligatorio: resuelve con el motivo recortado o `null` si cancela |
| `reason` / `setReason(v)` | `Signal<string>` / `void` | Motivo escrito en el modal |
| `reasonValid` | `ComputedSignal<boolean>` | `false` mientras el motivo no llegue a `reason.minLength` (sin campo de motivo, siempre `true`) |
| `accept()` | `void` | Resuelve con true (llamado por el botón confirmar) |
| `cancel()` | `void` | Resuelve con false (llamado por el botón cancelar) |

### ConfirmConfig

```typescript
interface ConfirmConfig {
  title: string;
  message: string;
  severity?: 'danger' | 'warn' | 'success' | 'info' | 'secondary';
  confirmLabel?: string;
  cancelLabel?: string;
  reason?: { label: string; placeholder?: string; minLength?: number }; // solo confirmWithReason
}
```

`accept()` no resuelve con un motivo inválido: el botón deshabilitado es UX, no la garantía.

### Ejemplo

```typescript
const ok = await this.confirm.confirm({
  title: '¿Eliminar este contacto?',
  message: 'No se puede deshacer.',
  severity: 'danger',
  confirmLabel: 'Eliminar',
});
if (ok) await this.facade.eliminar(id);
```

## Cuándo usarlo

- Eliminar registro ("¿Eliminar el registro X?")
- Confirmar acción destructiva o irreversible
- Cualquier flujo que requiera confirmación explícita del usuario

## Cuándo no usarlo

- Para un modal con contenido propio → `p-dialog`
- Para alertas informativas → `app-alert-card` o PrimeNG Message

## Dependencias

- Ninguna. Lo muestra `app-confirm-modal`, que ya está en `AppComponent`.
