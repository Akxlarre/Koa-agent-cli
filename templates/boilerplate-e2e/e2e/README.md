# E2E Testing con Playwright

## Setup inicial (una vez)

```bash
npx playwright install
```

## Comandos

```bash
npm run e2e          # Ejecutar todos los tests headless
npm run e2e:ui       # Abrir UI interactiva de Playwright
npm run e2e:headed   # Ejecutar con browser visible
npm run e2e:report   # Ver reporte HTML del último run
```

## Cómo se ve, y accesibilidad

```bash
npm run qa:visual           # compara cada pantalla con su captura aprobada
npm run qa:visual:aprobar   # guarda lo que se ve ahora como aprobado
```

Abre las pantallas de `e2e/calidad/pantallas.ts` en celular y escritorio, en claro y oscuro. Falla si cambió cómo se ve, si hay
un error en la consola, si un pedido falla, si algo se sale del ancho o si axe encuentra un problema serio. También si falta una
pantalla del menú. Supabase se simula con los datos que pongas ahí: no hace falta una base, y **nada llega a la de verdad**.

- **La primera vez falla**, porque no hay con qué comparar. Mira las pantallas, aprueba y haz commit de `e2e/calidad/referencias/`.
- **Cambió a propósito**: aprueba de nuevo. La imagen nueva en el commit es lo que se revisa.
- Las capturas van por sistema (`linux/`, `darwin/`, `win32/`): cada uno dibuja las letras a su manera.

No reemplaza mirar: dice que algo cambió, no que se vea bien.

## Escribir tests

- Archivos en `e2e/` con extensión `.spec.ts`
- Usar `page.locator()` con selectores semánticos (`data-testid`, roles ARIA)
- Patrón: **Arrange** (`goto`) → **Act** (`click`, `fill`) → **Assert** (`expect`)

## Agregar `data-testid` a componentes críticos

```html
<!-- Marcar elementos que E2E necesita identificar -->
<button data-testid="submit-btn" class="btn-primary">Guardar</button>
<div data-testid="user-menu">...</div>
```

## CI

Los tests E2E se ejecutan en el pipeline de CI con `npm run e2e` (headless, retries: 2).
El servidor Angular (`ng serve`) se inicia automáticamente si no está corriendo.
