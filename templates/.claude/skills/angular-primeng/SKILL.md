---
name: angular-primeng
description: >
  Usar componentes PrimeNG correctamente en Angular v20+.
  Activar cuando se usen p-table, p-datepicker, p-button u otros componentes PrimeNG,
  o cuando haya que cambiar cómo se ven. Incluye: lo que ya está configurado para toda la app,
  nombres accesibles, lazy loading en tablas, theming con tokens, dark mode.
  Usar siempre junto con angular-component y design-system.
user-invocable: false
allowed-tools: Read, Edit, Glob
paths:
  - "src/app/**/*.component.ts"
  - "src/app/**/*.component.html"
---

# Angular + PrimeNG

Ejemplos que compilan (tabla paginada en el servidor, formulario): [AGENTS.md](AGENTS.md).

## Ya está configurado para toda la app

En `src/app/core/config/primeng.config.ts`. No lo repitas en cada pantalla:

- **Los textos en español** (`primeng-es.ts`): meses, «Sin resultados», paginador.
- **Las listas se dibujan en el `<body>`**, así una tarjeta o un drawer con scroll no las recorta. No
  hace falta `appendTo="body"`.
- **El modo oscuro** sigue a `[data-mode='dark']`, el atributo que pone `ThemeService`.
- **El orden de las capas de CSS**, `theme, base, primeng`. Son los nombres de Tailwind v4: con otros, el
  reset de Tailwind le borra a PrimeNG rellenos, bordes y fondos.

## Cambiar cómo se ve

En una pantalla: una clase de Tailwind en el componente (`<p-datepicker class="w-full">`), que le gana a
PrimeNG.

En toda la app: `src/styles/vendors/_primeng-overrides.scss`, en este orden:

1. La variable base (`--p-form-field-*`, `--p-overlay-*`, `--p-primary-*`): de ahí sale casi todo.
2. La variable del componente (`--p-tag-*`, `--p-datatable-*`), si el cambio es solo suyo.
3. Una clase `.p-*`, si no hay variable. Sin `!important`: solo hace falta contra un estilo en línea.

Un nombre que no existe no da error, simplemente no hace nada: `npx vitest run primeng.config` lo detecta.

## Lo que resuelve otra pieza

| Necesidad | Usar |
|---|---|
| Preguntar antes de borrar o descartar | `ConfirmModalService`, no `p-confirmDialog` |
| Avisar que algo se guardó o falló | `ToastService`, no `p-toast` ni `MessageService` |
| Un menú de acciones, un panel desde un botón | `app-menu`, `app-popover` |
| Una lista desplegable, pocas opciones a la vista | `app-select`, `app-segmented` |
| Un cuadro en el centro de la pantalla | `app-modal`, no `p-dialog` |
| La foto o las iniciales de una persona | `app-avatar` |
| Íconos | `<app-icon>` adentro del componente. `icon="pi pi-check"` no dibuja nada: PrimeIcons no está instalado |

## Nombres accesibles

- Campos: `inputId` en el componente y `<label for="…">` con el mismo valor. Un `id` común queda en el
  elemento de afuera y el label no lo encuentra.
- `p-button` con solo un ícono: `ariaLabel="Editar"`.
- `p-table`: `[pt]="{ table: { 'aria-label': 'Productos' } }"`. Un `aria-label` en `<p-table>` no llega a
  la tabla.

## Tablas con muchas filas

Con `[lazy]="true"` la tabla pide ella misma cada página, **también la primera**: `(onLazyLoad)` se emite al
crearla. Si además la cargas en `ngOnInit`, se pide dos veces.
