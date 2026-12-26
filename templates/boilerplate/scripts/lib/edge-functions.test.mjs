/**
 * Pruebas de ARCH-38 y ARCH-54.
 *
 *   node --test scripts/lib/edge-functions.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  importsSharedGuard, usesServerAuth, findUnguardedFunctions, findStaleGuardExemptions, readsUnverifiedToken,
} from './edge-functions.js';

test('ARCH-38: un guard de _shared se reconoce por su nombre', () => {
  assert.equal(importsSharedGuard("import { requireUser } from '../_shared/auth.ts';"), true);
  assert.equal(importsSharedGuard("import { x } from '../_shared/staff-authz.ts';"), true);
  assert.equal(importsSharedGuard("import { cors } from '../_shared/cors.ts';"), false);
});

test('ARCH-38: `withSupabase` cuenta cuando exige una sesión o la clave secreta', () => {
  const con = (llamada, desde = 'npm:@supabase/server@1') => usesServerAuth(`import { withSupabase, createSupabaseContext, verifyAuth } from '${desde}';\n${llamada}`);
  assert.equal(con("export default { fetch: withSupabase({ auth: 'user' }, async (_req, ctx) => Response.json({})) };"), true);
  assert.equal(con("withSupabase({ auth: ['user', 'secret'] }, h)"), true);
  assert.equal(con("withSupabase({ auth: 'secret:cobros', cors: { headers: {} } }, h)"), true);
  assert.equal(con("const { data, error } = await createSupabaseContext(req, { auth: 'user' });"), true);
  assert.equal(con("await verifyAuth(req, { auth: 'user' });", '@supabase/server/core'), true);
  // Sin `auth`, el paquete exige una sesión.
  assert.equal(con("withSupabase({ cors: 'disabled' }, h)"), true);
  assert.equal(con('await createSupabaseContext(req);'), true);
});

test('ARCH-38: lo que deja pasar a cualquiera, o no se puede leer, no cuenta', () => {
  const con = (llamada, desde = 'npm:@supabase/server@1') => usesServerAuth(`import { withSupabase } from '${desde}';\n${llamada}`);
  assert.equal(con("withSupabase({ auth: 'none' }, h)"), false);
  assert.equal(con("withSupabase({ auth: 'publishable' }, h)"), false);
  assert.equal(con("withSupabase({ auth: ['user', 'none'] }, h)"), false);
  assert.equal(con('withSupabase({ auth }, h)'), false);
  assert.equal(con('withSupabase(opciones, h)'), false);
  // Una ruta abierta al lado de una cerrada, un import sin usar, un comentario y un homónimo.
  assert.equal(con("withSupabase({ auth: 'user' }, h); withSupabase({ auth: 'none' }, h);"), false);
  assert.equal(con('Deno.serve(h);'), false);
  assert.equal(con("// withSupabase({ auth: 'user' }, h)\nDeno.serve(h);"), false);
  assert.equal(con("withSupabase({ auth: 'user' }, h)", './propio.ts'), false);
  // El `auth` de adentro del código no es el de la configuración.
  assert.equal(con("withSupabase({ auth: 'none' }, async () => enviar({ auth: 'user' }))"), false);
});

test('ARCH-38: función sin guard, exenta, y exención vencida', () => {
  const fns = [
    { name: 'publica', source: '' },
    { name: 'sin-guard', source: '' },
    { name: 'con-guard', source: "from '../_shared/auth.ts'" },
    { name: 'oficial', source: "import { withSupabase } from 'npm:@supabase/server@1';\nwithSupabase({ auth: 'user' }, h);" },
  ];
  const exempt = { publica: 'formulario público', 'con-guard': 'x', borrada: 'y', oficial: 'z' };
  assert.deepEqual(findUnguardedFunctions(fns, { publica: 'formulario público' }), ['sin-guard']);
  assert.deepEqual(findStaleGuardExemptions(fns, exempt).map((e) => e.name), ['con-guard', 'borrada', 'oficial']);
});

test('ARCH-54: el contenido de un token leído a mano, o con una librería que no lo verifica', () => {
  const casos = [
    "const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));",
    "const part = token.split('.')[1];\nif (!part) return null;\nconst claims = JSON.parse(atob(part));",
    'const [, medio] = jwt.split(".");\nconst texto = new TextDecoder().decode(decodeBase64Url(medio));\nreturn JSON.parse(texto).role;',
    "import { decodeJwt } from 'npm:jose';\nconst { role } = decodeJwt(token);",
    "import { decode } from 'https://deno.land/x/djwt@v3.0.2/mod.ts';\nconst [, claims] = decode(token);",
  ];
  for (const c of casos) assert.equal(readsUnverifiedToken(c), true, c);
});

test('ARCH-54: con la firma verificada, o sin ningún token, no dice nada', () => {
  const casos = [
    "const { data } = await db.auth.getUser(token);\nconst { session_id } = JSON.parse(atob(token.split('.')[1]));",
    "import { jwtVerify, decodeJwt } from 'npm:jose';\nawait jwtVerify(token, claves);\ndecodeJwt(token);",
    // La extensión de un archivo y su contenido en base64: los dos trozos, y ningún token.
    "const ext = nombre.split('.').pop();\nconst bytes = decodeBase64(cuerpo.archivo);\nconst datos = JSON.parse(texto);",
    "const [entero, decimal] = monto.split('.');",
    "// JSON.parse(atob(token.split('.')[1])) no prueba nada\nDeno.serve(h);",
  ];
  for (const c of casos) assert.equal(readsUnverifiedToken(c), false, c);
});
