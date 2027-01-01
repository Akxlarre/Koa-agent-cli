# appClickOutside

Detecta clics fuera del elemento host y emite un evento para cerrar panels, dropdowns y menús custom.

## Propósito
Evitar repetir `HostListener('document:click')` en cada componente que necesite cerrarse al hacer clic fuera. Soporta activación condicional para no registrar listeners innecesarios cuando el panel está cerrado.

## Uso

```html
<!-- Panel de notificaciones -->
<div
  class="notif-panel card"
  appClickOutside
  [clickOutsideEnabled]="panelOpen()"
  (clickOutside)="panelOpen.set(false)"
>
  ...
</div>

<!-- Menú de usuario custom -->
<div
  class="user-menu"
  appClickOutside
  [clickOutsideEnabled]="menuOpen()"
  (clickOutside)="menuOpen.set(false)"
>
  ...
</div>
```

## API

| Propiedad | Tipo | Default | Descripción |
|-----------|------|---------|-------------|
| `clickOutsideEnabled` | `input<boolean>` | `true` | Activa/desactiva el listener. Pasa `panelOpen()` para evitar escuchar cuando está cerrado |
| `clickOutsideExclude` | `input<string>` | `''` | Selector CSS de lo que tampoco cuenta como «afuera». Pasa el botón que abre el panel si está fuera del host: si no, el clic que quiere cerrar lo cierra y el botón lo vuelve a abrir |
| `clickOutside` | `output<void>` | — | Emite cuando se hace clic fuera del host |

## Cuándo usarlo
- Cualquier elemento que deba cerrarse al hacer clic fuera y no sea un componente PrimeNG

## Cuándo NO usarlo
- Un menú o un panel que se abre desde un botón: `app-menu` y `app-popover` ya se cierran solos
- Overlays de PrimeNG (p-select, p-dialog) — ya lo manejan internamente. Dentro del panel sí se pueden usar: elegir una opción no lo cierra, aunque la lista se dibuje en el `<body>`
- Elementos que deben permanecer abiertos aunque se haga clic fuera

## Nota técnica
Usa `capture: true` en el listener para interceptar el evento antes que los listeners internos del panel, evitando falsos positivos al hacer clic en botones dentro del panel.
