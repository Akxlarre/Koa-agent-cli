/**
 * sql-permissions.js — Lo que una migración deja abierto, o cerrado, sin decirlo.
 *
 * SEC-RLS-01 a 03 miran si hay políticas. Estas miran lo que las rodea, sobre el estado acumulado que
 * arma sql-schema.js:
 *
 *   SEC-RLS-04  tabla o vista de `public` sin ningún GRANT: la app no puede leerla
 *   SEC-RLS-05  función SECURITY DEFINER sin search_path fijo
 *   SEC-RLS-06  función SECURITY DEFINER de `public` que cualquiera llama sin iniciar sesión
 *   SEC-RLS-07  vista de `public` que lee con los permisos de su dueño y se salta la RLS
 *   ARCH-49     canal de Realtime sobre una tabla que no emite cambios
 *
 * La 04 y la 06 no las avisa ni el revisor de Supabase (`supabase issues`).
 */

import { enPublic } from './sql-schema.js';

const version = (archivo) => archivo?.match(/^(\d{14})/)?.[1] ?? '';

/**
 * @param {ReturnType<import('./sql-schema.js').parseMigrations>} state
 * @param {{ after?: string, exempt?: Record<string, string> }} options `after`: última migración
 *        anterior a la regla (vacío = todas). `exempt`: objeto → por qué no le aplica.
 * @returns {{ rule: string, file: string, object: string, message: string }[]}
 */
export function findPermissionGaps(state, { after = '', exempt = {} } = {}) {
  const gaps = [];
  const ver = (rule, object, d, message) => {
    if (object in exempt || !(version(d.file) > after)) return;
    gaps.push({ rule, file: d.file, object, message });
  };

  for (const [nombre, t] of state.tables) {
    if (enPublic(nombre) && !t.decidida)
      ver('SEC-RLS-04', nombre, t, `Ninguna migración da permisos sobre la tabla \`${nombre}\`: en un proyecto nuevo de Supabase la app recibe «permission denied for table ${nombre}» (42501).`);
  }
  for (const [nombre, v] of state.views) {
    if (!enPublic(nombre)) continue;
    if (!v.decidida)
      ver('SEC-RLS-04', nombre, v, `Ninguna migración da permisos sobre la vista \`${nombre}\`: en un proyecto nuevo de Supabase la app recibe «permission denied for view ${nombre}» (42501).`);
    if (!v.materialized && !v.invoker)
      ver('SEC-RLS-07', nombre, v, `La vista \`${nombre}\` lee con los permisos de quien la creó: devuelve todas las filas aunque la RLS de sus tablas las esconda.`);
  }
  for (const [nombre, f] of state.functions) {
    if (!f.definer) continue;
    if (!f.searchPath)
      ver('SEC-RLS-05', nombre, f, `\`${nombre}\` corre con los permisos de su dueño y no fija el search_path: quien la llama decide a qué tablas apuntan sus nombres.`);
    if (enPublic(nombre) && !f.trigger && f.abierta.size > 0 && !f.deliberada)
      ver('SEC-RLS-06', nombre, f, `Cualquiera llama a \`${nombre}\` sin iniciar sesión (POST /rest/v1/rpc/${nombre}), y corre con los permisos de su dueño, que se salta la RLS.`);
  }
  return gaps;
}

/** Excepciones que ya no hacen falta: el objeto se borró o se corrigió. */
export function findStalePermissionExemptions(state, { after = '', exempt = {} } = {}) {
  const conHueco = new Set(findPermissionGaps(state, { after }).map((g) => g.object));
  return Object.keys(exempt).filter((nombre) => !conHueco.has(nombre));
}

/** El objeto literal que empieza en `desde`, con sus llaves anidadas (`${id}` en un filtro). */
export function objetoLiteral(texto, desde) {
  let nivel = 0;
  for (let i = desde; i < texto.length; i++) {
    if (texto[i] === '{') nivel++;
    if (texto[i] === '}' && --nivel === 0) return texto.slice(desde, i + 1);
  }
  return texto.slice(desde);
}

/** Las tablas que un archivo escucha con `postgres_changes`. Un nombre calculado no se puede saber. */
export function realtimeTables(source) {
  const tablas = [];
  for (const m of source.matchAll(/['"`]postgres_changes['"`]\s*,\s*\{/g)) {
    const opciones = objetoLiteral(source, m.index + m[0].length - 1);
    const tabla = opciones.match(/\btable\s*:\s*['"`](\w+)['"`]/)?.[1];
    const esquema = opciones.match(/\bschema\s*:\s*['"`](\w+)['"`]/)?.[1] ?? 'public';
    if (tabla && esquema === 'public') tablas.push(tabla);
  }
  return [...new Set(tablas)];
}

/**
 * Canales sobre tablas que ninguna migración publica en `supabase_realtime`.
 *
 * @param {{ file: string, source: string }[]} sources
 */
export function findUnpublishedRealtimeTables(state, sources) {
  if (state.realtime.all) return [];
  return sources.flatMap(({ file, source }) => realtimeTables(source)
    .filter((tabla) => !state.realtime.tables.has(tabla))
    .map((tabla) => ({ file, tabla })));
}
