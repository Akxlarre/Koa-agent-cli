# ModalOverlayService

## Propósito

Dice dónde pone `[appModalOverlay]` los modales abiertos. Sin nada registrado usa el `<body>`: en un proyecto recién creado no hay que hacer nada.

## API pública

| Miembro | Tipo | Descripción |
|---------|------|-------------|
| `container` | `Signal<HTMLElement \| null>` | Contenedor registrado, o `null` para usar el `<body>` |
| `setContainer(el)` | `void` | Registra el contenedor del layout |
| `clearContainer()` | `void` | Vuelve al `<body>`; llamarlo al desmontar el layout |

## Cuándo usarlo

- El layout tiene su propio elemento para los modales (por ejemplo, un panel incrustado en otra página)

## Cuándo no usarlo

- Para abrir un modal → `[appModalOverlay]`, `app-drawer` o `ConfirmModalService`

## Dependencias

- Ninguna. Lo lee la directiva `[appModalOverlay]`.
