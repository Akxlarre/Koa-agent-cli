/**
 * edge-functions.js — ¿Quién llama a esta función del servidor, y qué puede pedirle? (ARCH-38, 54 y 55)
 *
 * Una edge function que usa la clave de servicio se salta la RLS: lo único que separa a una persona de los
 * datos de las demás es lo que la función compruebe. Y su URL es pública: esconder el botón no la cierra.
 *
 *   ARCH-38  edge function que no comprueba a quien la llama
 *   ARCH-54  lee lo que dice un token sin verificar su firma
 *   ARCH-55  la ruta de un archivo de Storage sale del pedido, sin validar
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
 * Que `verify_jwt = true` ya lo haya mirado no alcanza: Supabase pide `false` en una función que se llama
 * con la clave secreta, y ahí el token no lo miró nadie.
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

// ── ARCH-55: la ruta de un archivo, sacada del pedido ──────────────────────────────────────

// `fetch` acorta los `..` (y los `%2e%2e`) antes de mandar la dirección: `mia/../de-otra/foto` pasa un
// `startsWith('mia/')` y llega como `de-otra/foto`. Con la clave de servicio, Storage la firma o la pisa.
// El nombre de un archivo subido también lo elige quien lo sube.
const SERVICE_KEY_RE = /supabaseAdmin|SERVICE_ROLE|SUPABASE_SECRET_KEY|(?:admin|service)\w*client/i;
const TIPO = String.raw`(?::\s*(?:\{[^{}]*\}|[^=;{]+))?`;
/** Donde se lee el pedido: `await req.json()`, `await req.formData()`, el `body` ya leído o `searchParams.get()`. */
const LECTURA_RE = new RegExp(
  String.raw`\b(?:const|let)\s*(?:\{([^{}]*)\}|(\w+))\s*${TIPO}\s*=\s*(?:\(?\s*await\s+(?:_?req|request|c\.req)\.(?:json|formData)\(\)|(body)\b(?!\s*[.?[(])|([^;\n]*\bsearchParams\.get\())`, 'g');
const ALIAS_RE = new RegExp(String.raw`\b(?:const|let)\s+(\w+)\s*${TIPO}\s*=\s*` + '(`[^`]*`|[^;\\n]+)', 'g');
const STORAGE_CALL_RE = /([\w.)]+)\s*\.storage\s*\.from\([^()]*\)\s*\.(createSignedUrls?|createSignedUploadUrl|upload|update|download|move|copy|remove|getPublicUrl)\s*\(/g;

/** Desde `inicio` hasta la llave que cierra el bloque donde está. */
function restoDelBloque(code, inicio) {
  let nivel = 0;
  for (let i = inicio; i < code.length; i++) {
    if (code[i] === '{') nivel++;
    if (code[i] === '}' && --nivel < 0) return code.slice(inicio, i);
  }
  return code.slice(inicio);
}

/** Los argumentos de la llamada cuyo paréntesis se abrió justo antes de `desde`. */
function argumentos(code, desde) {
  const args = [''];
  for (let i = desde, nivel = 0; i < code.length; i++) {
    if ('([{'.includes(code[i])) nivel++;
    if (')]}'.includes(code[i]) && --nivel < 0) break;
    if (code[i] === ',' && nivel === 0) args.push('');
    else args[args.length - 1] += code[i];
  }
  return args;
}

const campos = (llaves) => llaves.split(',').map((c) => c.split('=')[0].split(':').pop().trim()).filter((c) => /^\w+$/.test(c));
const literal = (nombre) => nombre.replace('.', String.raw`\??\.`);
const todos = (code, patron) => [...code.matchAll(new RegExp(patron, 'g'))].map((m) => m[1]);

/** Los datos que el bloque saca del pedido leído en `lectura`. */
function datosDelPedido(bloque, [, llaves, variable, , deLaUrl]) {
  if (llaves !== undefined) return campos(llaves);
  if (deLaUrl) return [variable];
  return [
    ...todos(bloque, String.raw`\{([^{}]*)\}\s*${TIPO}\s*=\s*${variable}\b(?!\s*[.?[(])`).flatMap(campos),
    ...todos(bloque, String.raw`\b${variable}\??\.(\w+)\b`).map((campo) => `${variable}.${campo}`),
    ...todos(bloque, String.raw`\b(?:const|let)\s+(\w+)\s*${TIPO}\s*=\s*\(?\s*${variable}\.get\(`)
      .map((campo) => (new RegExp(String.raw`\b${campo}\??\.name\b`).test(bloque) ? `${campo}.name` : campo)),
  ];
}

/**
 * La expresión lleva `nombre` tal cual: solo, pegado a otro texto o en un `${}`. Comparado, pasado a una función o
 * limpiado con `.replace(/[^…]/g, …)`, no.
 */
const lleva = (expresion, nombre) => new RegExp(
  String.raw`(?:^|\$\{|\+|\[|,|\?\?|\|\|)\s*(?:String\(\s*)?${literal(nombre)}\b(?!\s*(?:\(|[=!]==?|\?(?![.?])|(?:\.\w+\(\))*\.replace(?:All)?\(\s*/\[\^))`,
).test(expresion.trim());

/** Algo en el bloque decide si `nombre` sirve: una expresión regular entera, un número, una lista o una fila que existe. */
function seValida(code, bloque, nombre) {
  const n = String.raw`\(\s*${literal(nombre)}\b`;
  const entera = String.raw`/\^[^\n]*\$/\w*`;
  return todos(bloque, String.raw`\b(\w+)\.test${n}`).some((regex) => new RegExp(String.raw`\b${regex}\s*=\s*${entera}`).test(code))
    || [
      String.raw`${entera}\.test${n}`,
      String.raw`${literal(nombre)}\.match\(\s*${entera}`,
      String.raw`\b(?:Number(?:\.\w+)?|parseInt)${n}`,
      String.raw`typeof\s+${literal(nombre)}\s*[!=]==?\s*['"]number`,
      String.raw`[\w\])]\.(?:includes|has)${n}`,
      String.raw`\b(?:is|es|assert|valida|validate|check)[A-Z]\w*${n}`,
      String.raw`\.eq\([^,()]+,\s*${literal(nombre)}\b`,
    ].some((patron) => new RegExp(patron).test(bloque));
}

/**
 * Los datos del pedido que llegan a Storage como ruta sin que nadie los valide enteros. Con
 * `ctx.supabase` no cuenta: corre con la sesión de quien llama y decide la policy del bucket.
 *
 * Mira el bloque que lee el pedido. Lo que ese bloque le pasa a otra función no se sigue.
 *
 * @returns {string[]} los nombres, sin repetir
 */
export function requestPathsInStorage(source) {
  const code = stripComments(source);
  if (!SERVICE_KEY_RE.test(code)) return [];
  const encontrados = new Set();
  for (const lectura of code.matchAll(LECTURA_RE)) {
    if (lectura[2] && lectura[3]) continue; // `const datos = body`: lo que se usa es `datos.campo`, y ya viene de otro lado.
    const bloque = restoDelBloque(code, lectura.index + lectura[0].length);
    // La ruta armada con el dato (`carpeta/${token}`) cuenta como si fuera el dato.
    const origen = new Map(datosDelPedido(bloque, lectura).filter((c) => !seValida(code, bloque, c)).map((c) => [c, c]));
    for (const [, alias, valor] of bloque.matchAll(ALIAS_RE)) {
      const de = [...origen.keys()].find((c) => lleva(valor, c));
      if (de && !seValida(code, bloque, alias)) origen.set(alias, origen.get(de));
    }
    for (const llamada of bloque.matchAll(STORAGE_CALL_RE)) {
      if (llamada[1].endsWith('ctx.supabase')) continue;
      const rutas = argumentos(bloque, llamada.index + llamada[0].length).slice(0, /^(?:move|copy)$/.test(llamada[2]) ? 2 : 1);
      for (const [nombre, dato] of origen) if (rutas.some((r) => lleva(r, nombre))) encontrados.add(dato);
    }
  }
  return [...encontrados];
}
