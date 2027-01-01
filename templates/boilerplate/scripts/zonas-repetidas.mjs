#!/usr/bin/env node
/**
 * Qué zonas del código acumulan fixes y hotfixes cerrados.
 *
 *   npm run specs:zonas
 *
 * Informa y sale en 0: que una zona se repita es algo para mirar, no un error. Lo corren
 * `/fix-close` y `/hotfix-close`. Sin carpeta `specs/` no hace nada, como el resto del SDD.
 */
import fs from 'fs';
import path from 'path';
import { MINIMO, zonasRepetidas } from './lib/zonas-repetidas.js';

const specs = path.join(process.cwd(), 'specs');
if (!fs.existsSync(specs)) {
  console.log('Sin specs/: no hay fixes que contar.');
  process.exit(0);
}

// Las dos últimas son las rutas de antes de separar fixes/ y hotfixes/: los comandos de cierre todavía las aceptan.
const LUGARES = [['fixes', 'fix.md'], ['hotfixes', 'hotfix.md'], ['', 'fix.md'], ['fixes/hotfixes', 'hotfix.md']];
const tracks = LUGARES.flatMap(([carpeta, archivo]) => {
  const dir = path.join(specs, carpeta);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((id) => fs.existsSync(path.join(dir, id, archivo)))
    .map((id) => ({ id, contenido: fs.readFileSync(path.join(dir, id, archivo), 'utf8') }));
});

const { cerrados, sinArchivo, zonas } = zonasRepetidas(tracks);
console.log(`${cerrados} fix(es) y hotfix(es) cerrados.`);
if (sinArchivo.length > 0) console.log(`Sin contar, porque no dicen qué archivo tocaron: ${sinArchivo.join(', ')}`);
if (zonas.length === 0) console.log(`Ninguna zona llega a ${MINIMO}.`);
for (const { zona, tracks: ids } of zonas) {
  console.log(`\n${zona} — ${ids.length} arreglos`);
  for (const id of ids) console.log(`  ${id}`);
}
if (zonas.length > 0) console.log('\nSi comparten causa, falta un test, una regla o un cambio de diseño.');
