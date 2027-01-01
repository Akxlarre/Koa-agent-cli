# appFloatingPanel

Un panel que se abre pegado a un botón, por encima de toda la página.

## Uso

```html
<button type="button" (click)="anchor.set($any($event.currentTarget))">Abrir</button>
@if (anchor(); as button) {
  <div [appFloatingPanel]="button" animate.leave="is-leaving" (dismissed)="anchor.set(null)">…</div>
}
```

## Qué resuelve

- **Dónde va**: debajo del botón, o arriba si abajo no entra. Nada lo recorta ni lo tapa, tampoco desde una
  tarjeta con scroll: usa la capa `popover` del navegador.
- **Cuándo se cierra**: avisa por `dismissed` con Escape, un clic afuera o si el botón se mueve con el scroll.
  Escape cierra solo el panel, no el drawer que tenga debajo.
- **El foco**: al cerrarse vuelve al botón, salvo que la persona ya esté en otro control.

## Cuándo NO usarlo

- Una lista de acciones → `app-menu`
- Elegir una opción → `app-select`
- Cualquier otro contenido → `app-popover`
- Algo que hay que responder antes de seguir → un modal, con `appModalOverlay` y `appModalFocus`
