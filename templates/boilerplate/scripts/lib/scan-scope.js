/**
 * scan-scope.js — Qué código de la app queda fuera de lo que recorre el linter.
 *
 * `architect.js` entra a cuatro carpetas de `src/app/`. En un workspace con `projects/`, o en una app
 * anterior a Koa con otra estructura, no abría un solo archivo y contestaba «el proyecto cumple con
 * todas las reglas» (HUE-080).
 *
 * Micro-suite: `node --test scripts/lib/scan-scope.test.mjs`
 */
import fs from 'fs';
import path from 'path';

const SALTEAR = new Set(['node_modules', 'dist', 'coverage']);

/** Los `.ts` de una carpeta, sin specs ni tipos. */
function contar(dir) {
  let total = 0;
  for (const entrada of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    if (entrada.isDirectory()) {
      if (!SALTEAR.has(entrada.name) && !entrada.name.startsWith('.')) total += contar(path.join(dir, entrada.name));
    } else if (/\.ts$/.test(entrada.name) && !/\.(?:spec|test|d)\.ts$/.test(entrada.name)) total += 1;
  }
  return total;
}

const subcarpetas = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [])
  .filter((e) => e.isDirectory()).map((e) => e.name);

/**
 * @param {string} raiz — el proyecto
 * @param {string[]} revisadas — las carpetas de `src/app/` que el linter recorre
 * @returns {{ revisados: number, afuera: { carpeta: string, archivos: number }[], hayAfuera: boolean }}
 */
export function medirAlcance(raiz, revisadas) {
  const app = path.join(raiz, 'src', 'app');
  const revisados = revisadas.reduce((n, c) => n + contar(path.join(app, c)), 0);
  const candidatas = [
    ...subcarpetas(app).filter((c) => !revisadas.includes(c)).map((c) => `src/app/${c}`),
    // Las apps y librerías de un workspace: `projects/` en Angular, las otras dos en Nx.
    ...['projects', 'apps', 'libs'].flatMap((c) => subcarpetas(path.join(raiz, c)).map((s) => `${c}/${s}`)),
  ];
  const afuera = candidatas
    .map((carpeta) => ({ carpeta, archivos: contar(path.join(raiz, carpeta)) }))
    .filter((c) => c.archivos > 0);
  return { revisados, afuera, hayAfuera: afuera.length > 0 };
}
