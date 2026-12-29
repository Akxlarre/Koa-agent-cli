#!/usr/bin/env node
/**
 * approval-gate.test.js — Qué comandos de base de datos los corre una persona (lib/approval-gate.js)
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOOKS = path.resolve(__dirname, '..', 'hooks');
const { motivoDeBloqueo } = require(path.join(HOOKS, 'lib', 'approval-gate.js'));

const LOS_CORRE_UNA_PERSONA = [
  // Sin vuelta atrás, también en la base local.
  'npx supabase db push', 'npx supabase db push --remote', 'supabase db push --dry-run=false',
  'npx supabase db reset', 'npx supabase@latest db reset --remote', 'npx supabase --workdir api db reset',
  'npx supabase migration down --last 2',
  'npx supabase migration repair --status applied 20240101000000',
  'npx supabase link --project-ref abcdefghijklmnop',
  // Contra la base alojada: la CLI 3 dice --remote; la 2, --linked.
  'npx supabase migration up --remote', 'npx supabase migration up --linked', 'npx supabase migration up --db-url "$URL"',
  'npx supabase migration squash --linked',
  `npx supabase db query --remote "update items set activo = true"`,
  `npx supabase db query "select 1; update items set activo = true" --remote`,
  'npx supabase db query --file arreglo.sql --linked',
  // SQL que borra, con el verbo antes o después de quien lo corre.
  `psql "$DB_URL" -c "DROP TABLE items"`, `echo "delete from items" | psql "$DB_URL"`,
  `npx supabase db query "TRUNCATE items"`, `psql "$DB_URL" <<'SQL'\nALTER TABLE items DROP COLUMN x;\nSQL`,
  // El proyecto alojado, aunque no sea la base.
  'npx supabase config push', 'npx supabase secrets set CLAVE=x', 'npx supabase secrets unset CLAVE',
  'npx supabase backups restore --timestamp 1', 'npx supabase projects delete abc', 'npx supabase branches delete pr-1',
  'npx supabase functions delete enviar', 'npx supabase postgres-config update --config max_connections=10',
  'npx supabase encryption update-root-key', 'npx supabase storage rm -r ss:///fotos',
  // Encadenados y partidos en líneas.
  'npm run build && npx supabase db push', 'npx supabase \\\n  db push',
];

const LOS_CORRE_EL_AGENTE = [
  'npx supabase start', 'npx supabase stop', 'npx supabase status -o env', 'npx supabase migration new items_create',
  'npx supabase migration up', 'npx supabase migration list --remote', 'npx supabase migration squash',
  'npx supabase test db', 'npx supabase db diff', 'npx supabase db diff --linked', 'npx supabase db lint',
  'npx supabase db query "select * from items"', 'npx supabase db query "select 1; select 2" --remote --read-only',
  'npx supabase issues --type security', 'npx supabase gen types typescript --local > tipos.ts',
  'npx supabase functions serve', 'npx supabase functions deploy enviar', 'npx supabase secrets list',
  'npx supabase storage rm ss:///fotos/a.png --local', 'psql "$DB_URL" -c "select 1"',
  'cat docs/supabase/link.md', 'ls supabase && cat enlace/link.md', 'npm install -D supabase@^3',
];

describe('lo corre una persona', () => {
  for (const c of LOS_CORRE_UNA_PERSONA) {
    test(c.split('\n')[0], () => {
      const m = motivoDeBloqueo(c);
      assert.ok(m, 'pasó');
      assert.ok(m.msg && m.why);
      assert.equal(m.script, null);
    });
  }
});

describe('lo corre el agente', () => {
  for (const c of LOS_CORRE_EL_AGENTE) test(c, () => assert.equal(motivoDeBloqueo(c), null));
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
      assert.equal(r.status, 2);
      assert.match(r.stderr, /Comando: npm run supabase:reset\nCorre: supabase db reset\n/);
      assert.match(r.stderr, /supabase migration up/, 'dice cómo probarla sin permiso');
    } finally {
      fs.rmSync(proyecto, { recursive: true, force: true });
    }
  });

  test('un comando directo no lleva la línea «Corre»', () => {
    const r = correr('npx supabase db push', os.tmpdir());
    assert.equal(r.status, 2);
    assert.doesNotMatch(r.stderr, /^Corre:/m);
  });
});
