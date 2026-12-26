# LayoutService

## Propósito

Dos datos del marco: si el menú lateral está abierto (con la ventana angosta es un panel que tapa la página; en escritorio está siempre a la vista) y cuánto lugar tiene la página.

## API pública

| Miembro | Tipo | Descripción |
|---------|------|-------------|
| `sidebarOpen` | `Signal<boolean>` | true si el drawer está abierto |
| `openSidebar()` | `void` | Abre el drawer |
| `closeSidebar()` | `void` | Cierra el drawer |
| `toggleSidebar()` | `void` | Alterna abierto/cerrado |
| `mainWidth` | `Signal<number \| null>` | Ancho real de `<main>`, con el panel lateral abierto o cerrado |
| `tier` | `Signal<LayoutTier>` | `mobile`, `tablet` o `desktop`, según ese ancho y no el de la ventana |
| `observeMain(el)` | `() => void` | Lo llama `AppShellComponent`, una sola vez |

## Cuándo usarlo

- Mostrar menos filas o columnas cuando la página es angosta: `tier() === 'desktop'`
- Abrir o cerrar el menú desde un botón

## Cuándo no usarlo

- Para cambiar de forma según el lugar que hay → `@2xl:` en la plantilla, sin TypeScript
- Para el contenido del menú → `MenuConfigService`
- Para breadcrumb → `BreadcrumbService`

## Dependencias

- Ninguna
