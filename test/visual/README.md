# Pruebas de calidad de las piezas

Crean un proyecto, le suman una galería con todas las piezas y comparan con `referencias/`:

| Archivo | Qué mira |
|---|---|
| `piezas.spec.ts` | Cómo se ve cada pieza y cada menú, lista o panel abierto, en celular y escritorio, claro y oscuro. Y su accesibilidad, con axe |
| `teclado.spec.ts` | Lo mismo que haría alguien sin mouse: a dónde va el foco, flechas, Enter y Escape |
| `movimiento.spec.ts` | La curva de cada animación, paso a paso cada 20 ms |

```bash
npx playwright install chromium    # una vez
npm run test:visual                # compara: unos 3 minutos
npm run test:visual:aprobar        # guarda lo de ahora como referencia
npm run test:visual -- -g drawer   # solo lo que diga «drawer»
```

Con `-- --proyecto <carpeta>` usa un proyecto ya creado y le copia encima el `src/` de `templates/`. Si además dejas abierto
`npx ng serve --port 4317 --live-reload=false` en él, cada corrida tarda la mitad.

El informe queda en `tmp/visual/informe/`, con la captura de antes, la de ahora y la diferencia. En CI se baja como
`informe-visual`.

## Cambió algo a propósito

Aprueba, y mira las imágenes nuevas antes de hacer commit: eso **es** la revisión. Las referencias se guardan desde Linux,
que es donde compara el CI; en Mac o Windows las letras se dibujan distinto y darían diferencias falsas.

## Por qué la galería solo usa piezas `app-*`

Es la red para cambiar lo que tienen adentro. Por eso las pruebas buscan por rol y por nombre, nunca por una clase de
una librería, y el medidor mira dónde está cada cosa y no con qué se movió. `test/galeria-visual.test.mjs` avisa si una pieza o una
animación queda afuera.
