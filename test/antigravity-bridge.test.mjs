/**
 * Puente de Antigravity (templates/adapters/antigravity/scripts/antigravity-bridge.cjs).
 *
 * Dos niveles. Los unitarios prueban la traducción y la lectura de settings.json. Los de
 * integración arman un proyecto con el `.claude/` REAL del payload y corren el puente
 * como lo correría Antigravity: si el puente deja de llegar a un guard, el agente escribe
 * sin él y nada avisa, así que lo que se prueba es que el guard de verdad responda.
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
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ADAPTER = path.join(RAIZ, 'templates', 'adapters', 'antigravity');
const BRIDGE = path.join(ADAPTER, 'scripts', 'antigravity-bridge.cjs');
const require = createRequire(import.meta.url);
const { toClaudePayload, commandsFor, blockReason, bridge } = require(BRIDGE);

const SETTINGS = JSON.parse(
  fs.readFileSync(path.join(RAIZ, 'templates', '.claude', 'settings.json'), 'utf8'),
);

describe('traducción del payload', () => {
  test('write_file → Write con file_path y content, y la sesión de Antigravity', () => {
    const p = toClaudePayload('PreToolUse', {
      conversationId: 'conv-1',
      toolCall: { name: 'write_file', args: { Path: 'src/app/a.ts', Content: 'x' } },
    }, '/proyecto');
    assert.deepEqual(p, {
      hook_event_name: 'PreToolUse', session_id: 'conv-1', cwd: '/proyecto',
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

  test('run_command → Bash con command', () => {
    const p = toClaudePayload('PreToolUse', {
      toolCall: { name: 'run_command', args: { CommandLine: 'npm test' } },
    }, '/p');
    assert.deepEqual(p.tool_input, { command: 'npm test' });
  });

  test('una herramienta sin equivalente no corre hooks', () => {
    assert.equal(toClaudePayload('PreToolUse', { toolCall: { name: 'browser_open' } }, '/p'), null);
  });
});

describe('selección de hooks desde settings.json', () => {
  test('PreToolUse de Write corre los guards de escritura, en orden', () => {
    const cmds = commandsFor(SETTINGS, 'PreToolUse', 'Write');
    assert.ok(cmds.some((c) => c.includes('pre-write-guard.js')));
    assert.ok(cmds.some((c) => c.includes('spec-gate.js')));
    assert.ok(!cmds.some((c) => c.includes('bash-guard.js')));
  });

  test('PreToolUse de Bash corre bash-guard y commit-guard, no los de escritura', () => {
    const cmds = commandsFor(SETTINGS, 'PreToolUse', 'Bash');
    assert.ok(cmds.some((c) => c.includes('bash-guard.js')));
    assert.ok(cmds.some((c) => c.includes('commit-guard.js')));
    assert.ok(!cmds.some((c) => c.includes('pre-write-guard.js')));
  });

  test('el matcher cubre el nombre entero: "Edit" no acepta "Editor"', () => {
    const s = { hooks: { PreToolUse: [{ matcher: 'Edit', hooks: [{ type: 'command', command: 'x' }] }] } };
    assert.deepEqual(commandsFor(s, 'PreToolUse', 'Editor'), []);
  });

  test('Stop corre todos los hooks de Stop', () => {
    assert.equal(commandsFor(SETTINGS, 'Stop', undefined).length, SETTINGS.hooks.Stop[0].hooks.length);
  });
});

describe('lectura del resultado de un hook', () => {
  test('exit 2 bloquea con su stderr', () => {
    assert.equal(blockReason({ status: 2, stderr: 'ARCH-01 …', stdout: '' }), 'ARCH-01 …');
  });

  test('exit 0 con decision block o permissionDecision deny bloquea', () => {
    assert.equal(blockReason({ status: 0, stdout: '{"decision":"block","reason":"r"}' }), 'r');
    assert.equal(blockReason({
      status: 0,
      stdout: '{"hookSpecificOutput":{"permissionDecision":"deny","permissionDecisionReason":"p"}}',
    }), 'p');
  });

  test('exit 0 con contexto adicional deja pasar', () => {
    assert.equal(blockReason({
      status: 0, stdout: '{"hookSpecificOutput":{"additionalContext":"…"}}',
    }), null);
  });

  test('PreToolUse se corta en el primer bloqueo; PostToolUse no bloquea nunca', () => {
    const calls = [];
    const run = (cmd) => { calls.push(cmd); return { status: 2, stderr: `no (${cmd})` }; };
    const s = { hooks: {
      PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: 'a' }, { type: 'command', command: 'b' }] }],
      PostToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: 'c' }] }],
    } };
    const input = { toolCall: { name: 'write_file', args: { Path: 'x' } } };
    assert.deepEqual(bridge('PreToolUse', input, { root: '/p', settings: s, run }).output,
      { decision: 'deny', reason: 'no (a)' });
    assert.deepEqual(calls, ['a']);
    const post = bridge('PostToolUse', input, { root: '/p', settings: s, run });
    assert.deepEqual(post.output, {});
    assert.deepEqual(post.notes, ['no (c)']);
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
    fs.cpSync(path.join(RAIZ, 'templates', '.claude'), path.join(proyecto, '.claude'), { recursive: true });
    fs.cpSync(path.join(RAIZ, 'templates', 'indices'), path.join(proyecto, 'indices'), { recursive: true });
    fs.cpSync(ADAPTER, path.join(proyecto, '.agents'), { recursive: true });
    fs.mkdirSync(path.join(proyecto, 'src', 'app', 'features'), { recursive: true });
  });

  after(() => fs.rmSync(proyecto, { recursive: true, force: true }));

  const escribir = (contenido) => correr('PreToolUse', {
    toolCall: { name: 'write_file', args: { Path: 'src/app/features/demo.component.ts', Content: contenido } },
  });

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
    const run = (cmd) => correr('PreToolUse', { toolCall: { name: 'run_command', args: { CommandLine: cmd } } });
    assert.equal(run('echo "x" > src/app/foo.ts').decision, 'deny');
    assert.equal(run('npm run test:ci 2>&1').decision, 'allow');
  });

  test('Stop termina sin trabar al agente', () => {
    assert.deepEqual(correr('Stop', {}), { decision: 'allow' });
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
