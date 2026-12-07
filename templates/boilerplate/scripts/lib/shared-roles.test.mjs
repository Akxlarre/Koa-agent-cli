/**
 * Pruebas de ARCH-44.
 *
 *   node --test scripts/lib/shared-roles.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  findSharedRoleViolations, findStaleOrganisms, loadOrganismAllowlist, normalizeRepoPath,
} from './shared-roles.js';

const DUMB = 'src/app/shared/components/card/card.component.ts';
const ORG = 'src/app/shared/components/item-drawer/item-drawer.component.ts';
const allow = {
  organisms: { [ORG]: { facade: 'ItemsFacade', why: 'se abre con LayoutDrawerFacadeService.open()' } },
  transversalFacades: ['AuthFacade'],
  uiFacades: ['LayoutDrawerFacadeService'],
};

test('un Dumb que inyecta un Facade de dominio viola', () => {
  const r = findSharedRoleViolations('x = inject(ItemsFacade);', DUMB, allow);
  assert.deepEqual(r, [{ type: 'dumb-injects-facade', facade: 'ItemsFacade' }]);
});

test('la plomería de UI no cuenta como Facade de dominio', () => {
  assert.deepEqual(findSharedRoleViolations('d = inject(LayoutDrawerFacadeService);', DUMB, allow), []);
});

test('un organismo declarado inyecta su Facade, pero no uno transversal', () => {
  assert.deepEqual(findSharedRoleViolations('f = inject(ItemsFacade);', ORG, allow), []);
  assert.deepEqual(
    findSharedRoleViolations('a = inject(AuthFacade);', ORG, allow),
    [{ type: 'organism-injects-transversal', facade: 'AuthFacade' }],
  );
});

test('fuera de shared/ no aplica', () => {
  assert.deepEqual(findSharedRoleViolations('x = inject(ItemsFacade);', 'src/app/features/a/a.component.ts', allow), []);
});

test('sin allowlist (o roto) no hay organismos: lo más estricto', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shared-roles-'));
  try {
    fs.writeFileSync(path.join(dir, 'roto.json'), '{ no');
    assert.deepEqual(loadOrganismAllowlist(path.join(dir, 'roto.json')).organisms, {});
    assert.deepEqual(loadOrganismAllowlist(path.join(dir, 'falta.json')).organisms, {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('entradas de archivos borrados son vencidas; rutas absolutas se normalizan', () => {
  assert.deepEqual(findStaleOrganisms(allow, () => false), [ORG]);
  assert.equal(normalizeRepoPath('/p/src/app/x.ts', '/p'), 'src/app/x.ts');
});

test('el allowlist que trae el boilerplate parsea y arranca sin organismos', () => {
  const a = loadOrganismAllowlist();
  assert.deepEqual(a.organisms, {});
  assert.ok(a.uiFacades.includes('LayoutDrawerFacadeService'));
});
