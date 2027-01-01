/**
 * plantillas-feature.test.mjs — lo que escribe `generate feature` usa piezas reales.
 *
 * El listado salía con `<skeleton-block>` (el selector es `app-skeleton-block`) y con
 * `ariaHidden="true"`, un texto en un input booleano: `ng build` fallaba en un proyecto
 * recién creado. Y `appBentoGridLayout` y una directiva de campo se usaban sin importarlos, que no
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
import os from 'node:os';
import { FEATURE_TEMPLATES } from '../lib/feature-templates.js';
import { applyTemplate, buildFileList, featureVars, piezasQueFaltan, proximosPasos } from '../lib/generator.js';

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
    if (tag.includes('-') && !tag.startsWith('ng-') && !pieza) problemas.push(`<${tag}> no existe`);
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

const TIPOS = ['list', 'detail', 'form'];
const vars = featureVars('mis-productos', 'Producto');
const generados = Object.entries(FEATURE_TEMPLATES).map(([nombre, tpl]) => [nombre, applyTemplate(tpl, vars)]);
const catalogo = [...leerBoilerplate(APP), ...generados.map(([, f]) => leerPieza(f)).filter(Boolean)];

/** Los archivos de un tipo, como los escribe el generador. */
const escribir = (tipo) => buildFileList(APP, vars.domain, tipo)
  .map((f) => ({ ...f, contenido: applyTemplate(FEATURE_TEMPLATES[f.tpl], vars) }));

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
        <div appBentoReveal></div>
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
      'appBentoReveal se usa sin importar su directiva',
    ]);
  });

  const conTemplate = generados.filter(([, fuente]) => fuente.includes('template: `'));
  test('hay plantillas de componente que revisar', () => assert.equal(conTemplate.length, 4));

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

  test('cada plantilla la usa algún tipo, y ninguna variable queda sin reemplazar', () => {
    const usadas = new Set(TIPOS.flatMap((t) => buildFileList(APP, 'x', t).map((f) => f.tpl)));
    assert.deepEqual([...usadas].sort(), Object.keys(FEATURE_TEMPLATES).sort());
    assert.deepEqual(generados.filter(([, f]) => /\{\{\w+\}\}/.test(f)).map(([n]) => n), []);
  });
});

describe('nombres', () => {
  test('la tabla va con guion bajo, y los textos en palabras', () => {
    assert.deepEqual(featureVars('ordenes-de-compra', 'OrdenDeCompra'), {
      domain: 'ordenes-de-compra', Domain: 'OrdenDeCompra', Domains: 'OrdenesDeCompra',
      table: 'ordenes_de_compra', plural: 'ordenes de compra', Plural: 'Ordenes de compra', singular: 'orden de compra',
    });
  });

  for (const tipo of TIPOS) {
    test(`los próximos pasos de ${tipo} nombran un componente que se escribió`, () => {
      const codigo = proximosPasos(tipo, vars).map(([, c]) => c ?? '').join('\n');
      const clase = codigo.match(/\b[A-Z]\w+Component\b/)[0];
      const archivo = escribir(tipo).find((f) => f.contenido.includes(`export class ${clase} `));
      assert.ok(archivo, `nadie exporta ${clase}`);
      const importado = codigo.match(/import\('\.\/(.+?)'\)/)?.[1];
      if (importado) assert.equal(archivo.label, `${importado}.ts`);
    });
  }
});

describe('lo que se genera entra en los commits que admite COMMIT-02', () => {
  const guard = fs.readFileSync(path.resolve(APP, '../../../.claude/hooks/commit-guard.js'), 'utf8');
  const LIMITE = Number(guard.match(/LIMITE_LINEAS = (\d+)/)[1]);
  const lineas = (archivos) => archivos
    .filter((f) => !/\.spec\.ts$/.test(f.label))
    .reduce((n, f) => n + f.contenido.split('\n').length, 0);

  for (const tipo of TIPOS) {
    test(`${tipo}: en uno, o en los dos que dicen los próximos pasos`, () => {
      const archivos = escribir(tipo);
      const enDos = proximosPasos(tipo, vars).some(([texto]) => texto.includes('COMMIT-02'));
      assert.equal(enDos, lineas(archivos) > LIMITE, `${lineas(archivos)} líneas, con un tope de ${LIMITE}`);
      for (const parte of ['core/', 'features/']) {
        const suyos = archivos.filter((f) => f.label.startsWith(parte));
        assert.ok(suyos.length > 0 && lineas(suyos) <= LIMITE, parte);
      }
    });
  }
});

describe('un proyecto de una versión anterior se entera de qué le falta', () => {
  for (const tipo of TIPOS) {
    test(`en un proyecto recién creado a ${tipo} no le falta nada`, () => {
      assert.deepEqual(piezasQueFaltan(APP, escribir(tipo)), []);
    });
  }

  test('borrar pregunta antes, y avisa si el proyecto no tiene quien muestre la pregunta', () => {
    const pagina = FEATURE_TEMPLATES['smart-page'];
    assert.match(pagina, /await this\.confirmModal\.confirm\([\s\S]+if \(\w+\) await this\.facade\.eliminar\(item\.id\)/);
    const faltan = piezasQueFaltan(path.join(APP, 'no-existe'), [{ dest: 'x.ts', contenido: pagina }]);
    assert.ok(faltan.some((p) => p.archivo === 'app.component.ts' && p.simbolos.includes('ConfirmModalComponent')));
  });

  test('ve también lo que no se importa: un método del panel y una clase', () => {
    const faltan = piezasQueFaltan(path.join(APP, 'no-existe'), escribir('list'));
    const simbolos = (archivo) => faltan.find((p) => p.archivo === archivo)?.simbolos ?? [];
    assert.ok(simbolos('core/services/layout-drawer.facade.service.ts').includes('guardUnsavedChanges'));
    assert.deepEqual(simbolos('../tailwind.css'), ['btn-icon']);
  });

  test('sin las piezas, nombra el archivo y lo que le falta', () => {
    const viejo = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-viejo-'));
    try {
      fs.mkdirSync(path.join(viejo, 'core', 'facades'), { recursive: true });
      fs.writeFileSync(path.join(viejo, 'core', 'facades', 'base.facade.ts'), 'export abstract class BaseFacade<T> {}');
      const faltan = piezasQueFaltan(viejo, [{
        dest: path.join(viejo, 'core', 'facades', 'productos.facade.ts'),
        contenido: `import { BaseFacade } from '@core/facades/base.facade';
          import { assertReadOk, assertWriteOk } from '@core/utils/db-error.utils';
          @if (facade.refreshFailed()) {}`,
      }]);
      assert.deepEqual(faltan, [
        { archivo: 'core/facades/base.facade.ts', existe: true, simbolos: ['refreshFailed'] },
        { archivo: 'core/utils/db-error.utils.ts', existe: false, simbolos: ['assertReadOk', 'assertWriteOk'] },
      ]);
    } finally {
      fs.rmSync(viejo, { recursive: true, force: true });
    }
  });
});
