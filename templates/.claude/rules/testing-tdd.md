---
enforcement: mecanizada  # ARCH-03
paths:
  - "src/app/core/**/*.ts"
  - "src/app/features/**/*.ts"
  - "**/*.spec.ts"
---

# Agentic Test-Driven Development (TDD) y Determinismo

Para contrarrestar la naturaleza no-determinista y mitigar el riesgo de deuda técnica silenciosa, estás obligado a operar bajo un estricto **Agentic TDD** — pero enfocado donde aporta valor real, no como burocracia.

## Qué testear y qué no

| Capa | Tests | Razón |
|---|---|---|
| `core/facades/` | **OBLIGATORIO** | Estado reactivo + lógica de negocio |
| `core/services/` | **OBLIGATORIO** | Lógica transversal |
| `core/utils/` | **OBLIGATORIO** | Funciones puras — las más fáciles y valiosas de testear |
| `features/` (Smart Components) | **OBLIGATORIO** | Coordinan facades, tienen `computed()` con lógica |
| `shared/` (Dumb) **con** `computed()` o lógica | **OBLIGATORIO** | Lógica derivada que puede fallar |
| `shared/` (Dumb) **sin** lógica | **OPCIONAL** | Solo inputs/outputs — no hay decisiones que verificar |

### Principio: testea decisiones, no bindings

Un test tiene valor cuando verifica una **decisión** de tu código — un `computed()` que filtra, un `if` que elige un camino, una transformación de datos. Un componente que solo pasa `input()` al template no toma decisiones; eso ya lo testea Angular.

```typescript
// SIN lógica → test opcional (smoke test, bajo valor)
value = input.required<number>();
label = input.required<string>();

// CON lógica → test OBLIGATORIO (decisión que puede fallar)
value = input.required<number>();
formattedValue = computed(() =>
  this.value() > 1000 ? `${(this.value() / 1000).toFixed(1)}K` : String(this.value())
);
```

## Doctrina de Ejecución (Test-Resolution Bucle Cerrado)

1. **El contrato primero:** antes de implementar lógica en un Facade, Service, util o Smart Component, escribe su `.spec.ts`, comprueba que falle por la razón correcta y **commitealo solo**.
2. **Lo mínimo para el verde:** escribe el código que satisface las pruebas sin tocar sus aserciones. El `commit-guard` bloquea el commit que cambia aserciones existentes junto con código (`COMMIT-01`); si el test estaba mal, va en un commit aparte y se le avisa al humano.
3. **Auto-Validación Obligatoria:** prohibido decirle al humano "ya lo codifiqué" sin haber corrido `npm run test:ci`.
4. **Auto-Corrección:** si fallan, corrige tu código —no el test— y repite hasta que la consola certifique el `PASS`.

## Prohibiciones Estrictas

- **Prohibido asumir éxito silente:** No asumas que tu TypeScript recién generado es correcto hasta interactuar con el validador o compilador.
- **Prohibido entregar lógica Core sin tests:** Cualquier código en `core/facades`, `core/services`, `core/utils` o Smart Components con `computed()` DEBE incluir pruebas unitarias funcionales.
- **Prohibido tests de humo sin valor:** No escribas tests que solo verifican que un componente dumb renderiza un input tal cual. Eso es testing del framework, no de tu código.

## Test Runner: Vitest (Angular 21+)

Este proyecto usa **Vitest** como test runner (no Karma/Jasmine).

### Comandos
- `npm run test` — tests interactivos (watch mode)
- `npm run test:ci` — tests sin watch, verbose (para CI y auto-validación)
- `npm run test:coverage` — genera reporte de cobertura en `coverage/`
- `npm run typecheck` — comprobación de tipos de `src/` y de los specs

### `npx tsc --noEmit` NO comprueba nada en este proyecto

El `tsconfig.json` raíz es *solution-style*: `"files": []` más `references` a
`tsconfig.app.json` y `tsconfig.spec.json`. `tsc --noEmit -p tsconfig.json`
compila **cero archivos** y sale con código 0.

Es el peor modo de fallar de un chequeo: da verde sin haber mirado nada, así que
parece que se verificó. Usa `npm run typecheck`, que apunta a los proyectos
hijos. Los specs son un proyecto aparte y hay que chequearlos aparte — es donde
se acumulan los tipos podridos, porque los tests pasan igual.

### Mocking con Vitest
- `vi.fn()` para crear mock functions
- `vi.spyOn(obj, 'method')` para espiar métodos existentes
- `vi.mock('module')` para mockear módulos completos
- `{ method: vi.fn() }` para mocks manuales de servicios (en lugar de `jasmine.createSpyObj`)
- **NUNCA** usar `jasmine.createSpy()`, `jasmine.createSpyObj()` ni matchers de Jasmine

### Matchers Vitest vs Jasmine
| Jasmine | Vitest |
|---------|--------|
| `toBeTrue()` | `toBe(true)` |
| `toBeFalse()` | `toBe(false)` |
| `jasmine.createSpy()` | `vi.fn()` |
| `spy.and.returnValue(x)` | `spy.mockReturnValue(x)` |
| `spy.and.resolveTo(x)` | `spy.mockResolvedValue(x)` |
| `spy.and.callFake(fn)` | `spy.mockImplementation(fn)` |
| `spyOn(obj, 'm')` | `vi.spyOn(obj, 'm')` |
| `expectAsync(p).toBeResolved()` | `await expect(p).resolves.toBeDefined()` |

### LucideAngularModule en tests
- Usar `LucideAngularModule.pick({ Icon1, Icon2 })` en `imports:` del TestBed
- **NUNCA** usar `provideIcons()` en tests (no existe en lucide-angular 0.577+)

## E2E Testing con Playwright (si `blueprint.e2e: true`)

- Archivos E2E en `e2e/` (raíz del proyecto, NO en `src/`)
- Runner: `@playwright/test`
- Selectores: preferir `data-testid` o roles ARIA sobre clases CSS
- Agregar `data-testid="nombre-descriptivo"` al elemento raíz de Smart Components críticos
- Smart Components (`features/`) deben tener al menos 1 smoke test en `e2e/`
- **NUNCA** usar selectores frágiles (`.class`, `nth-child`) — usar semánticos

```typescript
// Patrón Playwright
test('should create item', async ({ page }) => {
  await page.goto('/app/items');                               // Arrange
  await page.getByTestId('create-btn').click();               // Act
  await expect(page.getByTestId('item-list')).toContainText('Nuevo'); // Assert
});
```

### Comandos
- `npm run e2e` — todos los tests headless
- `npm run e2e:ui` — UI interactiva de Playwright
- `npm run e2e:headed` — con browser visible (debugging)
- `npm run e2e:report` — ver reporte HTML del último run
- `npm run qa:visual` — capturas, consola y accesibilidad de `e2e/calidad/pantallas.ts`. Una pantalla nueva se agrega ahí con
  datos de ejemplo. **No corras `qa:visual:aprobar` sin que el usuario haya visto el cambio**: aprobar es suyo

## Shadow CI y Cobertura

El Linter Arquitectónico (`npm run lint:arch`) verifica que lógicas y módulos clave tengan sus `.spec.ts` complementarios (`ARCH-03`). Si detecta una falta, interrumpirá tu flujo de éxito.
