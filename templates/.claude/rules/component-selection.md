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
   → SI: Usalo, aunque PrimeNG tenga uno parecido. Si necesitas variante, extiende con input() adicional.
   → NO: Paso 2.

2. ¿PrimeNG tiene este componente?
   → SI: Usa PrimeNG. Los overrides en _primeng-overrides.scss ya lo estilizan.
   → NO: Paso 3.

3. ¿Se usara en 3+ features diferentes?
   → SI: Crealo en shared/components/ y corre `npm run indices:sync`.
   → NO: Crealo como componente local en features/X/components/.
```

## Componentes PrimeNG pre-estilizados (NO duplicar)

Ya usan los colores y medidas del proyecto (`_primeng-overrides.scss`).

| Necesidad | PrimeNG |
|-----------|---------|
| Inputs de texto | `pInputText` (directiva), `p-floatlabel` |
| Breadcrumbs | `p-breadcrumb` |
| Numero sobre un icono | `p-badge` |

## Componentes custom (van antes que los de PrimeNG)

| Componente | Por que es custom |
|------------|-------------------|
| `app-section-hero` | Cabecera de toda pantalla: titulo, acciones y KPIs. Con `density="slim"`. |
| `app-kpi-card` | Una cifra dentro de un panel, con contador animado y tendencia. |
| `app-empty-state` | Estado vacio unificado con icono + accion. PrimeNG no tiene equivalente. |
| `app-alert-card` | Alerta inline con barra de severidad + accion. Diferente de `p-message`. |
| `ConfirmModalService` | Preguntar antes de borrar o descartar: `await confirm({…})`. En lugar de `p-confirmDialog`. |
| `ToastService` | Avisar que algo se guardó o falló. `p-toast` no está puesto: un `MessageService` no mostraría nada. |
| `app-menu` | Lista de acciones que se abre desde un botón. En lugar de `p-menu`. |
| `app-popover` | Panel chico que se abre desde un botón, con cualquier contenido. En lugar de `p-popover`. |
| `<table class="data-table">` | Tabla, con `app-sort-header` para ordenar y `app-paginator` para las páginas. El ejemplo entero, en `indices/LAYOUTS.md`. En lugar de `p-table`. |
| `app-date-input`, `app-calendar` | Fechas: en un formulario el primero, suelto el segundo. En lugar de `p-datepicker`. |
| `app-select` | Lista desplegable, también en formularios y con buscador. En lugar de `p-select`. Para elegir varias, casillas dentro de un `app-popover`. |
| `app-segmented` | Una de pocas opciones cortas, a la vista. En lugar de `p-selectbutton`. |
| `app-modal` | Cuadro en el centro para mostrar algo. En lugar de `p-dialog`. Un formulario va en el panel lateral. |
| `app-avatar` | Foto o iniciales de una persona. En lugar de `p-avatar`. |
| `app-tabs` | Pestañas que se abrevian si no entran, hasta ser un desplegable. `p-tabs` hace scroll. |
| `app-badge` | Etiqueta de estado con el contraste resuelto. Usalo en vez de `p-tag`, que se ve igual. |
| `app-async-btn` | Boton que pasa por cargando → listo o error y vuelve solo. |
| `app-drawer` | Panel lateral animado. `p-drawer` no tiene su animación. |
| `app-icon` | Wrapper de Lucide. PrimeNG usa PrimeIcons, nosotros Lucide. |
| `app-skeleton-block` | Atomo basico de loading con variantes (rect/circle/text). |

## Utilidades SCSS (NO crear componentes para esto)

| Necesidad | Clase SCSS | NO crear componente |
|-----------|-----------|---------------------|
| Boton primario | `btn-primary` | No necesitas `<app-button>` |
| Boton secundario | `btn-secondary` | Idem |
| Boton ghost | `btn-ghost` | Idem |
| KPI numero grande | `.kpi-value` | Ya lo usa `app-kpi-card` |
| KPI etiqueta | `.micro-label` | Idem |
| Overlay glass | `.surface-glass` | Clase CSS, no componente |

## Prohibiciones

- **NUNCA** crear wrappers de PrimeNG que solo cambien estilos. Para eso estan los overrides SCSS.
- **NUNCA** crear un componente en `shared/` que solo se usa en 1 feature. Va en `features/X/components/`.
- **NUNCA** crear componentes de dominio en `shared/` (ej: `app-user-card`, `app-invoice-card`). Esos son smart o locales.
