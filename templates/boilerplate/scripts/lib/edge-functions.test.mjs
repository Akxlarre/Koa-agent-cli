/**
 * Pruebas de ARCH-38, ARCH-54 y ARCH-55.
 *
 *   node --test scripts/lib/edge-functions.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  importsSharedGuard, usesServerAuth, findUnguardedFunctions, findStaleGuardExemptions, readsUnverifiedToken,
  requestPathsInStorage,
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

/** Una función que lee el pedido y usa la clave de servicio, con `cuerpo` adentro. */
const funcion = (cuerpo) => `export default { fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {\n${cuerpo}\n}) };`;
const firma = (ruta) => `return Response.json(await ctx.supabaseAdmin.storage.from('documentos').createSignedUrl(${ruta}, 60));`;

test('ARCH-55: un dato del pedido que llega a Storage como ruta', () => {
  const casos = [
    // Un `startsWith` o un `includes('..')` no lo detienen: `%2e%2e` también sube de carpeta.
    [`const { ruta } = await req.json();\nif (!ruta.startsWith(\`fotos/\${ctx.userClaims.id}/\`)) return no();\n${firma('ruta')}`, ['ruta']],
    [`const { ruta } = await req.json();\nif (ruta.includes('..')) return no();\n${firma('ruta')}`, ['ruta']],
    // Armada con el dato adentro, y el archivo que se pisa.
    ["const { token } = await req.json();\nconst destino = `previas/${token}/contrato.pdf`;\nawait ctx.supabaseAdmin.storage\n  .from('documentos')\n  .upload(destino, pdf, { upsert: true });", ['token']],
    // Con tipo, con otro nombre, sin separar los campos, y las dos puntas de un `move`.
    [`const { path: origen = '' }: { path?: string } = await req.json();\n${firma('origen')}`, ['origen']],
    [`const datos = await req.json();\n${firma('datos.ruta')}`, ['datos.ruta']],
    [`const datos = await req.json();\nconst { ruta } = datos;\n${firma('ruta')}`, ['ruta']],
    ["const { a, b } = await req.json();\nawait ctx.supabaseAdmin.storage.from('x').move('entrada/' + a, b);", ['a', 'b']],
    ["const { rutas } = await req.json();\nawait ctx.supabaseAdmin.storage.from('x').remove([...rutas, rutas]);", ['rutas']],
    // El nombre de un archivo subido lo elige quien lo sube, y mirar su tipo no lo valida.
    ["const form = await req.formData();\nconst file = form.get('file') as File;\nif (!TIPOS.includes(file.type)) return no();\nawait ctx.supabaseAdmin.storage.from('x').upload(`${ctx.userClaims.id}/${file.name}`, file);", ['file.name']],
    ["const form = await req.formData();\nconst file = form.get('file') as File;\nconst ext = file.name.split('.').pop();\nawait ctx.supabaseAdmin.storage.from('x').upload(`${ctx.userClaims.id}/foto.${ext}`, file);", ['file.name']],
    // La dirección de la función.
    [`const ruta = new URL(req.url).searchParams.get('ruta') ?? '';\n${firma('ruta')}`, ['ruta']],
    [`const { searchParams } = new URL(req.url);\nconst ruta = searchParams.get('ruta');\n${firma('`fotos/${ruta}`')}`, ['ruta']],
    // Una expresión regular a medias deja pasar el resto.
    [`const { ruta } = await req.json();\nif (!/^fotos/.test(ruta)) return no();\n${firma('ruta')}`, ['ruta']],
  ];
  for (const [cuerpo, esperado] of casos) assert.deepEqual(requestPathsInStorage(funcion(cuerpo)), esperado, cuerpo);
  // El cliente que arma `_shared/`.
  assert.deepEqual(requestPathsInStorage("import { adminClient } from '../_shared/clientes.ts';\nDeno.serve(async (req) => {\n  const { ruta } = await req.json();\n  return adminClient().storage.from('x').download(ruta);\n});"), ['ruta']);
  // La función que recibe el cuerpo ya leído, con el cliente armado a mano.
  assert.deepEqual(requestPathsInStorage(`const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
async function previa(db, body) {\n  const { ruta } = body;\n  return db.storage.from('documentos').createSignedUrl(ruta, 60);\n}`), ['ruta']);
});

test('ARCH-55: con la ruta validada entera, o armada por la función, no dice nada', () => {
  const casos = [
    `const { token } = await req.json();\nif (!/^[\\w-]+$/.test(token)) return no();\n${firma('`fotos/${token}`')}`,
    `const { token } = await req.json();\nconst TOKEN_RE = /^[\\w-]+$/;\nif (!TOKEN_RE.test(token)) return no();\n${firma('`fotos/${token}`')}`,
    `const { orden } = await req.json();\nif (!Number.isInteger(orden)) return no();\n${firma('`fotos/${orden}.jpg`')}`,
    `const { tipo } = await req.json();\nif (!TIPOS.includes(tipo)) return no();\n${firma('`plantillas/${tipo}.pdf`')}`,
    // La fila existe y la ruta sale de ella, o de un id que la base encontró.
    `const { pedido_id } = await req.json();\nconst { data } = await ctx.supabase.from('pedidos').select('pdf').eq('id', pedido_id).single();\n${firma('data.pdf')}`,
    `const { pedido_id } = await req.json();\nawait ctx.supabase.from('pedidos').select('id').eq('id', pedido_id).single();\n${firma('`pedidos/${pedido_id}.pdf`')}`,
    // Un dato que solo se compara no viaja en la ruta.
    `const { version } = await req.json();\nconst tamano = version === 'larga' ? 'a4' : 'a5';\n${firma('`plantillas/${tamano}.pdf`')}`,
    // Un nombre limpio, una extensión de una lista, y un id propio en lugar del nombre.
    "const form = await req.formData();\nconst file = form.get('file') as File;\nawait ctx.supabaseAdmin.storage.from('x').upload(`${ctx.userClaims.id}/${file.name.replace(/[^\\w.-]/g, '_')}`, file);",
    "const form = await req.formData();\nconst file = form.get('file') as File;\nconst ext = file.name.split('.').pop();\nif (!['jpg', 'png'].includes(ext)) return no();\nawait ctx.supabaseAdmin.storage.from('x').upload(`${ctx.userClaims.id}/foto.${ext}`, file);",
    "const form = await req.formData();\nconst file = form.get('file') as File;\nawait ctx.supabaseAdmin.storage.from('x').upload(`${ctx.userClaims.id}/${crypto.randomUUID()}`, file, { contentType: file.type });",
    // El contenido del archivo sí viene del pedido.
    "const { foto } = await req.json();\nawait ctx.supabaseAdmin.storage.from('fotos').upload(`${ctx.userClaims.id}/perfil.jpg`, decodeBase64(foto));",
    // Con la sesión de quien llama decide la RLS, aunque al lado se use la clave de servicio.
    "const { ruta } = await req.json();\nawait ctx.supabaseAdmin.from('x').select('id');\nreturn Response.json(await ctx.supabase.storage.from('documentos').createSignedUrl(ruta, 60));",
    `const { ruta } = await req.json();\n// ${firma('ruta')}`,
  ];
  for (const cuerpo of casos) assert.deepEqual(requestPathsInStorage(funcion(cuerpo)), [], cuerpo);
  // La respuesta de otro servidor no es el pedido, y sin clave de servicio decide la RLS.
  assert.deepEqual(requestPathsInStorage(funcion(`const { ruta } = await respuesta.json();\n${firma('ruta')}`)), []);
  assert.deepEqual(requestPathsInStorage("const { ruta } = await req.json();\ndb.storage.from('x').createSignedUrl(ruta, 60);"), []);
});
