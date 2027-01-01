<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Modelos (DTO & UI)

> Antes de crear un modelo, busca aquí si ya existe uno que sirva. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano. Reglas completas en `.claude/rules/models.md`.

## DTO (Data Transfer Objects — mapean tablas de Supabase)

| Modelo | Tabla/Vista | Campos Clave | Ubicación | Estado |
|--------|-------------|--------------|-----------|--------|
| — | — | Vacío hasta tu primera tabla: extiende los tipos de `supabase.types.ts` | `core/models/dto/` | — |

## UI (Modelos de Presentación — no existen en BD)

| Modelo | Propósito | Campos Clave | Ubicación | Estado |
|--------|-----------|--------------|-----------|--------|
| `User` | Usuario para la vista (camelCase, campos derivados) | `id`, `name`, `email`, `role`, `initials`, `avatarUrl` | `core/models/user.model.ts` | ✅ Estable |
| `MenuOption` | Una opción de `app-menu`, y del `menu` de una acción de `app-section-hero` | `id`, `label`, `icon`, `hint`, `disabled`, `danger`, `separator`, `header` | `core/models/menu.model.ts` | ✅ Estable |
| `SelectOption<T>` | Una opción de `app-select` o `app-segmented` | `label`, `value`, `disabled`, `hint` | `core/models/select.model.ts` | ✅ Estable |
| `SectionHeroKpi`, `SectionHeroAction`, `SectionHeroChip` | Lo que recibe `app-section-hero` | KPI: `id`, `label`, `value`, `trend`, `sparkline`. Acción: `id`, `label`, `primary`, `route`, `menu`, `loading` | `core/models/section-hero.model.ts` | ✅ Estable |
| `Cambio`, `FiltrosHistorial`, `VistaHistorial` | Lo que muestra la pantalla del historial | `registro`, `quien`, `resumen`, `campos` | `core/models/ui/historial.model.ts` | ✅ Estable |
| `DashboardSummary`, `Activity` | Lo que muestra la pantalla de inicio | `kpis`, `activity` | `core/models/ui/dashboard.model.ts` | ✅ Estable |

<!-- DETAIL:BEGIN -->
## Auto-Index — Modelos detectados por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin modelos auto-detectados aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
