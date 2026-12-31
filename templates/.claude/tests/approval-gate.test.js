#!/usr/bin/env node
/**
 * approval-gate.test.js — Qué comandos de base de datos los corre una persona y cuáles se preguntan
 * (lib/approval-gate.js)
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOOKS = path.resolve(__dirname, '..', 'hooks');
const { motivoDeBloqueo, motivoDeMcp } = require(path.join(HOOKS, 'lib', 'approval-gate.js'));

const LOS_CORRE_UNA_PERSONA = [
  'npx supabase db push', 'npx supabase db push --remote', 'supabase db push --dry-run=false',
  'npx supabase@latest db reset --remote', 'npx supabase db reset --linked', 'npx supabase migration down --linked',
  'npx supabase migration repair --status applied 20240101000000',
  'npx supabase link --project-ref abcdefghijklmnop',
  // Contra la base alojada: la CLI 3 dice --remote; la 2, --linked.
  'npx supabase migration up --remote', 'npx supabase migration up --linked', 'npx supabase migration up --db-url "$URL"',
  'npx supabase migration squash --linked',
  `npx supabase db query --remote "update items set activo = true"`,
  `npx supabase db query "select 1; update items set activo = true" --remote`,
  'npx supabase db query --file arreglo.sql --linked',
  // SQL que borra en una base que no se ve cuál es, con el verbo antes o después de quien lo corre.
  `psql "$DB_URL" -c "DROP TABLE items"`, `echo "delete from items" | psql "$DB_URL"`,
  `cat <<'SQL' | psql "$DB_URL"\nDROP TABLE items;\nSQL`, `psql "$DB_URL" <<'SQL'\nALTER TABLE items DROP COLUMN x;\nSQL`,
  // El proyecto alojado, aunque no sea la base.
  'npx supabase config push', 'npx supabase secrets set CLAVE=x', 'npx supabase secrets unset CLAVE',
  'npx supabase backups restore --timestamp 1', 'npx supabase projects delete abc', 'npx supabase branches delete pr-1',
  'npx supabase functions delete enviar', 'npx supabase postgres-config update --config max_connections=10',
  'npx supabase encryption update-root-key', 'npx supabase storage rm -r ss:///fotos',
  // Encadenados y partidos en líneas.
  'npm run build && npx supabase db push', 'npx supabase \\\n  db push', 'if true; then npx supabase db push; fi',
  'npx supabase db push --help; npx supabase db push', 'npx supabase db reset && npx supabase db push',
  // Desde otro programa.
  'bash -c "npx supabase db push"', `bash <<'EOF'\nnpx supabase db push\nEOF`, 'echo "npx supabase db push" | bash',
  'timeout 60 npx supabase db push', `node -e "require('child_process').execSync('npx supabase db push')"`,
  // Escrito antes, en la misma línea, a un archivo o a una variable.
  `cat > a.sql <<'EOF'\nDROP TABLE x;\nEOF\npsql "$DB_URL" -f a.sql`, `echo "DROP TABLE x" > a.sql; psql "$DB_URL" -f a.sql`,
  `cat > r.sh <<'EOF'\nnpx supabase db push\nEOF\nchmod +x r.sh && ./r.sh`, `Q="drop table x"; psql "$DB_URL" -c "$Q"`,
  // Los otros programas de Postgres, y la API que usa la CLI por debajo.
  'pg_restore -d "$DB_URL" copia.dump', 'dropdb "$DB_URL"',
  'curl -X POST https://api.supabase.com/v1/projects/abc/database/query -d @q.json', 'curl -XDELETE https://api.supabase.com/v1/projects/abc',
];

/** Borra, pero en la base local: se rehace con las migraciones y el seed. */
const SE_PREGUNTAN = [
  'npx supabase db reset', 'npx supabase --workdir api db reset', 'npx supabase db reset 2>&1 | tail -3',
  'npx supabase migration down --last 2', `npx supabase db query "TRUNCATE items"`,
  `docker exec supabase_db_x psql -U postgres -c "delete from items"`, 'psql -h localhost -c "truncate items"',
  `cat > limpiar.js <<'EOF'\nrequire('child_process').execSync('docker exec db psql -c "delete from x"')\nEOF\nnode limpiar.js`,
  'pg_restore -h localhost -d postgres --clean copia.dump', 'dropdb -h localhost prueba',
];

const LOS_CORRE_EL_AGENTE = [
  'npx supabase start', 'npx supabase stop', 'npx supabase status -o env', 'npx supabase migration new items_create',
  'npx supabase migration up', 'npx supabase migration list --remote', 'npx supabase migration squash',
  'npx supabase test db', 'npx supabase db diff', 'npx supabase db diff --linked', 'npx supabase db lint',
  'npx supabase db query "select * from items"', 'npx supabase db query "select 1; select 2" --remote --read-only',
  'npx supabase issues --type security', 'npx supabase gen types typescript --local > tipos.ts',
  'npx supabase functions serve', 'npx supabase functions deploy enviar', 'npx supabase secrets list',
  'npx supabase storage rm ss:///fotos/a.png --local', 'psql "$DB_URL" -c "select 1"',
  'pg_restore copia.dump > copia.sql', 'pg_dump "$DB_URL" > copia.sql', 'curl https://api.supabase.com/v1/projects -H "Authorization: x"',
  'cat docs/supabase/link.md', 'ls supabase && cat enlace/link.md', 'npm install -D supabase@^3',
  // Nombrar un comando no es correrlo.
  'npx supabase db push --help | grep -i seed', 'npx supabase db reset -h', 'grep -rn "supabase db push" docs/',
  'git commit -m "docs: npx supabase db reset"', 'echo "falta: npx supabase db push" >> README.md',
  `git commit -m "$(cat <<'EOF'\nfix: x\n\nNo corre npx supabase db push.\nEOF\n)"`,
  `cat >> README.md <<'EOF'\nnpx supabase db reset\nEOF\nnpx prettier --check README.md`,
  `python3 - <<'EOF'\nt = t.replace('npx supabase db reset', 'x')\nEOF`,
  `cat > supabase/tests/a.test.sql <<'EOF'\nBEGIN; DELETE FROM x; ROLLBACK;\nEOF\nnpx supabase test db`,
];

describe('lo corre una persona', () => {
  for (const c of LOS_CORRE_UNA_PERSONA) {
    test(c.split('\n')[0], () => {
      const m = motivoDeBloqueo(c);
      assert.ok(m, 'pasó');
      assert.ok(m.msg && m.why);
      assert.equal(m.script, null);
      assert.equal(m.pregunta, false);
    });
  }
});

describe('se le pregunta a la persona', () => {
  for (const c of SE_PREGUNTAN) test(c.split('\n')[0], () => assert.equal(motivoDeBloqueo(c)?.pregunta, true));
});

describe('lo corre el agente', () => {
  for (const c of LOS_CORRE_EL_AGENTE) test(c.split('\n')[0], () => assert.equal(motivoDeBloqueo(c), null));
});

describe('un script de npm se juzga por lo que corre', () => {
  const scripts = {
    'supabase:start': 'supabase start',
    'supabase:reset': 'supabase db reset',
    'supabase:up': 'supabase migration up',
    publicar: 'npm run build && npm run base',
    base: 'supabase db push',
    build: 'ng build',
    deploy: 'ng deploy',
    predeploy: 'supabase db push',
    a: 'npm run b', b: 'npm run a',
  };

  for (const c of [
    'npm run supabase:reset', 'pnpm supabase:reset', 'yarn supabase:reset', 'bun run supabase:reset',
    'npm run -s supabase:reset', 'npm run build\nnpm run supabase:reset', 'node --run supabase:reset',
    'npm run publicar', 'npm run deploy', 'npm run supabase:up -- --remote',
  ]) {
    test(`bloquea: ${c.replace('\n', ' ⏎ ')}`, () => {
      assert.match(motivoDeBloqueo(c, scripts)?.script ?? '', /^supabase (?:db|migration)/);
    });
  }

  for (const c of ['npm run supabase:start', 'npm run supabase:up', 'npm run build', 'npm run no-existe', 'npm run a', 'npm test'])
    test(`permite: ${c}`, () => assert.equal(motivoDeBloqueo(c, scripts), null));
});

// Escribir el archivo con Write y correrlo después separa lo que borra del comando que lo corre.
describe('un archivo se juzga por lo que tiene adentro', () => {
  const con = (archivos, comando) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-gate-'));
    try {
      for (const [f, texto] of Object.entries(archivos)) fs.writeFileSync(path.join(dir, f), texto);
      const m = motivoDeBloqueo(comando, {}, dir);
      return !m ? 'pasa' : m.pregunta ? 'pregunta' : 'persona';
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
  const borra = { 'a.sql': 'DROP TABLE items;' };

  for (const c of ['psql "$DB_URL" -f a.sql', 'psql "$DB_URL" < a.sql', 'cat a.sql | psql "$DB_URL"', 'npx supabase db query --linked --file=a.sql'])
    test(`lo corre una persona: ${c}`, () => assert.equal(con(borra, c), 'persona'));
  test('en la base local se pregunta', () => assert.equal(con(borra, 'docker exec -i db psql -U postgres < a.sql'), 'pregunta'));
  test('un texto o un comentario no borran nada', () =>
    assert.equal(con({ 'a.sql': "select 'DROP TABLE x'; -- DELETE FROM x" }, 'psql "$DB_URL" -f a.sql'), 'pasa'));
  test('si no está, no hay nada que mirar', () => assert.equal(con({}, 'psql "$DB_URL" -f a.sql'), 'pasa'));

  const sube = { 'subir.sh': '#!/bin/sh\nnpx supabase db push\n' };
  for (const c of ['bash subir.sh', './subir.sh', '. subir.sh']) test(`lo corre una persona: ${c}`, () => assert.equal(con(sube, c), 'persona'));
  test('leerlo no es correrlo', () => assert.equal(con(sube, 'cat subir.sh && git add subir.sh'), 'pasa'));
  test('dos que se llaman entre sí', () =>
    assert.equal(con({ 'a.sh': 'bash b.sh', 'b.sh': 'bash a.sh\nnpx supabase db reset' }, 'bash a.sh'), 'pregunta'));
});

describe('las herramientas MCP de Supabase', () => {
  const sql = (query) => ['mcp__supabase__execute_sql', { query }];
  for (const [h, e] of [
    sql('DELETE FROM items'), sql('with x as (delete from a returning *) select * from x'), sql('DO $$ begin perform 1; end $$'),
    ['mcp__claude_ai_Supabase__apply_migration', { query: 'select 1' }], ['mcp__Supabase__reset_branch', {}],
  ]) test(`lo corre una persona: ${h} ${e.query ?? ''}`, () => assert.equal(motivoDeMcp(h, e)?.pregunta, false));

  for (const [h, e] of [
    sql("select updated_at from pg_policies where cmd = 'DELETE' -- update"), ['mcp__supabase__list_tables'],
    ['mcp__supabase__execute_sql'], ['mcp__otro__execute_sql', { query: 'DELETE FROM items' }],
  ]) test(`lo corre el agente: ${h} ${e?.query ?? ''}`, () => assert.equal(motivoDeMcp(h, e), null));

  // Preguntar no alcanza: en `auto` y `bypassPermissions` la pregunta no llega, y esto escribe en la base alojada.
  test('lo corre una persona: un cuaderno guardado, porque su SQL no viene en el pedido', () => {
    const motivo = motivoDeMcp('mcp__claude_ai_Supabase__run_notebook', { notebook_id: 'x' });
    assert.equal(motivo?.pregunta, false);
    assert.match(motivo.why, /execute_sql/, 'dice cómo leer sin permiso');
  });
});

describe('el hook', () => {
  const correr = (command, cwd) => spawnSync('node', [path.join(HOOKS, 'bash-guard.js')], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd }), encoding: 'utf8', cwd,
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
  });

  test('lee los scripts del proyecto y dice qué corre cada uno', () => {
    const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-gate-'));
    try {
      const sinArchivo = correr('npm run supabase:reset', proyecto);
      assert.equal(sinArchivo.status, 0, 'sin package.json no hay script que mirar');

      fs.writeFileSync(path.join(proyecto, 'package.json'), JSON.stringify({ scripts: { 'supabase:reset': 'supabase db reset' } }));
      const r = correr('npm run supabase:reset', proyecto);
      assert.equal(r.status, 0, r.stderr);
      const { permissionDecision, permissionDecisionReason } = JSON.parse(r.stdout).hookSpecificOutput;
      assert.equal(permissionDecision, 'ask');
      assert.match(permissionDecisionReason, /base local.*Corre: supabase db reset/);

      fs.writeFileSync(path.join(proyecto, 'package.json'), JSON.stringify({ scripts: { publicar: 'supabase db push' } }));
      const p = correr('npm run publicar', proyecto);
      assert.equal(p.status, 2);
      assert.match(p.stderr, /Comando: npm run publicar\nCorre: supabase db push\n/);
      assert.match(p.stderr, /supabase migration up/, 'dice cómo probarla sin permiso');
    } finally {
      fs.rmSync(proyecto, { recursive: true, force: true });
    }
  });

  test('mira también las herramientas MCP', () => {
    const mcp = (query) => spawnSync('node', [path.join(HOOKS, 'bash-guard.js')], { encoding: 'utf8', input: JSON.stringify({
      cwd: os.tmpdir(), tool_name: 'mcp__supabase__execute_sql', tool_input: { query } }) });
    assert.equal(mcp('select 1').status, 0);
    const r = mcp('DELETE FROM items');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Comando: mcp__supabase__execute_sql DELETE FROM items\n/);
  });

  test('un comando directo no lleva la línea «Corre»', () => {
    const r = correr('npx supabase db push', os.tmpdir());
    assert.equal(r.status, 2);
    assert.doesNotMatch(r.stderr, /^Corre:/m);
  });
});
