<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Modelos (DTO & UI)

> Antes de crear un modelo, busca aquí si ya existe uno que sirva. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano. Reglas completas en `.claude/rules/models.md`.

## DTO (Data Transfer Objects — mapean tablas de Supabase)

| Modelo | Tabla/Vista | Campos Clave | Ubicación | Estado |
|--------|-------------|--------------|-----------|--------|
| `User` | `users` | `id`, `first_names`, `paternal_last_name`, `email`, `role_id` | `core/models/dto/user.model.ts` | ✅ Estable |

## UI (Modelos de Presentación — no existen en BD)

| Modelo | Propósito | Campos Clave | Ubicación | Estado |
|--------|-----------|--------------|-----------|--------|
| `User` | Usuario para la vista (camelCase, campos derivados) | `id`, `name`, `initials`, `role` | `core/models/ui/user.model.ts` | ✅ Estable |

<!-- DETAIL:BEGIN -->
## Auto-Index — Modelos detectados por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin modelos auto-detectados aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
