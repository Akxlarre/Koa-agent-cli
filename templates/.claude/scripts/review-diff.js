#!/usr/bin/env node
/**
 * review-diff.js — El diff que leen los jueces de `/review`
 *
 * Deja en `tmp/review-diff.patch` todo lo que cambió desde el último commit e imprime la lista de
 * archivos con sus líneas. Incluye los archivos nuevos, que `git diff HEAD` no muestra: sin ellos, los
 * jueces aprueban un diff al que le falta justo lo que se acaba de escribir.
 *
 * Usa un índice de git aparte: lo que tengas en stage queda como estaba. Y es un script porque Claude
 * Code pide permiso para el mismo trabajo escrito como comandos sueltos en la skill.
 *
 *   node .claude/scripts/review-diff.js            todo lo que cambió
 *   node .claude/scripts/review-diff.js --staged   solo lo que ya está en stage
 */

import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));

const env = { ...process.env };
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', env, maxBuffer: 256 * 1024 * 1024 });

fs.mkdirSync('tmp', { recursive: true });

if (!process.argv.includes('--staged')) {
  env.GIT_INDEX_FILE = path.resolve('tmp', 'review.index');
  git('read-tree', 'HEAD');
  git('add', '-A', '--', '.');
}

// `tmp` se saca acá y no en el `add`: excluir ahí una carpeta que ya está ignorada es un error de git.
const diff = (...args) => git('diff', '--cached', ...args, 'HEAD', '--', '.', ':!tmp');
fs.writeFileSync('tmp/review-diff.patch', diff());
console.log(diff('--numstat') || 'Sin cambios.');
