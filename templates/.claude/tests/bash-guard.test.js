#!/usr/bin/env node
/**
 * bash-guard.test.js — Contract tests del hook bash-guard
 */

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..', '..');
const HOOK = path.join(RAIZ, '.claude', 'hooks', 'bash-guard.js');

function correr(payload) {
  const input = JSON.stringify(payload);
  const result = spawnSync('node', [HOOK], {
    input,
    encoding: 'utf8',
    env: { ...process.env, TOOL_INPUT: input }
  });
  const salida = result.stdout ? JSON.parse(result.stdout).hookSpecificOutput : {};
  return { exitCode: result.status, stderr: result.stderr || '', decision: salida.permissionDecision, motivo: salida.permissionDecisionReason };
}

/** Corre el hook con el agente parado en `carpeta`, relativa a la raíz del proyecto. */
const runHook = (cmd, carpeta = '.', raiz = RAIZ, modo = 'default') =>
  correr({ cwd: path.resolve(raiz, carpeta), permission_mode: modo, tool_name: 'Bash', tool_input: { command: cmd } });

describe('BASH GUARD — creacion de archivos', () => {
  test('bloquea creacion de .ts via touch', () => {
    const r = runHook('touch src/app/features/dashboard/new.component.ts');
    assert.equal(r.exitCode, 2);
  });

  test('bloquea creacion de .html via touch', () => {
    const r = runHook('touch src/app/shared/components/foo.component.html');
    assert.equal(r.exitCode, 2);
  });

  test('bloquea creacion de .scss via touch', () => {
    const r = runHook('touch src/app/core/styles/foo.scss');
    assert.equal(r.exitCode, 2);
  });

  test('permite comandos ng build', () => {
    const r = runHook('ng build --configuration production');
    assert.ok(r.exitCode !== 2);
  });

  test('permite npm run test', () => {
    const r = runHook('npm run test:ci');
    assert.ok(r.exitCode !== 2);
  });
});

describe('BASH GUARD — redirecciones acotadas', () => {
  const permitidos = [
    'npm run test:ci src/app/foo.spec.ts 2>&1',
    'npx vitest run src/app/features/x/x.component.spec.ts 2>&1 | tail -20',
    'npm run lint:arch 2>&1 && npx vitest run src/app/core/foo.spec.ts',
    'npm run build > /tmp/build.log 2>&1; grep error src/app/app.component.ts',
    'git diff > /tmp/d.patch && cat src/app/app.component.ts',
    'cat src/app/app.component.ts | tee /tmp/copia.txt',
    'echo listo >&2 && ls src/app/shared/foo.component.html',
  ];
  for (const cmd of permitidos) {
    test(`permite: ${cmd}`, () => {
      assert.equal(runHook(cmd).exitCode, 0, runHook(cmd).stderr);
    });
  }

  const bloqueados = [
    'echo "x" > src/app/foo.ts',
    'echo "x" >> src/app/foo.ts',
    'printf x >src/app/shared/a.component.html',
    'cat <<EOF > "src/app/core/b.scss"\nx\nEOF',
    'tee src/app/foo.ts',
    'echo x | tee src/app/foo.ts',
    'echo x | tee -a ./src/app/foo.ts',
    'npm run build 2>&1 && echo x > src/app/foo.ts',
    'echo "select 1" > supabase/migrations/20260101000000_x.sql',
    'echo x | tee supabase/migrations/20260101000000_x.sql',
  ];
  for (const cmd of bloqueados) {
    test(`bloquea: ${cmd.split('\n')[0]}`, () => {
      assert.equal(runHook(cmd).exitCode, 2);
    });
  }
});

describe('BASH GUARD — operaciones destructivas', () => {
  test('bloquea rm -rf en src/app', () => {
    const r = runHook('rm -rf src/app/features/dashboard');
    assert.equal(r.exitCode, 2);
  });

  test('bloquea rm -rf en .claude', () => {
    const r = runHook('rm -rf .claude');
    assert.equal(r.exitCode, 2);
  });
});

// Qué frena y qué no, caso por caso: approval-gate.test.js.
describe('APPROVAL GATE — operaciones DB irreversibles', () => {
  test('bloquea supabase db push', () => {
    const r = runHook('npx supabase db push');
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('APPROVAL GATE'));
  });

  test('bloquea supabase db reset', () => {
    const r = runHook('supabase db reset --linked');
    assert.equal(r.exitCode, 2);
  });

  test('bloquea supabase migration repair', () => {
    const r = runHook('supabase migration repair --status applied 20240101000000');
    assert.equal(r.exitCode, 2);
  });

  test('bloquea supabase link', () => {
    const r = runHook('npx supabase link --project-ref abcdefghijklmnop');
    assert.equal(r.exitCode, 2);
  });

  test('bloquea DROP TABLE via psql', () => {
    const r = runHook(`psql "$DB_URL" -c "DROP TABLE profiles"`);
    assert.equal(r.exitCode, 2);
  });

  test('permite supabase start (no destructivo)', () => {
    const r = runHook('npx supabase start');
    assert.equal(r.exitCode, 0);
  });

  test('permite crear una migracion nueva (solo escribe un archivo)', () => {
    const r = runHook('npx supabase migration new productos_create');
    assert.equal(r.exitCode, 0);
  });

  test('permite generar tipos (read-only)', () => {
    const r = runHook('npx supabase gen types typescript --local');
    assert.equal(r.exitCode, 0);
  });
});

describe('BASH GUARD — bypass de creacion sin redireccion', () => {
  test('bloquea cp hacia src/app', () => {
    const r = runHook('cp /tmp/foo.ts src/app/features/x/x.component.ts');
    assert.equal(r.exitCode, 2);
  });

  test('bloquea mv hacia supabase/migrations', () => {
    const r = runHook('mv /tmp/m.sql supabase/migrations/20240101000000_x.sql');
    assert.equal(r.exitCode, 2);
  });

  test('bloquea ng generate (escribe codigo sin pasar por los guards)', () => {
    const r = runHook('ng generate component features/productos');
    assert.equal(r.exitCode, 2);
  });
});

describe('BASH GUARD — el destino se resuelve contra la carpeta donde corre el comando (HUE-043)', () => {
  test('bloquea un destino escrito completo', () => {
    assert.equal(runHook('cat > src/app/core/x.ts').exitCode, 2);
  });

  test('bloquea un destino relativo a un `cd` de la misma línea', () => {
    assert.equal(runHook('cd src/app && cat > core/x.ts').exitCode, 2);
  });

  test('bloquea un destino relativo a donde ya está parado el agente', () => {
    assert.equal(runHook('cat > core/x.ts', 'src/app').exitCode, 2);
  });

  test('y dice cuál es: en el comando no se ve', () => {
    assert.match(runHook('cat > core/x.ts', 'src/app').stderr, /Destino: src\/app\/core\/x\.ts/);
    assert.match(runHook('rm -rf core', 'src/app').stderr, /directorio critico \(src\/app\/core\)/);
  });

  const bloqueados = [
    ['.', 'cd src/app && echo x | tee core/x.ts'],
    ['src/app', 'echo x | tee -a core/x.ts'],
    ['src/app', 'touch core/x.component.html'],
    ['src/app', 'mv /tmp/x.scss core/x.scss'],
    ['src/app', 'git mv core/a.ts core/b.ts'],
    ['src/app/core', 'cp /tmp/x.ts .'],
    ['.', 'cp /tmp/x.ts src/app/core/'],
    ['supabase', 'cat > migrations/20260101000000_x.sql'],
    ['e2e', 'cat > ../src/app/x.ts'],
    ['.', 'cd src\ncd app\ncat > x.ts'],
    ['.', '(cd e2e && ls); cd src/app; cat > x.ts'],
    ['.', 'if cd src/app; then cat > x.ts; fi'],
    ['.', 'cd "src/app" && cat <<\'EOF\' > "core/x.ts"\nexport {};\nEOF'],
    ['.', 'cat > e2e/x.ts <<\'EOF\'\nit\'s (\nEOF\ncat > src/app/x.ts'],
    ['.', 'cd "$(git rev-parse --show-toplevel)/src/app" && cat > core/x.ts'],
  ];
  for (const [carpeta, cmd] of bloqueados) {
    test(`bloquea, desde ${carpeta}: ${cmd}`, () => {
      assert.equal(runHook(cmd, carpeta).exitCode, 2);
    });
  }

  const permitidos = [
    // Afuera de src/app, el mismo destino no es código de la app.
    ['.', 'cat > core/x.ts'],
    ['e2e', 'cat > x.spec.ts'],
    ['.', 'cd e2e && cat > x.spec.ts'],
    ['src/app', 'cat > ../../e2e/x.spec.ts'],
    ['src/app', 'cat > core/notas.md'],
    // El `cd` ya no rige: era de un subshell, o se volvió.
    ['.', '(cd src/app && npx vitest run core/x.spec.ts) && cat > e2e/x.spec.ts'],
    ['.', 'cd src/app && npx vitest run && cd - && cat > e2e/x.spec.ts'],
    // Leer de src/app y escribir en otro lado.
    ['src/app', 'npx vitest run core/x.spec.ts --reporter=html > ../../tmp/reporte.html 2>&1'],
    ['src/app', 'cp core/x.ts /tmp/'],
    ['src/app', 'tee /tmp/copia.ts < core/x.ts'],
    ['.', 'cp src/app/core/x.ts tmp/x.ts'],
    // No se sabe a dónde va: no se adivina.
    ['src/app', 'cat > "$SALIDA/x.ts"'],
    ['src/app', 'cd "$(mktemp -d)" && cat > x.ts'],
    // Un `>` que no redirige.
    ['src/app', 'grep -rn "=> x.ts" core && echo \'a > b.ts\' # > c.ts'],
    ['src/app', 'git commit -m "$(cat <<\'EOF\'\nfix: a -> b.ts, no \'c > d.html\'\nEOF\n)"'],
  ];
  for (const [carpeta, cmd] of permitidos) {
    test(`permite, desde ${carpeta}: ${cmd}`, () => {
      const r = runHook(cmd, carpeta);
      assert.equal(r.exitCode, 0, r.stderr);
    });
  }
});

describe('BASH GUARD — los borrados y los guardrails, igual (HUE-043)', () => {
  const bloqueados = [
    ['src/app', 'rm -rf core'],
    ['.', 'cd src && rm -rf app'],
    ['supabase', 'rm -Rf migrations'],
    ['.', 'cd .claude && rm -rf hooks'],
    ['.claude', 'rm hooks/bash-guard.js'],
    ['scripts', 'rm architect.js'],
  ];
  for (const [carpeta, cmd] of bloqueados) {
    test(`bloquea, desde ${carpeta}: ${cmd}`, () => {
      assert.equal(runHook(cmd, carpeta).exitCode, 2);
    });
  }

  const permitidos = [
    ['src/app', 'rm -rf ../../dist'],
    ['src/app', 'rm core/x.ts'],
    // Antes, el `rm` «alcanzaba» una ruta de otro comando de la línea.
    ['.', 'rm -rf dist && cd src/app && npx vitest run core/x.spec.ts'],
    ['.', 'rm tmp/x.json; cat .claude/settings.json'],
    ['.', 'rm -rf node_modules/@supabase && npm ci'],
  ];
  for (const [carpeta, cmd] of permitidos) {
    test(`permite, desde ${carpeta}: ${cmd}`, () => {
      const r = runHook(cmd, carpeta);
      assert.equal(r.exitCode, 0, r.stderr);
    });
  }
});

describe('BASH GUARD — cada proyecto se mira desde su raíz', () => {
  let tmp;
  const sembrar = (...ruta) => {
    const dir = path.join(tmp, ...ruta);
    fs.cpSync(path.join(RAIZ, '.claude', 'hooks'), path.join(dir, '.claude', 'hooks'), { recursive: true });
    return dir;
  };
  before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-bash-guard-')); });
  after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  test('un proyecto que vive en /usr/src/app no es todo código de la app', () => {
    const docker = sembrar('usr', 'src', 'app');
    assert.equal(runHook('cat > e2e/x.spec.ts && rm -rf dist', '.', docker).exitCode, 0);
    assert.equal(runHook('cat > core/x.ts', 'src/app', docker).exitCode, 2);
  });

  test('un worktree está adentro de .claude/, y no es el harness', () => {
    const proyecto = sembrar('proyecto');
    const conHarness = sembrar('proyecto', '.claude', 'worktrees', 'con');
    const sinHarness = path.join(proyecto, '.claude', 'worktrees', 'sin');
    for (const w of [conHarness, sinHarness]) {
      assert.equal(runHook('rm -rf dist', '.', w).exitCode, 0);
      assert.equal(runHook('rm -rf src/app/core', '.', w).exitCode, 2);
    }
  });
});

describe('BASH GUARD — lo que no sabe leer lo busca en el texto', () => {
  const bloqueados = [
    'bash -c "cat > src/app/x.ts"',
    'cat > /tmp/gen.sh <<\'EOF\'\ncat > src/app/x.ts\nEOF',
    'sudo cp /tmp/x.ts src/app/x.ts',
    'find /tmp -name x.ts -exec cp {} src/app/x.ts \\;',
    'sudo rm -rf src/app',
  ];
  for (const cmd of bloqueados) {
    test(`bloquea: ${cmd}`, () => assert.equal(runHook(cmd).exitCode, 2));
  }
});

describe('BASH GUARD — cambiar un hook o settings.json se le pregunta a la persona', () => {
  const preguntados = [
    ['.claude', 'echo "{}" > settings.json'],
    ['.', 'cd .claude && echo "{}" > settings.json'],
    ['.', 'echo x | tee .claude/hooks/bash-guard.js'],
    ['.', 'bash -c "echo > .claude/settings.json"'],
    ['.', "sed -i 's/a/b/' .claude/hooks/bash-guard.js"],
  ];
  for (const [carpeta, cmd] of preguntados) {
    test(`pregunta, desde ${carpeta}: ${cmd}`, () => {
      const r = runHook(cmd, carpeta);
      assert.equal(r.exitCode, 0, r.stderr);
      assert.equal(r.decision, 'ask');
    });
    // Ahí la pregunta no llega a la persona: sin esto, el comando corre o lo decide otro.
    for (const modo of ['auto', 'bypassPermissions']) {
      test(`frena, en ${modo}: ${cmd}`, () => {
        const r = runHook(cmd, carpeta, RAIZ, modo);
        assert.equal(r.exitCode, 2);
        assert.match(r.stderr, /Edit o Write/);
      });
    }
  }

  for (const cmd of ['cat .claude/settings.json', "sed -n '1,9p' .claude/hooks/bash-guard.js", 'node --check .claude/hooks/bash-guard.js 2>&1 | head -3', 'cp .claude/settings.json tmp/copia.json']) {
    test(`leerlos no pregunta: ${cmd}`, () => {
      const r = runHook(cmd, '.', RAIZ, 'bypassPermissions');
      assert.equal(r.exitCode, 0, r.stderr);
      assert.equal(r.decision, undefined);
    });
  }

  test('dos motivos en una línea son una sola pregunta', () => {
    const r = runHook('npx supabase db reset && echo "{}" > .claude/settings.json');
    assert.equal(r.decision, 'ask');
    assert.match(r.motivo, /base local/);
    assert.match(r.motivo, /settings\.json/);
  });
});

describe('BASH GUARD — lo que guarda el navegador (HUE-077)', () => {
  // Con `filename`, el servidor de Playwright escribe el resultado donde se le diga dentro del proyecto. Las rutas
  // relativas son desde la raíz, esté donde esté parado el agente.
  const guarda = (filename, tool = 'evaluate') => correr({
    cwd: path.join(RAIZ, '.claude'), permission_mode: 'default', tool_name: `mcp__playwright__browser_${tool}`, tool_input: { function: '() => 1', filename },
  });

  for (const filename of ['src/app/core/x.ts', './src/app/x.component.html', path.join(RAIZ, 'src', 'app', 'x.scss'), 'tmp/../supabase/migrations/1.sql']) {
    test(`no crea código: ${path.basename(filename)}`, () => {
      const r = guarda(filename);
      assert.equal(r.exitCode, 2);
      assert.match(r.stderr, /el navegador[\s\S]*Edit o Write/);
    });
  }

  for (const filename of ['.claude/settings.json', '.claude/settings.local.json', '.claude/hooks/bash-guard.js']) {
    test(`no toca lo que vigila al agente, y no lo pregunta: ${filename}`, () => {
      const r = guarda(filename, 'snapshot');
      assert.equal(r.exitCode, 2);
      assert.match(r.stderr, /Edit o Write/);
    });
  }

  for (const filename of ['tmp/captura.png', 'captura.png', '.playwright-mcp/red.json', undefined]) {
    test(`guarda sin preguntar: ${filename ?? 'sin filename'}`, () => {
      const r = guarda(filename, 'take_screenshot');
      assert.equal(r.exitCode, 0, r.stderr);
      assert.equal(r.decision, undefined);
    });
  }
});

test('si el guard falla al correr no deja pasar el comando: sale en 1, que `onFailure` frena', () => {
  const copia = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-roto-'));
  try {
    fs.cpSync(path.dirname(HOOK), copia, { recursive: true });
    fs.writeFileSync(path.join(copia, 'lib', 'approval-gate.js'), 'module.exports = { motivoDeBloqueo: () => undefined.nada };');
    const r = spawnSync('node', [path.join(copia, 'bash-guard.js')], {
      input: JSON.stringify({ cwd: RAIZ, tool_name: 'Bash', tool_input: { command: 'npx supabase db push' } }), encoding: 'utf8',
    });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /approval-gate\.js/, 'dice qué archivo arreglar');
  } finally { fs.rmSync(copia, { recursive: true, force: true }); }
});

describe('HUE-098 — aprobar una spec desde la terminal también se pregunta', () => {
  const bash = (command, permission_mode = 'default') => correr({ cwd: RAIZ, permission_mode, tool_name: 'Bash', tool_input: { command } });
  const APRUEBAN = [
    "sed -i 's/draft/approved/' specs/specs/0001-x/spec.md",
    "cat > specs/specs/0001-x/spec.md <<'F'\n> **Status:** approved\nF",
    "echo '--bypass apuro' > specs/.active",
    "cd specs && echo '--bypass apuro' > .active",
  ];
  for (const c of APRUEBAN) {
    test(`pregunta: ${c.split('\n')[0]}`, () => assert.equal(bash(c).decision, 'ask'));
    test(`en auto frena: ${c.split('\n')[0]}`, () => assert.equal(bash(c, 'auto').exitCode, 2));
  }
  for (const c of ['echo 0001-x > specs/.active', ': > specs/.active', 'grep -rn approved specs/specs/0001-x/spec.md', "sed -i 's/approved/done/' docs/x.md"]) {
    test(`deja pasar: ${c}`, () => { const r = bash(c); assert.equal(r.exitCode, 0); assert.equal(r.decision, undefined); });
  }
});
