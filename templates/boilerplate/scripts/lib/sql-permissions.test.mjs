/**
 * Micro-suite de sql-permissions.js (SEC-RLS-04 a 07 y ARCH-49): `node --test scripts/lib/*.test.mjs`
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { applyStatement, newState, renderDatabaseMd, splitStatements } from './sql-schema.js';
import {
  findPermissionGaps, findStalePermissionExemptions, findUnpublishedRealtimeTables, realtimeTables,
} from './sql-permissions.js';

const F = '20260101000000_x.sql';

/** Aplica varias migraciones, cada una con su nombre de archivo. */
function estado(...migraciones) {
  const state = newState();
  migraciones.forEach((m, i) => {
    const [archivo, sql] = Array.isArray(m) ? m : [`2026010100000${i}_x.sql`, m];
    for (const s of splitStatements(sql)) applyStatement(state, s, archivo);
  });
  return state;
}
const huecos = (...m) => findPermissionGaps(estado(...m)).map((g) => `${g.rule} ${g.object}`);

const TABLA = 'CREATE TABLE public.notas (id uuid PRIMARY KEY, user_id uuid);';
const DEFINER = (extra = '', nombre = 'public.contar') =>
  `CREATE FUNCTION ${nombre}(p_id uuid DEFAULT gen_random_uuid()) RETURNS int LANGUAGE sql SECURITY DEFINER ${extra} AS $$ SELECT 1; $$;`;
const FIJO = "SET search_path = ''";

describe('SEC-RLS-04 — la tabla que la app no puede leer', () => {
  test('sin GRANT se avisa, y nombra el archivo que la crea', () => {
    const [g] = findPermissionGaps(estado([F, TABLA]));
    assert.equal(g.rule, 'SEC-RLS-04');
    assert.equal(g.file, F);
    assert.match(g.message, /permission denied for table notas/);
  });

  for (const [caso, sql] of Object.entries({
    'GRANT con TABLE': 'GRANT SELECT ON TABLE public.notas TO authenticated;',
    'GRANT sin TABLE ni esquema': 'grant select, insert on notas to authenticated;',
    'varias tablas en un GRANT': 'GRANT ALL ON public.otra, public.notas TO service_role;',
    'solo por columna': 'GRANT UPDATE (user_id) ON TABLE public.notas TO authenticated;',
    'todas las del esquema': 'GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;',
    'REVOKE: cerrarla también es decidir': 'REVOKE ALL ON TABLE public.notas FROM anon, authenticated;',
    'dentro de un DO': 'DO $$ BEGIN GRANT SELECT ON public.notas TO authenticated; END $$;',
    'armado en un DO': "DO $$ BEGIN EXECUTE format('GRANT SELECT ON %I TO authenticated', 'notas'); END $$;",
    'armado en un DO que recorre el catálogo': "DO $$ DECLARE t text; BEGIN FOR t IN SELECT tablename FROM pg_tables LOOP EXECUTE format('GRANT SELECT ON %I TO authenticated', t); END LOOP; END $$;",
  })) test(`no se avisa: ${caso}`, () => assert.deepEqual(huecos(TABLA, sql), []));

  test('un permiso por defecto alcanza a las tablas que vienen después, no a las de antes', () => {
    const porDefecto = 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT ON TABLES TO authenticated;';
    assert.deepEqual(huecos(porDefecto, TABLA), []);
    assert.deepEqual(huecos(TABLA, porDefecto), ['SEC-RLS-04 notas']);
  });

  test('un GRANT comentado, sobre el esquema o sobre otra tabla no cuenta', () => {
    for (const sql of ['-- GRANT SELECT ON public.notas TO authenticated;', 'GRANT USAGE ON SCHEMA public TO authenticated;',
      'GRANT SELECT ON public.notas_viejas TO authenticated;'])
      assert.deepEqual(huecos(TABLA, sql), ['SEC-RLS-04 notas'], sql);
  });

  test('un DO que nombra sus tablas no decide por las demás', () => {
    const sql = "DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['public.otra'] LOOP EXECUTE format('GRANT SELECT ON %s TO authenticated', t); END LOOP; END $$;";
    assert.deepEqual(huecos(TABLA, 'CREATE TABLE public.otra (id uuid PRIMARY KEY);', sql), ['SEC-RLS-04 notas']);
  });

  test('lo que no está en `public` no pasa por la API: no se pide', () => {
    assert.deepEqual(huecos('CREATE TABLE private.bitacora (id bigint PRIMARY KEY);'), []);
  });

  test('una tabla borrada o movida fuera de `public` deja de contar', () => {
    assert.deepEqual(huecos(TABLA, 'DROP TABLE IF EXISTS public.notas CASCADE;'), []);
    assert.deepEqual(huecos(TABLA, 'ALTER TABLE public.notas SET SCHEMA private;'), []);
  });
});

describe('SEC-RLS-05 — SECURITY DEFINER sin search_path', () => {
  const cerrada = 'REVOKE EXECUTE ON FUNCTION public.contar(uuid) FROM PUBLIC, anon;';

  test('se avisa en cualquier esquema', () => {
    assert.deepEqual(huecos(DEFINER(), cerrada), ['SEC-RLS-05 contar']);
    assert.deepEqual(huecos(DEFINER('', 'private.contar')), ['SEC-RLS-05 private.contar']);
  });

  test('no se avisa si lo fija, en la función o después', () => {
    assert.deepEqual(huecos(DEFINER(FIJO), cerrada), []);
    assert.deepEqual(huecos(DEFINER(), cerrada, "ALTER FUNCTION public.contar(uuid) SET search_path = '';"), []);
  });

  test('un search_path escrito en el cuerpo no la protege', () => {
    const sql = 'CREATE FUNCTION private.f() RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN SET search_path = public; END $$;';
    assert.deepEqual(huecos(sql), ['SEC-RLS-05 private.f']);
  });

  test('CREATE OR REPLACE sin repetirlo lo pierde, igual que en Postgres', () => {
    const otra = DEFINER('', 'public.contar').replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION');
    assert.deepEqual(huecos(DEFINER(FIJO), cerrada, otra), ['SEC-RLS-05 contar']);
  });

  test('una función normal no necesita nada', () => {
    assert.deepEqual(huecos('CREATE FUNCTION public.f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;'), []);
  });
});

describe('SEC-RLS-06 — SECURITY DEFINER que cualquiera llama', () => {
  test('nace abierta, y dar permiso a quien inició sesión no la cierra', () => {
    assert.deepEqual(huecos(DEFINER(FIJO)), ['SEC-RLS-06 contar']);
    assert.deepEqual(huecos(DEFINER(FIJO), 'GRANT EXECUTE ON FUNCTION public.contar(uuid) TO authenticated;'), ['SEC-RLS-06 contar']);
  });

  test('hay que cerrarla a los dos: en un proyecto anterior `anon` tiene su propio permiso', () => {
    assert.deepEqual(huecos(DEFINER(FIJO), 'REVOKE EXECUTE ON FUNCTION public.contar(uuid) FROM PUBLIC;'), ['SEC-RLS-06 contar']);
    assert.deepEqual(huecos(DEFINER(FIJO), 'REVOKE ALL ON FUNCTION public.contar FROM public, anon;'), []);
  });

  test('CREATE OR REPLACE conserva el cierre; borrar y volver a crear, no', () => {
    const cierre = 'REVOKE EXECUTE ON FUNCTION public.contar(uuid) FROM PUBLIC, anon;';
    assert.deepEqual(huecos(DEFINER(FIJO), cierre, DEFINER(FIJO).replace('CREATE', 'CREATE OR REPLACE')), []);
    assert.deepEqual(huecos(DEFINER(FIJO), cierre, 'DROP FUNCTION public.contar(uuid);', DEFINER(FIJO)), ['SEC-RLS-06 contar']);
  });

  test('abrirla a propósito, un trigger, u otro esquema: no se avisa', () => {
    assert.deepEqual(huecos(DEFINER(FIJO), 'GRANT EXECUTE ON FUNCTION public.contar(uuid) TO anon, authenticated;'), []);
    assert.deepEqual(huecos(`CREATE FUNCTION public.t() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER ${FIJO} AS $$ BEGIN RETURN NEW; END $$;`), []);
    assert.deepEqual(huecos(DEFINER(FIJO, 'private.contar')), []);
  });

  test('el permiso por defecto: a PUBLIC solo se lo quita el que no lleva IN SCHEMA', () => {
    const anon = 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;';
    const global = 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;';
    assert.deepEqual(huecos(anon, DEFINER(FIJO)), ['SEC-RLS-06 contar']);
    assert.deepEqual(huecos(anon, global, DEFINER(FIJO)), []);
  });
});

describe('SEC-RLS-07 — la vista que se salta la RLS', () => {
  const VISTA = (extra = '') => `CREATE VIEW public.v ${extra} AS SELECT 1 AS uno;`;
  const PERMISO = 'GRANT SELECT ON public.v TO authenticated;';

  test('sin security_invoker se avisa; con él, no', () => {
    assert.deepEqual(huecos(VISTA(), PERMISO), ['SEC-RLS-07 v']);
    for (const forma of ['WITH (security_invoker = true)', 'WITH (security_invoker=on)', 'WITH (security_barrier, security_invoker)'])
      assert.deepEqual(huecos(VISTA(forma), PERMISO), [], forma);
    assert.deepEqual(huecos(VISTA('WITH (security_invoker = false)'), PERMISO), ['SEC-RLS-07 v']);
  });

  test('CREATE OR REPLACE sin repetirlo lo pierde, igual que en Postgres', () => {
    assert.deepEqual(
      huecos(VISTA('WITH (security_invoker = true)'), PERMISO, VISTA().replace('CREATE', 'CREATE OR REPLACE')),
      ['SEC-RLS-07 v']);
  });

  test('ALTER VIEW lo pone y lo saca', () => {
    assert.deepEqual(huecos(VISTA(), PERMISO, 'ALTER VIEW public.v SET (security_invoker = true);'), []);
    assert.deepEqual(
      huecos(VISTA('WITH (security_invoker = true)'), PERMISO, 'ALTER VIEW public.v RESET (security_invoker);'), ['SEC-RLS-07 v']);
  });

  test('una materializada no admite security_invoker: se le pide solo el permiso', () => {
    assert.deepEqual(huecos('CREATE MATERIALIZED VIEW public.m AS SELECT 1 AS uno;'), ['SEC-RLS-04 m']);
  });
});

describe('desde cuándo rige, y excepciones', () => {
  test('`after` deja fuera lo anterior; lo que se vuelve a definir después, entra', () => {
    const vieja = ['20250101000000_vieja.sql', `${TABLA} ${DEFINER()}`];
    const nueva = ['20260101000000_nueva.sql', DEFINER().replace('CREATE', 'CREATE OR REPLACE')];
    const opciones = { after: '20251231000000' };
    assert.deepEqual(findPermissionGaps(estado(vieja), opciones), []);
    assert.deepEqual(findPermissionGaps(estado(vieja, nueva), opciones).map((g) => g.rule), ['SEC-RLS-05', 'SEC-RLS-06']);
  });

  test('una excepción calla su objeto, y sobra cuando el objeto se corrige', () => {
    const exempt = { notas: 'solo la usa una edge function' };
    assert.deepEqual(findPermissionGaps(estado(TABLA), { exempt }), []);
    assert.deepEqual(findStalePermissionExemptions(estado(TABLA), { exempt }), []);
    assert.deepEqual(findStalePermissionExemptions(estado(TABLA, 'GRANT SELECT ON notas TO authenticated;'), { exempt }), ['notas']);
  });
});

describe('ARCH-49 — un canal sobre una tabla que no emite', () => {
  const CANAL = (tabla) => `client.channel('x').on(
    'postgres_changes',
    { event: '*', filter: \`user_id=eq.\${id}\`, schema: 'public', table: ${tabla} },
    () => refresh(),
  ).subscribe();`;
  const src = [{ file: 'a.repository.ts', source: CANAL("'notas'") }];

  test('lee la tabla del canal aunque el filtro lleve llaves', () => {
    assert.deepEqual(realtimeTables(CANAL("'notas'")), ['notas']);
    assert.deepEqual(realtimeTables(CANAL('this.tabla')), [], 'un nombre calculado no se puede saber');
    assert.deepEqual(realtimeTables("// 'postgres_changes' en un comentario"), []);
  });

  test('sin publicarla se avisa; publicada, no', () => {
    assert.deepEqual(findUnpublishedRealtimeTables(estado(TABLA), src), [{ file: 'a.repository.ts', tabla: 'notas' }]);
    for (const sql of [
      'ALTER PUBLICATION supabase_realtime ADD TABLE public.otra, public.notas;',
      'ALTER PUBLICATION supabase_realtime ADD TABLE notas (id, user_id) WHERE (user_id IS NOT NULL);',
      'DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notas; EXCEPTION WHEN duplicate_object THEN NULL; END $$;',
      'CREATE PUBLICATION supabase_realtime FOR ALL TABLES;',
      "DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['otra', 'notas'] LOOP EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t); END LOOP; END $$;",
    ]) assert.deepEqual(findUnpublishedRealtimeTables(estado(TABLA, sql), src), [], sql);
  });

  test('un DO que publica otras tablas no publica esta', () => {
    const sql = "DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['otra'] LOOP EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t); END LOOP; END $$;";
    assert.equal(findUnpublishedRealtimeTables(estado(TABLA, 'CREATE TABLE public.otra (id uuid PRIMARY KEY);', sql), src).length, 1);
  });

  test('sacarla de la publicación, o reemplazar la lista, la vuelve a avisar', () => {
    const alta = 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notas;';
    for (const sql of ['ALTER PUBLICATION supabase_realtime DROP TABLE public.notas;', 'ALTER PUBLICATION supabase_realtime SET TABLE public.otra;'])
      assert.equal(findUnpublishedRealtimeTables(estado(TABLA, alta, sql), src).length, 1, sql);
  });
});

describe('lo que muestra indices/DATABASE.md', () => {
  const md = renderDatabaseMd(estado(
    `${TABLA} ALTER TABLE public.notas ENABLE ROW LEVEL SECURITY;
     GRANT SELECT, UPDATE (user_id, id) ON public.notas TO authenticated; REVOKE UPDATE (user_id, id) ON public.notas FROM authenticated;
     GRANT ALL ON public.notas TO service_role; GRANT SELECT ON public.notas TO anon; REVOKE ALL ON public.notas FROM anon;
     ALTER PUBLICATION supabase_realtime ADD TABLE public.notas;`,
    'CREATE TABLE private.bitacora (id bigint PRIMARY KEY REFERENCES auth.users(id));',
    `${DEFINER(FIJO, 'private.contar')} CREATE VIEW public.v AS SELECT 1 AS uno;`,
  ));

  test('los permisos que quedan después de los GRANT y REVOKE', () => {
    assert.match(md, /\*\*Permisos \(GRANT\):\*\* `authenticated`: SELECT · `service_role`: ALL\n/);
  });
  test('Realtime, funciones y vistas dicen lo que importa', () => {
    assert.match(md, /\*\*Realtime:\*\* emite sus cambios/);
    assert.match(md, /`private\.contar` \| `\(p_id uuid DEFAULT gen_random_uuid\(\)\)` \| su dueño \(`SECURITY DEFINER`\)/);
    assert.match(md, /`v` \| `[^`]+` \| ⚠ su dueño: se salta la RLS/);
  });
  test('una tabla interna no se presenta como descuidada, y la FK a auth se nombra entera', () => {
    assert.match(md, /### `private\.bitacora` — fuera de la API/);
    assert.match(md, /→ `auth\.users\.id`/);
    assert.doesNotMatch(md, /no parseadas/);
  });
});
