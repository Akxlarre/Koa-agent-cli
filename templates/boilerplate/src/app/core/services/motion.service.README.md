# MotionService

Las animaciones de la app, con `element.animate()` del navegador: no hay librería que bajar, no deja estilos puestos en el
elemento, y con «reducir movimiento» no anima.

## Qué usar

| Quieres | Usa |
|---|---|
| Que entren las celdas de una pantalla | `appBentoReveal` en el `.bento-grid` |
| Que una card responda al mouse | `appCardHover` |
| Que un botón o control responda al mouse | `appPressFeedback`, o `="press"` si ya tiene hover |
| Que algo aparezca al bajar | `appScrollReveal` |
| Que el contenido reemplace a un skeleton | `appAnimateIn` |
| Que algo entre o salga de un `@if` | `animate.enter="animate-fade-in-up"` y `animate.leave="animate-fade-out"`, clases de `_animations.scss` |
| Que una grilla cambie de forma | `appBentoGridLayout` y `runLayoutChange()` |
| Un número que cuenta | `app-kpi-card`. Suelto: `animateCounter(el, valor)`, y llama a lo que devuelve al destruir |
| Un loop (`.indicator-live`, `.badge-pulse`) | CSS |
| Otra cosa | Un método nuevo en este servicio, con `play()` |

## Un método nuevo

```ts
animateAlgo(el: HTMLElement): void {
  this.play(el, [{ opacity: 0, transform: 'translateY(8px)' }, {}], { duration: 280, easing: EASE.strongOut });
}
```

- `{}` al final es «como diga su CSS»: no hay nada que limpiar después.
- Anima `transform`, `opacity` y `filter`. `width` y `height` mueven todo lo de al lado en cada cuadro.
- `play()` corta la anterior del mismo elemento, y no hace nada con «reducir movimiento».
- Si quien la usa puede destruirse antes de que termine, llama a `stop(el)` al destruir.

## No

- `@angular/animations`: Angular lo dio por terminado.
- `@keyframes` en un componente: van en `src/styles/_animations.scss`, donde se pueden reusar.
