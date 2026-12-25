<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Signal Stores (NgRx Signal Store)

> Los Signal Stores de `core/state/`. Vacío si el proyecto no usa `@ngrx/signals`
> (`--with-ngrx-signals`).

<!-- AUTO-GENERATED:BEGIN -->
_Sin stores auto-detectados aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->

<!-- DETAIL:BEGIN -->
## Cuándo agregar un Store

Solo cuando el dominio cumple **al menos uno** de estos criterios:
- Estado compartido entre 2+ features
- Más de 5 signals con derived state complejo
- Necesitas `patchState()` para updates parciales atómicos

Para casos simples, usa Facade (`core/services/*.facade.ts`).
