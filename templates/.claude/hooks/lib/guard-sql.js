/**
 * lib/guard-sql.js — Lo que el Architect Guard mira en una migración al escribirla.
 *
 * Emite SQL-01, SEC-RLS-01 a 05 y SEC-RLS-07 (`guard-rules.js` las registra). La 06 —una función de
 * `public` que cualquiera llama— la ve solo `lint:arch`: `CREATE OR REPLACE` conserva los permisos que
 * otra migración ya cerró, y desde un solo archivo no se sabe.
 *
 * Micro-suite: `node --test .claude/tests/guard-sql.test.js`
 */

/** Un comentario suele citar justo el SQL que explica: no crea ni permite nada. */
const sinComentarios = (sql) => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--.*$/gm, '');

const CREA_RE = /^CREATE\s+(?:OR\s+REPLACE\s+|UNLOGGED\s+|RECURSIVE\s+)*(TABLE|FUNCTION|VIEW)\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?(\w+)"?\s*\.\s*)?"?(\w+)"?/i;

/**
 * Las tablas, funciones y vistas que crea un SQL.
 *
 * Los cuerpos `$$…$$` se vacían antes de separar: su `;` y su `SET` no son de la sentencia.
 */
function creadasEn(sql) {
  return sinComentarios(sql).replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "''").split(';')
    .map((s) => s.trim())
    .map((sentencia) => ({ sentencia, m: sentencia.match(CREA_RE) }))
    .filter(({ m }) => m)
    .map(({ sentencia, m }) => {
      const esquema = (m[2] || 'public').toLowerCase();
      return { sentencia, tipo: m[1].toUpperCase(), esquema, nombre: m[3], entero: esquema === 'public' ? m[3] : `${esquema}.${m[3]}` };
    });
}

const nombres = (lista) => lista.map((c) => c.entero).join(', ');

/**
 * @param {{ archivo: string, esNuevo: boolean, nuevo: string, final?: string }} migracion
 *        `nuevo`: lo que se escribe. `final`: la migración entera como queda; el GRANT de una tabla
 *        puede estar lejos del trozo editado.
 * @returns {string[]} una violación por elemento, con su ID adelante
 */
function violacionesSql({ archivo, esNuevo, nuevo, final = nuevo }) {
  const violations = [];

  if (esNuevo && !/^\d{14}_\w+\.sql$/.test(archivo))
    violations.push(
      '[SQL-01] Nombre de migracion invalido. Formato: YYYYMMDDHHMMSS_dominio_tipo_descripcion.sql\n' +
      '     Ejemplo: 20250301120000_auth_create_profiles.sql'
    );

  // Se exige solo a lo que esta escritura crea: una migracion vieja no se rehace por tocarle un comentario.
  const sql = sinComentarios(final);
  const deAhora = new Set(creadasEn(nuevo).map((c) => `${c.tipo} ${c.entero}`));
  const creadas = creadasEn(final).filter((c) => deAhora.has(`${c.tipo} ${c.entero}`));
  // Las de otro esquema (`private.x`) no las expone la API: no llevan RLS ni permisos.
  const tablas = creadas.filter((c) => c.tipo === 'TABLE' && c.esquema === 'public');

  if (tablas.length > 0 && !/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(sql))
    violations.push(
      '[SEC-RLS-03] Toda tabla nueva DEBE tener RLS activado.\n' +
      '     Agrega: ALTER TABLE nombre ENABLE ROW LEVEL SECURITY;'
    );

  // RLS activado sin politicas no es una tabla segura: es una tabla INACCESIBLE. Postgres deniega por
  // defecto, asi que sin al menos una policy nadie puede leerla — ni la app. El fallo aparece en
  // runtime, lejos de aqui, y se suele "arreglar" con una policy permisiva (ver SEC-RLS-02).
  // Una migracion que SOLO agrega politicas a una tabla existente es valida y no entra en este check.
  if (tablas.length > 0 && !/CREATE\s+POLICY/i.test(sql))
    violations.push(
      '[SEC-RLS-01] La migracion crea una tabla pero no define ninguna politica RLS.\n' +
      '     Con RLS activado y cero politicas, Postgres deniega TODO: la tabla queda\n' +
      '     inaccesible incluso para tu propia app.\n' +
      '     Agrega al menos una politica por operacion que necesites:\n' +
      '       CREATE POLICY "tabla_select_own" ON public.tabla\n' +
      '         FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);'
    );

  // En un proyecto nuevo de Supabase una tabla nace sin permisos para la API; en uno viejo, con todos,
  // también para quien no inició sesión. Escrito el REVOKE y el GRANT, los dos se comportan igual.
  const paraTodas = /\bALL\s+TABLES\s+IN\s+SCHEMA\b|\bEXECUTE\b[^;]*\b(?:GRANT|REVOKE)\b/i.test(sql);
  const sinPermiso = paraTodas ? [] : tablas.filter(
    (t) => !new RegExp(`\\b(?:GRANT|REVOKE)\\b[^;]*\\bON\\b[^;]*\\b${t.nombre}\\b`, 'i').test(sql));
  if (sinPermiso.length > 0)
    violations.push(
      '[SEC-RLS-04] Sin permisos explicitos: ' + nombres(sinPermiso) + '.\n' +
      '     Las politicas dicen que filas; el GRANT, si la app puede tocar la tabla. Sin el,\n' +
      '     un proyecto nuevo de Supabase responde 42501 "permission denied for table".\n' +
      '     Cierrala y da solo lo que la app usa:\n' +
      '       REVOKE ALL ON TABLE public.tabla FROM anon, authenticated;\n' +
      '       GRANT SELECT, INSERT, UPDATE ON TABLE public.tabla TO authenticated;\n' +
      '       GRANT ALL ON TABLE public.tabla TO service_role;  -- si la usa una edge function\n' +
      '     Si no la toca nadie por la API, deja solo el REVOKE.'
    );

  // Corre con los permisos de su dueno: si los nombres se resuelven con el search_path de quien la
  // llama, quien la llama elige a que tabla apuntan.
  const sinSearchPath = creadas.filter((c) => c.tipo === 'FUNCTION' &&
    /\bSECURITY\s+DEFINER\b/i.test(c.sentencia) && !/\bSET\s+search_path\b/i.test(c.sentencia) &&
    !new RegExp(`\\bALTER\\s+FUNCTION\\b[^;]*\\b${c.nombre}\\b[^;]*\\bSET\\s+search_path\\b`, 'i').test(sql));
  if (sinSearchPath.length > 0)
    violations.push(
      '[SEC-RLS-05] SECURITY DEFINER sin search_path fijo: ' + nombres(sinSearchPath) + '.\n' +
      '     Agrega SET search_path = \'\' y nombra todo con su esquema (public.tabla).\n' +
      '     CREATE OR REPLACE no lo conserva: hay que repetirlo cada vez.\n' +
      '     Si la usan solo politicas o triggers, creala en el esquema private. En public la\n' +
      '     llama cualquiera, sin iniciar sesion, hasta que hagas\n' +
      '       REVOKE EXECUTE ON FUNCTION public.f(args) FROM PUBLIC, anon;'
    );

  const saltanRls = creadas.filter((c) => c.tipo === 'VIEW' && c.esquema === 'public' &&
    !/\bsecurity_invoker\b(?!\s*=\s*'?(?:false|off|0|no)\b)[\s\S]*?\bAS\b/i.test(c.sentencia) &&
    !new RegExp(`\\bALTER\\s+VIEW\\b[^;]*\\b${c.nombre}\\b[^;]*\\bsecurity_invoker\\b`, 'i').test(sql));
  if (saltanRls.length > 0)
    violations.push(
      '[SEC-RLS-07] Vista que se salta la RLS: ' + nombres(saltanRls) + '.\n' +
      '     Lee con los permisos de quien la creo: devuelve todas las filas aunque la RLS de sus\n' +
      '     tablas las esconda.\n' +
      '       CREATE VIEW public.vista WITH (security_invoker = true) AS …\n' +
      '     CREATE OR REPLACE VIEW no lo conserva: hay que repetirlo cada vez.'
    );

  // `USING (true)` en una policy de escritura deja la tabla abierta a cualquier usuario autenticado.
  // En SELECT puede ser legitimo (una tabla de catalogo publica), por eso solo se bloquea cuando la
  // policy cubre ALL / INSERT / UPDATE / DELETE.
  for (const chunk of sinComentarios(nuevo).split(/CREATE\s+POLICY/i).slice(1)) {
    if (!/\b(?:USING|WITH\s+CHECK)\s*\(\s*true\s*\)/i.test(chunk)) continue;

    const forMatch = chunk.match(/\bFOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\b/i);
    // Sin clausula FOR, Postgres asume ALL — el caso mas permisivo.
    const command = forMatch ? forMatch[1].toUpperCase() : 'ALL';
    if (command === 'SELECT') continue;

    violations.push(
      '[SEC-RLS-02] Politica FOR ' + command + ' con condicion `true`.\n' +
      '     Eso permite a cualquier usuario autenticado escribir sobre cualquier fila.\n' +
      '     Acota la condicion al dueno del dato o al rol correspondiente:\n' +
      '       USING ((SELECT auth.uid()) = user_id)\n' +
      '       USING ((SELECT private.current_user_role()) = \'admin\')\n' +
      '     `USING (true)` solo es defendible en FOR SELECT de una tabla publica.'
    );
    break;
  }

  return violations;
}

module.exports = { violacionesSql, creadasEn, sinComentarios };
