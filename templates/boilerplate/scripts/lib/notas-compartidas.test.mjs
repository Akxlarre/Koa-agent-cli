/**
 * ARCH-36 sobre las notas de context/ que van a git (HUE-090), con el linter corrido de verdad.
 *
 * El detector vive en el harness y tiene sus casos en `commit-guard.test.js`. Acá se prueba lo que
 * los ata: que el linter lo encuentre, que frene una clave, que por un correo solo avise, y que no
 * mire lo que git ignora.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DETECTOR = ['..', '../..'].map((d) => path.resolve(SCRIPTS, d, '.claude/hooks/lib/datos-sensibles.js')).find((f) => fs.existsSync(f));
const TOKEN = ['ghp', 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'].join('_');
const CORREO = ['maria.perez', 'clientereal.cl'].join('@');

const creados = [];
after(() => creados.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function linter(archivos) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-notas-'));
  creados.push(raiz);
  const escribir = (rel, txt) => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), txt);
  };
  escribir('src/app/core/utils/suma.utils.ts', 'export const suma = (a: number, b: number) => a + b;\n');
  escribir('.claude/hooks/lib/datos-sensibles.js', fs.readFileSync(DETECTOR, 'utf8'));
  for (const [rel, txt] of Object.entries(archivos)) escribir(rel, txt);
  spawnSync('git', ['init', '-q'], { cwd: raiz });
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, 'architect.js')], { cwd: raiz, encoding: 'utf8' });
  return `${r.stdout}${r.stderr}`;
}

test('una clave es error y un correo es aviso, sin repetir ninguno de los dos', () => {
  const salida = linter({ 'context/learnings.md': `# Notas\n\nProbé con ${TOKEN}\nAvisar a ${CORREO}\n` });
  assert.match(salida, /🚨 \[ARCH-36\].*Línea 3: un token de GitHub/);
  assert.match(salida, /⚠️ {2}\[ARCH-36\].*Línea 4: un correo/);
  assert.ok(!salida.includes(TOKEN) && !salida.includes(CORREO));
});

test('lo que git ignora es local, y no se mira', () => {
  const salida = linter({ 'context/domain.md': `Cliente: ${CORREO}\n`, 'context/.gitignore': '/domain.md\n' });
  assert.doesNotMatch(salida, /ARCH-36/);
});
