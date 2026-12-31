/**
 * Puente de Antigravity (templates/adapters/antigravity/scripts/antigravity-bridge.cjs).
 *
 * Los unitarios prueban la traducción, y que cada hook de settings.json se lea como lo lee Claude Code: lo que esperan
 * esas tablas se midió con Claude Code 2.1.358 y hooks que anotaban si corrían. Los de integración arman un proyecto con
 * el `.claude/` REAL del payload y corren el puente como lo correría Antigravity: si el puente deja de llegar a un
 * guard, el agente escribe sin él y nada avisa, así que lo que se prueba es que el guard de verdad responda.
 *
 * `node --test test/antigravity-bridge.test.mjs`
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as esperar } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = path.join(RAIZ, 'templates');
const ADAPTER = path.join(TEMPLATES, 'adapters', 'antigravity');
const BRIDGE = path.join(ADAPTER, 'scripts', 'antigravity-bridge.cjs');
const require = createRequire(import.meta.url);
const { TOOL_NAMES, toClaudePayload, matches, applies, hooksFor, runHook, verdict, bridge } = require(BRIDGE);

const SETTINGS = JSON.parse(fs.readFileSync(path.join(TEMPLATES, '.claude', 'settings.json'), 'utf8'));
const PROYECTO = path.resolve('/proyecto');
const comando = (command) => ({ type: 'command', command });

describe('traducción del payload', () => {
  test('write_file → Write con file_path y content, y la sesión de Antigravity', () => {
    const p = toClaudePayload('PreToolUse', {
      conversationId: 'conv-1',
      toolCall: { name: 'write_file', args: { Path: 'src/app/a.ts', Content: 'x' } },
    }, PROYECTO);
    assert.deepEqual(p, {
      hook_event_name: 'PreToolUse', session_id: 'conv-1', cwd: PROYECTO,
      tool_name: 'Write', tool_input: { file_path: 'src/app/a.ts', content: 'x' },
    });
  });

  test('edit_file → Edit con old_string / new_string', () => {
    const p = toClaudePayload('PreToolUse', {
      toolCall: { name: 'edit_file', args: { Path: 'a.ts', Target: 'viejo', Replacement: 'nuevo' } },
    }, '/p');
    assert.equal(p.tool_name, 'Edit');
    assert.deepEqual(p.tool_input, { file_path: 'a.ts', old_string: 'viejo', new_string: 'nuevo' });
  });

  test('run_command → Bash con command, en la carpeta del agente', () => {
    const p = (cwd, Cwd) => toClaudePayload('PreToolUse', {
      cwd, toolCall: { name: 'run_command', args: { CommandLine: 'npm test', Cwd } },
    }, PROYECTO);
    assert.deepEqual(p().tool_input, { command: 'npm test' });
    assert.equal(p().cwd, PROYECTO);
    assert.equal(p(path.join(PROYECTO, 'src')).cwd, path.join(PROYECTO, 'src'));
    assert.equal(p(PROYECTO, 'src/app').cwd, path.join(PROYECTO, 'src', 'app'));
  });

  test('una herramienta sin equivalente no corre hooks', () => {
    assert.equal(toClaudePayload('PreToolUse', { toolCall: { name: 'browser_open' } }, '/p'), null);
  });

  test('hooks.json le pasa al puente cada herramienta que traduce, y le da el tiempo que Claude Code le da a un hook', () => {
    const { PreToolUse, PostToolUse, Stop } = JSON.parse(fs.readFileSync(path.join(ADAPTER, 'hooks.json'), 'utf8'))['koa-guardrails'];
    for (const [{ matcher }] of [PreToolUse, PostToolUse]) assert.deepEqual(matcher.split('|').sort(), Object.keys(TOOL_NAMES).sort());
    for (const { timeout } of [...PreToolUse[0].hooks, ...PostToolUse[0].hooks, ...Stop]) assert.equal(timeout, 600);
  });
});

describe('selección de hooks desde settings.json', () => {
  const comandos = (evento, tool_name) => hooksFor(SETTINGS, evento, { tool_name, tool_input: {} }, TEMPLATES).map((h) => h.command);

  test('PreToolUse de Write corre los guards de escritura, en orden', () => {
    const cmds = comandos('PreToolUse', 'Write');
    assert.ok(cmds.some((c) => c.includes('pre-write-guard.js')));
    assert.ok(cmds.some((c) => c.includes('spec-gate.js')));
    assert.ok(!cmds.some((c) => c.includes('bash-guard.js')));
  });

  test('PreToolUse de Bash corre bash-guard y commit-guard, no los de escritura', () => {
    const cmds = comandos('PreToolUse', 'Bash');
    assert.ok(cmds.some((c) => c.includes('bash-guard.js')));
    assert.ok(cmds.some((c) => c.includes('commit-guard.js')));
    assert.ok(!cmds.some((c) => c.includes('pre-write-guard.js')));
  });

  test('Stop corre todos los hooks de Stop', () => {
    assert.equal(comandos('Stop').length, SETTINGS.hooks.Stop[0].hooks.length);
  });

  test('uno que no se entiende no corre, y los demás sí (HUE-076)', () => {
    const settings = { hooks: { PreToolUse: [{ matcher: 'Edit(', hooks: [comando('roto')] }, null, { hooks: [null, comando('sano')] }] } };
    const avisos = [];
    const corren = hooksFor(settings, 'PreToolUse', { tool_name: 'Edit', tool_input: { file_path: 'x' } }, TEMPLATES, avisos);
    assert.deepEqual(corren, [comando('sano')]);
    assert.match(avisos[0], /no se entiende \(roto\)/);
  });

  describe('matcher: a qué herramientas alcanza', () => {
    const TODAS = ['Read', 'Bash', 'Write', 'Edit', 'NotebookEdit'];
    for (const [matcher, alcanza] of [
      [undefined, TODAS], ['', TODAS], ['*', TODAS], ['.*', TODAS],
      // Con letras, `|` y `,`: los nombres, enteros.
      ['Bash', ['Bash']], ['bash', []], ['Bas', []], ['Bash|Edit', ['Bash', 'Edit']], ['Bash, Edit', ['Bash', 'Edit']],
      // Con cualquier otro signo: una expresión regular, sin anclar.
      ['Edit.*', ['Edit', 'NotebookEdit']], ['^Write', ['Write']], ['^(?!Bash).*$', ['Read', 'Write', 'Edit', 'NotebookEdit']],
      ['Bash(rm *)', []], ['mcp__.*', []],
    ]) {
      test(`${JSON.stringify(matcher)} → ${alcanza.join(', ') || 'ninguna'}`, () => {
        assert.deepEqual(TODAS.filter((t) => matches(matcher, t)), alcanza);
      });
    }
  });

  describe('if: a qué comandos alcanza', () => {
    const corre = (regla) => (command) => applies(regla, { tool_name: 'Bash', cwd: TEMPLATES, tool_input: { command } }, TEMPLATES);
    const COMMIT = `git commit -m "$(cat <<'EOF'\nfix: $x \`y\`\nEOF\n)"`;
    for (const [regla, si, no] of [
      ['Bash(rm *)', [
        'rm', 'rm -r dist', 'cd src && rm x', 'npm test || rm x', 'ls; rm x', 'ls\nrm x', '(rm x)', 'if [ -d x ]; then rm -r x; fi',
        'echo "$(rm x)"', 'echo `rm x`', 'FORCE=1 rm x', 'sudo -u root rm x', 'timeout 5 rm x', 'ls | xargs -n1 rm', '"rm" x', 'r""m x',
        'C=rm; $C x', 'export C=rm && "$C" x', 'C=x; rm $C',
        // Lo que corre no se sabe hasta correrlo.
        '$CMD x', '$(echo rm) x', "$'\\x72m' x", 'ls "$DIR"', 'ls $DIR/x', 'D=src; ls "${D}"', 'D=src; ls > $D/x',
        'for f in a b; do ls $f; done',
        'C=ls; C=$X; $C x', 'C=ls; ls y; C=rm; $C x', 'C=ls; read C; $C x', 'D="a b"; ls $D', 'export PATH="$HOME/bin:$PATH"; D=src; ls $D',
        'cd "$PWD" && ls', 'mkdir -p src/{a,b}', 'cat <<EOF\nhola\nEOF',
      ], [
        'ls', 'rmdir x', 'echo rm x', 'npm rm x', '/bin/rm x', 'bash -c "rm x"', 'ls # rm x', 'command -v rm', 'RM x',
        'ls $DIR', 'echo $(date)', 'D=src; ls $D/app', 'D=src; T=$D/app; ls "$T"', 'D="a b"; ls "$D"', 'ls $HOME/x', 'ls "$PWD/x"',
        'export PATH="$HOME/bin:$PATH" && ls', "cat <<'EOF'\nrm $X\nEOF", 'npm test; echo "exit $?"', "awk '{print $1}' x",
        "echo 'rm $X'", 'echo \\$X', "cat <<'EOF'\nrm $X", COMMIT,
      ]],
      // Con algo más que el programa, un argumento que no se sabe también cuenta.
      ['Bash(git push *)', [
        'git push', 'git push origin main', 'git add -A && git commit -m "x" && git push',
        'git log $(git merge-base HEAD main)..HEAD', 'echo `date`', 'ls $DIR', 'C=ls; C=rm; $C x',
      ], ['git status', 'git pull', 'git -C x push', 'echo "rama: $(git branch --show-current)"', COMMIT]],
      ['Bash(npm test)', ['npm test', 'npm  test', 'npm test | tail -5'], ['npm test -- --watch', 'npm run test']],
      ['Bash(* --force*)', ['git push --force', 'git push --force-with-lease origin main'], ['git push -f', 'git push']],
      ['Bash(* /tmp/x*)', ['S=/tmp/x; ls $S', 'S=/tmp; T=$S/x; ls $T', 'S=/tmp/x; echo "S: $S"'], ["S=/tmp/x; echo '$S'", 'S=/tmp; ls $S']],
    ]) {
      test(`${regla} corre con ese comando, o si no se sabe cuál es`, () => assert.deepEqual(si.filter((c) => !corre(regla)(c)), []));
      test(`${regla} no corre con los demás`, () => assert.deepEqual(no.filter(corre(regla)), []));
    }

    test('Bash(rm:*) es Bash(rm *), y sin patrón son todos', () => {
      assert.deepEqual(['rm', 'rm x', 'rmdir x'].filter(corre('Bash(rm:*)')), ['rm', 'rm x']);
      assert.deepEqual([undefined, '', 'Bash', 'Bash()', 'Bash(*)'].filter((regla) => !corre(regla)('ls')), []);
    });

    test('el de otra herramienta, o uno que no se entiende, no corre nunca', () => {
      assert.deepEqual(['bash(rm *)', 'Edit(rm *)', 'Bash(rm *', 'rm *'].filter((regla) => corre(regla)('rm x')), []);
      assert.equal(applies('Bash(rm *)', { cwd: TEMPLATES }, TEMPLATES), false, 'en Stop no hay herramienta');
    });

    test('sin el lector de comandos de Koa, corre: decide el hook', () => {
      const payload = { tool_name: 'Bash', cwd: PROYECTO, tool_input: { command: 'ls' } };
      assert.equal(applies('Bash(rm *)', payload, path.join(TEMPLATES, 'no-existe')), true);
    });

    test('una línea larguísima no cuelga al puente: colgado, Antigravity deja pasar', () => {
      const antes = Date.now();
      for (const relleno of ['A', ' ', '$HOME/x', '{a:1,', '<a', 'A=1; ', '`a` ', "<<'A' "]) {
        corre('Bash(rm *)')(`echo ${relleno.repeat(100_000 / relleno.length)}`);
      }
      assert.ok(Date.now() - antes < 10_000, `${Date.now() - antes} ms`);
    });
  });

  describe('if: a qué archivos alcanza', () => {
    const CASA = path.join(os.homedir(), 'x.ts');
    const OTRO = path.resolve('/tmp/otro/src/x.ts');
    const ARCHIVOS = [
      ...['x.ts', '.env', 'src/.env', 'src/app/x.ts', 'src/app/x.test.ts', 'SRC/APP/X.TS'].map((f) => path.join(PROYECTO, f)), CASA, OTRO,
    ];
    for (const [regla, parado, ...alcanza] of [
      ['**', '', ...ARCHIVOS],
      ['*.ts', '', 'x.ts', 'src/app/x.ts', 'src/app/x.test.ts', 'SRC/APP/X.TS', CASA, OTRO],
      ['x.ts', '', 'x.ts', 'src/app/x.ts', 'SRC/APP/X.TS'],
      ['/x.ts', '', 'x.ts'],
      ['src/**', '', 'src/.env', 'src/app/x.ts', 'src/app/x.test.ts', 'SRC/APP/X.TS'],
      ['src/app/*.ts', '', 'src/app/x.ts', 'src/app/x.test.ts', 'SRC/APP/X.TS'],
      ['src/**/x.ts', '', 'src/app/x.ts', 'SRC/APP/X.TS'],
      ['**/src/**', '', 'src/.env', 'src/app/x.ts', 'src/app/x.test.ts', 'SRC/APP/X.TS', OTRO],
      ['app/**', ''],
      ['.env', '', '.env', 'src/.env'],
      ['~/**', '', CASA],
      ['//**/x.ts', '', 'x.ts', 'src/app/x.ts', 'SRC/APP/X.TS', CASA, OTRO],
      // Después de un `cd src`, una ruta relativa sale de ahí.
      ['src/**', 'src'],
      ['app/**', 'src', 'src/app/x.ts', 'src/app/x.test.ts'],
      ['/src/**', 'src', 'src/.env', 'src/app/x.ts', 'src/app/x.test.ts', 'SRC/APP/X.TS'],
      ['.env', 'src', 'src/.env'],
      ['../**', 'src'],
    ]) {
      test(`Write(${regla})${parado && `, parado en ${parado}`}`, () => {
        const payload = (file_path) => ({ tool_name: 'Write', cwd: path.join(PROYECTO, parado), tool_input: { file_path } });
        const corre = ARCHIVOS.filter((f) => applies(`Write(${regla})`, payload(f), PROYECTO));
        assert.deepEqual(corre, alcanza.map((f) => path.resolve(PROYECTO, f)));
      });
    }
  });
});

describe('lectura del resultado de un hook', () => {
  const json = (o) => ({ status: 0, stdout: JSON.stringify(o) });
  const dice = (permissionDecision, mas) => json({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, ...mas } });
  const ROTO = { status: 0, stdout: '{ decision: block }' };
  const SI_FALLA = { onFailure: 'block' };

  for (const [nombre, resultado, decision, hook = {}] of [
    ['sale con 2', { status: 2 }, 'deny'],
    ['sale con 2, y dice allow', { ...dice('allow'), status: 2 }, 'deny'],
    ['sale con 1', { status: 1, stderr: 'mal' }, undefined],
    ['sale con 1, y dice deny', { ...dice('deny'), status: 1 }, 'deny'],
    ['decision: block', json({ decision: 'block' }), 'deny'],
    ['deny', dice('deny'), 'deny'],
    ['ask', dice('ask'), 'ask'],
    ['allow', dice('allow'), undefined],
    ['deny sin el nombre del evento', json({ hookSpecificOutput: { permissionDecision: 'deny' } }), undefined],
    ['continue: false', json({ continue: false }), 'deny'],
    ['contexto adicional', json({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: '…' } }), undefined],
    ['un JSON roto', ROTO, undefined],
    ['texto y un JSON', { status: 0, stdout: 'aviso\n{"decision":"block"}' }, undefined],
    // `onFailure: "block"`, como los guards de Koa: el que no pudo correr no deja pasar.
    ['sale con 1', { status: 1 }, 'deny', SI_FALLA],
    ['no existe', { status: 127, stderr: 'not found' }, 'deny', SI_FALLA],
    ['se pasó de tiempo', { status: null, error: new Error('ETIMEDOUT') }, 'deny', SI_FALLA],
    ['un JSON roto', ROTO, 'deny', SI_FALLA],
    ['una decisión que no existe', dice('quizás'), 'deny', SI_FALLA],
    ['sale con 0', { status: 0, stdout: 'todo bien' }, undefined, SI_FALLA],
  ]) {
    test(`${nombre}${hook.onFailure ? ', con onFailure: "block"' : ''} → ${decision ?? 'pasa'}`, () => {
      assert.equal(verdict('PreToolUse', hook, resultado).decision, decision);
    });
  }

  test('el motivo es el que da el hook, y nunca su JSON', () => {
    const motivo = (resultado, hook = {}) => verdict('PreToolUse', hook, resultado).reason;
    assert.equal(motivo({ status: 2, stderr: 'ARCH-01 …' }), 'ARCH-01 …');
    assert.equal(motivo({ status: 2, stdout: 'por la salida' }), 'por la salida');
    assert.equal(motivo(json({ decision: 'block', reason: 'r' })), 'r');
    assert.equal(motivo(dice('deny', { permissionDecisionReason: 'p' })), 'p');
    assert.equal(motivo(json({ continue: false, stopReason: 'basta' })), 'basta');
    assert.equal(motivo(dice('deny')), 'Bloqueado por un guardrail del proyecto.');
    const roto = motivo({ status: 1, stderr: 'SyntaxError' }, { command: 'node', args: ['x.js'], ...SI_FALLA });
    assert.match(roto, /no pudo correr.*: node x\.js\nSyntaxError$/);
  });

  test('PreToolUse se corta en el primer bloqueo; una pregunta espera a que ninguno bloquee; PostToolUse no bloquea nunca', () => {
    const RESPONDE = {
      no: { status: 2, stderr: 'no' }, pregunta: dice('ask', { permissionDecisionReason: '¿seguro?' }), nada: { status: 0 },
    };
    const con = (evento, ...cuales) => {
      const corrieron = [];
      const run = ({ command }) => { corrieron.push(command); return RESPONDE[command] ?? assert.fail(); };
      const settings = { hooks: { [evento]: [{ matcher: 'Write', hooks: cuales.map(comando) }] } };
      return { ...bridge(evento, { toolCall: { name: 'write_file', args: { Path: 'x' } } }, { root: PROYECTO, settings, run }), corrieron };
    };
    const NO = { decision: 'deny', reason: 'no' };
    assert.deepEqual(con('PreToolUse', 'nada', 'no', 'pregunta'), { output: NO, notes: [], corrieron: ['nada', 'no'] });
    assert.deepEqual(con('PreToolUse', 'pregunta', 'nada').output, { decision: 'force_ask', reason: '¿seguro?' });
    assert.deepEqual(con('PreToolUse', 'pregunta', 'no').output, NO);
    assert.deepEqual(con('PreToolUse', 'explota', 'no').output, NO, 'uno que falla no salva de los demás');
    assert.deepEqual(con('PostToolUse', 'no', 'nada'), { output: {}, notes: ['no'], corrieron: ['no', 'nada'] });
  });
});

describe('correr un hook (HUE-076)', () => {
  let dir;
  const correrlo = (hook) => verdict('PreToolUse', hook, runHook({ type: 'command', ...hook }, { tool_name: 'Bash' }, dir));

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa $HOME $& correr-'));
    const script = (nombre, codigo) => fs.writeFileSync(path.join(dir, nombre), `const fs = require('fs');
      const { tool_name } = JSON.parse(fs.readFileSync(0, 'utf8'));
      ${codigo}\n`);
    script('x.cjs', "console.error([tool_name, ...process.argv.slice(2)].join('|')); process.exitCode = 2;");
    script('lento.cjs', "setTimeout(() => { fs.writeFileSync('llegó', tool_name); process.exitCode = 2; }, 2500);");
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  for (const command of [
    'node x.cjs', 'node "${CLAUDE_PROJECT_DIR}/x.cjs"', 'node "$CLAUDE_PROJECT_DIR/x.cjs"', 'node "$CLAUDE_PROJECT_DIR"/x.cjs',
    'node --no-warnings "${CLAUDE_PROJECT_DIR}/x.cjs"', "node 'x.cjs'", 'node x.cjs;exit', 'cat | node x.cjs',
  ]) {
    // `cmd.exe`, la shell de Windows, no conoce las comillas simples, el `;` ni `cat`.
    test(command, { skip: process.platform === 'win32' && /[';|]/.test(command) }, () => {
      assert.deepEqual(correrlo({ command }), { decision: 'deny', reason: 'Bash' });
    });
  }

  test('con args no hay shell: llegan como están, y solo se completa ${CLAUDE_PROJECT_DIR}', () => {
    const args = ['${CLAUDE_PROJECT_DIR}/x.cjs', '${CLAUDE_PROJECT_DIR}', '$HOME', 'a b', '*', '; exit 3'];
    assert.equal(correrlo({ command: 'node', args }).reason, ['Bash', dir, ...args.slice(2)].join('|'));
  });

  test('timeout son segundos, y al pasarse no decide', () => {
    assert.equal(correrlo({ command: 'node x.cjs', timeout: 10 }).decision, 'deny');
    const antes = Date.now();
    const { decision, failure } = correrlo({ command: 'node lento.cjs', timeout: 1 });
    assert.ok(Date.now() - antes < 2300, `${Date.now() - antes} ms`);
    assert.equal(decision, undefined);
    assert.match(failure, /ETIMEDOUT/);
  });

  test('a uno async no se lo espera ni decide, y corre igual', async () => {
    const antes = Date.now();
    assert.deepEqual(correrlo({ command: 'node lento.cjs', async: true }), {});
    assert.ok(Date.now() - antes < 2300, `${Date.now() - antes} ms`);
    const llego = path.join(dir, 'llegó');
    for (let i = 0; i < 100 && !fs.existsSync(llego); i++) await esperar(100);
    assert.equal(fs.readFileSync(llego, 'utf8'), 'Bash');
  });

  test('uno que no es un comando no corre acá, y lo dice', () => {
    assert.match(correrlo({ type: 'http', url: 'http://127.0.0.1:9/' }).failure, /«http» solo corren en Claude Code/);
  });
});

describe('integración con los hooks reales', () => {
  let proyecto;

  /** Corre el puente como Antigravity: desde .agents/, con el payload por stdin. */
  function correr(event, input) {
    const res = spawnSync(process.execPath, ['scripts/antigravity-bridge.cjs', event], {
      cwd: path.join(proyecto, '.agents'),
      input: JSON.stringify({ conversationId: 'conv-test', ...input }),
      encoding: 'utf8',
    });
    assert.equal(res.status, 0, res.stderr);
    return JSON.parse(res.stdout);
  }

  before(() => {
    proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa $& antigravity-'));
    fs.cpSync(path.join(TEMPLATES, '.claude'), path.join(proyecto, '.claude'), { recursive: true });
    fs.cpSync(path.join(TEMPLATES, 'indices'), path.join(proyecto, 'indices'), { recursive: true });
    fs.cpSync(ADAPTER, path.join(proyecto, '.agents'), { recursive: true });
    fs.mkdirSync(path.join(proyecto, 'src', 'app', 'features'), { recursive: true });
  });

  after(() => fs.rmSync(proyecto, { recursive: true, force: true }));

  const escribir = (contenido) => correr('PreToolUse', {
    toolCall: { name: 'write_file', args: { Path: 'src/app/features/demo.component.ts', Content: contenido } },
  });
  const run = (CommandLine, mas) => correr('PreToolUse', { toolCall: { name: 'run_command', args: { CommandLine, ...mas } } });

  test('sin índices leídos, el Discovery Gate bloquea la escritura en src/app', () => {
    const out = escribir('export const x = 1;\n');
    assert.equal(out.decision, 'deny');
    assert.match(out.reason, /indices/i);
  });

  test('leer un índice por el puente levanta el Gate, y el Architect Guard sigue mirando', () => {
    correr('PostToolUse', {
      toolCall: { name: 'read_file', args: { Path: path.join(proyecto, 'indices', 'COMPONENTS.md') } },
    });
    const conNgIf = escribir('@Component({ template: `<div *ngIf="x"></div>` })\nexport class Demo {}\n');
    assert.equal(conNgIf.decision, 'deny');
    assert.match(conNgIf.reason, /ngIf/);
  });

  test('Bash Guard: crear código por redirección se bloquea, correr tests no', () => {
    assert.equal(run('echo "x" > src/app/foo.ts').decision, 'deny');
    assert.equal(run('echo "x" > foo.ts', { Cwd: 'src/app' }).decision, 'deny');
    assert.equal(run('npm run test:ci 2>&1').decision, 'allow');
  });

  test('donde Koa pregunta, Antigravity le pregunta a la persona', () => {
    const out = run('npx supabase db reset');
    assert.equal(out.decision, 'force_ask');
    assert.match(out.reason, /base local/);
  });

  test('un guard que no puede correr no deja pasar lo que mira', () => {
    const guard = path.join(proyecto, '.claude', 'hooks', 'bash-guard.js');
    const sano = fs.readFileSync(guard);
    fs.writeFileSync(guard, 'roto(');
    try {
      const out = run('npx supabase db push');
      assert.equal(out.decision, 'deny');
      assert.match(out.reason, /no pudo correr[^]*bash-guard\.js[^]*SyntaxError/);
    } finally {
      fs.writeFileSync(guard, sano);
    }
  });

  test('un settings.json guardado con BOM se lee igual que en Claude Code', () => {
    const settings = path.join(proyecto, '.claude', 'settings.json');
    const sano = fs.readFileSync(settings, 'utf8');
    fs.writeFileSync(settings, `\uFEFF${sano}`);
    try {
      assert.equal(run('npx supabase db push').decision, 'deny');
    } finally {
      fs.writeFileSync(settings, sano);
    }
  });

  test('Stop termina sin trabar al agente', () => {
    assert.deepEqual(correr('Stop', {}), { decision: 'allow' });
  });

  describe('con un hook propio del proyecto, decide lo mismo que Claude Code (HUE-076)', () => {
    const conectar = (hooks) => fs.writeFileSync(path.join(proyecto, '.claude', 'settings.json'), JSON.stringify({ ...SETTINGS, hooks }));
    const MIO = '${CLAUDE_PROJECT_DIR}/mio.cjs';
    before(() => {
      const frena = "process.exitCode = /prohibido/.test(require('fs').readFileSync(0, 'utf8')) ? 2 : 0;\n";
      fs.writeFileSync(path.join(proyecto, 'mio.cjs'), frena);
    });
    after(() => conectar(SETTINGS.hooks));

    for (const [nombre, propio, frena, pasa] of [
      ['matcher: "*"', { matcher: '*', hooks: [comando(`node "${MIO}"`)] }, 'echo prohibido', 'ls'],
      ['un matcher que no se entiende', { matcher: 'Bash(', hooks: [comando(`node "${MIO}"`)] }, null, 'echo prohibido'],
      ['args', { matcher: 'Bash', hooks: [{ ...comando('node'), args: [MIO] }] }, 'echo prohibido', 'ls'],
      ['if', { matcher: 'Bash', hooks: [{ ...comando('exit 2'), if: 'Bash(rm *)' }] }, 'rm -r dist', 'ls'],
    ]) {
      test(nombre, () => {
        conectar({ ...SETTINGS.hooks, PreToolUse: [propio, ...SETTINGS.hooks.PreToolUse] });
        if (frena) assert.equal(run(frena).decision, 'deny', frena);
        assert.equal(run(pasa).decision, 'allow', pasa);
        assert.match(run('npx supabase db push').reason ?? 'pasó', /APPROVAL GATE/, 'los controles de Koa siguen');
      });
    }
  });
});

describe('scaffold con Antigravity (AC6)', () => {
  let destino;

  before(async () => {
    const { copyTemplates } = await import('../lib/scaffolder.js');
    destino = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-antigravity-scaffold-'));
    copyTemplates(path.join(RAIZ, 'templates'), destino, 'demo', {
      primeng: true, gsap: false, supabase: true, ngrxSignals: false, e2e: false,
      cursor: false, windsurf: false, antigravity: true,
    });
  });

  after(() => fs.rmSync(destino, { recursive: true, force: true }));

  test('instala hooks.json y el puente en .agents/', () => {
    assert.ok(fs.existsSync(path.join(destino, '.agents', 'hooks.json')));
    assert.ok(fs.existsSync(path.join(destino, '.agents', 'scripts', 'antigravity-bridge.cjs')));
  });

  test('el espejo nace al día: ARCH-35 en verde', () => {
    const runner = path.join(RAIZ, 'templates', 'boilerplate', 'scripts', 'check-agents-mirror.mjs');
    const res = spawnSync(process.execPath, [runner], { cwd: destino, encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    assert.ok(fs.existsSync(path.join(destino, '.agents', 'rules', 'architecture.md')));
    assert.ok(fs.existsSync(path.join(destino, '.agents', 'skills', 'sdd', 'SKILL.md')));
  });

  describe('las reglas llegan como Antigravity las entiende (issue #11)', () => {
    // La que no trae un `trigger:` válido se descarta sin aviso: la copia byte a byte de
    // `.claude/rules/` dejaba al agente sin ninguna, con ARCH-35 en verde.
    let reglas;
    let siempre;
    before(() => {
      const dir = path.join(destino, '.agents', 'rules');
      reglas = fs.readdirSync(dir).map((nombre) => {
        const texto = fs.readFileSync(path.join(dir, nombre), 'utf8');
        return { nombre, texto, trigger: /^---\ntrigger: (\w+)\n/.exec(texto)?.[1] };
      });
      siempre = reglas.filter((r) => r.trigger === 'always_on');
    });

    test('están todas, y todas con un trigger que funciona', () => {
      assert.equal(reglas.length, fs.readdirSync(path.join(destino, '.claude', 'rules')).length);
      const sinCargar = reglas.filter((r) => !['always_on', 'model_decision'].includes(r.trigger));
      assert.deepEqual(sinCargar.map((r) => r.nombre), []);
    });

    test('siempre cargadas van solo las que valen para cualquier cambio', () => {
      assert.deepEqual(siempre.map((r) => r.nombre), ['ai-readability.md', 'architecture.md', 'dates.md']);
    });

    test('lo que se carga siempre ocupa a lo sumo la mitad del presupuesto', () => {
      // Son ~20.000 tokens a compartir con las reglas globales de la persona y su GEMINI.md, y
      // si no entra Antigravity saca las reglas más grandes sin avisar. Tres caracteres por
      // token es una cuenta conservadora para texto en español.
      const descripciones = reglas.map((r) => /^description: .*$/m.exec(r.texto.split('\n---\n')[0])?.[0] ?? '');
      const agentsMd = fs.readFileSync(path.join(destino, 'AGENTS.md'), 'utf8');
      const chars = [agentsMd, ...siempre.map((r) => r.texto), ...descripciones].join('').length;
      assert.ok(chars / 3 <= 10_000, `~${Math.round(chars / 3)} tokens`);
    });
  });

  test('una regla cambiada en .claude/ se detecta y agents:sync la repara', () => {
    const runner = path.join(RAIZ, 'templates', 'boilerplate', 'scripts', 'check-agents-mirror.mjs');
    fs.appendFileSync(path.join(destino, '.claude', 'rules', 'architecture.md'), '\nCambio.\n');
    const roto = spawnSync(process.execPath, [runner], { cwd: destino, encoding: 'utf8' });
    assert.equal(roto.status, 1);
    assert.match(roto.stderr, /ARCH-35 \.agents\/rules\/architecture\.md: Desfasado/);
    assert.equal(spawnSync(process.execPath, [runner, '--fix'], { cwd: destino }).status, 0);
    assert.equal(spawnSync(process.execPath, [runner], { cwd: destino }).status, 0);
  });

  test('sin la opción no se crea .agents/', async () => {
    const { copyTemplates } = await import('../lib/scaffolder.js');
    const otro = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-sin-antigravity-'));
    try {
      copyTemplates(path.join(RAIZ, 'templates'), otro, 'demo', { cursor: false, windsurf: false });
      assert.equal(fs.existsSync(path.join(otro, '.agents')), false);
    } finally {
      fs.rmSync(otro, { recursive: true, force: true });
    }
  });
});
