<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Directivas

> Antes de crear una directiva, busca aquí si ya existe. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano.

## Directivas de Animación

| Directiva | Selector | Propósito | Inputs | Estado |
|-----------|----------|-----------|--------|--------|
| `AnimateInDirective` | `[appAnimateIn]` | Fade+slide de entrada para elementos bajo `@if` | — | ✅ Estable |
| `CardHoverDirective` | `[appCardHover]` | Efecto hover sobre `.card` (sombra + y:-2px) | — | ✅ Estable |
| `BentoGridLayoutDirective` | `[appBentoGridLayout]` | FLIP animado para reflows del bento-grid | — | ✅ Estable |

## Directivas de Auth / RBAC

| Directiva | Selector | Propósito | Inputs | Estado |
|-----------|----------|-----------|--------|--------|
| `HasRoleDirective` | `*appHasRole` | Renderizado condicional por rol (estructural) | `appHasRole: UserRole\|UserRole[]` | ✅ Estable |

## Directivas de UX Interactiva

| Directiva | Selector | Propósito | Inputs | Estado |
|-----------|----------|-----------|--------|--------|
| `PressFeedbackDirective` | `[appPressFeedback]` | Hover+press sobre botones y triggers | `appPressFeedback: 'full'\|'press'` | ✅ Estable |
| `SearchShortcutDirective` | `[appSearchShortcut]` | Atajo global Ctrl+K / Cmd+K → SearchPanelService. El panel lo hace el proyecto | — | ✅ Estable |
| `ClickOutsideDirective` | `[appClickOutside]` | Emite evento al hacer clic fuera del elemento host | `clickOutsideEnabled: boolean`, `clickOutsideExclude: string` (el botón que lo abre) | ✅ Estable |
| `FloatingPanelDirective` | `[appFloatingPanel]` | Panel pegado a un botón, por encima de todo: lo ubica, avisa cuándo cerrarlo y devuelve el foco. Casi siempre alcanza con `app-menu`, `app-popover` o `app-select`, que lo usan | `appFloatingPanel: HTMLElement` (el botón) → `shown`, `dismissed` | ✅ Estable |
| `FieldControlDirective` | — (la extiende el componente) | Base de un campo propio: sirve con `formControlName`, `ngModel` o `[value]`. La usan `app-select`, `app-segmented` y `app-date-input` | `value`, `disabled: boolean` | ✅ Estable |
| `StableWidthDirective` | `[appStableWidth]` | El botón no se achica cuando su texto pasa a uno más corto («Guardar y continuar» → «Guardando…») | `appStableWidth: boolean` (cargando) | ✅ Estable |
| `ScrollRevealDirective` | `[appScrollReveal]` | Aparece al entrar en pantalla con el scroll | `appScrollReveal: { y?, delay?, threshold? }` | ✅ Estable |

## Directivas de Layout

| Directiva | Selector | Propósito | Inputs | Estado |
|-----------|----------|-----------|--------|--------|
| `BentoRevealDirective` | `[appBentoReveal]` | Entrada animada de un `.bento-grid`, sin el parpadeo de mostrarlo antes de animar | `skipOpacity: boolean` | ✅ Estable |
| `PageScrollDirective` | `[appPageScroll]` | El scroll de la página, que en el marco es el de la hoja del contenido: una pantalla nueva empieza arriba y «Atrás» vuelve a donde estaba. Ya está puesta en `AppShellComponent` | — | ✅ Estable |
| `ScrollContainerDirective` | `[appScrollContainer]` | Caja con scroll propio, para una lista larga dentro de una tarjeta o un drawer | `maxHeight: string` (`65vh`), `scrollX: boolean` | ✅ Estable |
| `ModalOverlayDirective` | `[appModalOverlay]` | Muestra el modal por encima de todo, también de la barra superior, y lo devuelve a su lugar al cerrar o al salir de la página | `appModalOverlay: boolean` | ✅ Estable |
| `ModalFocusDirective` | `[appModalFocus]` | Foco del teclado en un modal: lo lleva adentro al abrir (`data-modal-autofocus` o el primero), Tab no sale, lo devuelve al cerrar. Va en el `role="dialog"` dentro del `@if` | — | ✅ Estable |

## Auto-Index — Detectado por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin entradas auto-detectadas aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
