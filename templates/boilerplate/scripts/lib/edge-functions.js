/**
 * edge-functions.js — ¿Quién llama a esta función del servidor? (ARCH-38 y ARCH-54)
 *
 * Una edge function que usa la clave de servicio se salta la RLS: lo único que separa a una persona de los
 * datos de las demás es lo que la función compruebe. Y su URL es pública: esconder el botón no la cierra.
 *
 *   ARCH-38  edge function que no comprueba a quien la llama
 *   ARCH-54  lee lo que dice un token sin verificar su firma
 *
 * Funciones puras: reciben el texto. El disco lo lee scripts/architect.js.
 */

import { stripComments } from './pattern-guards.js';
import { objetoLiteral } from './sql-permissions.js';

// ── ARCH-38: edge function que no valida a quien la llama ──────────────────────────────────

// Un guard compartido es un módulo de _shared/ cuyo nombre dice lo que hace: auth, authz o guard
// (`_shared/auth.ts`, `_shared/staff-authz.ts`, `_shared/request-guard.ts`). La convención por
// nombre evita que el chequeo tenga que conocer los guards de cada proyecto.
const GUARD_IMPORT_RE = /from\s+['"]\.\.\/_shared\/[\w-]*(?:auth|authz|guard)[\w-]*(?:\.ts)?['"]/i;

/**
 * Importar el guard no prueba que se lo llame, pero una función que ni lo importa seguro no lo
 * usa: es la mitad barata del chequeo.
 */
export const importsSharedGuard = (source) => GUARD_IMPORT_RE.test(source);

// La forma oficial de Supabase: `withSupabase({ auth: 'user' }, …)` contesta 401 antes de llegar al
// código. `verifyAuth` y `createSupabaseContext` reciben el pedido primero y la configuración después.
const SERVER_SDK_RE = /from\s+['"](?:npm:|jsr:)?@supabase\/server(?:@[^'"/]+)?(?:\/[^'"]+)?['"]/;
const SDK_CALL_RE = /\b(?:withSupabase|createSupabaseContext|verifyAuth)\s*\(\s*/g;
const AUTH_MODES_RE = /\b(?:auth|allow)\s*:\s*(\[[^\]]*\]|(['"`])[^'"`]*\2)/;
const CHECKED_MODE_RE = /^(?:user|secret(?::.+)?)$/;

/** Si esta configuración exige una sesión o la clave secreta. Sin `auth`, el paquete asume `'user'`. */
function demandsCredential(config) {
  if (!/\b(?:auth|allow)\b/.test(config)) return true;
  const modes = config.match(AUTH_MODES_RE)?.[1].match(/[^\s,'"`[\]]+/g);
  return Boolean(modes) && modes.every((mode) => CHECKED_MODE_RE.test(mode));
}

/**
 * `@supabase/server` con un modo que comprueba a quien llama. `'none'` no comprueba nada y
 * `'publishable'` acepta la clave que viaja en la app, que tiene cualquiera. Una configuración que no
 * está escrita ahí mismo (una variable) no se puede leer, así que no cuenta.
 */
export function usesServerAuth(source) {
  const code = stripComments(source);
  if (!SERVER_SDK_RE.test(code)) return false;
  const calls = [...code.matchAll(SDK_CALL_RE)].map((m) => {
    const args = code.slice(m.index + m[0].length);
    if (m[0].startsWith('withSupabase')) return args.startsWith('{') && demandsCredential(objetoLiteral(args, 0));
    const rest = args.match(/^[\w.]+\s*(?:\)|,\s*(?=\{))/);
    if (!rest) return false;
    return rest[0].endsWith(')') || demandsCredential(objetoLiteral(args, rest[0].length));
  });
  return calls.length > 0 && calls.every(Boolean);
}

/** La función comprueba a quien llama, con un guard del proyecto o con el paquete de Supabase. */
export const checksCaller = (source) => importsSharedGuard(source) || usesServerAuth(source);

/**
 * @param {{ name: string, source: string }[]} functions index.ts de cada edge function
 * @param {Record<string, string>} exempt función → por qué valida de otra forma o no lo necesita
 */
export function findUnguardedFunctions(functions, exempt = {}) {
  return functions
    .filter((fn) => !checksCaller(fn.source) && !(fn.name in exempt))
    .map((fn) => fn.name);
}

/** Excepciones que ya no aplican: la función pasó a comprobar a quien la llama, o se borró. */
export function findStaleGuardExemptions(functions, exempt = {}) {
  const byName = new Map(functions.map((fn) => [fn.name, fn]));
  return Object.keys(exempt)
    .filter((name) => !byName.has(name) || checksCaller(byName.get(name).source))
    .map((name) => ({
      name,
      reason: byName.has(name) ? 'ya comprueba a quien la llama' : 'ya no existe',
    }));
}

// ── ARCH-54: un token leído sin verificar su firma ─────────────────────────────────────────

// Un token de sesión son tres partes separadas por puntos, y la del medio se lee con base64 y
// JSON.parse, sin ninguna clave. Por eso leerla no prueba nada: cualquiera arma una con
// `"role": "service_role"`.
const SPLIT_RE = /\.split\(\s*(['"`])\.\1\s*\)(?!\s*\.(?:pop|at|slice|map)\b)/g;
const BASE64_RE = /\b(?:atob|decodeBase64(?:Url)?|base64(?:url)?\.decode|Buffer\.from)\s*\(/;
const DECODER_RE = /\b(?:decodeJwt|jwtDecode|jwt_decode)\s*\(|import\s*\{[^}]*\bdecode\b[^}]*\}\s*from\s*['"][^'"]*\bdjwt\b/;
const VERIFIES_RE = /\b(?:getUser|getClaims|jwtVerify|withSupabase|createSupabaseContext|verifyAuth|verifyCredentials|subtle\.verify)\s*\(|import\s*\{[^}]*\bverify\b[^}]*\}\s*from\s*['"][^'"]*\bdjwt\b/;

/**
 * El archivo lee el contenido de un token y en ninguna parte verifica uno.
 *
 * Que `verify_jwt = true` ya lo haya mirado no alcanza: una función a la que llama un cron o un webhook
 * lo lleva en `false`, porque las claves nuevas de Supabase no son un token.
 */
export function readsUnverifiedToken(source) {
  const code = stripComments(source);
  if (VERIFIES_RE.test(code)) return false;
  if (DECODER_RE.test(code)) return true;
  return [...code.matchAll(SPLIT_RE)].some((m) => {
    const cerca = code.slice(Math.max(0, m.index - 120), m.index + 400);
    return BASE64_RE.test(cerca) && /\bJSON\.parse\s*\(/.test(cerca);
  });
}
