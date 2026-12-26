/**
 * sql-schema.js — Estado acumulado del esquema desde supabase/migrations/ (spec 0022)
 *
 * Parser por sentencia (regex estructurado, cero dependencias). Filosofía AC7:
 * toda sentencia DDL que no se entienda se registra en warnings y marca la tabla
 * como "parse parcial" — NUNCA se omite en silencio.
 *
 * Además del esquema lee los permisos, que son la mitad de la respuesta a «¿quién puede tocar esto?»:
 * GRANT/REVOKE de tablas, vistas y funciones, con qué permisos corre cada función y cada vista, y qué
 * tablas emiten Realtime. De ahí salen SEC-RLS-04 a 07 y ARCH-49 (sql-permissions.js).
 *
 * Fuera de scope consciente (§4 de la spec): seeds (INSERT/UPDATE/DELETE), triggers, extensiones,
 * COMMENT ON COLUMN.
 */

import fs from 'fs';
import path from 'path';

// ─── Split de sentencias ─────────────────────────────────────────────────────

/**
 * Divide un archivo SQL en sentencias individuales.
 * Protege cuerpos dollar-quoted ($$…$$ / $tag$…$tag$) para que sus ';' internos
 * no rompan el split, y elimina comentarios.
 */
export function splitStatements(sql) {
  // 1. Comentarios PRIMERO: un '$$' o ';' dentro de un comentario desalinearía
  //    el pareo de dollar-quotes (caso real: "-- Usamos $$ para evitar…").
  let masked = sql.replace(/\/\*[\s\S]*?\*\//g, ' ');
  masked = masked
    .split('\n')
    .map(line => {
      // no cortar un -- que esté dentro de un string simple
      let inString = false;
      for (let i = 0; i < line.length - 1; i++) {
        if (line[i] === "'") inString = !inString;
        if (!inString && line[i] === '-' && line[i + 1] === '-') return line.slice(0, i);
      }
      return line;
    })
    .join('\n');

  // 2. Proteger dollar-quoted bodies
  const bodies = [];
  masked = masked.replace(/\$([A-Za-z_]*)\$[\s\S]*?\$\1\$/g, (m) => {
    bodies.push(m);
    return `__DOLLAR_BODY_${bodies.length - 1}__`;
  });

  // 3. Proteger strings simples ('' es el escape SQL) — un ';' interno no debe cortar
  const strings = [];
  masked = masked.replace(/'(?:[^']|'')*'/g, (m) => {
    strings.push(m);
    return `__SQL_STRING_${strings.length - 1}__`;
  });

  // 4. Split por ';' y restaurar strings y bodies
  return masked
    .split(';')
    .map(s => s
      .replace(/__SQL_STRING_(\d+)__/g, (_, i) => strings[+i])
      .replace(/__DOLLAR_BODY_(\d+)__/g, (_, i) => bodies[+i])
      .trim())
    .filter(s => s.length > 0);
}

// ─── Utilidades de parseo ────────────────────────────────────────────────────

/** Divide por comas de nivel superior (respeta paréntesis anidados Y strings). */
function splitTopLevel(str) {
  const parts = [];
  let depth = 0, inString = false, current = '';
  for (const ch of str) {
    if (ch === "'") inString = !inString;
    if (!inString) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { parts.push(current.trim()); current = ''; continue; }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

const ident = (s) => s?.replace(/^(?:public\.)?"?(\w+)"?$/, '$1') ?? null;

/** Un objeto con su esquema opcional. Captura dos grupos: esquema y nombre. */
const Q = String.raw`(?:"?(\w+)"?\s*\.\s*)?"?(\w+)"?`;
const re = (fuente) => new RegExp(fuente, 'i');

/** `public.x` y `x` son lo mismo; lo de otro esquema se nombra entero (`private.x`). */
const clave = (esquema, nombre) =>
  !esquema || esquema.toLowerCase() === 'public' ? nombre : `${esquema}.${nombre}`;

/** ¿Está en `public`, el esquema que expone la API? */
export const enPublic = (nombre) => !nombre.includes('.');

/** Lo que hay entre el paréntesis que abre en `desde` y el que lo cierra, y lo que sigue. */
function parentesis(texto, desde) {
  let nivel = 0, enTexto = false;
  for (let i = desde; i < texto.length; i++) {
    if (texto[i] === "'") enTexto = !enTexto;
    if (enTexto) continue;
    if (texto[i] === '(') nivel++;
    if (texto[i] === ')' && --nivel === 0) return { dentro: texto.slice(desde + 1, i), resto: texto.slice(i + 1) };
  }
  return { dentro: texto.slice(desde + 1), resto: '' };
}

/** Los objetos de una lista `a, public.b, private.c(uuid)`, sin argumentos ni filtros. */
const objetos = (lista) => splitTopLevel(lista)
  .map((o) => o.match(re(`^(?:ONLY\\s+)?${Q}`)))
  .filter(Boolean)
  .map((m) => clave(m[1], m[2]));

const TYPE_RE =
  /^"?(\w+)"?\s+(\w+(?:\s+(?:VARYING|PRECISION|WITH\s+TIME\s+ZONE|WITHOUT\s+TIME\s+ZONE))?(?:\s*\(\s*\d+(?:\s*,\s*\d+)?\s*\))?(?:\[\])?)/i;

function parseColumnDef(def) {
  const m = def.match(TYPE_RE);
  if (!m) return null;
  const [, name, type] = m;
  const rest = def.slice(m[0].length);
  const fkMatch = rest.match(re(`REFERENCES\\s+${Q}\\s*(?:\\(\\s*"?(\\w+)"?\\s*\\))?`));
  const defMatch = rest.match(/DEFAULT\s+((?:[^,\s]|\([^)]*\))+(?:\s*\([^)]*\))?)/i);
  return {
    name,
    type: type.replace(/\s+/g, ' ').toUpperCase(),
    notNull: /\bNOT\s+NULL\b/i.test(rest),
    pk: /\bPRIMARY\s+KEY\b/i.test(rest),
    unique: /\bUNIQUE\b/i.test(rest),
    default: defMatch ? defMatch[1] : null,
    fk: fkMatch ? { table: clave(fkMatch[1], fkMatch[2]), column: fkMatch[3] ?? 'id' } : null,
  };
}

/** Estado vacío. Los tests lo usan igual que parseMigrations(). */
export function newState() {
  return {
    tables: new Map(),
    views: new Map(),      // nombre → { file, materialized, invoker, grants, decidida }
    functions: new Map(),  // nombre → { args, file, definer, searchPath, trigger, abierta, deliberada }
    realtime: { tables: new Set(), all: false },
    // Con qué permisos nace lo que se crea de acá en adelante (ALTER DEFAULT PRIVILEGES).
    porDefecto: { tablas: [], PUBLIC: true, anon: true },
    warnings: [],
  };
}

function newTable() {
  return {
    file: null,           // migración que la crea
    grants: new Map(),    // rol → Set de permisos
    decidida: false,      // algún GRANT o REVOKE la nombra
    columns: new Map(),   // name → col
    tableFks: [],         // FKs de constraints de tabla
    indexes: new Set(),
    policies: new Map(),  // name → { cmd, using, check }
    rls: false,
    description: null,
    parseWarnings: [],
  };
}

// ─── Permisos ────────────────────────────────────────────────────────────────

/** Suma (GRANT) o quita (REVOKE) permisos a una tabla o vista. */
function aplicarPermiso(objeto, dar, permisos, roles) {
  objeto.decidida = true;
  for (const rol of roles) {
    if (!dar) {
      if (permisos.some((p) => /^ALL\b/.test(p))) objeto.grants.delete(rol);
      else for (const p of permisos) objeto.grants.get(rol)?.delete(p);
      continue;
    }
    if (!objeto.grants.has(rol)) objeto.grants.set(rol, new Set());
    for (const p of permisos) objeto.grants.get(rol).add(p);
  }
}

/** Abre o cierra una función a quien la llama por la API. */
function aplicarEjecucion(fn, dar, roles) {
  if (dar) {
    if (roles.some((r) => r === 'anon' || r === 'PUBLIC')) fn.deliberada = true;
    return;
  }
  for (const rol of roles) fn.abierta.delete(rol);
}

/** `WITH (security_invoker = true)`, y las otras formas de decir que sí. */
const conInvoker = (opciones) => {
  const m = opciones.match(/\bsecurity_invoker\b(?:\s*=\s*'?(\w+)'?)?/i);
  return Boolean(m) && !/^(?:false|off|no|0)$/i.test(m[1] ?? 'true');
};

const EN_ESQUEMA = /\bIN\s+SCHEMA\s+([\w\s",]+?)(?=\s+(?:TO|FROM|GRANT|REVOKE)\b|$)/i;

/** GRANT/REVOKE sobre tablas, vistas y funciones, y los permisos por defecto. `true` si lo entendió. */
function aplicarGrant(state, s) {
  const porDefecto = /^ALTER\s+DEFAULT\s+PRIVILEGES\b/i.test(s);
  const m = s.match(/\b(GRANT|REVOKE)\s+(?:GRANT\s+OPTION\s+FOR\s+)?([\s\S]+?)\s+ON\s+([\s\S]+?)\s+(?:TO|FROM)\s+([\s\S]+?)(?:\s+WITH\s+GRANT\s+OPTION|\s+GRANTED\s+BY\s+[\s\S]+|\s+CASCADE|\s+RESTRICT)?$/i);
  if (!m) return false;
  const dar = m[1].toUpperCase() === 'GRANT';
  const permisos = splitTopLevel(m[2]).map((p) => {
    const cols = p.match(/^(\w+)\s*\(([\s\S]*)\)$/);
    return cols ? `${cols[1].toUpperCase()} (${cols[2].replace(/["\s]+/g, ' ').trim()})` : p.replace(/\s+/g, ' ').toUpperCase();
  });
  const roles = m[4].split(',').map((r) => r.trim().replace(/"/g, ''))
    .map((r) => (r.toUpperCase() === 'PUBLIC' ? 'PUBLIC' : r.toLowerCase()));
  const sobre = m[3].trim();
  const esquemas = s.match(EN_ESQUEMA)?.[1].split(',').map((e) => e.trim().replace(/"/g, '').toLowerCase());

  if (porDefecto) {
    if (/^(?:TABLES)\b/i.test(sobre)) {
      if (dar && (!esquemas || esquemas.includes('public'))) state.porDefecto.tablas.push({ permisos, roles });
    } else if (/^(?:FUNCTIONS|ROUTINES)\b/i.test(sobre) && !dar) {
      // A PUBLIC solo se lo quita el permiso global: con IN SCHEMA, Postgres lo acepta y no cambia nada.
      if (roles.includes('PUBLIC') && !esquemas) state.porDefecto.PUBLIC = false;
      if (roles.includes('anon')) state.porDefecto.anon = false;
    }
    return true;
  }

  const deEsquema = sobre.match(/^ALL\s+(TABLES|FUNCTIONS|ROUTINES|PROCEDURES)\s+IN\s+SCHEMA\b/i);
  if (deEsquema) {
    const ahi = (nombre) => (esquemas ?? ['public']).includes(enPublic(nombre) ? 'public' : nombre.split('.')[0].toLowerCase());
    if (/^TABLES$/i.test(deEsquema[1])) {
      for (const mapa of [state.tables, state.views])
        for (const [n, o] of mapa) if (ahi(n)) aplicarPermiso(o, dar, permisos, roles);
    } else {
      for (const [n, f] of state.functions) if (ahi(n)) aplicarEjecucion(f, dar, roles);
    }
    return true;
  }

  const deFuncion = sobre.match(/^(?:FUNCTION|PROCEDURE|ROUTINE)\s+([\s\S]+)$/i);
  if (deFuncion) {
    for (const n of objetos(deFuncion[1])) {
      const fn = state.functions.get(n);
      if (fn) aplicarEjecucion(fn, dar, roles);
    }
    return true;
  }
  // SCHEMA, SEQUENCE, TYPE, DATABASE… no deciden quién lee una tabla.
  if (/^(?:ALL\s+SEQUENCES|SCHEMA|SEQUENCE|DATABASE|TYPE|DOMAIN|LANGUAGE|TABLESPACE|LARGE|PARAMETER|FOREIGN)\b/i.test(sobre)) return true;

  for (const n of objetos(sobre.replace(/^TABLE\s+/i, ''))) {
    const o = state.tables.get(n) ?? state.views.get(n);
    if (o) aplicarPermiso(o, dar, permisos, roles);
  }
  return true;
}

/** Qué tablas emiten cambios: la publicación `supabase_realtime`. */
function aplicarPublicacion(state, s) {
  const m = s.match(/\b(CREATE|ALTER)\s+PUBLICATION\s+"?supabase_realtime"?\s+(?:FOR\s+)?(?:(ADD|DROP|SET)\s+)?([\s\S]+)$/i);
  if (!m) return;
  const accion = (m[2] ?? 'SET').toUpperCase();
  const que = m[3].trim();
  if (/^(?:ALL\s+TABLES|TABLES\s+IN\s+SCHEMA)\b/i.test(que)) { state.realtime.all = accion !== 'DROP'; return; }
  if (!/^TABLE\b/i.test(que)) return;
  const tablas = objetos(que.replace(/^TABLE\s+/i, ''));
  if (accion === 'SET') state.realtime.tables.clear();
  for (const t of tablas) {
    if (accion === 'DROP') state.realtime.tables.delete(t);
    else state.realtime.tables.add(t);
  }
}

const EN_BLOQUE_RE = /\b(?:GRANT|REVOKE|ALTER\s+DEFAULT\s+PRIVILEGES|(?:CREATE|ALTER)\s+PUBLICATION)\b[\s\S]*$/i;

/**
 * A qué objetos les toca un SQL armado en el momento (`EXECUTE format('… %I', t)`): los que el bloque
 * nombra entre comillas (`ARRAY['a', 'b']`, `'{a,b}'`, `'public.a'`). Si no nombra ninguno —recorre el
 * catálogo— le puede tocar a cualquiera de los que ya existen.
 */
function alcanzados(cuerpo, mapas) {
  const nombrados = new Set([...cuerpo.matchAll(/'((?:[^']|'')*)'/g)]
    .flatMap((m) => m[1].match(/\w+(?:\.\w+)?/g) ?? [])
    .map((n) => n.replace(/^public\./i, '')));
  const todos = mapas.flatMap((mapa) => [...mapa]);
  const elegidos = todos.filter(([n]) => nombrados.has(n));
  return elegidos.length > 0 ? elegidos : todos;
}

/** Un `DO $$ … $$`: se leen los permisos y publicaciones de adentro, que es donde se vuelven idempotentes. */
function aplicarBloque(state, s) {
  const cuerpo = s.match(/\$(\w*)\$([\s\S]*)\$\1\$/)?.[2] ?? '';
  for (const interna of splitStatements(cuerpo)) {
    if (/\bEXECUTE\b[\s\S]*\b(?:GRANT|REVOKE)\b/i.test(interna)) {
      for (const [, o] of alcanzados(cuerpo, [state.tables, state.views, state.functions])) {
        if (o.abierta) o.abierta.clear();
        else o.decidida = true;
      }
      continue;
    }
    if (/\bEXECUTE\b[\s\S]*\bsupabase_realtime\b[\s\S]*\bADD\s+TABLE\b/i.test(interna)) {
      for (const [n] of alcanzados(cuerpo, [state.tables])) state.realtime.tables.add(n);
      continue;
    }
    const m = interna.match(EN_BLOQUE_RE)?.[0];
    if (!m) continue;
    if (/PUBLICATION/i.test(m.slice(0, 20))) aplicarPublicacion(state, m);
    else aplicarGrant(state, m);
  }
}

// ─── Reducer de sentencias ───────────────────────────────────────────────────

/** Tipos que se ignoran a propósito (no son esquema o están fuera de scope §4). */
const IGNORED_RE =
  /^(?:INSERT|UPDATE|DELETE|GRANT|REVOKE|DO|SET|BEGIN|COMMIT|SELECT|TRUNCATE|NOTIFY|CREATE\s+EXTENSION|CREATE\s+(?:OR\s+REPLACE\s+)?TRIGGER|DROP\s+TRIGGER|COMMENT\s+ON\s+(?:COLUMN|FUNCTION|POLICY|VIEW|INDEX|SCHEMA|EXTENSION|CONSTRAINT)|ALTER\s+PUBLICATION|CREATE\s+PUBLICATION|ALTER\s+(?:FUNCTION|VIEW|INDEX|SEQUENCE|SCHEMA|DEFAULT\s+PRIVILEGES)|CREATE\s+SEQUENCE|CREATE\s+SCHEMA|CREATE\s+TYPE|ALTER\s+TYPE|DROP\s+TYPE|REINDEX|ANALYZE|VACUUM)\b/i;

export function applyStatement(state, stmt, file) {
  const s = stmt.trim();

  // ── CREATE TABLE ──
  let m = s.match(re(`^CREATE\\s+(?:UNLOGGED\\s+)?TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${Q}\\s*\\(([\\s\\S]*)\\)[^)]*$`));
  if (m) {
    const name = clave(m[1], m[2]);
    if (state.tables.has(name)) return; // idempotencia: primera definición gana (AC-E1)
    const table = newTable();
    table.file = file;
    if (enPublic(name)) for (const { permisos, roles } of state.porDefecto.tablas) aplicarPermiso(table, true, permisos, roles);
    for (const def of splitTopLevel(m[3])) {
      if (/^(?:CONSTRAINT\s+"?\w+"?\s+)?FOREIGN\s+KEY/i.test(def)) {
        const fk = def.match(re(`FOREIGN\\s+KEY\\s*\\(\\s*"?(\\w+)"?\\s*\\)\\s*REFERENCES\\s+${Q}\\s*(?:\\(\\s*"?(\\w+)"?\\s*\\))?`));
        if (fk) table.tableFks.push({ column: fk[1], table: clave(fk[2], fk[3]), refColumn: fk[4] ?? 'id' });
        continue;
      }
      if (/^(?:CONSTRAINT\s+"?\w+"?\s+)?PRIMARY\s+KEY/i.test(def)) {
        const pk = def.match(/PRIMARY\s+KEY\s*\(([^)]*)\)/i);
        if (pk) for (const c of pk[1].split(',')) {
          const col = table.columns.get(ident(c.trim()));
          if (col) col.pk = true;
        }
        continue;
      }
      if (/^(?:CONSTRAINT|UNIQUE|CHECK|EXCLUDE|LIKE)\b/i.test(def)) continue; // metadatos sin columnas
      const col = parseColumnDef(def);
      if (col) table.columns.set(col.name, col);
      else table.parseWarnings.push(`columna no parseada: "${def.slice(0, 60)}" (${file})`);
    }
    state.tables.set(name, table);
    return;
  }

  // ── ALTER TABLE ──
  m = s.match(re(`^ALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?(?:ONLY\\s+)?${Q}\\s+([\\s\\S]*)$`));
  if (m) {
    const name = clave(m[1], m[2]);
    const table = state.tables.get(name);
    if (!table) {
      // `storage.objects`, `auth.users`: tablas de Supabase, no del proyecto.
      if (enPublic(name)) state.warnings.push(`ALTER sobre tabla desconocida '${name}' (${file})`);
      return;
    }
    for (const action of splitTopLevel(m[3])) {
      let a;
      if ((a = action.match(/^ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?([\s\S]+)$/i)) && !/^ADD\s+CONSTRAINT/i.test(action)) {
        const col = parseColumnDef(a[1]);
        if (col) { if (!table.columns.has(col.name)) table.columns.set(col.name, col); }
        else table.parseWarnings.push(`ADD COLUMN no parseado: "${a[1].slice(0, 60)}" (${file})`);
      } else if ((a = action.match(/^DROP\s+COLUMN\s+(?:IF\s+EXISTS\s+)?"?(\w+)"?/i))) {
        table.columns.delete(a[1]);
      } else if ((a = action.match(/^RENAME\s+COLUMN\s+"?(\w+)"?\s+TO\s+"?(\w+)"?/i))) {
        const col = table.columns.get(a[1]);
        if (col) { table.columns.delete(a[1]); col.name = a[2]; table.columns.set(a[2], col); }
      } else if ((a = action.match(/^RENAME\s+TO\s+"?(\w+)"?/i))) {
        state.tables.delete(name);
        state.tables.set(clave(m[1], a[1]), table);
      } else if ((a = action.match(/^SET\s+SCHEMA\s+"?(\w+)"?/i))) {
        state.tables.delete(name);
        state.tables.set(clave(a[1], m[2]), table);
      } else if ((a = action.match(re(`^ADD\\s+CONSTRAINT\\s+"?\\w+"?\\s+FOREIGN\\s+KEY\\s*\\(\\s*"?(\\w+)"?\\s*\\)\\s*REFERENCES\\s+${Q}\\s*(?:\\(\\s*"?(\\w+)"?\\s*\\))?`)))) {
        table.tableFks.push({ column: a[1], table: clave(a[2], a[3]), refColumn: a[4] ?? 'id' });
      } else if (/^ADD\s+CONSTRAINT\b/i.test(action)) {
        // CHECK/UNIQUE constraints: metadatos, no cambian columnas
      } else if (/^ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(action)) {
        table.rls = true;
      } else if (/^(?:DISABLE|FORCE|NO\s+FORCE)\s+ROW\s+LEVEL\s+SECURITY/i.test(action)) {
        if (/^DISABLE/i.test(action)) table.rls = false;
      } else if ((a = action.match(/^ALTER\s+(?:COLUMN\s+)?"?(\w+)"?\s+([\s\S]+)$/i))) {
        const col = table.columns.get(a[1]);
        if (col) {
          let b;
          if ((b = a[2].match(/^(?:SET\s+DATA\s+)?TYPE\s+([\w\s(),]+?)(?:\s+USING[\s\S]*)?$/i))) col.type = b[1].trim().toUpperCase();
          else if ((b = a[2].match(/^SET\s+DEFAULT\s+([\s\S]+)$/i))) col.default = b[1].trim();
          else if (/^DROP\s+DEFAULT/i.test(a[2])) col.default = null;
          else if (/^SET\s+NOT\s+NULL/i.test(a[2])) col.notNull = true;
          else if (/^DROP\s+NOT\s+NULL/i.test(a[2])) col.notNull = false;
          else table.parseWarnings.push(`ALTER COLUMN no entendido: "${action.slice(0, 60)}" (${file})`);
        }
      } else if (/^DROP\s+CONSTRAINT/i.test(action)) {
        // sin efecto en el modelo simplificado
      } else {
        table.parseWarnings.push(`acción ALTER no entendida: "${action.slice(0, 60)}" (${file})`);
      }
    }
    return;
  }

  // ── DROP TABLE ──
  m = s.match(/^DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([\s\S]+?)(?:\s+(?:CASCADE|RESTRICT))?$/i);
  if (m) { for (const n of objetos(m[1])) { state.tables.delete(n); state.realtime.tables.delete(n); } return; }

  // ── CREATE INDEX / DROP INDEX ──
  m = s.match(/^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?\s+ON\s+(?:public\.)?"?(\w+)"?/i);
  if (m) { state.tables.get(m[2])?.indexes.add(m[1]); return; }
  if (/^DROP\s+INDEX\b/i.test(s)) {
    const name = s.match(/"?(\w+)"?\s*$/)?.[1];
    if (name) for (const t of state.tables.values()) t.indexes.delete(name);
    return;
  }

  // ── CREATE POLICY / DROP POLICY ──
  // Policies sobre schemas ajenos (storage.objects, auth.*) — fuera del esquema del app.
  if (/^(?:CREATE|DROP)\s+POLICY\s+(?:"[^"]+"|IF\s+EXISTS\s+"[^"]+"|[^"]+?)\s+ON\s+(?!"?public"?\s*\.)"?\w+"?\s*\./i.test(s)) return;
  m = s.match(/^CREATE\s+POLICY\s+(?:"([^"]+)"|(\w+))\s+ON\s+(?:"?public"?\s*\.\s*)?"?(\w+)"?([\s\S]*)$/i);
  if (m) {
    const table = state.tables.get(m[3]);
    if (!table) { state.warnings.push(`POLICY sobre tabla desconocida '${m[3]}' (${file})`); return; }
    const rest = m[4];
    const cmd = rest.match(/\bFOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\b/i)?.[1]?.toUpperCase() ?? 'ALL';
    const clip = (t) => t ? (t.replace(/\s+/g, ' ').trim().length > 80 ? t.replace(/\s+/g, ' ').trim().slice(0, 77) + '…' : t.replace(/\s+/g, ' ').trim()) : null;
    const using = clip(rest.match(/\bUSING\s*\(([\s\S]*?)\)\s*(?:WITH\s+CHECK|$)/i)?.[1]);
    const check = clip(rest.match(/\bWITH\s+CHECK\s*\(([\s\S]*)\)\s*$/i)?.[1]);
    table.policies.set((m[1] ?? m[2]).trim(), { cmd, using, check });
    return;
  }
  m = s.match(/^DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?(?:"([^"]+)"|(\w+))\s+ON\s+(?:"?public"?\s*\.\s*)?"?(\w+)"?/i);
  if (m) { state.tables.get(m[3])?.policies.delete((m[1] ?? m[2]).trim()); return; }

  // ── FUNCTION ──
  m = s.match(re(`^CREATE\\s+(?:OR\\s+REPLACE\\s+)?FUNCTION\\s+${Q}\\s*\\(`));
  if (m) {
    const name = clave(m[1], m[2]);
    const { dentro, resto } = parentesis(s, m[0].length - 1);
    const opciones = resto.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, ' ').replace(/'(?:[^']|'')*'/g, "''");
    const previa = state.functions.get(name);
    state.functions.set(name, {
      args: dentro.replace(/\s+/g, ' ').trim(),
      file,
      definer: /\bSECURITY\s+DEFINER\b/i.test(opciones),
      searchPath: /\bSET\s+search_path\b/i.test(opciones),
      trigger: /\bRETURNS\s+(?:event_)?trigger\b/i.test(opciones),
      // OR REPLACE conserva los permisos y reemplaza todo lo demás, también el search_path.
      abierta: previa?.abierta ?? new Set(['PUBLIC', 'anon'].filter((r) => state.porDefecto[r])),
      deliberada: previa?.deliberada ?? false,
    });
    return;
  }
  m = s.match(re(`^ALTER\\s+(?:FUNCTION|ROUTINE)\\s+${Q}\\s*(?:\\([^)]*\\))?\\s*([\\s\\S]*)$`));
  if (m) {
    const name = clave(m[1], m[2]);
    const fn = state.functions.get(name);
    if (!fn) return;
    if (/\bSET\s+search_path\b/i.test(m[3])) fn.searchPath = true;
    if (/\bSECURITY\s+(DEFINER|INVOKER)\b/i.test(m[3])) fn.definer = /SECURITY\s+DEFINER/i.test(m[3]);
    const destino = m[3].match(/^(RENAME\s+TO|SET\s+SCHEMA)\s+"?(\w+)"?/i);
    if (destino) {
      state.functions.delete(name);
      state.functions.set(/^RENAME/i.test(destino[1]) ? clave(m[1], destino[2]) : clave(destino[2], m[2]), fn);
    }
    return;
  }
  m = s.match(/^DROP\s+(?:FUNCTION|ROUTINE)\s+(?:IF\s+EXISTS\s+)?([\s\S]+?)(?:\s+(?:CASCADE|RESTRICT))?$/i);
  if (m) { for (const n of objetos(m[1])) state.functions.delete(n); return; }

  // ── VIEW ──
  m = s.match(re(`^CREATE\\s+(?:OR\\s+REPLACE\\s+)?(?:RECURSIVE\\s+)?(MATERIALIZED\\s+)?VIEW\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${Q}([\\s\\S]*?)\\bAS\\b`));
  if (m) {
    const name = clave(m[2], m[3]);
    const previa = state.views.get(name);
    const vista = {
      file,
      materialized: Boolean(m[1]),
      // OR REPLACE sin WITH (security_invoker = true) la pierde: vuelve a correr con su dueño.
      invoker: conInvoker(m[4]),
      grants: previa?.grants ?? new Map(),
      decidida: previa?.decidida ?? false,
    };
    if (!previa && enPublic(name)) for (const { permisos, roles } of state.porDefecto.tablas) aplicarPermiso(vista, true, permisos, roles);
    state.views.set(name, vista);
    return;
  }
  m = s.match(re(`^ALTER\\s+VIEW\\s+(?:IF\\s+EXISTS\\s+)?${Q}\\s+(SET|RESET)\\s*(\\([\\s\\S]*)$`));
  if (m) {
    const vista = state.views.get(clave(m[1], m[2]));
    if (vista && /security_invoker/i.test(m[4])) vista.invoker = m[3].toUpperCase() === 'SET' && conInvoker(m[4]);
    return;
  }
  m = s.match(/^DROP\s+(?:MATERIALIZED\s+)?VIEW\s+(?:IF\s+EXISTS\s+)?([\s\S]+?)(?:\s+(?:CASCADE|RESTRICT))?$/i);
  if (m) { for (const n of objetos(m[1])) state.views.delete(n); return; }

  // ── Permisos y Realtime ──
  if (/^(?:GRANT|REVOKE|ALTER\s+DEFAULT\s+PRIVILEGES)\b/i.test(s)) { aplicarGrant(state, s); return; }
  if (/^(?:CREATE|ALTER)\s+PUBLICATION\b/i.test(s)) { aplicarPublicacion(state, s); return; }
  if (/^DO\b/i.test(s)) { aplicarBloque(state, s); return; }

  // ── COMMENT ON TABLE → descripción ──
  m = s.match(/^COMMENT\s+ON\s+TABLE\s+(?:public\.)?"?(\w+)"?\s+IS\s+'([\s\S]*)'$/i);
  if (m) {
    const t = state.tables.get(m[1]);
    if (t) t.description = m[2].replace(/''/g, "'");
    return;
  }

  // ── Ignorados conscientes ──
  if (IGNORED_RE.test(s)) return;

  // ── AC7: sentencia no entendida ──
  state.warnings.push(`sentencia no entendida en ${file}: "${s.slice(0, 80).replace(/\s+/g, ' ')}"`);
}

// ─── API principal ───────────────────────────────────────────────────────────

export function parseMigrations(dir) {
  const state = newState();
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf-8');
    for (const stmt of splitStatements(sql)) {
      try {
        applyStatement(state, stmt, file);
      } catch (e) {
        state.warnings.push(`excepción parseando ${file}: ${String(e?.message || e)}`);
      }
    }
  }
  return state;
}

const porNombre = (mapa) => [...mapa.entries()].sort((a, b) => a[0].localeCompare(b[0]));

const permisosEnTexto = (t) => (t.grants.size === 0
  ? 'ninguno en las migraciones.'
  : porNombre(t.grants).map(([rol, p]) => `\`${rol}\`: ${[...p].join(', ')}`).join(' · '));

export function renderDatabaseMd(state) {
  const lines = [];
  const tables = [...state.tables.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  lines.push(`## Esquema efectivo (${tables.length} ${tables.length === 1 ? 'tabla' : 'tablas'}, acumulado de las migraciones)\n`);

  for (const [name, t] of tables) {
    const partial = t.parseWarnings.length > 0 ? ' ⚠ parse parcial' : '';
    const rls = t.rls ? '🔒 RLS' : enPublic(name) ? '🔓 sin RLS' : 'fuera de la API';
    lines.push(`### \`${name}\` — ${rls}${partial}\n`);
    if (t.description) lines.push(`> ${t.description}\n`);

    lines.push('| Columna | Tipo | Null | Default | FK |');
    lines.push('|---------|------|------|---------|----|');
    const fkByCol = new Map(t.tableFks.map(fk => [fk.column, fk]));
    for (const col of t.columns.values()) {
      const fk = col.fk ?? fkByCol.get(col.name);
      const fkTxt = fk ? `→ \`${fk.table}.${fk.column ?? fk.refColumn}\`` : '—';
      const flags = [col.pk ? 'PK' : null, col.unique ? 'UQ' : null].filter(Boolean).join(' ');
      lines.push(
        `| \`${col.name}\`${flags ? ` ${flags}` : ''} | ${col.type} | ${col.notNull || col.pk ? 'NO' : 'sí'} | ${col.default ? `\`${col.default}\`` : '—'} | ${fkTxt} |`,
      );
    }
    lines.push('');

    if (t.policies.size > 0) {
      lines.push('**Policies:**\n');
      lines.push('| Policy | Cmd | USING | WITH CHECK |');
      lines.push('|--------|-----|-------|------------|');
      for (const [pName, p] of t.policies) {
        lines.push(`| ${pName} | ${p.cmd} | ${p.using ? `\`${p.using}\`` : '—'} | ${p.check ? `\`${p.check}\`` : '—'} |`);
      }
      lines.push('');
    }
    if (enPublic(name)) lines.push(`**Permisos (GRANT):** ${permisosEnTexto(t)}\n`);
    if (state.realtime.all || state.realtime.tables.has(name)) lines.push('**Realtime:** emite sus cambios.\n');
    if (t.indexes.size > 0) {
      lines.push(`**Índices:** ${[...t.indexes].sort().map(i => `\`${i}\``).join(', ')}\n`);
    }
    for (const w of t.parseWarnings) lines.push(`> ⚠ ${w}`);
    if (t.parseWarnings.length > 0) lines.push('');
  }

  if (state.views.size > 0) {
    lines.push('## Vistas\n');
    lines.push('| Vista | Definida en | Lee con los permisos de |');
    lines.push('|-------|-------------|-------------------------|');
    for (const [v, d] of porNombre(state.views)) lines.push(`| \`${v}\` | \`${d.file}\` | ${d.invoker ? 'quien consulta' : '⚠ su dueño: se salta la RLS'} |`);
    lines.push('');
  }

  if (state.functions.size > 0) {
    lines.push('## Funciones (helpers RLS y lógica de BD)\n');
    lines.push('| Función | Argumentos | Corre con los permisos de |');
    lines.push('|---------|------------|---------------------------|');
    for (const [f, d] of porNombre(state.functions)) lines.push(`| \`${f}\` | \`(${d.args})\` | ${d.definer ? 'su dueño (`SECURITY DEFINER`)' : 'quien la llama'} |`);
    lines.push('');
  }

  if (state.warnings.length > 0) {
    lines.push('## ⚠ Sentencias no parseadas (AC7 — revisar a mano)\n');
    for (const w of state.warnings) lines.push(`- ${w}`);
    lines.push('');
  }

  return lines.join('\n') + '\n';
}
