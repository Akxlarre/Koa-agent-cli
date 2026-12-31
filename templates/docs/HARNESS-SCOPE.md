# Alcance de cada pieza del harness

Este proyecto nació de Koa Agent Blueprint y le va a ir agregando reglas, antipatrones y skills
propios. Esta tabla dice, pieza por pieza, de dónde viene cada una. Sirve para dos cosas:

- **Al actualizar** (`npx create-koa-agent` → Inject Only): una pieza `blueprint` se puede
  reemplazar por la versión nueva sin pensarlo; una `mixto` hay que mezclarla a mano; una
  `proyecto` no se toca.
- **Al arrancar el próximo proyecto**: qué llevarse y qué devolver al blueprint.

| Alcance | Significa | Al actualizar o exportar |
|---|---|---|
| blueprint | Viene de Koa y vale tal cual en cualquier proyecto del mismo stack | Se reemplaza / se copia |
| mixto | Viene de Koa, pero el proyecto le agregó ejemplos o secciones propias | Se mezcla a mano / se copia limpiando los ejemplos |
| proyecto | La escribió este proyecto y depende de su negocio | No se toca / no se copia |

**Guardrail: ARCH-46** (`npm run lint:arch`). Falla si una regla de `.claude/rules/`, un
antipatrón de `indices/ANTI-PATTERNS.md` o un skill de `.claude/skills/` no tiene fila acá, si
una fila nombra una pieza que ya no existe, o si el alcance no es uno de los tres. Al crear una
pieza nueva, se clasifica en el mismo cambio. Al editar una `blueprint` para agregarle algo del
negocio, pasa a `mixto` en el mismo cambio.

**Fuera de la tabla, por definición:** los hooks de `.claude/hooks/` y los guardrails de
`scripts/` son mecanismo del blueprint, y las listas de excepciones y las líneas base
(`scripts/lib/*.allowlist.json`, `*.baseline.json`) son del proyecto. Todos se pueden cambiar: por los
hooks se te pregunta, y si un cambio del resto deja pasar algo nuevo, se te avisa. Al actualizar Koa,
lo que cambiaste se une con la versión nueva.

## Reglas (`.claude/rules/`)

| Pieza | Alcance | Nota |
|---|---|---|
| `rules/a11y-spec.md` | blueprint | |
| `rules/ai-readability.md` | blueprint | |
| `rules/architecture.md` | blueprint | |
| `rules/component-selection.md` | blueprint | |
| `rules/database.md` | blueprint | |
| `rules/dates.md` | blueprint | La zona del negocio se fija en `APP_TIME_ZONE`, no en la regla |
| `rules/facades.md` | blueprint | |
| `rules/layout-blueprints.md` | blueprint | |
| `rules/models.md` | blueprint | |
| `rules/notifications.md` | blueprint | |
| `rules/screen-contract.md` | blueprint | |
| `rules/state-management.md` | blueprint | |
| `rules/swr-pattern.md` | blueprint | |
| `rules/testing-tdd.md` | blueprint | |
| `rules/visual-patterns.md` | blueprint | |
| `rules/visual-system.md` | blueprint | |
| `rules/visual-tokens.md` | blueprint | |

## Antipatrones (`indices/ANTI-PATTERNS.md`)

| Pieza | Alcance | Nota |
|---|---|---|
| `AP-001` | blueprint | `[ngClass]` |
| `AP-002` | blueprint | `@Input()` / `@Output()` |
| `AP-003` | blueprint | Supabase en componentes |
| `AP-004` | blueprint | Colores Tailwind hardcodeados |
| `AP-005` | blueprint | `@angular/animations` |
| `AP-006` | blueprint | `.db.from()` en un Facade |
| `AP-007` | blueprint | Smart disfrazado de Dumb |
| `AP-008` | blueprint | `effect()` para estado derivado |
| `AP-009` | blueprint | Facade que expone el signal escribible |
| `AP-010` | blueprint | Repository que devuelve la respuesta cruda |
| `AP-011` | blueprint | Nombre que contradice `context/domain.md` |
| `AP-012` | blueprint | Tabla sin políticas, o con una permisiva |

## Skills (`.claude/skills/`)

| Pieza | Alcance | Nota |
|---|---|---|
| `skills/angular-component` | blueprint | |
| `skills/angular-forms` | blueprint | |
| `skills/angular-primeng` | blueprint | |
| `skills/angular-signals` | blueprint | |
| `skills/design-system` | blueprint | |
| `skills/eval-jueces` | blueprint | |
| `skills/form-ux` | blueprint | |
| `skills/grill_me` | blueprint | |
| `skills/harness-feedback` | blueprint | |
| `skills/plan` | blueprint | |
| `skills/review` | blueprint | |
| `skills/sdd` | blueprint | |
| `skills/supabase-data-model` | blueprint | |
| `skills/sync-indices` | blueprint | |
| `skills/verify` | blueprint | |
| `skills/writing-great-skills` | blueprint | |
