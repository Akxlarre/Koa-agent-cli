# appPressFeedback

Feedback interactivo (hover + press) para botones y triggers. Coherente con pills del sidebar.

## Propósito
Añadir hover (scale 1.02, y: -1) y press (scale 0.98) a elementos interactivos. Usa `MotionService.addInteractiveFeedback()`. Respeta `prefers-reduced-motion`.

## Uso

```html
<!-- Modo completo (default): hover + press -->
<button appPressFeedback (click)="toggle()">Abrir</button>

<!-- Modo solo press: útil para un botón que ya tiene hover -->
<button type="button" class="btn-primary" appPressFeedback="press">Ingresar</button>
```

## Inputs

| Input | Tipo | Default | Descripción |
|-------|------|---------|-------------|
| `appPressFeedback` | `'full' \| 'press'` | `'full'` | Modo de feedback: `'full'` (hover + press) o `'press'` (solo press) |

## Cuándo usarlo
- Botones del topbar (search, user-menu, notifications)
- Triggers de dropdowns
- Cualquier botón que necesite feedback visual al hover/click
- **Usar `appPressFeedback="press"`** para un botón que ya tiene su propio hover, como los `.btn-*`

## Cuándo NO usarlo
- Cards → usar `[appCardHover]` en su lugar
- Elementos no interactivos
- Si el componente ya tiene su propio feedback completo

## Dependencias
- `MotionService` — inyectado en la directiva
- `DestroyRef` — cleanup automático cuando el elemento se destruye
