#!/usr/bin/env node
/**
 * check-agents-mirror.mjs — Runner de ARCH-35 (.agents/ desfasado respecto de .claude/).
 *
 * La comparación vive en scripts/lib/agents-mirror.js; acá solo se lee y escribe el disco.
 * `npm run lint:arch` ya reporta el desfase; este script es el que lo arregla.
 *
 *   node scripts/check-agents-mirror.mjs        → falla si algún espejo difiere de su fuente
 *   node scripts/check-agents-mirror.mjs --fix  → regenera .agents/ desde .claude/ (npm run agents:sync)
 *
 * --fix escribe lo que falta y lo desfasado, pero NO borra los huérfanos (archivos que solo
 * existen en .agents/): esos se reportan y los resuelve una persona, para que una regla o
 * skill propia de Antigravity nunca desaparezca sin que alguien lo decida. Tampoco toca lo que
 * blueprint.json declara del proyecto con «!» (HUE-075).
 */
import fs from 'node:fs';
import path from 'node:path';
import { BRIDGE, checkMirrors } from './lib/agents-mirror.js';

const RULE = 'ARCH-35';
const ROOT = process.cwd();
const FIX = process.argv.includes('--fix');

const red = (s) => `\x1b[31m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;

// Sin el puente de Koa, .agents/ es de otra herramienta (o no está).
if (!fs.existsSync(path.join(ROOT, BRIDGE))) {
  console.log(green(`${RULE}: sin el adaptador de Antigravity, nada que verificar.`));
  process.exit(0);
}

const problems = checkMirrors(ROOT);
const written = FIX ? problems.filter((p) => p.content) : [];
for (const { file, content } of written) {
  const dest = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
  console.log(`  actualizado ${file}`);
}

const pending = problems.filter((p) => !written.includes(p));
for (const { file, message } of pending) console.error(red(`${RULE} ${file}: ${message}`));

if (pending.length) {
  console.error(
    red(
      `\n${RULE}: .agents/ se genera desde .claude/ (Antigravity lee de ahí). ` +
        (FIX ? 'Eso queda por resolver a mano.' : 'Corre "npm run agents:sync" y commitea el resultado.'),
    ),
  );
  process.exit(1);
}

console.log(green(FIX ? `${RULE}: ${written.length} archivo(s) actualizado(s) en .agents/.` : `${RULE}: .agents/ al día con .claude/.`));
