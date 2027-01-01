---
enforcement: social
paths:
  - "src/app/features/**/*.ts"
  - "src/app/features/**/*.html"
---

# Layout Blueprints — Arquetipos de Página

Antes de estructurar una pantalla, **identifica su arquetipo**: dice qué va en la cabecera y qué va
en el panel. El marco que comparten está en `screen-contract.md`.

> De dónde partir en cada caso, y los esqueletos HTML: `indices/LAYOUTS.md`

## Árbol de selección (OBLIGATORIO)

```
¿Qué propósito tiene la página?
│
├── Resumen / inicio / overview          → dashboard
├── Índice de entidades                  → list
├── Ficha detalle de 1 registro          → detail
├── Formulario crear / editar            → form
├── Login / registro / auth              → auth
├── Gráficos / reportes / métricas       → analytics
├── Configuración de la app              → settings
└── Primer uso / wizard / setup          → onboarding
```

**PROHIBIDO** inventar un layout si algún arquetipo aplica.

## Qué lleva cada uno

| Arquetipo | Cabecera (`app-section-hero`, `slim`) | Panel que llena |
|---|---|---|
| `dashboard` | Hasta 4 `kpis` | Lo último que pasó, o lo que falta hacer |
| `list` | La acción «Agregar …» | Arriba, buscador, filtros y cuántos hay. Abajo, filas; `<table class="data-table">` si se comparan columnas (`indices/LAYOUTS.md`) |
| `detail` | `backRoute`, el nombre y sus acciones | Los datos en un `<dl>`. Con más de un tema, dos paneles: `data-col-span="8"` y `"4"` |
| `analytics` | `kpis` y, adentro, el selector de período | Un gráfico por pestaña, y la misma información en una tabla |
| `settings` | Solo el título | Una pestaña por tema, una fila por ajuste |

Los otros tres no llevan ese marco:

- **`form`** no es una pantalla: es un `app-drawer-form` en el panel lateral. Las dos excepciones, en
  `screen-contract.md`.
- **`auth`** va antes del marco: una tarjeta centrada, sin menú.
- **`onboarding`** es una columna (`.page-narrow`) con la portada —`app-section-hero` sin `density`— y
  un `app-stepper`.

## Reglas transversales (aplican a todos los arquetipos)

- **¿Ficha o panel lateral?** Una ficha tiene su propia dirección: se comparte, se abre desde otra
  pantalla y vuelve con «Atrás». Para mirar un dato sin perder la lista, el panel lateral.
- **`.surface-hero`**: la portada. Una por vista, y solo para dar la bienvenida: donde se trabaja,
  `density="slim"`.
- **`app-kpi-card`**: una cifra dentro de un panel. Las de la pantalla van en `kpis`, en la cabecera.
- **`app-empty-state`**: siempre que no haya nada para mostrar. La lista vacía invita a agregar; el
  filtro que no encontró nada, a limpiarlo. Son dos textos distintos.
- **`.card-accent`**: máximo 1 por vista.
- **Iconos**: `<app-icon name="..." />` en todos. PROHIBIDO emojis o SVG inline.
