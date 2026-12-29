/**
 * clases-muertas.test.mjs — lo que Koa escribe y recomienda tiene que existir.
 *
 * `text-muted` y `text-primary` no generan CSS: los tokens de texto son `text-text-*`
 * (ARCH-11). `generate feature` los escribía en cada pantalla, y ARCH-08 los sugería como
 * arreglo a quien ponía un color a mano. Los dos pasaban en verde porque ARCH-11 mira el
 * código del proyecto, no el del generador ni el texto de los guardrails.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEATURE_TEMPLATES } from '../lib/feature-templates.js';
import { findDeadTokenClasses, parseThemeTokens } from '../templates/boilerplate/scripts/lib/theme-tokens.js';

const TEMPLATES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const tema = parseThemeTokens(path.join(TEMPLATES, 'boilerplate', 'src', 'tailwind.css'));
const muertas = (texto) => findDeadTokenClasses(texto, tema).map((d) => d.cls);

describe('clases de color que no generan CSS', () => {
  test('el detector las ve', () => {
    assert.deepEqual(muertas('<p class="text-muted text-text-muted">'), ['text-muted']);
  });

  test('`generate feature` no escribe ninguna', () => {
    const conMuertas = Object.entries(FEATURE_TEMPLATES)
      .map(([nombre, plantilla]) => [nombre, muertas(String(plantilla))])
      .filter(([, clases]) => clases.length > 0);
    assert.deepEqual(conMuertas, []);
  });

  for (const rel of ['.claude/hooks/pre-write-guard.js', 'boilerplate/scripts/architect.js']) {
    test(`${rel} no recomienda ninguna`, () => {
      const consejos = fs.readFileSync(path.join(TEMPLATES, rel), 'utf8')
        .split('\n').filter((l) => /Usa tokens sem[aá]nticos/.test(l));
      assert.ok(consejos.length > 0, 'cambió el texto del consejo: actualiza el filtro');
      assert.deepEqual(consejos.flatMap(muertas), []);
    });
  }
});
