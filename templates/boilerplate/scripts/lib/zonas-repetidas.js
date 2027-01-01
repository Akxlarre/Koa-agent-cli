/**
 * Dónde se repiten los arreglos.
 *
 * Un `fix.md` cerrado cuenta qué se rompió una vez. Tres en la misma zona cuentan
 * otra cosa: ahí falta un test, una regla o un cambio de diseño. Cada track se cerraba
 * por separado y nada los miraba juntos (HUE-089).
 *
 * Solo lee y cuenta. Si comparten causa lo decide quien lee los tracks.
 */

/** Con dos puede ser casualidad; esperar a cuatro es arreglar lo mismo una vez más. */
export const MINIMO = 3;

/** Lo que traen las plantillas de `/fix-new` y `/hotfix` cuando nadie lo llenó. */
const DE_PLANTILLA = /^ruta\//;

/**
 * La zona de un archivo. Una feature es una sola aunque se arregle en tres componentes;
 * afuera de `features/` es el archivo, porque `core/facades/` entero no dice nada. Un
 * `.spec.ts` y los `.html`/`.scss` de un componente cuentan con su `.ts`.
 */
export function zonaDe(ruta) {
  const limpia = ruta.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/:\d+(?:[:-]\d+)*$/, '');
  const feature = /^src\/app\/features\/([^/]+)\//.exec(limpia);
  if (feature) return `src/app/features/${feature[1]}`;
  return limpia.replace(/\.spec\.ts$/, '.ts').replace(/\.component\.(?:html|s?css)$/, '.component.ts');
}

/** Los archivos que declara un track: las líneas `- **Archivo:** \`ruta\``. */
export function archivosDe(contenido) {
  return [...contenido.matchAll(/^\s*-\s*\*\*Archivos?:\*\*(.*)$/gm)]
    // Solo la primera ruta: la descripción que sigue puede nombrar otras.
    .map((m) => /`([^`]+)`/.exec(m[1])?.[1])
    .filter((r) => r && !DE_PLANTILLA.test(r));
}

const cerrado = (contenido) => /^>\s*\*{0,2}status:\*{0,2}\s*done\b/im.test(contenido);

/**
 * @param {{ id: string, contenido: string }[]} tracks
 * @returns {{ cerrados: number, sinArchivo: string[], zonas: { zona: string, tracks: string[] }[] }}
 */
export function zonasRepetidas(tracks, minimo = MINIMO) {
  const porZona = new Map();
  const sinArchivo = [];
  const cerrados = tracks.filter((t) => cerrado(t.contenido));

  for (const { id, contenido } of cerrados) {
    const zonas = new Set(archivosDe(contenido).map(zonaDe));
    if (zonas.size === 0) sinArchivo.push(id);
    for (const z of zonas) porZona.set(z, [...(porZona.get(z) ?? []), id]);
  }

  const zonas = [...porZona]
    .filter(([, ids]) => ids.length >= minimo)
    .map(([zona, ids]) => ({ zona, tracks: ids.sort() }))
    .sort((a, b) => b.tracks.length - a.tracks.length || a.zona.localeCompare(b.zona));
  return { cerrados: cerrados.length, sinArchivo, zonas };
}
