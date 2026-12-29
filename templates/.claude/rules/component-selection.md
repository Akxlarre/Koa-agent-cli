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
1. ¿PrimeNG tiene este componente?
   → SI: Usa PrimeNG. Los overrides en _primeng-overrides.scss ya lo estilizan.
   → NO: Paso 2.

2. ¿Ya existe en shared/ (ver indices/COMPONENTS.md)?
   → SI: Usalo. Si necesitas variante, extiende con input() adicional.
   → NO: Paso 3.

3. ¿Se usara en 3+ features diferentes?
   → SI: Crealo en shared/components/ y corre `npm run indices:sync`.
   → NO: Crealo como componente local en features/X/components/.
```

## Componentes PrimeNG pre-estilizados (NO duplicar)

Ya usan los colores y medidas del proyecto (`_primeng-overrides.scss`).

| Necesidad | PrimeNG |
|-----------|---------|
| Tablas con sort/filter/paginacion | `p-table` |
| Inputs de texto | `pInputText` (directiva), `p-floatlabel` |
| Selects/Dropdowns | `p-select`, `p-multiselect` |
| Calendarios/Fechas | `p-datepicker` |
| Modals/Dialogos | `p-dialog` |
| Toasts | `p-toast` (via `ToastService`) |
| Breadcrumbs | `p-breadcrumb` |
| Menus | `p-menu`, `p-menubar` |
| Numero sobre un icono | `p-badge` |

## Componentes custom (existen porque PrimeNG NO los tiene)

| Componente | Por que es custom |
|------------|-------------------|
| `app-section-hero` | Cabecera de toda pantalla: titulo, acciones y KPIs. Con `density="slim"`. |
| `app-kpi-card` | Una cifra dentro de un panel, con contador animado y tendencia. |
| `app-empty-state` | Estado vacio unificado con icono + accion. PrimeNG no tiene equivalente. |
| `app-alert-card` | Alerta inline con barra de severidad + accion. Diferente de `p-message`. |
| `ConfirmModalService` | Preguntar antes de borrar o descartar: `await confirm({…})`. En lugar de `p-confirmDialog`. |
| `app-tabs` | Pestañas que se abrevian si no entran, hasta ser un desplegable. `p-tabs` hace scroll. |
| `app-badge` | Etiqueta de estado con el contraste resuelto. Usalo en vez de `p-tag`, que se ve igual. |
| `app-async-btn` | Boton que pasa por cargando → listo o error y vuelve solo. |
| `app-drawer` | Panel lateral animado con GSAP. `p-drawer` no tiene las animaciones premium. |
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
