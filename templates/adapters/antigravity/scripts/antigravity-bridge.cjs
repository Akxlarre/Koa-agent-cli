#!/usr/bin/env node
/**
 * antigravity-bridge.cjs — Corre los hooks de Claude Code cuando el agente es Antigravity.
 *
 *   node scripts/antigravity-bridge.cjs <PreToolUse|PostToolUse|Stop>   (desde .agents/)
 *
 * La lista de hooks NO está acá: se lee de `.claude/settings.json`, la misma que usa
 * Claude Code. Un puente que nombrara los hooks a mano se desfasa en cuanto alguien
 * conecta uno nuevo, y Antigravity seguiría escribiendo sin el guard que falta.
 *
 * Lo que hace por evento:
 *   - Traduce la herramienta (write_file → Write, edit_file → Edit, read_file → Read,
 *     run_command → Bash) y sus argumentos al payload que esperan los hooks
 *     (`tool_name`, `tool_input`, `session_id`, `cwd`, `hook_event_name`).
 *   - Corre, en orden, los hooks de `settings.json` cuyo matcher acepta esa herramienta.
 *   - PreToolUse: el primero que bloquea (exit 2, o `decision: block` / `deny`) decide
 *     `{ decision: "deny", reason }`. Si ninguno bloquea, `{ decision: "allow" }`.
 *   - PostToolUse y Stop: corren todos (trackers, avisos). Lo que digan va a stderr.
 *
 * Lo que NO puede hacer, y conviene saber:
 *   - `additionalContext` (el contexto que el Architect Guard o el plan-injector le
 *     agregan a Claude) no tiene canal conocido en Antigravity: se descarta.
 *   - Los avisos de Stop (Spec Reflection) no vuelven al agente: quedan en stderr. Sync
 *     Check sí hace su trabajo, porque no le pide nada: sincroniza los índices él mismo. Antigravity no expone SessionStart ni UserPromptSubmit, así que esos hooks
 *     no corren; el Discovery Gate se levanta igual, leyendo `indices/` (PostToolUse Read).
 *
 * Si el propio puente falla (settings ilegible, payload roto), deja pasar y lo dice en
 * stderr: un adaptador roto no puede trabar todo el trabajo. Los guards en sí deciden igual
 * que con Claude Code.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

/** Herramienta de Antigravity → nombre de Claude Code que esperan los matchers y los hooks. */
const TOOL_NAMES = {
  write_file: 'Write',
  edit_file: 'Edit',
  read_file: 'Read',
  run_command: 'Bash',
};

const EVENTS = ['PreToolUse', 'PostToolUse', 'Stop'];

/** Primer valor definido entre varias grafías del mismo argumento. */
function pick(args, ...keys) {
  for (const k of keys) if (args[k] !== undefined && args[k] !== null) return args[k];
  return undefined;
}

/**
 * Payload con la forma de Claude Code a partir del de Antigravity.
 * @returns {object|null} null si la herramienta no tiene equivalente (no hay hook que correr)
 */
function toClaudePayload(event, input, cwd) {
  const base = {
    hook_event_name: event,
    session_id: String(input.conversationId || input.conversation_id || ''),
    cwd,
  };
  if (event === 'Stop') return base;

  const call = input.toolCall || {};
  const toolName = TOOL_NAMES[call.name];
  if (!toolName) return null;
  const args = call.args || {};

  let toolInput;
  if (toolName === 'Bash') {
    toolInput = { command: String(pick(args, 'CommandLine', 'command') ?? '') };
  } else {
    toolInput = { file_path: String(pick(args, 'TargetFile', 'Path', 'path', 'file_path') ?? '') };
    if (toolName === 'Write') toolInput.content = String(pick(args, 'Content', 'CodeContent', 'content') ?? '');
    if (toolName === 'Edit') {
      toolInput.old_string = String(pick(args, 'Target', 'TargetContent', 'old_string') ?? '');
      toolInput.new_string = String(pick(args, 'Replacement', 'ReplacementContent', 'new_string') ?? '');
    }
  }
  return { ...base, tool_name: toolName, tool_input: toolInput };
}

/**
 * Comandos de `settings.json` para un evento y una herramienta, en orden.
 * El matcher es una regex que tiene que cubrir el nombre entero, como en Claude Code;
 * sin matcher (o vacío) aplica a todas.
 */
function commandsFor(settings, event, toolName) {
  const groups = (settings && settings.hooks && settings.hooks[event]) || [];
  const out = [];
  for (const group of groups) {
    const matcher = group.matcher;
    if (toolName && matcher && !new RegExp(`^(?:${matcher})$`).test(toolName)) continue;
    for (const hook of group.hooks || []) {
      if (hook.type === 'command' && hook.command) out.push(hook.command);
    }
  }
  return out;
}

/** ¿El resultado de un hook bloquea? Devuelve el motivo, o null si deja pasar. */
function blockReason(result) {
  const stderr = (result.stderr || '').trim();
  const stdout = (result.stdout || '').trim();
  if (result.status === 2) return stderr || stdout || 'Bloqueado por un guardrail del proyecto.';
  if (result.status === 0 && stdout.startsWith('{')) {
    try {
      const out = JSON.parse(stdout);
      const pre = out.hookSpecificOutput || {};
      if (out.decision === 'block' || pre.permissionDecision === 'deny') {
        return out.reason || pre.permissionDecisionReason || 'Bloqueado por un guardrail del proyecto.';
      }
    } catch {
      /* stdout que no es JSON: no decide nada */
    }
  }
  return null;
}

/** Corre un comando de settings.json (`node "${CLAUDE_PROJECT_DIR}/…/x.js"`) con el payload por stdin. */
function runCommand(raw, payload, root) {
  const command = raw.trim().replaceAll('${CLAUDE_PROJECT_DIR}', () => root);
  const script = /^node\s+(?:"([^"]+)"|(\S+))$/.exec(command);
  const opts = { input: JSON.stringify(payload), cwd: root, encoding: 'utf8', timeout: 60_000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: root } };
  return script
    ? spawnSync(process.execPath, [script[1] ?? script[2]], opts)
    : spawnSync(command, { ...opts, shell: true });
}

/** Raíz del proyecto: el primer ancestro con `.claude/settings.json`. */
function findRoot(start) {
  let dir = start;
  for (;;) {
    if (fs.existsSync(path.join(dir, '.claude', 'settings.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Lógica completa sin E/S de proceso: recibe el evento y el input crudo, devuelve lo que
 * hay que imprimir y los avisos para stderr. `run` se inyecta en los tests.
 */
function bridge(event, input, { root, settings, run = runCommand }) {
  const allow = event === 'PostToolUse' ? {} : { decision: 'allow' };
  const payload = toClaudePayload(event, input, root);
  if (!payload) return { output: allow, notes: [] };

  const notes = [];
  for (const command of commandsFor(settings, event, payload.tool_name)) {
    const reason = blockReason(run(command, payload, root));
    if (!reason) continue;
    if (event === 'PreToolUse') return { output: { decision: 'deny', reason }, notes };
    notes.push(reason);
  }
  return { output: allow, notes };
}

function main() {
  const event = process.argv[2];
  let raw = '';
  process.stdin.on('data', (chunk) => (raw += chunk));
  process.stdin.on('end', () => {
    const allow = event === 'PostToolUse' ? {} : { decision: 'allow' };
    try {
      if (!EVENTS.includes(event)) throw new Error(`evento desconocido: ${event}`);
      const root = findRoot(__dirname);
      if (!root) throw new Error('no se encontró .claude/settings.json');
      const settings = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'settings.json'), 'utf8'));
      const { output, notes } = bridge(event, raw.trim() ? JSON.parse(raw) : {}, { root, settings });
      for (const note of notes) process.stderr.write(`${note}\n`);
      process.stdout.write(JSON.stringify(output));
    } catch (err) {
      process.stderr.write(`[antigravity-bridge] ${err.message} — se deja pasar.\n`);
      process.stdout.write(JSON.stringify(allow));
    }
  });
}

if (require.main === module) main();

module.exports = { TOOL_NAMES, toClaudePayload, commandsFor, blockReason, findRoot, bridge };
