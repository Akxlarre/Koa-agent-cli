# ThemeService

## Propósito

Modo claro/oscuro: pone `data-mode` en `<html>`, recuerda la elección y, si la persona lo pidió, sigue al equipo. Los colores los cambia el CSS, con su propia transición.

## API pública

| Miembro | Tipo | Descripción |
|---------|------|-------------|
| `mode` | `Signal<ColorMode>` | Lo que eligió la persona: `'light'` (por defecto), `'dark'` o `'system'` |
| `darkMode` | `Signal<boolean>` | Lo que se ve |
| `toggleColorMode()` | `void` | De claro a oscuro y al revés: el botón de la barra |
| `setColorMode(mode)` | `void` | Un modo concreto: «Ajustes» |

## Cuándo no usarlo

- Para colores: usa los tokens, que ya cambian con `data-mode`.

## Notas

- Se crea al arrancar (`app.config.ts`), para que el login también respete el modo.
