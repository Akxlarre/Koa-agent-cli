/**
 * Pruebas de ARCH-37 a ARCH-41.
 *
 *   node --test scripts/lib/test-discipline.test.mjs
 *
 * Los textos se arman por partes: este archivo vive en scripts/lib, fuera de lo que mide ARCH-37,
 * pero un `.only` literal sigue siendo una trampa para quien lo copie.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  countUnitSkips, countFocused, countFixedWaits, countE2eSkips, countVitestExcludedSpecs, compareHygiene,
  importsSharedGuard, findUnguardedFunctions, findStaleGuardExemptions,
  changesPermissions, findUntestedPermissionMigrations, findDuplicateMigrationVersions,
  findDestructiveDdl, findDestructiveMigrations,
} from './test-discipline.js';

const only = ['it', 'only('].join('.');

test('ARCH-37: cuenta skips, focalizados y esperas; la prosa no cuenta', () => {
  assert.equal(countUnitSkips("describe.skip('x', () => {});\nxit('y');\n// describe.skip (ver arriba)"), 2);
  assert.equal(countFocused(`${only}'a', () => {});\nfdescribe('b');`), 2);
  assert.equal(countFixedWaits('await page.waitForTimeout(500);'), 1);
  assert.equal(countE2eSkips("test.fixme('x'); test.skip(true);"), 2);
  assert.equal(countVitestExcludedSpecs("exclude: ['src/a.spec.ts', 'node_modules/**']"), 1);
  // Sacar los specs del reporte de cobertura no apaga ninguno.
  const config = "test: { exclude: ['src/b.spec.ts'], coverage: { exclude: ['**/*.spec.ts', 'src/c.spec.ts'] } }";
  assert.equal(countVitestExcludedSpecs(config), 1);
});

test('ARCH-37: el trinquete solo puede bajar', () => {
  const r = compareHygiene({ unitSkips: 2, e2eFixedWaits: 0 }, { unitSkips: 1, e2eFixedWaits: 3 });
  assert.deepEqual(r.regressions, [{ metric: 'unitSkips', now: 2, before: 1 }]);
  assert.deepEqual(r.improvements, [{ metric: 'e2eFixedWaits', now: 0, before: 3 }]);
});

test('ARCH-38: un guard de _shared se reconoce por su nombre', () => {
  assert.equal(importsSharedGuard("import { requireUser } from '../_shared/auth.ts';"), true);
  assert.equal(importsSharedGuard("import { x } from '../_shared/staff-authz.ts';"), true);
  assert.equal(importsSharedGuard("import { cors } from '../_shared/cors.ts';"), false);
});

test('ARCH-38: función sin guard, exenta, y exención vencida', () => {
  const fns = [
    { name: 'publica', source: '' },
    { name: 'sin-guard', source: '' },
    { name: 'con-guard', source: "from '../_shared/auth.ts'" },
  ];
  const exempt = { publica: 'formulario público', 'con-guard': 'x', borrada: 'y' };
  assert.deepEqual(findUnguardedFunctions(fns, exempt), ['sin-guard']);
  assert.deepEqual(findStaleGuardExemptions(fns, exempt).map((e) => e.name), ['con-guard', 'borrada']);
});

test('ARCH-39: política o SECURITY DEFINER sin test que nombre la migración', () => {
  assert.equal(changesPermissions('-- CREATE POLICY comentada'), false);
  assert.equal(changesPermissions('create function f() security definer as $$ $$;'), true);
  const migs = [
    { name: '20240101000001_vieja.sql', sql: 'CREATE POLICY p ON t;' },
    { name: '20250101000000_nueva.sql', sql: 'CREATE POLICY p ON t;' },
    { name: '20250102000000_con_test.sql', sql: 'ALTER POLICY p ON t;' },
    { name: '20250103000000_columna.sql', sql: 'ALTER TABLE t ADD COLUMN c int;' },
  ];
  const tests = '-- cubre 20250102000000';
  assert.deepEqual(
    findUntestedPermissionMigrations(migs, tests, { after: '20240101000001' }),
    ['20250101000000_nueva.sql'],
  );
});

test('ARCH-40: dos archivos con la misma versión', () => {
  assert.deepEqual(
    findDuplicateMigrationVersions(['20250101000000_b.sql', '20250101000000_a.sql', '20250101000001_c.sql']),
    [{ version: '20250101000000', files: ['20250101000000_a.sql', '20250101000000_b.sql'] }],
  );
});

test('ARCH-41: DDL destructivo, ignorando comentarios y strings', () => {
  assert.deepEqual(findDestructiveDdl('ALTER TABLE t DROP COLUMN c;'), ['DROP COLUMN']);
  assert.deepEqual(findDestructiveDdl("-- DROP TABLE t\nSELECT 'DROP TABLE x';"), []);
  assert.deepEqual(findDestructiveDdl('DROP TABLE IF EXISTS pg_temp.tmp;'), []);
  const migs = [
    { name: '20250101000000_drop.sql', sql: 'ALTER TABLE t RENAME COLUMN a TO b;' },
    { name: '20250102000000_contract.sql', sql: 'ALTER TABLE t DROP COLUMN a;' },
  ];
  assert.deepEqual(
    findDestructiveMigrations(migs, { after: '20240101000001', exempt: { '20250102000000_contract.sql': 'fase contract' } }),
    [{ name: '20250101000000_drop.sql', operations: ['RENAME COLUMN'] }],
  );
});
