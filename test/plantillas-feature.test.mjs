/**
 * plantillas-feature.test.mjs — lo que escribe `generate feature` usa piezas reales.
 *
 * El listado salía con `<skeleton-block>` (el selector es `app-skeleton-block`) y con
 * `ariaHidden="true"`, un texto en un input booleano: `ng build` fallaba en un proyecto
 * recién creado. Y `appBentoGridLayout` y `pInputText` se usaban sin importarlos, que no
 * rompe nada: Angular los ignora y el efecto no aparece.
 *
 * Compilar pide el `npm install` de un proyecto entero, así que esto contrasta las
 * plantillas con los componentes y directivas del boilerplate, leídos de su código.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEATURE_TEMPLATES } from '../lib/feature-templates.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)),
  '..', 'templates', 'boilerplate', 'src', 'app');

/** Selector, clase, inputs y outputs de un componente o directiva, o `null` si no lo es. */
function leerPieza(fuente) {
  const selector = fuente.match(/^\s*selector:\s*['"`]([^'"`]+)['"`]/m)?.[1];
  const clase = fuente.match(/^export class (\w+)/m)?.[1];
  if (!selector || !clase) return null;

  const inputs = new Map();
  for (const m of fuente.matchAll(/^\s*(?:readonly )?(\w+)\s*=\s*input(?:\.required)?(?:<([^>]*)>)?\(([^\n]*)/gm)) {
    const [, nombre, tipo = '', valor] = m;
    const esTexto = !/boolean|number/.test(tipo) && !/^(true|false|-?\d)/.test(valor);
    inputs.set(nombre, { aceptaTexto: esTexto || /transform:/.test(valor) });
  }
  const outputs = new Set([...fuente.matchAll(/^\s*(?:readonly )?(\w+)\s*=\s*output\b/gm)].map((m) => m[1]));
  return { selector, clase, inputs, outputs };
}

function leerBoilerplate(dir) {
  return fs.readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(component|directive)\.ts$/.test(e.name))
    .map((e) => leerPieza(fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), 'utf8')))
    .filter(Boolean);
}

/** Problemas de un archivo generado, contra el catálogo de piezas que existen. */
function revisar(fuente, catalogo) {
  const template = fuente.match(/template:\s*`([\s\S]*?)`/)?.[1];
  if (!template) return [];
  const importados = fuente.match(/imports:\s*\[([\s\S]*?)\]/)?.[1] ?? '';
  const importa = (pieza) => new RegExp(`\\b${pieza.clase}\\b`).test(importados);
  const problemas = [];

  const sinComentarios = template.replace(/<!--[\s\S]*?-->/g, '');
  for (const [, tag, attrs] of sinComentarios.matchAll(/<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*\/?>/g)) {
    const pieza = tag.includes('-') ? catalogo.find((p) => p.selector === tag) : null;
    if (tag.includes('-') && !pieza) problemas.push(`<${tag}> no existe`);
    if (pieza && !importa(pieza)) problemas.push(`<${tag}> se usa sin importar ${pieza.clase}`);

    for (const [, crudo, valor] of attrs.matchAll(/([^\s=>/]+)(?:="([^"]*)")?/g)) {
      const nombre = crudo.replace(/[[\]()]/g, '');
      if (/^(app|p)[A-Z]/.test(nombre)) {
        const directiva = catalogo.find((p) => p.selector === `[${nombre}]`);
        if (!directiva || !importa(directiva)) problemas.push(`${nombre} se usa sin importar su directiva`);
      }
      if (crudo.startsWith('[') && valor === undefined) problemas.push(`${crudo} no lleva valor`);
      if (!pieza || /^(class|style|id|attr\.|class\.|style\.|aria-|data-)/.test(nombre)) continue;

      if (crudo.startsWith('(')) {
        if (!pieza.outputs.has(nombre) && nombre !== 'click') problemas.push(`<${tag}> no emite ${nombre}`);
      } else if (!pieza.inputs.has(nombre)) {
        problemas.push(`<${tag}> no tiene el input ${nombre}`);
      } else if (!crudo.startsWith('[') && !pieza.inputs.get(nombre).aceptaTexto) {
        problemas.push(`<${tag}> recibe ${nombre} como texto, y no es de tipo string`);
      }
    }
  }
  return problemas;
}

const vars = { domain: 'productos', Domain: 'Producto', Domains: 'Productos' };
const generados = Object.entries(FEATURE_TEMPLATES)
  .map(([nombre, tpl]) => [nombre, tpl.replace(/\{\{(domain|Domain|Domains)\}\}/g, (_, v) => vars[v])]);
const catalogo = [...leerBoilerplate(APP), ...generados.map(([, f]) => leerPieza(f)).filter(Boolean)];

describe('lo que escribe `generate feature` existe en el proyecto generado', () => {
  test('el catálogo leyó los componentes del boilerplate', () => {
    const icono = catalogo.find((p) => p.selector === 'app-icon');
    assert.equal(icono?.clase, 'IconComponent');
    assert.equal(icono.inputs.get('ariaHidden').aceptaTexto, false);
    assert.equal(icono.inputs.get('name').aceptaTexto, true);
    assert.ok(catalogo.length > 30, `solo ${catalogo.length} piezas`);
  });

  test('el detector ve los fallos que tenía el listado', () => {
    const roto = `@Component({ imports: [IconComponent], template: \`
      <div class="bento-grid" appBentoGridLayout [appBentoGridLayout]>
        <skeleton-block variant="text" />
        <app-icon name="trash-2" ariaHidden="true" (abrir)="x()" />
        <app-empty-state mensaje="nada" />
        <input pInputText />
      </div>\` })`;
    assert.deepEqual(revisar(roto, catalogo), [
      'appBentoGridLayout se usa sin importar su directiva',
      'appBentoGridLayout se usa sin importar su directiva',
      '[appBentoGridLayout] no lleva valor',
      '<skeleton-block> no existe',
      '<app-icon> recibe ariaHidden como texto, y no es de tipo string',
      '<app-icon> no emite abrir',
      '<app-empty-state> se usa sin importar EmptyStateComponent',
      '<app-empty-state> no tiene el input mensaje',
      'pInputText se usa sin importar su directiva',
    ]);
  });

  const conTemplate = generados.filter(([, fuente]) => fuente.includes('template: `'));
  test('hay plantillas de componente que revisar', () => assert.equal(conTemplate.length, 5));

  for (const [nombre, fuente] of conTemplate) {
    test(`${nombre} usa componentes, inputs y directivas reales`, () => {
      assert.deepEqual(revisar(fuente, catalogo), []);
    });
  }

  test('ningún spec sustituye un provider con el TestBed ya instanciado', () => {
    // `overrideProvider` después de `inject` lanza, y `beforeEach` ya inyecta.
    const tardios = generados.filter(([n, f]) => n.endsWith('-spec') && f.includes('overrideProvider'));
    assert.deepEqual(tardios.map(([n]) => n), []);
  });
});
