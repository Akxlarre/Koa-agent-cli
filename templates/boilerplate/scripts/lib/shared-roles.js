/**
 * shared-roles.js — ARCH-44: rol (Dumb vs Organismo) de los componentes de shared/.
 *
 * `.claude/rules/architecture.md` §Smart vs Dumb distingue por ROL, no por carpeta:
 *   - Dumb presentacional  → no inyecta ningún Facade. Recibe sus datos por input().
 *   - Organismo de dominio → puede inyectar el Facade de SU dominio, nunca uno transversal.
 *
 * La señal de un organismo es que no PUEDE recibir input(): se abre dinámicamente con
 * `LayoutDrawerFacadeService.open()` y no tiene un padre en ningún template que se los pase.
 *
 * El rol NO se infiere del código: se declara en shared-organisms.allowlist.json. Un tag inline
 * se lo auto-otorga cualquiera; una entrada en un archivo de gobierno aparece en el diff y se
 * revisa. Mismo precedente que bento-classes.allowlist.json (ARCH-21).
 *
 * El guard de escritura (.claude/hooks/pre-write-guard.js) lee el MISMO allowlist para no
 * bloquear al organismo declarado. Es CommonJS y no puede importar este módulo, así que solo
 * replica la parte que le toca (organismo sí / no); lo transversal lo juzga el linter.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLOWLIST_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'shared-organisms.allowlist.json',
);

const DEFAULTS = {
  transversalFacades: ['AuthFacade'],
  // Llevan "Facade" en el nombre pero son plomería de UI: abrir un drawer no es leer un dominio.
  uiFacades: ['LayoutDrawerFacadeService'],
};

/**
 * Carga el allowlist. Sin archivo, o si no parsea, NO hay organismos: todo shared/ se trata
 * como Dumb, que es lo más estricto y nunca lo más permisivo.
 */
export function loadOrganismAllowlist(allowlistPath = ALLOWLIST_PATH) {
  try {
    const raw = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
    return {
      organisms: raw.organisms ?? {},
      transversalFacades: raw.transversalFacades ?? DEFAULTS.transversalFacades,
      uiFacades: raw.uiFacades ?? DEFAULTS.uiFacades,
    };
  } catch {
    return { organisms: {}, ...DEFAULTS };
  }
}

/** Ruta POSIX relativa a la raíz, que es como están las claves del allowlist. */
export function normalizeRepoPath(filePath, cwd = process.cwd()) {
  const posix = String(filePath).replace(/\\/g, '/');
  const root = String(cwd).replace(/\\/g, '/').replace(/\/$/, '');
  if (posix.startsWith(`${root}/`)) return posix.slice(root.length + 1);
  return posix.replace(/^\.\//, '');
}

/** ¿Está bajo el alcance de ARCH-44? Solo componentes de shared/. */
export function isSharedComponent(relPath) {
  return /(^|\/)src\/app\/shared\//.test(relPath) && relPath.endsWith('.component.ts');
}

/** Facades inyectados con inject(X), sin la plomería de UI. */
export function findInjectedFacades(content, uiFacades = DEFAULTS.uiFacades) {
  const injected = new Set();
  for (const m of content.matchAll(/inject\s*\(\s*([A-Za-z_$][\w$]*)\s*[),]/g)) {
    if (m[1].includes('Facade') && !uiFacades.includes(m[1])) injected.add(m[1]);
  }
  return [...injected];
}

/**
 * Violaciones de ARCH-44 en un componente de shared/. [] para cualquier archivo fuera de
 * alcance, así el caller no necesita pre-filtrar.
 *
 * @returns {{ type: 'dumb-injects-facade'|'organism-injects-transversal', facade: string }[]}
 */
export function findSharedRoleViolations(content, relPath, allowlist = loadOrganismAllowlist()) {
  if (!isSharedComponent(relPath)) return [];
  const facades = findInjectedFacades(content, allowlist.uiFacades);
  if (facades.length === 0) return [];

  const entry = allowlist.organisms[relPath];
  if (!entry) return facades.map((facade) => ({ type: 'dumb-injects-facade', facade }));

  const waived = entry.allowTransversal ?? [];
  return facades
    .filter((f) => allowlist.transversalFacades.includes(f) && !waived.includes(f))
    .map((facade) => ({ type: 'organism-injects-transversal', facade }));
}

/** Entradas del allowlist cuyo archivo ya no existe: la lista tiene que describir la realidad. */
export function findStaleOrganisms(allowlist, exists) {
  return Object.keys(allowlist.organisms).filter((rel) => !exists(rel)).sort();
}
