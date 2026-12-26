# appSearchShortcut

Atajo global `Ctrl+K` / `Cmd+K` para abrir el panel de búsqueda.

## Propósito
Registrar el listener de teclado a nivel de documento para que el usuario pueda abrir la búsqueda desde cualquier parte de la app.

## Uso

```html
<!-- En app-shell.component.ts -->
<main appSearchShortcut>…</main>
```

## Cuándo usarlo
- Una sola vez en el componente raíz o layout principal
- Cuando la app ya tiene su panel de búsqueda: el proyecto trae el servicio, no el panel

## Cuándo NO usarlo
- Si no hay panel de búsqueda global: no mostraría nada y le quitaría al navegador su atajo
- En componentes anidados (el listener es a nivel document, basta con uno)

## Dependencias
- `SearchPanelService.open()` — dispara la apertura del panel
- El panel se muestra con `SearchPanelService.isOpen()`: `@if (search.isOpen()) { <app-search-panel /> }`
