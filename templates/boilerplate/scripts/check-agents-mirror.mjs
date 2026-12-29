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
 * existen en .agents/): esos se reportan y hay que borrarlos a mano, para que una regla o
 * skill propia de Antigravity nunca desaparezca sin que alguien lo decida.
 */
import fs from 'node:fs';
import path from 'node:path';
import { MIRRORS, diffMirror, expectedMirror, readTree } from './lib/agents-mirror.js';

const RULE = 'ARCH-35';
const ROOT = process.cwd();
const FIX = process.argv.includes('--fix');

const red = (s) => `\x1b[31m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;

// Sin .agents/ no hay adaptador de Antigravity que mantener.
if (!fs.existsSync(path.join(ROOT, '.agents'))) {
  console.log(green(`${RULE}: sin .agents/, nada que verificar.`));
  process.exit(0);
}

let problems = 0;
let written = 0;

for (const { source, mirror, transform } of MIRRORS) {
  const sourceFiles = readTree(path.join(ROOT, source));
  const mirrorDir = path.join(ROOT, mirror);
  const { missing, stale, orphan } = diffMirror(sourceFiles, readTree(mirrorDir), transform);

  if (FIX) {
    for (const rel of [...missing, ...stale]) {
      const dest = path.join(mirrorDir, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, expectedMirror(rel, sourceFiles.get(rel), transform));
      console.log(`  actualizado ${mirror}/${rel}`);
      written++;
    }
  } else {
    for (const rel of missing) {
      console.error(red(`${RULE} ${mirror}/${rel}: falta (existe en ${source}/${rel}).`));
      problems++;
    }
    for (const rel of stale) {
      console.error(red(`${RULE} ${mirror}/${rel}: desfasado respecto de ${source}/${rel}.`));
      problems++;
    }
  }
  for (const rel of orphan) {
    console.error(red(`${RULE} ${mirror}/${rel}: no existe en ${source}/. Bórralo o agrégalo en ${source}/.`));
    problems++;
  }
}

if (problems) {
  console.error(
    red(
      `\n${RULE}: .agents/ se genera desde .claude/ (Antigravity lee de ahí). ` +
        (FIX ? 'Quedan huérfanos por resolver a mano.' : 'Corre "npm run agents:sync" y commitea el resultado.'),
    ),
  );
  process.exit(1);
}

console.log(green(FIX ? `${RULE}: ${written} archivo(s) actualizado(s) en .agents/.` : `${RULE}: .agents/ al día con .claude/.`));
