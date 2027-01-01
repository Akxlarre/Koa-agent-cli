---
name: design-system
description: >
  Sistema de diseño del proyecto: tokens, Frosted Cards, Bento Grid, modo claro/oscuro, animaciones.
  Activar SIEMPRE cuando se cree o modifique un componente Angular (.component.ts, .html),
  se trabaje en dashboard, cards, KPIs, layouts, o estilos.
  NUNCA usar text-pink-500, bg-blue-50, ni colores Tailwind arbitrarios.
  SIEMPRE usar var(--ds-brand), var(--color-primary), bg-surface, text-text-muted, bento-grid, card-tinted.
  Usar junto a angular-component y angular-signals.
user-invocable: false
allowed-tools: Read, Edit, Glob, Grep
paths:
  - "src/app/**/*.html"
  - "src/app/**/*.scss"
  - "src/app/**/*.component.ts"
  - "src/styles/**/*.scss"
---

# Design System — Referencia completa

Ver guía completa de tokens y componentes en [BRAND_GUIDELINES.md](BRAND_GUIDELINES.md).

## Componentes disponibles en el proyecto:
!`cat indices/COMPONENTS.md 2>/dev/null || echo "(índice no encontrado — leer manualmente)"`

## Stack técnico

- **Angular 21** — standalone components, signals, OnPush
- **Tailwind v4** — solo para spacing/layout base
- **SCSS + CSS Variables** — sistema de temas y Frosted Cards
- **Animaciones del navegador** — directivas, `animate.enter` y `MotionService`; ninguna librería

## Reglas absolutas

### Colores: siempre tokens

```scss
// INCORRECTO
color: #9B1D20;
background: bg-blue-500;

// CORRECTO
color: var(--color-primary);
background: var(--bg-surface);
```

### Fondos y superficies

- Página: `var(--bg-base)` (light: `#f4f4f5`, dark: `#09090b`)
- Cards/modales: `var(--bg-surface)`
- Modo dark: `[data-mode='dark']` en documentElement via `ThemeService`

### Todo componente usa OnPush

```typescript
@Component({ changeDetection: ChangeDetectionStrategy.OnPush })
```

### Radios mínimos

- Cards: `var(--radius-lg)` (14px) o mayor
- Botones: `var(--radius-md)` (10px)
- Chips/badges: `var(--radius-full)` (pill)

## Bento Grid

Toda pantalla del marco parte de acá: la cabecera con sus KPIs y un panel que llena el alto. El
contrato completo está en `.claude/rules/visual-patterns.md`; la pantalla de referencia es
`src/app/features/dashboard/dashboard.component.ts`.

```html
<section class="bento-grid bento-grid--fill-screen" aria-label="Pedidos" appBentoReveal appBentoGridLayout>
  <app-section-hero density="slim" title="Pedidos" [kpis]="kpis()" [loading]="facade.isLoading()" />

  <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0">
    <!-- filtros fijos arriba, lista con scroll propio abajo -->
  </div>
</section>
```

Dentro de `--fill-screen` toda celda es `.bento-banner`: las proporciones son para una vitrina, una
página de bienvenida o de muestra que se recorre entera.

| Clase | Descripción |
|---|---|
| `bento-square` | 1x1 normal |
| `bento-wide` | 2x1 ancho |
| `bento-tall` | 2x2 alto |
| `bento-feature` | 3x2 bloque grande |
| `bento-hero` | Full width, dos filas: la portada |
| `bento-banner` | Full width cualquier posición |

**Regla**: Solo 1 `.card-accent` por sección bento.

## Animaciones

La entrada de una pantalla ya está resuelta: `appBentoReveal` en el `.bento-grid`. No la llames además
desde `ngAfterViewInit`. Para lo demás:

```html
<div class="card" appCardHover>…</div>
<button class="btn-primary" appPressFeedback>Guardar</button>

@if (error()) {
  <p animate.enter="animate-fade-in-up" animate.leave="animate-fade-out">{{ error() }}</p>
}
```

- Un número que cuenta es `app-kpi-card`. Hover de cards: `appCardHover`, no un `transition` de CSS
- Lo que eso no cubra es un método de `MotionService` (`inject()` como campo). Cómo escribirlo:
  `src/app/core/services/motion.service.README.md`
- Anima `transform` y `opacity`. `width` y `height` mueven todo lo de al lado en cada cuadro
- Loops (`.indicator-live`, `.badge-pulse`): CSS. Un `@keyframes` nuevo va en `src/styles/_animations.scss`
- **No** usar `@angular/animations`, ni sumar una librería de animación
- Si el proyecto tiene `GsapAnimationsService` y no `MotionService`, usa ese hasta que se reemplace

## Iconos — Sistema Lucide

```html
<!-- OBLIGATORIO: siempre <app-icon>, nunca emojis ni SVG inline -->
<app-icon name="settings" />
<app-icon name="trending-up" [size]="20" />
<app-icon name="trash-2" [size]="16" color="var(--state-error)" />
```

| Input | Tipo | Default | Descripción |
|---|---|---|---|
| `name` | `string` (requerido) | — | Nombre kebab-case de lucide.dev |
| `size` | `number` | `16` | Tamaño en px (recomendados: 12, 14, 16, 18, 20, 24) |
| `color` | `string` | `'currentColor'` | Color CSS — hereda del padre |
| `ariaHidden` | `boolean` | `true` | false si el ícono tiene significado semántico propio |

**Íconos registrados por defecto** (set mínimo en `app.config.ts`):
- Boilerplate: `activity`, `alert-circle`, `arrow-right`, `bar-chart-2`, `check-circle`, `chevron-right`, `download`, `layout-dashboard`, `plus`, `settings`, `trending-down`, `trending-up`, `user`, `users`
- Shell support: `bell`, `log-out`, `menu`, `search`, `x`
- Acciones comunes: `check`, `edit`, `info`, `trash-2`

Para usar un ícono adicional: importarlo de `'lucide-angular'` con PascalCase y agregarlo a `LucideAngularModule.pick({ ... })` en `app.config.ts`. Referencia completa: lucide.dev/icons

<a id="icon-01"></a>
**ICON-01** (`npm run lint:arch`): compara los íconos usados en templates contra los
registrados en `LucideAngularModule.pick()`. Uno usado y no registrado **no rompe el build** —
Angular compila sin quejarse y lucide-angular lanza recién en **runtime**, al renderizar
ese `<app-icon>` por primera vez. El linter lo atrapa antes de que llegue a producción.

## Utilidades Semánticas — Nuevos Constructos

### KPI — Componente (OBLIGATORIO usar app-kpi-card)

Las cifras de una pantalla van en la cabecera: `[kpis]` de `app-section-hero`. `app-kpi-card` es para
una cifra dentro de un panel.

```html
<!-- CORRECTO: usar el componente pre-construido -->
<app-kpi-card
  label="Usuarios activos"
  [value]="24819"
  [trend]="12.4"
  trendLabel="vs. mes anterior"
/>

<!-- Con prefix, suffix y accent (máx 1 accent por sección bento) -->
<app-kpi-card
  label="Ingresos del mes"
  [value]="84320"
  prefix="$"
  [trend]="-3.1"
  [accent]="true"
/>

<!-- Con skeleton mientras carga — INTERNO, no un componente aparte -->
<app-kpi-card
  [value]="facade.revenue()"
  label="Ingresos"
  prefix="$"
  [loading]="facade.isLoading()"
  appAnimateIn
/>
```

**Inputs de app-kpi-card:**
| Input | Tipo | Default | Descripción |
|---|---|---|---|
| `value` | `number` (req) | — | Valor numérico animado desde 0 al montar |
| `label` | `string` (req) | — | Etiqueta descriptiva del KPI |
| `suffix` | `string` | `''` | Sufijo del valor (ej: `'%'`, `'K'`) |
| `prefix` | `string` | `''` | Prefijo del valor (ej: `'$'`, `'€'`) |
| `trend` | `number\|undefined` | `undefined` | Variación %. Positivo=verde↑, negativo=rojo↓ |
| `trendLabel` | `string` | `''` | Contexto del trend (ej: `'vs. mes anterior'`) |
| `accent` | `boolean` | `false` | Borde brand. Máx 1 por sección bento. |
| `loading` | `boolean` | `false` | Renderiza el skeleton interno en vez del contenido |

**PROHIBIDO** recrear la composición KPI manualmente con `.kpi-value` y `.micro-label` si `app-kpi-card` cubre la necesidad.
Esas clases solo se usan directamente en composiciones custom que no encajan en app-kpi-card.

**PROHIBIDO crear un `*-skeleton.component.ts` aparte.** El skeleton vive DENTRO del
componente, detrás de un input `loading`: si vive aparte se desincroniza en silencio
cuando el componente real cambia de estructura, y el layout shift vuelve sin que nadie
lo note. Ver "Skeletons y Estados de Carga" en `visual-patterns.md`.

### Empty State — Componente (OBLIGATORIO usar app-empty-state)

```html
<!-- Estado vacío mínimo -->
<app-empty-state message="No hay transacciones todavía." />

<!-- Con ícono, subtítulo y acción de recuperación -->
<app-empty-state
  icon="search"
  message="Sin resultados"
  subtitle="Intenta con otros términos de búsqueda."
  actionLabel="Limpiar filtros"
  actionIcon="x"
  (action)="resetFilters()"
/>

<!-- Vacío de sección con acción de creación -->
<app-empty-state
  icon="users"
  message="No tienes usuarios todavía"
  subtitle="Invita a tu equipo para empezar a colaborar."
  actionLabel="Invitar usuario"
  (action)="openInviteModal()"
/>
```

**PROHIBIDO** crear estados vacíos con texto plano o `<p>` aislados. Siempre `<app-empty-state>`.

### Alert Card — Componente (OBLIGATORIO usar app-alert-card)

```html
<!-- Info básica (default severity) -->
<app-alert-card title="Actualización disponible">
  Se publicó la versión 2.1 con mejoras de rendimiento.
</app-alert-card>

<!-- Error con acción de recuperación -->
<app-alert-card
  severity="error"
  title="No se pudo guardar"
  actionLabel="Reintentar"
  (action)="saveData()"
>
  Verifica tu conexión e inténtalo de nuevo.
</app-alert-card>

<!-- Éxito descartable -->
@if (showSuccess()) {
  <app-alert-card
    severity="success"
    title="Cambios guardados"
    [dismissible]="true"
    (dismissed)="showSuccess.set(false)"
  />
}

<!-- Warning con patrón loading-guard -->
@if (facade.quotaWarning()) {
  <app-alert-card severity="warning" title="Cuota al 85%">
    El equipo se acerca al límite del plan.
  </app-alert-card>
}
```

| Input | Tipo | Default | Descripción |
|---|---|---|---|
| `title` | `string` (req) | — | Título de la alerta (corto y accionable) |
| `severity` | `'error'\|'warning'\|'info'\|'success'` | `'info'` | Controla color, ícono y fondo |
| `actionLabel` | `string` | `undefined` | Texto del botón inline. Omitir = sin botón |
| `dismissible` | `boolean` | `false` | Muestra botón X de descarte |
| `(action)` | `output<void>` | — | Clic en botón de acción |
| `(dismissed)` | `output<void>` | — | Clic en botón de descarte |

**Body**: proyectado vía `<ng-content>` — no hay input de texto de cuerpo.
**PROHIBIDO** construir alertas con divs/spans ad-hoc coloreados. Siempre `<app-alert-card>`.

### Superficies

```html
<!-- surface-hero → la portada de una bienvenida. app-section-hero sin density ya la trae -->
<app-section-hero title="Configura tu cuenta" subtitle="Son tres pasos." />

<!-- surface-glass → overlays, panels flotantes -->
<div class="surface-glass rounded-lg p-4 fixed top-4 right-4">
  <p class="text-sm text-text-secondary">Panel de notificaciones</p>
</div>
```

### Indicadores de Actividad

```html
<!-- indicator-live → sistema activo, conexión real-time -->
<span class="indicator-live text-sm text-text-secondary">Sincronizado</span>

<!-- badge-pulse → badge con conteo de nuevos items -->
<span class="badge-pulse">
  <p-badge value="5" severity="danger" />
</span>
```

## Checklist antes de entregar un componente

- [ ] `ChangeDetectionStrategy.OnPush`
- [ ] Todos los colores son `var(--...)` — ningún hardcodeado
- [ ] Usa `.card`, `.card-accent` o `.card-tinted` según contexto
- [ ] 1 solo `.card-accent` por sección
- [ ] Iconos: `<app-icon>` — cero emojis ni SVG inline
- [ ] KPIs con `.kpi-value` + `.micro-label` (no text-4xl plano)
- [ ] La entrada de la pantalla la anima `appBentoReveal`
- [ ] Funciona en modo claro y oscuro
- [ ] Contraste WCAG AA (mínimo 4.5:1 en texto normal)
- [ ] Radios respetan el sistema (`--radius-lg` mínimo en cards)
- [ ] Regla 3-2-1: máximo 3 elementos con brand color por viewport
