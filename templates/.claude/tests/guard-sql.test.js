#!/usr/bin/env node
/**
 * guard-sql.test.js — Lo que el Architect Guard exige de una migración (lib/guard-sql.js)
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOOKS = path.resolve(__dirname, '..', 'hooks');
const { violacionesSql } = require(path.join(HOOKS, 'lib', 'guard-sql.js'));
const session = require(path.join(HOOKS, 'lib', 'session.js'));

const ARCHIVO = '20260101000000_notas_create.sql';
const ids = (sql, extra = {}) => violacionesSql({ archivo: ARCHIVO, esNuevo: true, nuevo: sql, ...extra })
  .map((v) => v.match(/^\[([A-Z0-9-]+)\]/)[1]);

const TABLA = 'CREATE TABLE public.notas (id uuid PRIMARY KEY, user_id uuid);\n';
const RLS = 'ALTER TABLE public.notas ENABLE ROW LEVEL SECURITY;\n';
const POLITICA = 'CREATE POLICY notas_r ON public.notas FOR SELECT USING ((SELECT auth.uid()) = user_id);\n';
const PERMISO = 'GRANT SELECT ON TABLE public.notas TO authenticated;\n';

describe('una tabla nueva: RLS, política y permisos', () => {
  test('completa, pasa; cada cosa que falta se nombra', () => {
    assert.deepEqual(ids(TABLA + RLS + POLITICA + PERMISO), []);
    assert.deepEqual(ids(TABLA + RLS + POLITICA), ['SEC-RLS-04']);
    assert.deepEqual(ids(TABLA + RLS + PERMISO), ['SEC-RLS-01']);
    assert.deepEqual(ids(TABLA + POLITICA + PERMISO), ['SEC-RLS-03']);
  });

  test('con dos tablas, nombra la que quedó sin permisos', () => {
    const sql = `${TABLA}CREATE TABLE IF NOT EXISTS otra (id uuid);\n${RLS}${POLITICA}${PERMISO}`;
    const [v] = violacionesSql({ archivo: ARCHIVO, esNuevo: true, nuevo: sql });
    assert.match(v, /^\[SEC-RLS-04\] Sin permisos explicitos: otra\./);
  });

  for (const [caso, sql] of Object.entries({
    'solo por columna': 'GRANT UPDATE (user_id) ON public.notas TO authenticated;',
    'cerrarla a propósito': 'REVOKE ALL ON TABLE public.notas FROM anon, authenticated;',
    'todas las del esquema': 'GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;',
    'armado en un DO': "DO $$ BEGIN EXECUTE format('GRANT SELECT ON %I TO authenticated', 'notas'); END $$;",
  })) test(`cuenta como decidido: ${caso}`, () => assert.deepEqual(ids(TABLA + RLS + POLITICA + sql), []));

  test('lo comentado no cuenta, ni para crear ni para permitir', () => {
    assert.deepEqual(ids(`-- Antes: ${TABLA}/* ${TABLA} */ SELECT 1;`), []);
    assert.deepEqual(ids(`${TABLA}${RLS}${POLITICA}-- ${PERMISO}`), ['SEC-RLS-04']);
  });

  test('una tabla fuera de `public` no la expone la API: no se le pide nada', () => {
    assert.deepEqual(ids('CREATE TABLE private.bitacora (id bigint PRIMARY KEY);'), []);
  });
});

describe('SECURITY DEFINER y vistas', () => {
  const F = (opciones) => `CREATE OR REPLACE FUNCTION private.f() RETURNS int LANGUAGE sql ${opciones} AS $$ SELECT 1; $$;\n`;

  test('SEC-RLS-05: exige search_path, y uno escrito en el cuerpo no sirve', () => {
    assert.deepEqual(ids(F('SECURITY DEFINER')), ['SEC-RLS-05']);
    assert.deepEqual(ids(F("SECURITY DEFINER SET search_path = ''")), []);
    assert.deepEqual(ids(F('SECURITY DEFINER') + "ALTER FUNCTION private.f() SET search_path = '';"), []);
    assert.deepEqual(ids('CREATE FUNCTION f() RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN SET search_path = public; END $$;'), ['SEC-RLS-05']);
    assert.deepEqual(ids(F('')), []);
  });

  test('las opciones pueden ir después del cuerpo', () => {
    assert.deepEqual(ids("CREATE FUNCTION f() RETURNS int AS $$ SELECT 1; $$ LANGUAGE sql SECURITY DEFINER SET search_path = '';"), []);
    assert.deepEqual(ids('CREATE FUNCTION f() RETURNS int AS $$ SELECT 1; $$ LANGUAGE sql SECURITY DEFINER;'), ['SEC-RLS-05']);
  });

  test('SEC-RLS-07: exige security_invoker en cada CREATE', () => {
    assert.deepEqual(ids('CREATE VIEW public.v AS SELECT 1 AS uno;'), ['SEC-RLS-07']);
    assert.deepEqual(ids('CREATE OR REPLACE VIEW v WITH (security_invoker = false) AS SELECT 1 AS uno;'), ['SEC-RLS-07']);
    assert.deepEqual(ids('CREATE OR REPLACE VIEW v WITH (security_invoker = true) AS SELECT 1 AS uno;'), []);
    assert.deepEqual(ids('CREATE VIEW v AS SELECT 1 AS uno; ALTER VIEW v SET (security_invoker = on);'), []);
    assert.deepEqual(ids('CREATE VIEW private.v AS SELECT 1 AS uno; CREATE MATERIALIZED VIEW m AS SELECT 1 AS uno;'), []);
  });
});

describe('al editar, se mira la migración como queda', () => {
  const editada = TABLA + RLS + POLITICA + PERMISO;

  test('lo que ya está en el resto del archivo vale', () => {
    const trozo = 'CREATE TABLE public.notas (id uuid PRIMARY KEY, user_id uuid, titulo text);\n';
    assert.deepEqual(ids(trozo), ['SEC-RLS-03', 'SEC-RLS-01', 'SEC-RLS-04'], 'solo, el trozo no alcanza');
    assert.deepEqual(ids(trozo, { esNuevo: false, final: editada.replace(TABLA, trozo) }), []);
  });

  test('a una migración vieja no se le exige lo nuevo por tocarle otra cosa', () => {
    assert.deepEqual(ids('-- aclaración', { esNuevo: false, final: `${TABLA}${RLS}${POLITICA}-- aclaración` }), []);
  });

  test('el hook arma ese contenido con el archivo del disco', () => {
    const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-guard-sql-'));
    try {
      const archivo = path.join(proyecto, 'supabase', 'migrations', ARCHIVO);
      fs.mkdirSync(path.dirname(archivo), { recursive: true });
      fs.writeFileSync(archivo, editada);
      const editar = (old_string, new_string) => {
        const payload = {
          tool_name: 'Edit', session_id: 'guard-sql', cwd: proyecto,
          tool_input: { file_path: archivo, old_string, new_string },
        };
        session.appendState(payload, 'discovery.flag', `${new Date().toISOString()} | READ | indices/DATABASE.md`);
        return spawnSync('node', [path.join(HOOKS, 'pre-write-guard.js')], { input: JSON.stringify(payload), encoding: 'utf8', cwd: proyecto });
      };
      assert.equal(editar('user_id uuid);', 'user_id uuid, titulo text);').status, 0);
      assert.equal(editar(TABLA, `${TABLA}CREATE TABLE public.otra (id uuid);\n`).status, 2);
    } finally {
      fs.rmSync(proyecto, { recursive: true, force: true });
    }
  });
});
