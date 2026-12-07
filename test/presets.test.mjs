/**
 * Presets: convenciones que el linter exige según el tipo de app, no paquetes.
 *
 * Hoy hay uno, `b2b-app` (ARCH-47: toda página de features/ llena la ventana). Lo que se fija
 * acá es el viaje del preset desde la elección hasta blueprint.json, que es donde lo lee el
 * linter: si se pierde en el camino, la regla no corre y nada lo delata.
 *
 * `node --test test/presets.test.mjs`
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { parsePresets, validateBlueprintJson } from '../lib/config.js';
import { applyPresets } from '../lib/prompts.js';
import { writeBlueprintJson } from '../lib/scaffolder.js';

const leerBp = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'blueprint.json'), 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'koa-preset-'));

test('--preset acepta las dos formas e ignora los desconocidos', () => {
  assert.deepEqual(parsePresets(['--preset', 'b2b-app']), ['b2b-app']);
  assert.deepEqual(parsePresets(['--preset=b2b-app', '--preset', 'b2b-app']), ['b2b-app']);
  assert.deepEqual(parsePresets(['--preset', 'editorial']), []);
  assert.deepEqual(parsePresets([]), []);
});

test('la respuesta del prompt se suma a los flags', () => {
  assert.deepEqual(applyPresets({ presets: [] }, { b2bApp: true }).presets, ['b2b-app']);
  assert.deepEqual(applyPresets({ presets: ['b2b-app'] }, { b2bApp: false }).presets, ['b2b-app']);
  assert.deepEqual(applyPresets({}, {}).presets, []);
});

test('full scaffold escribe el preset; sin preset no escribe la clave', () => {
  const con = tmp();
  writeBlueprintJson(con, true, { primeng: true, supabase: true, presets: ['b2b-app'] });
  assert.deepEqual(leerBp(con).presets, ['b2b-app']);
  assert.equal(validateBlueprintJson(leerBp(con)).ok, true);

  const sin = tmp();
  writeBlueprintJson(sin, true, { primeng: true, supabase: true, presets: [] });
  assert.equal('presets' in leerBp(sin), false);
});

test('Inject Only puede activar el preset, pero no lo apaga en silencio', () => {
  const dir = tmp();
  writeBlueprintJson(dir, true, { primeng: true, supabase: true, presets: ['b2b-app'] });
  writeBlueprintJson(dir, false, { primeng: true, supabase: true, presets: [] });
  assert.deepEqual(leerBp(dir).presets, ['b2b-app']);

  const otro = tmp();
  writeBlueprintJson(otro, true, { primeng: true, supabase: true, presets: [] });
  writeBlueprintJson(otro, false, { primeng: true, supabase: true, presets: ['b2b-app'] });
  assert.deepEqual(leerBp(otro).presets, ['b2b-app']);
});

test('validateBlueprintJson rechaza un preset inventado', () => {
  const bp = { name: 'x', version: '1', generatedAt: 'x', scaffoldMode: 'full-scaffold', stack: {}, presets: ['editorial'] };
  assert.equal(validateBlueprintJson(bp).ok, false);
});
