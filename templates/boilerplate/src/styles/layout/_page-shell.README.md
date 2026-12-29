# Page Shell — Páginas fuera del grid

Una pantalla de trabajo **no usa estas clases**: va en `.bento-grid--fill-screen`, con la cabecera y
un panel que llena (ver `_bento-grid.README.md`). Quedan para dos casos:

- Una página **fuera del marco**: 404, una página pública, una hoja para imprimir. Ahí la clase pone
  también el margen.
- Una **columna angosta adentro del marco**, como los pasos del primer uso. Ahí el margen ya lo pone
  `AppShellComponent`, y la clase solo limita el ancho.

Van en un `<div>`: el `<main>` del marco ya existe.

## Clases

| Clase | Ancho máximo | Uso |
|---|---|---|
| `.page-centered` | 480px, centrada también en vertical | 404, un aviso solo |
| `.page-narrow` | 640px | Los pasos del primer uso (`onboarding`) |
| `.page-content` | 860px | Un texto largo: términos, ayuda |
| `.page-wide` | Todo el ancho | Una hoja para imprimir |
| `.page-split` | Todo el ancho, en dos paneles | Una lista al lado de lo que se elige |

```html
<div class="page-narrow">
  <app-section-hero title="Configura tu cuenta" subtitle="Son tres pasos." />
  …
</div>
```

## Dos paneles: `.page-split`

Uno debajo del otro en una ventana angosta, uno al lado del otro desde 768px:

```html
<div class="page-split">
  <aside class="page-split__aside">…</aside>
  <div class="page-split__main">…</div>
</div>
```

| Token | Por defecto | Qué es |
|---|---|---|
| `--split-aside-width` | `320px` | Ancho del panel lateral |
| `--split-gap` | `var(--space-6)` | Espacio entre los dos |

## Encabezado y secciones, fuera del marco

Adentro del marco el encabezado es `<app-section-hero>`, y el estado vacío `<app-empty-state>`.

```html
<div class="page-content">
  <div class="page-header">
    <h1 class="page-header__title">Términos de uso</h1>
    <p class="page-header__subtitle">Vigentes desde enero</p>
  </div>

  <div class="page-section">
    <h2 class="page-section__title">Tu cuenta</h2>
  </div>
  <!-- Entre dos secciones seguidas hay una línea -->
  <div class="page-section">
    <h2 class="page-section__title">Tus datos</h2>
  </div>
</div>
```
