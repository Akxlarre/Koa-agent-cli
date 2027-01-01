/**
 * feature-fallas-bd.test.mjs — lo que escribe `generate feature` no esconde fallas de la base.
 *
 * supabase-js no lanza: una lectura caída resuelve `{ data: null, error }`, y un UPDATE o DELETE
 * que RLS filtró resuelve cero filas y `error: null`. El repository generado devolvía `null` en el
 * primer caso, igual que si el registro no existiera, y daba por buena la escritura en el segundo:
 * el Facade mostraba «eliminado» con la fila todavía ahí.
 *
 * Corre el código generado, no lo lee: compila el repository y los Facades junto con el
 * `BaseFacade` y el `db-error.utils` del boilerplate. Los dobles son Angular, el cliente de
 * Supabase y los toasts. El spec que acompaña a cada feature prueba esto mismo, pero corre en el
 * proyecto del usuario; el CI de este repo no lo ve.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { FEATURE_TEMPLATES } from '../lib/feature-templates.js';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)),
  '..', 'templates', 'boilerplate', 'src', 'app');
const boilerplate = (rel) => fs.readFileSync(path.join(APP, rel), 'utf8');

const comoModulo = (js) => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;

/** TypeScript a módulo, con cada import resuelto contra `modulos`. */
function compilar(fuente, modulos) {
  const { outputText } = ts.transpileModule(fuente, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true,
    },
  });
  return comoModulo(outputText.replace(/from (['"])(.+?)\1/g, (_, comilla, origen) => {
    assert.ok(modulos[origen], `la plantilla importa ${origen} y este test no lo conoce`);
    return `from '${modulos[origen]}'`;
  }));
}

const BASE = {
  '@angular/core': comoModulo(`
    export const dobles = new Map();
    export const inject = (token) => dobles.get(token);
    export const Injectable = () => (clase) => clase;
    export const computed = (fn) => fn;
    export const signal = (valor) => Object.assign(() => valor, {
      set: (v) => { valor = v; },
      update: (fn) => { valor = fn(valor); },
      asReadonly() { return this; },
    });`),
  '@core/services/supabase.service': comoModulo('export class SupabaseService {}'),
  '@core/services/toast.service': comoModulo('export class ToastService {}'),
};
BASE['@core/utils/db-error.utils'] = compilar(boilerplate('core/utils/db-error.utils.ts'), BASE);
BASE['@core/utils/paged-fetch.utils'] = compilar(boilerplate('core/utils/paged-fetch.utils.ts'), BASE);
BASE['@core/facades/base.facade'] = compilar(boilerplate('core/facades/base.facade.ts'), BASE);

/**
 * Contesta siempre `bd.respuesta`, sea cual sea la cadena. Como supabase-js, una escritura sin
 * `.select()` no trae filas: `data` llega en null aunque haya funcionado. Con `bd.tabla` contesta
 * como PostgREST: nunca más de 1.000 filas, se pidan las que se pidan.
 */
function clienteFalso(bd) {
  const query = (sinFilas) => new Proxy({}, {
    get: (_, metodo) => {
      if (metodo === 'then') {
        const respuesta = sinFilas ? { ...bd.respuesta, data: null } : bd.respuesta;
        return (ok, mal) => Promise.resolve(respuesta).then(ok, mal);
      }
      if (metodo === 'range' && bd.tabla) {
        return (desde, hasta) => Promise.resolve({ data: bd.tabla.slice(desde, Math.min(hasta + 1, desde + 1000)), error: null });
      }
      if (metodo === 'maybeSingle') {
        const { data } = bd.respuesta;
        const fila = bd.fila ?? (Array.isArray(data) ? data[0] ?? null : data);
        return () => Promise.resolve({ ...bd.respuesta, data: fila });
      }
      const escribe = ['insert', 'update', 'delete'].includes(metodo);
      return () => query(escribe || (sinFilas && metodo !== 'select'));
    },
  });
  return { from: () => query(false) };
}

/** Una feature recién generada, conectada a una base falsa (`bd.respuesta`) y a sus toasts. */
async function generar(plantillaFacade, vars = { domain: 'facturas', Domain: 'Factura', Domains: 'Facturas' }) {
  const aplicar = (tpl) => FEATURE_TEMPLATES[tpl].replace(/\{\{(domain|Domain|Domains)\}\}/g, (_, v) => vars[v]);
  const rutaRepo = `@core/repositories/${vars.domain}.repository`;
  const modulos = { ...BASE, [rutaRepo]: compilar(aplicar('repository'), BASE) };

  const bd = { respuesta: null };
  const toasts = [];
  const { dobles } = await import(BASE['@angular/core']);
  const { SupabaseService } = await import(BASE['@core/services/supabase.service']);
  const { ToastService } = await import(BASE['@core/services/toast.service']);
  dobles.set(SupabaseService, { db: clienteFalso(bd) });
  dobles.set(ToastService, {
    success: (...textos) => toasts.push(['success', ...textos]),
    error: (...textos) => toasts.push(['error', ...textos]),
  });

  const Repository = (await import(modulos[rutaRepo]))[`${vars.Domains}Repository`];
  const repo = new Repository();
  dobles.set(Repository, repo);
  const Facade = Object.values(await import(compilar(aplicar(plantillaFacade), modulos)))
    .find((v) => /Facade$/.test(v.name ?? ''));
  return { bd, repo, facade: new Facade(), toasts };
}

const FILA = { id: 'a', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
const RECHAZADA = { data: null, error: { code: '42501', message: 'permission denied for table facturas' } };
const FILTRADA_POR_RLS = { data: [], error: null };

describe('el repository que escribe `generate feature`', () => {
  test('una lectura que falla lanza con su SQLSTATE: no se ve como «no existe» ni como lista vacía', async () => {
    const { bd, repo } = await generar('facade');
    bd.respuesta = RECHAZADA;
    await assert.rejects(repo.findById('a'), { name: 'DbError', code: '42501' });
    await assert.rejects(repo.findAll(), { name: 'DbError', code: '42501' });
  });

  test('la lista trae todas las filas, no las primeras 1.000', async () => {
    const { bd, repo } = await generar('facade');
    bd.tabla = Array.from({ length: 2500 }, (_, i) => ({ id: String(i) }));
    assert.deepEqual(await repo.findAll(), bd.tabla);
  });

  test('findById devuelve null solo cuando no hay fila', async () => {
    const { bd, repo } = await generar('facade');
    bd.respuesta = { data: null, error: null };
    assert.equal(await repo.findById('a'), null);
    bd.respuesta = { data: FILA, error: null };
    assert.deepEqual(await repo.findById('a'), FILA);
  });

  test('cero filas afectadas en update y remove es un error', async () => {
    const { bd, repo } = await generar('facade');
    bd.respuesta = FILTRADA_POR_RLS;
    await assert.rejects(repo.update('a', {}, FILA.updated_at), { name: 'NoRowsAffectedError' });
    await assert.rejects(repo.remove('a'), { name: 'NoRowsAffectedError' });
  });

  test('si otra persona guardó antes, update lo dice: no es lo mismo que no tener permiso', async () => {
    const { bd, repo } = await generar('facade');
    bd.respuesta = FILTRADA_POR_RLS; // `.eq('updated_at', …)` no encontró la versión que se leyó
    bd.fila = { ...FILA, updated_at: '2026-01-02T00:00:00Z' };
    await assert.rejects(repo.update('a', {}, FILA.updated_at), { name: 'StaleRecordError' });
    bd.fila = FILA;
    await assert.rejects(repo.update('a', {}, FILA.updated_at), { name: 'NoRowsAffectedError' });
  });

  test('y con la fila afectada, las dos terminan bien', async () => {
    const { bd, repo } = await generar('facade');
    bd.respuesta = { data: [{ id: 'a' }], error: null };
    await repo.update('a', {}, FILA.updated_at);
    await repo.remove('a');
  });
});

describe('los Facades que escribe `generate feature`', () => {
  test('si RLS no deja borrar, la fila vuelve y el toast dice por qué: nunca «eliminado»', async () => {
    const { bd, facade, toasts } = await generar('facade');
    bd.respuesta = { data: [FILA], error: null };
    await facade.initialize();

    bd.respuesta = FILTRADA_POR_RLS;
    assert.equal(await facade.eliminar('a'), false);
    assert.deepEqual(facade.data(), [FILA]);
    assert.deepEqual(toasts.map(([tipo]) => tipo), ['error']);
    assert.match(toasts[0][2], /no tienes permisos/);
  });

  test('si RLS no deja actualizar, la ficha vuelve a su valor y el toast dice por qué', async () => {
    const { bd, facade, toasts } = await generar('facade-detail');
    bd.respuesta = { data: FILA, error: null };
    await facade.loadById('a');

    bd.respuesta = FILTRADA_POR_RLS;
    assert.equal(await facade.actualizar({ created_at: 'otro' }, FILA.updated_at), false);
    assert.deepEqual(facade.data(), FILA);
    assert.deepEqual(toasts.map(([tipo]) => tipo), ['error']);
    assert.match(toasts[0][2], /no tienes permisos/);
  });

  test('una ficha que no se pudo leer queda en error, no en «no encontrado»', async () => {
    const { bd, facade } = await generar('facade-detail');
    bd.respuesta = RECHAZADA;
    await facade.loadById('a');
    assert.match(facade.error(), /No tienes permisos/);
  });

  test('los toasts son los mismos para cualquier dominio', async () => {
    // «No se pudo crear el productos», «Factura creado», «OrdenCompra eliminado»: el dominio llega
    // en kebab-case o en PascalCase y sin género, así que ninguna frase que lo use queda bien.
    const mutaciones = {
      facade: (f) => [() => f.crear({}), () => f.eliminar('a')],
      'facade-detail': (f) => [() => f.actualizar({}, FILA.updated_at)],
    };
    const textos = async (vars) => {
      const todos = [];
      for (const [plantilla, de] of Object.entries(mutaciones)) {
        const { bd, facade, toasts } = await generar(plantilla, vars);
        bd.respuesta = { data: FILA, error: null };
        await facade.loadById?.('a');
        for (const mutar of de(facade)) {
          bd.respuesta = { data: [FILA], error: null };
          assert.equal(await mutar(), true);
          bd.respuesta = RECHAZADA;
          assert.equal(await mutar(), false);
        }
        todos.push(...toasts);
      }
      return todos;
    };

    const productos = await textos({ domain: 'productos', Domain: 'Producto', Domains: 'Productos' });
    assert.equal(productos.length, 6);
    assert.deepEqual(await textos({ domain: 'facturas', Domain: 'Factura', Domains: 'Facturas' }), productos);
    assert.deepEqual(
      await textos({ domain: 'ordenes-compra', Domain: 'OrdenCompra', Domains: 'OrdenesCompra' }), productos);
  });
});
