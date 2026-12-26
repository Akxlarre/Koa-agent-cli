# ModalOverlayDirective

## Propósito

Mientras el modal está abierto, lo saca de la página y lo pone al final del `<body>`, para que tape también la barra de arriba y el menú.

Hace falta porque la hoja del contenido tiene su propia capa (por la transición entre páginas): un `fixed inset-0 z-50` escrito en una página queda igual debajo de la barra, que está fuera de la hoja. No hay `z-index` que lo arregle desde adentro.

## Selector

`[appModalOverlay]`

## Uso

En un elemento fijo, con el `@if` adentro:

```html
<div [appModalOverlay]="isOpen()">
  @if (isOpen()) {
    <div class="fixed inset-0 flex items-center justify-center" role="dialog" aria-modal="true" appModalFocus>
      ...
    </div>
  }
</div>
```

## Input

| Input | Tipo | Descripción |
|-------|------|-------------|
| `appModalOverlay` | `boolean` | `true` mientras el modal está abierto |

Mientras está en `true`, la página de atrás no hace scroll. Si se sale de la página con el modal abierto, la directiva lo quita.

## Cuándo usarla

- En un modal o panel propio, escrito dentro de una página

## Cuándo NO usarla

- `app-drawer` ya la trae
- Para confirmar una acción → `ConfirmModalService`
- Con `p-dialog`, `p-drawer` y demás de PrimeNG: ya van al `<body>` (`core/config/primeng.config.ts`)

## Dependencias

- `ModalOverlayService`, solo si el layout registra su propio contenedor
- `[appModalFocus]` para el foco del teclado
