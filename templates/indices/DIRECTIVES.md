<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Directivas

> Antes de crear una directiva, busca aquí si ya existe. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano.

## Directivas de Animación / GSAP

| Directiva | Selector | Propósito | Inputs | Estado |
|-----------|----------|-----------|--------|--------|
| `AnimateInDirective` | `[appAnimateIn]` | Fade+slide de entrada para elementos bajo `@if` | — | ✅ Estable |
| `CardHoverDirective` | `[appCardHover]` | Efecto hover GSAP sobre `.card` (sombra + y:-2px) | — | ✅ Estable |
| `BentoGridLayoutDirective` | `[appBentoGridLayout]` | FLIP animado para reflows del bento-grid | — | ✅ Estable |

## Directivas de Auth / RBAC

| Directiva | Selector | Propósito | Inputs | Estado |
|-----------|----------|-----------|--------|--------|
| `HasRoleDirective` | `*appHasRole` | Renderizado condicional por rol (estructural) | `appHasRole: UserRole\|UserRole[]` | ✅ Estable |

## Directivas de UX Interactiva

| Directiva | Selector | Propósito | Inputs | Estado |
|-----------|----------|-----------|--------|--------|
| `PressFeedbackDirective` | `[appPressFeedback]` | Hover+press GSAP sobre botones y triggers | `appPressFeedback: 'full'\|'press'` | ✅ Estable |
| `SearchShortcutDirective` | `[appSearchShortcut]` | Atajo global Ctrl+K / Cmd+K → SearchPanelService | — | ✅ Estable |
| `ClickOutsideDirective` | `[appClickOutside]` | Emite evento al hacer clic fuera del elemento host | `clickOutsideEnabled: boolean` | ✅ Estable |

## Directivas de Layout

| Directiva | Selector | Propósito | Inputs | Estado |
|-----------|----------|-----------|--------|--------|
| `ModalOverlayDirective` | `[appModalOverlay]` | Teleporta el modal al overlay container (z-index > topbar) | `appModalOverlay: boolean` | ✅ Estable |
| `ModalFocusDirective` | `[appModalFocus]` | Foco del teclado en un modal: lo lleva adentro al abrir (`data-modal-autofocus` o el primero), Tab no sale, lo devuelve al cerrar. Va en el `role="dialog"` dentro del `@if` | — | ✅ Estable |

## Auto-Index — Detectado por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin entradas auto-detectadas aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
