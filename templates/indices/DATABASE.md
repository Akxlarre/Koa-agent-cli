<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Base de Datos (Supabase)

> **Antes de escribir una query o una migración, mira aquí el esquema efectivo:** columnas, FKs y policies salen de `supabase/migrations/`. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano.
>
> **Spec Header en migraciones:** Toda migración nueva DEBE incluir un bloque de especificación al inicio:
> ```sql
> -- spec:
> --   tables_added: [nombre_tabla]
> --   columns_added: [col1, col2, ...]
> --   breaking: false
> --   description: "Descripción breve"
> -- /spec
> ```
> Este header es la fuente de verdad legible por el agente — permite entender el contrato de la migración sin parsear el SQL completo.

| Tabla / Colección | Core / Dominio | Columnas Clave | Relaciones (FKs) | Restricciones RLS (Policies) | Estado |
|-------------------|----------------|----------------|------------------|------------------------------|--------|
| `profiles` | Auth | `id`, `email`, `display_name`, `role` | `id` → `auth.users` | Cada quien lee el suyo; `admin`, todos. Se cambian solo `display_name` y `avatar_url` del propio | ✅ Estable |
| `historial` | Core | `tabla`, `fila`, `accion`, `antes`, `despues`, `persona`, `cuando` | — | Lo lee `admin`; no lo escribe nadie: lo llena el trigger `private.guardar_historial()` de cada tabla del negocio | ✅ Estable |

## Auto-Index — Detectado por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin entradas auto-detectadas aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
