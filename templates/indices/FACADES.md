<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Facades

> **Antes de crear un Facade, busca aquí si ya hay uno para ese dominio:** dos Facades del mismo dominio tienen dos cachés que se desincronizan. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano.

## Facades de Dominio

| Facade | Dominio | Signals Expuestos | Ubicación | Estado |
|--------|---------|-------------------|-----------|--------|
| `AuthFacade` | Autenticación | `currentUser`, `isAuthenticated`, `sessionError`, `passwordRecovery` | `core/services/auth.facade.ts` | ✅ Estable |
| `HistorialFacade` | Quién creó, cambió o borró cada registro | `filtros`, `hayFiltros`, `cargandoMas`, más los de `BaseFacade` | `core/facades/historial.facade.ts` | ✅ Estable |
| `DashboardFacade` | Inicio: las cifras y la actividad | Los de `BaseFacade` | `core/facades/dashboard.facade.ts` | ✅ Estable (trae datos de ejemplo: reemplaza su `fetchData()`) |

<!-- DETAIL:BEGIN -->
## Auto-Index — Facades detectadas por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin facades auto-detectadas aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
