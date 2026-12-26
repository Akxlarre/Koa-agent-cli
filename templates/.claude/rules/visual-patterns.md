---
enforcement: mecanizada  # ARCH-23, ARCH-47, ARCH-53
paths:
  - "src/app/features/**"
  - "src/app/layout/**"
---

# Sistema Visual — Patrones

> Cómo se compone una pantalla. Nada de esto se carga al editar un `.scss` ni un
> componente de `shared/`: un token de color se usa en todas partes, el patrón
> App-like solo donde hay una pantalla. El vocabulario visual está en
> `visual-tokens.md`.

## Patrón App-like (fill-screen Desktop / scroll Mobile)

> Cuando se dice **"hazlo app-like"** significa **exactamente esto**, no una estética genérica de app.

**Definición:** la página ocupa todo el alto disponible en Desktop (lg+) **sin que el documento
scrollee** — como una app de escritorio nativa. El overflow se resuelve con **scroll interno**
dentro de los paneles (tabla, lista, rail), no moviendo la página. En **Mobile** revierte a
scroll nativo normal.

### App-like son DOS pilares, no uno

Aplicar solo el modificador CSS produce una página que "llena la pantalla" pero **recorta o
scrollea mal**. App-like OBLIGA a los dos juntos:

1. **Shell fill-screen (CSS):** modificador en el `.bento-grid` raíz + la celda que crece marcada
   con `.bento-fill`.
2. **Densidad adaptativa (TS):** el contenido se **presupuesta** para caber en el alto fijo —
   nunca "se deja empujar".

### Pilar 1 — Shell (clases canónicas)

| Clase | Uso |
|---|---|
| `.bento-grid--fill-screen` | Hero + celda protagonista. Es el de casi todas las pantallas: los KPIs van en el hero. |
| `.bento-grid--fill-screen-2` | Hero + 2 zonas que llenan. |
| `.bento-grid--fill-screen-kpi` | Hero + una fila que mide su contenido + celda protagonista. |
| `.bento-fill` | Celda que **crece y scrollea internamente**. Aplica `contain: size` solo en lg+. |
| `.bento-grid--hero-fit` | La 1ª fila se ajusta a su contenido (hero slim sin hueco debajo). |
| `.bento-grid--rows-fit` | TODAS las filas se ajustan. Solo para grids de puros `.bento-banner`. |

- <a id="arch-23"></a>**Toda celda hija de un grid fill-screen debe ocupar UNA sola fila.** Los modificadores
  definen un `grid-template-rows` explícito; si una celda pide 2 filas, el template se
  desborda, el grid crea filas implícitas y **las celdas se superponen**. `.bento-hero`,
  `.bento-feature` y `.bento-tall` ocupan 2 filas → **no sirven acá**. Usar `.bento-banner`
  (full-width, 1 fila) y anidar adentro: una fila de KPIs es un `grid grid-cols-4` DENTRO
  del banner, no cuatro `.bento-square` sueltos.
  **ARCH-23 lo caza** (`npm run lint:arch`): el navegador no lanza ningún error acá — solo
  se ven celdas encimadas —, así que la regla es la única red que atrapa este bug.
- **PROHIBIDO** `contain` o `min-height` **inline** en la celda — el canon vive en `.bento-fill`.
  Duplicarlo inline rompe el layout dual.
- **`flex`, no `grid`,** para las columnas internas: solo flex propaga el alto para que cada
  columna tenga su propio scroll.
- Un componente que actúa como celda `.bento-fill` necesita
  `:host { display:flex; flex-direction:column; min-height:0 }` y el padre le pasa
  `class="bento-fill flex flex-col"`.
- **El alto disponible es `100cqh`**, nunca `100vh` menos un número: la hoja del contenido es un
  contenedor (`AppShellComponent`) y ya descuenta la barra y los márgenes.
- **Los márgenes de la página los pone el marco.** Una pantalla que suma `p-6` queda corrida.

### Ejemplo mínimo

```html
<!-- Dos celdas .bento-banner, 1 fila cada una. Los KPIs van en el hero. -->
<section class="bento-grid bento-grid--fill-screen" aria-label="Pedidos" appBentoReveal appBentoGridLayout>
  <app-section-hero density="slim" icon="layers" title="Pedidos" [kpis]="kpis()" [loading]="facade.isLoading()" />

  <!-- La celda que crece: los filtros quedan fijos y scrollea la lista. -->
  <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0">
    <div class="shrink-0 border-b border-border-subtle px-4 py-3">…</div>
    <ul class="min-h-0 flex-1 overflow-y-auto">…</ul>
  </div>
</section>
```

La pantalla completa, con sus tres estados: `src/app/features/dashboard/dashboard.component.ts`.

### Pilar 2 — Densidad adaptativa (medir por CONTENEDOR)

- `LayoutService.tier()` → signal `mobile | tablet | desktop` (umbrales 640/1024), alimentado por
  `observeMain(<main>)` con ResizeObserver, registrado **una sola vez** en `AppShellComponent`.
  Es **por contenedor**, no por viewport.
- `core/utils/layout-tier.utils.ts` → `widthToTier`, `sliceByBudget` (recorta N items al
  presupuesto de alto), `visibleWithLoadMore`, `LoadMoreState`.
- El Smart Component resuelve el presupuesto y lo pasa al Dumb como input (ej. `maxVisible: number | null`).
- **El estado vacío de un `.bento-fill` lleva `class="flex-1"`**: la celda puede medir 500px+ y sin
  eso queda pegado arriba, con un hueco debajo. El skeleton no: dibuja las filas desde arriba, donde
  van a aparecer.

### Trampas ya resueltas (no reinventar)

- **Switch de layout por CONTENEDOR, NO por `lg:` de Tailwind.** Con `lg:` las columnas no se apilan
  cuando un drawer angosta la página. Para cambiar de forma, `@2xl:`: mide la hoja del contenido, o el
  `@container` más cercano. Para cambiar qué se muestra, `LayoutService.tier() === 'desktop'` en el
  Smart y `maxVisible() === null` en el Dumb.
- **`<main>` DEBE declarar `container-type: inline-size; container-name: layoutmain`.** Todo el
  bento grid responde a `@container layoutmain`. Sin eso, ninguna query matchea y el grid colapsa
  a 1 columna en cualquier ancho.
- **Jerarquía por ancho, no por tamaño de fuente.** Si "se siente apretado", revisar qué panel es
  el protagonista (tabla ancha `flex-1` + rail angosto `<aside w-80>`) **antes** de achicar tipografías.
- **QA geométrico ≠ mirada humana.** Tests en verde no garantizan que se vea bien; validar
  visualmente con el skill `verify`.
- **Nunca backticks dentro de comentarios de un `template` literal** — rompen el build y
  `ng serve` sirve un bundle stale en silencio.
- **Nunca corchetes en un binding de clase** (`[class.flex-[2]]`) — rompen el binding.

### Cuándo NO aplica (excepción, no regla)

App-like es el default de toda página de contenido enrutable (excluye auth pre-shell e
impresión); con el preset `b2b-app` lo exige ARCH-47. "No aplica" debe justificarse con al menos uno de estos criterios — nunca con "es un
formulario" o "es una página de detalle" como motivo genérico:

1. **Contenido genuinamente corto que nunca produce overflow.** El modificador no resuelve nada
   porque no hay scroll que evitar.
2. **El caso de uso real es mobile/tablet-first por el contexto físico de la tarea.** El patrón
   optimiza sesiones de escritorio.
3. **No es una vista de navegación normal.** Hojas imprimibles (`@media print`) o pantallas
   previas al shell autenticado.

**"Múltiples secciones secuenciales" NO es criterio de exclusión válido por sí solo** — es la
señal de que la página necesita **reestructurarse en tabs**, para que cada sección se vuelva su
propio `.bento-fill` sin perder funcionalidad. Los wizards con stepper tampoco quedan excluidos
por defecto: usar un patrón full-height propio (`:host { display:flex }` +
`@container layoutmain (min-width:1024px) { height: 100cqh }`).

## Skeletons y Estados de Carga (OBLIGATORIO)

Patrón estricto de **Single-Component Skeleton**, para evitar componentes duplicados y Layout
Shift (CLS).

- **PROHIBIDO** crear componentes separados tipo `*-skeleton.component.ts`. Si el skeleton vive
  aparte, se desincroniza en silencio cuando el componente real cambia de estructura — y el
  layout shift vuelve sin que nadie lo note.
- **OBLIGATORIO** resolver el skeleton dentro del mismo componente: todo componente que cargue
  datos acepta un input `loading` y renderiza el placeholder con `@if (loading())`.
- **OBLIGATORIO** usar `<app-skeleton-block>` para los placeholders — usa
  `GsapAnimationsService.createShimmer()` automáticamente. No usar `@keyframes` CSS para brillos.
- Marcar el contenedor con `[attr.aria-busy]` mientras carga.

```html
<!-- CORRECTO — dentro del propio componente -->
<div class="card card-tinted" [attr.aria-busy]="loading() ? 'true' : null">
  @if (loading()) {
    <app-skeleton-block variant="text" width="55%" height="12px" />
  } @else {
    <span class="micro-label">{{ label() }}</span>
  }
</div>
```

> ⚠️ **Trampa conocida:** si el componente anima algo con `viewChild.required()`, pasar a
> skeleton interno lo rompe — durante la carga ese elemento no existe en el DOM y
> `viewChild.required()` lanza. Usar `viewChild()` sin `required` y disparar la animación desde
> un `effect()` que espere a que el elemento aparezca. Ver `kpi-card.component.ts` como
> referencia.

## Superficies Activas (OBLIGATORIO)

- **`.surface-hero`** → la portada de una bienvenida. Aplica `var(--gradient-hero)` y resuelve lo que lleva encima: el texto en `var(--color-primary-text)` y los `.btn-*` legibles sobre el degradé. La pantalla donde se trabaja no la usa: `app-section-hero` en `slim`.
- **`.surface-glass`** → modales flotantes y overlays. Ya trae el desenfoque.

```html
<!-- Portada: app-section-hero sin density ya la trae -->
<app-section-hero title="Configura tu cuenta" subtitle="Son tres pasos." />
```

## Indicadores de Actividad

- **`.indicator-live`** → dot verde pulsante para sistemas activos / conexiones en tiempo real
- **`.badge-pulse`** → pulso de atención en badges de conteo (nuevos items, alertas no leídas)

```html
<span class="indicator-live text-sm text-text-secondary">Sistema activo</span>
<span class="badge-pulse">
  <p-badge value="3" severity="danger" />
</span>
```

## Bento Grid

- Contenedor: `.bento-grid` + directiva `[appBentoGridLayout]`
- Hijos: `.bento-banner` en una pantalla app-like. En una vitrina de celdas, además `.bento-square`,
  `.bento-wide`, `.bento-tall`, `.bento-feature` y `.bento-hero`
- Solo **UN** `.card-accent` por sección bento
- SCSS canónico: `src/styles/layout/_bento-grid.scss`

## Cards

- `.card` — base con borde y padding estándar
- `.card-accent` — borde superior con `var(--ds-brand)` (1 por sección)
- `.card-tinted` — fondo primario diluido (para KPIs y highlights)
- <a id="arch-53"></a>Lo que cambie se suma: `card p-4`, `card p-0 overflow-hidden`, `card shadow-none`. **No rearmes
  la card** con `bg-surface` + borde + radio (ARCH-53): en una app real había 40, en 32 combinaciones

## Animaciones

- **PROHIBIDO** `@angular/animations` (redundante con CSS nativo y GSAP)
- **SIEMPRE** respetar `prefers-reduced-motion` en cualquier animación
- La entrada de una pantalla es `appBentoReveal` en su `.bento-grid`, con o sin GSAP

### Sin GSAP (default — `blueprint.gsap: false`)
- Otras entradas: clases CSS `.animate-fade-in-up`, `.animate-fade-in`, `.animate-stagger` de `src/styles/_animations.scss`
- Navegación entre rutas: `withViewTransitions()` en `app.config.ts` + estilos en `src/styles/motion/_view-transitions.scss`
- `@keyframes` permitido en cualquier archivo SCSS

### Con GSAP (`blueprint.gsap: true`, flag `--with-gsap`)
- **OBLIGATORIO** `GsapAnimationsService` en `ngAfterViewInit`
- Métodos clave: `animateHero()`, `animateCounter()`, `addCardHover()`
- Siempre `clearProps: 'transform'` tras animaciones de movimiento
- **PROHIBIDO** `@keyframes` en estilos de componente (`src/app/`). Solo en design system global (`src/styles/`)
- **PROHIBIDO** inventar `durations` o `eases` arbitrarios. Usa variables CSS (`--duration-*`, `--ease-*`)
