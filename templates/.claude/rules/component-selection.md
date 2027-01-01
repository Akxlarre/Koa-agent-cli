---
enforcement: social
paths:
  - "src/app/shared/**/*.ts"
  - "src/app/features/**/*.ts"
  - "src/app/features/**/*.html"
---

# Estrategia de Selección de Componentes

## Arbol de decision (OBLIGATORIO antes de crear un componente)

```
1. ¿Ya existe en shared/ (ver indices/COMPONENTS.md)?
   → SI: Usalo. Si necesitas variante, extiende con input() adicional.
   → NO: Paso 2.

2. ¿Lo resuelve una etiqueta del navegador con una clase de Koa (tablas de abajo)?
   → SI: Usa eso. `<input>`, `<table>` y `<details>` ya traen teclado y accesibilidad.
   → NO: Paso 3.

3. ¿Se usara en 3+ features diferentes?
   → SI: Crealo en shared/components/ y corre `npm run indices:sync`.
   → NO: Crealo como componente local en features/X/components/.
```

No se suma una librería de componentes. Si falta una pieza, se crea con los tokens del proyecto.

## Componentes

| Componente | Para que |
|------------|-------------------|
| `app-section-hero` | Cabecera de toda pantalla: titulo, acciones y KPIs. Con `density="slim"`. |
| `app-kpi-card` | Una cifra dentro de un panel, con contador animado y tendencia. |
| `app-empty-state` | Estado vacio unificado con icono + accion. |
| `app-alert-card` | Alerta inline con barra de severidad + accion. |
| `ConfirmModalService` | Preguntar antes de borrar o descartar: `await confirm({…})`. |
| `ToastService` | Avisar que algo se guardó o falló. |
| `app-menu` | Lista de acciones que se abre desde un botón. |
| `app-popover` | Panel chico que se abre desde un botón, con cualquier contenido. |
| `<table class="data-table">` | Tabla, con `app-sort-header` para ordenar y `app-paginator` para las páginas. El ejemplo entero, en `indices/LAYOUTS.md`. |
| `app-date-input`, `app-calendar` | Fechas: en un formulario el primero, suelto el segundo. |
| `app-select` | Lista desplegable, también en formularios y con buscador. Para elegir varias, casillas dentro de un `app-popover`. |
| `app-segmented` | Una de pocas opciones cortas, a la vista. |
| `app-modal` | Cuadro en el centro para mostrar algo. Un formulario va en el panel lateral. |
| `app-stepper` | En qué paso va un asistente corto. |
| `app-avatar` | Foto o iniciales de una persona. |
| `app-tabs` | Pestañas que se abrevian si no entran, hasta ser un desplegable. |
| `app-badge` | Etiqueta de estado con el contraste resuelto. |
| `app-async-btn` | Boton que pasa por cargando → listo o error y vuelve solo. |
| `app-drawer` | Panel lateral animado. |
| `app-icon` | Los íconos, todos de Lucide. |
| `app-skeleton-block` | Atomo basico de loading con variantes (rect/circle/text). |

## Utilidades SCSS (NO crear componentes para esto)

| Necesidad | Clase SCSS | NO crear componente |
|-----------|-----------|---------------------|
| Boton primario | `btn-primary` | No necesitas `<app-button>` |
| Boton secundario | `btn-secondary` | Idem |
| Boton ghost | `btn-ghost` | Idem |
| Campo de texto o numero | `<input class="field-input">` con `.field-label` | Idem |
| Casilla o radio | `<input type="checkbox" class="checkbox">` | Idem |
| Encendido / apagado | `<input type="checkbox" role="switch" class="switch">` | Idem |
| Numero sobre un icono | `.badge-count` | Idem |
| KPI numero grande | `.kpi-value` | Ya lo usa `app-kpi-card` |
| KPI etiqueta | `.micro-label` | Idem |
| Overlay glass | `.surface-glass` | Clase CSS, no componente |

## Prohibiciones

- **NUNCA** instalar una librería de componentes: se vería distinta y repetiría lo que ya hay.
- **NUNCA** crear un componente en `shared/` que solo se usa en 1 feature. Va en `features/X/components/`.
- **NUNCA** crear componentes de dominio en `shared/` (ej: `app-user-card`, `app-invoice-card`). Esos son smart o locales.
