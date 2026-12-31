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
 * Ahí también están los hooks propios del proyecto, así que cada uno se lee como lo lee
 * Claude Code: `matcher`, `if`, `args`, `timeout`, `async` y `onFailure`. Uno que no se
 * entiende no corre, y los demás sí (HUE-076).
 *
 * Lo que hace por evento:
 *   - Traduce la herramienta (write_file → Write, edit_file → Edit, read_file → Read,
 *     run_command → Bash) y sus argumentos al payload que esperan los hooks
 *     (`tool_name`, `tool_input`, `session_id`, `cwd`, `hook_event_name`).
 *   - Corre, en orden, los hooks de `settings.json` que le tocan a esa llamada.
 *   - PreToolUse: el primero que bloquea decide `{ decision: "deny", reason }`. Si ninguno
 *     bloquea y alguno pregunta, `force_ask`: Antigravity le pregunta a la persona.
 *   - PostToolUse y Stop: corren todos (trackers, avisos). Lo que digan va a stderr.
 *
 * Lo que no hace está en `docs/HOOKS-SYSTEM.md`, sección Antigravity.
 *
 * Si el propio puente falla (settings ilegible, payload roto), deja pasar y lo dice en
 * stderr: un adaptador roto no puede trabar todo el trabajo. Los guards en sí deciden igual
 * que con Claude Code.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

/** Herramienta de Antigravity → nombre de Claude Code que esperan los matchers y los hooks. */
const TOOL_NAMES = {
  write_file: 'Write',
  edit_file: 'Edit',
  read_file: 'Read',
  run_command: 'Bash',
};

const EVENTS = ['PreToolUse', 'PostToolUse', 'Stop'];

/** Los segundos que Claude Code espera a un hook que no dice cuántos. */
const TIMEOUT = 600;

/** Primer valor definido entre varias grafías del mismo argumento. */
function pick(args, ...keys) {
  for (const k of keys) if (args[k] !== undefined && args[k] !== null) return args[k];
  return undefined;
}

/**
 * Payload con la forma de Claude Code a partir del de Antigravity.
 * @returns {object|null} null si la herramienta no tiene equivalente (no hay hook que correr)
 */
function toClaudePayload(event, input, root) {
  const call = input.toolCall || {};
  const args = call.args || {};
  const base = {
    hook_event_name: event,
    session_id: String(input.conversationId || input.conversation_id || ''),
    cwd: path.resolve(root, String(input.cwd || ''), String(args.Cwd || '')), // dónde está parado el agente
  };
  if (event === 'Stop') return base;

  const toolName = TOOL_NAMES[call.name];
  if (!toolName) return null;

  let toolInput;
  if (toolName === 'Bash') {
    toolInput = { command: String(pick(args, 'CommandLine', 'command') ?? '') };
  } else {
    toolInput = { file_path: String(pick(args, 'TargetFile', 'AbsolutePath', 'Path', 'path', 'file_path') ?? '') };
    if (toolName === 'Write') toolInput.content = String(pick(args, 'Content', 'CodeContent', 'content') ?? '');
    if (toolName === 'Edit') {
      toolInput.old_string = String(pick(args, 'Target', 'TargetContent', 'old_string') ?? '');
      toolInput.new_string = String(pick(args, 'Replacement', 'ReplacementContent', 'new_string') ?? '');
    }
  }
  return { ...base, tool_name: toolName, tool_input: toolInput };
}

// ─── ¿Le toca a esta llamada? Como lo decide Claude Code ─────────────────────

/**
 * ¿El `matcher` acepta la herramienta? Vacío o `*`, todas. Con letras, `|` y `,` es una lista de
 * nombres; con cualquier otro signo, una expresión regular sin anclar. Stop no tiene herramienta.
 */
function matches(matcher, toolName) {
  if (!toolName || !matcher || matcher === '*') return true;
  if (/^[\w\s,|-]+$/.test(matcher)) return matcher.split(/[|,]/).some((name) => name.trim() === toolName);
  return new RegExp(matcher).test(toolName);
}

/** ¿El `if` de un hook alcanza a la llamada? Es una regla de permisos: `Bash(git push *)`, `Edit(src/**)`. */
function applies(rule, payload, root) {
  if (!rule) return true;
  const [, tool, pattern] = /^([\w-]+)(?:\(([\s\S]*)\))?$/.exec(rule) ?? [];
  if (!tool || tool !== payload.tool_name) return false;
  if (!pattern || pattern === '*') return true;
  return tool === 'Bash'
    ? matchesCommand(pattern, payload.tool_input.command, root)
    : matchesPath(pattern, payload.tool_input.file_path, payload.cwd, root);
}

/** Va delante de un comando, y no es el que importa: `sudo rm x` también es `rm x`. */
const WRAPPERS = new Set([
  'builtin', 'chrt', 'command', 'doas', 'env', 'exec', 'flock', 'function', 'ionice', 'nice', 'noglob', 'nohup', 'pkexec',
  'setsid', 'stdbuf', 'strace', 'sudo', 'time', 'timeout', 'watch', 'xargs',
]);
/** `command -v rm` pregunta por `rm`, y no lo corre. */
const wraps = ([program, first]) => (WRAPPERS.has(program) || /^-\w+$/.test(program)) && !/^-v$/i.test(first);

/**
 * ¿Algún comando de la línea calza con el patrón? La línea la separa el lector de los guards de Koa.
 * En la duda, sí: el hook corre y decide él, como en Claude Code.
 */
function matchesCommand(pattern, line, root) {
  const text = complete(line);
  let commands;
  try {
    const { leer } = require(path.join(root, '.claude', 'hooks', 'lib', 'shell.js'));
    commands = leer(text.replace(/`((?:\\[\s\S]|[^`\\])*)`/g, '$($1)'), root).filter((c) => !c.para);
  } catch {
    return true;
  }
  const rule = pattern.trim().replace(/\s+/g, ' ').replace(/:\*$/, ' *');
  const source = rule
    .replace(/\\\*|[\\^$.*+?()[\]{}|]/g, (c) => (c === '*' ? '[^]*' : c === '\\*' ? c : `\\${c}`))
    .replace(/^([^*]*) \[\^\]\*$/, '$1(?: [^]*)?'); // `rm *` también es `rm` solo
  const re = new RegExp(`^${source}$`);
  const found = commands.some(({ palabras, texto }) => {
    const behind = wraps(palabras) ? palabras.map((_, i) => palabras.slice(i).join(' ')) : [];
    return [texto.trim(), palabras.join(' '), ...behind].some((form) => re.test(form));
  });
  return found || uncertain(text, commands, /^[^\s*]+ ?\*$/.test(rule));
}

/** Lo que le da otro valor a una variable. */
const REASSIGNMENT = /(?:^|[\s;&|(])(\w+)\+?=|\b(?:for|select|read|unset|mapfile|readarray|getopts|printf)\b([^;&|\n]*)/g;

/**
 * La línea con las variables que ella misma define ya completadas: `S=/tmp/x; ls $S` es `ls /tmp/x`. La que no se sabe
 * qué vale queda como está, y también la que dice adónde va un `>`.
 */
function complete(line) {
  const values = new Map([['HOME', os.homedir()]]);
  const value = (name, plain) => (plain.test(values.get(name) ?? '$') ? values.get(name) : `$${name}`);
  const put = (text) => text.replace(/\\[^]|'[^']*'|[<>]\s*"?[^\s"|;&]*|"(?:\\[^]|[^"\\])*"|\$(\w+)/g, (part, name) => {
    if (part[0] === '"') return part.replace(/\\[^]|\$(\w+)/g, (it, inside) => (inside ? value(inside, /^[^"$`\\]*$/) : it));
    return name ? value(name, /^[^\s"'$`\\*?[\]{}]+$/) : part; // sin comillas, la shell parte los espacios y completa un `*`
  });

  const assignment = /\s*(?:export\s+)?(\w+)=([^\s;&|`'"()~{}*?[\]]*|'[^']*'|"[^"`\\]*")\s*(?:;|&&|\n)/y; // al empezar la línea
  let done = '';
  let rest = line;
  for (let m; (m = assignment.exec(line)); rest = line.slice(assignment.lastIndex)) {
    const literal = m[2][0] === "'" ? m[2].slice(1, -1) : put(m[2]).replace(/"/g, '');
    if (values.has(m[1]) || literal.includes('$')) break;
    done += put(m[0]);
    values.set(m[1], literal);
  }
  for (const [, name, names = ''] of rest.matchAll(REASSIGNMENT)) [name, ...names.split(/\s+/)].forEach((it) => values.delete(it));
  return done + put(rest);
}

/** Un heredoc con el final entre comillas no se completa: su texto va tal cual, y si no cierra llega hasta el final. */
const LITERAL_HEREDOC = /(?:\$\(cat\s+)?<<-?[ \t]*(['"\\])(\w+)['"]?([^\n]*)(?:\n[^]*?^[ \t]*\2$|(?:\n[^]*)?(?![^]))/gm;
/** `$X` y `${X}`, los demás heredocs, `{a,b}`, y un programa que sale de `$(…)`. */
const COMPLETED = /\$\{?[\w@*#!$?-]|(?<!<)<<(?!<)|\{(?=[^\s{}]*\})[^\s{}]*?(?:,|\.\.)|(?:^|[;&|(\n])\s*"?\$\((?!\()/;
/** Un argumento que es todo `$(…)`, y uno que es todo `$X`. */
const SUBSTITUTION = /\s"?(?:\$\((?!\()|`)/;
const LONE_VARIABLE = /^\$(?:\w+|[@*#!$?-])$/;
/** Lo que la shell ya trae: en el medio de un texto entre comillas, no cambia qué corre. */
const ENVIRONMENT = new RegExp(`\\$(?:[?$#!-]|(?:${[
  'BASHPID', 'BASH_VERSION', 'EUID', 'HISTFILE', 'HOME', 'HOSTNAME', 'IFS', 'LINENO', 'LOGNAME', 'OLDPWD', 'PATH', 'PPID', 'PWD',
  'RANDOM', 'SECONDS', 'SHELL', 'SHLVL', 'TMPDIR', 'UID', 'USER',
].join('|')})\\b)`, 'g');

/**
 * ¿Queda algo de la línea que recién se sabe al correrla? Un argumento que es todo `$(…)` o `$X` cuenta solo si la
 * regla pide más que el programa: para `rm *` alcanza con ver que el programa es otro.
 */
function uncertain(line, commands, onlyProgram) {
  let text = line
    .replace(LITERAL_HEREDOC, '$3')
    .replace(/\\[^]|\$?'[^']*'|"((?:\\[^]|[^"\\])*)"/g, (part, quoted) => {
      if (quoted === undefined) return part[0] === '$' ? '$_' : ''; // $'\x72m' es rm
      if (LONE_VARIABLE.test(quoted)) return part;
      // En un texto, los espacios pasan a `_`: así `"rama: $(…)"` no se confunde abajo con un argumento que es todo `$(…)`.
      return `"${quoted.replace(/\\[^]|(?<!\$)\{|<</g, '').replace(ENVIRONMENT, '').replace(/\s/g, '_')}"`;
    });
  if (!onlyProgram && SUBSTITUTION.test(text)) return true;

  const words = commands[0]?.palabras ?? [];
  if (onlyProgram && commands.length === 1 && /^\w/.test(words[0]) && !wraps(words)) {
    text = text.split(/\s+/).filter((word, i, all) => !LONE_VARIABLE.test(word) || /[<>]$/.test(all[i - 1])).join(' ');
  }
  return COMPLETED.test(text);
}

/** ¿El patrón alcanza al archivo? Sintaxis de `.gitignore`, sin distinguir mayúsculas. */
function matchesPath(pattern, file, cwd, root) {
  const [, prefix = '', rest] = /^(\/\/|~\/|\/|\.\/)?\/*([^]*?)\/*$/.exec(pattern.trim());
  const anywhere = !prefix && /^\*(?:\*\/|[^/]*$)/.test(rest); // `*.ts` y `**/x.ts`, también afuera del proyecto
  const base = prefix === '//' || anywhere ? '/' : { '~/': os.homedir(), '/': root }[prefix] ?? cwd;
  const posix = (p) => p.replace(/\\/g, '/').replace(/^([a-z]):/i, '/$1');
  const relative = path.posix.relative(posix(base), posix(path.resolve(cwd, file)));
  if (/^\.\.(?:\/|$)/.test(relative)) return false;

  const source = rest.replace(/(^|\/)\*\*\/|\/\*\*$|\*+|\?|\[[^\]]+\]|\\?[^]/g, (t, start) => {
    if (t.endsWith('**/')) return `${start}(?:.*/)?`;
    if (t === '/**') return ''; // lo de adentro entra igual, abajo
    if (t[0] === '*') return '[^/]*';
    if (t === '?') return '[^/]';
    if (t[0] === '[' && t.length > 1) return t.replace('[^', '[\\^');
    return t.slice(-1).replace(/\W/, '\\$&');
  });
  const anywhereInside = ['', './'].includes(prefix) && !rest.includes('/') ? '(?:.*/)?' : '';
  return new RegExp(`^${anywhereInside}${source}(?:/.*)?$`, 'i').test(relative);
}

/** Los hooks de settings.json que le tocan a la llamada, en orden. Uno que no se entiende no corre; los demás sí. */
function hooksFor(settings, event, payload, root, notes = []) {
  const out = [];
  for (const group of settings?.hooks?.[event] ?? []) {
    for (const hook of group?.hooks ?? []) {
      try {
        if (matches(group.matcher, payload.tool_name) && applies(hook.if, payload, root)) out.push(hook);
      } catch (err) {
        notes.push(`[antigravity-bridge] No corre un hook que no se entiende (${label(hook)}): ${err.message}`);
      }
    }
  }
  return out;
}

// ─── Correrlo y leer qué decidió ─────────────────────────────────────────────

/** Cómo se nombra un hook en un aviso. */
const label = (hook) => [hook?.command ?? hook?.type].concat(hook?.args ?? []).join(' ');

/** `node "ruta/x.js"`, sin nada que tenga que completar la shell. */
const PLAIN_NODE = /^\s*node\s+(?:"((?:\$\{CLAUDE_PROJECT_DIR\})?[^"$`\\]+)"|((?:\$\{CLAUDE_PROJECT_DIR\})?[\w./@-]+))\s*$/;

/** Corre un hook con el payload por stdin: con `args`, el programa directo; sin `args`, la shell. */
function runHook(hook, payload, root) {
  if (hook.type !== 'command') return { status: null, stderr: `los de tipo «${hook.type}» solo corren en Claude Code` };
  const opts = { cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: root }, windowsHide: true };
  const input = JSON.stringify(payload);
  const here = (text) => text.replaceAll('${CLAUDE_PROJECT_DIR}', () => root);

  let [program, args] = [hook.command, []];
  const script = PLAIN_NODE.exec(hook.command);
  if (hook.args) {
    [program, args] = [here(program), hook.args.map(here)];
  } else if (script) { // con el Node que ya está corriendo
    [program, args] = [process.execPath, [here(script[1] ?? script[2])]];
  } else { // la shell completa la variable; la de Windows no conoce `$X`, y recibe la ruta
    opts.shell = true;
    if (process.platform === 'win32') program = program.replace(/\$\{?CLAUDE_PROJECT_DIR\}?/g, () => root);
  }

  if (hook.async || hook.asyncRewake) { // no se lo espera, y no decide
    const child = spawn(program, args, { ...opts, detached: true, stdio: ['pipe', 'ignore', 'ignore'] });
    for (const it of [child, child.stdin]) it.on('error', () => {});
    child.stdin.end(input);
    child.unref();
    return { status: 0 };
  }
  return spawnSync(program, args, {
    ...opts, input, encoding: 'utf8', maxBuffer: Infinity, timeout: (hook.timeout ?? TIMEOUT) * 1000, killSignal: 'SIGKILL',
  });
}

/**
 * Qué decidió un hook, leído como lo lee Claude Code: sale con 2, o imprime un JSON que bloquea o pregunta. Uno que
 * no pudo correr deja pasar, salvo que diga `onFailure: "block"`.
 * @returns {{ decision?: 'deny' | 'ask', reason?: string, failure?: string }}
 */
function verdict(event, hook, result) {
  const [stdout, stderr] = [result.stdout, result.stderr].map((s) => (s ?? '').trim());
  const isJson = /^\{[^]*\}$/.test(stdout);
  let failure = [0, 2].includes(result.status) ? '' : stderr || result.error?.message || `salió con ${result.status}`;
  let out = {};
  try { if (isJson) out = JSON.parse(stdout); } catch (err) { failure ||= err.message; }
  const own = out.hookSpecificOutput?.hookEventName === event ? out.hookSpecificOutput : {};
  const says = own.permissionDecision;
  if (says && !['allow', 'ask', 'defer', 'deny'].includes(says)) failure ||= `«${says}» no es una decisión`;

  const reason = own.permissionDecisionReason || out.reason || out.stopReason;
  if (result.status === 2 || out.decision === 'block' || says === 'deny' || out.continue === false) {
    return { decision: 'deny', reason: reason || stderr || (!isJson && stdout) || 'Bloqueado por un guardrail del proyecto.' };
  }
  if (failure && hook.onFailure === 'block' && event === 'PreToolUse') {
    return { decision: 'deny', reason: `Un control del proyecto no pudo correr, y sin él esto no pasa: ${label(hook)}\n${failure}` };
  }
  if (says === 'ask') return { decision: 'ask', reason: reason || 'Un guardrail del proyecto pide confirmarlo.' };
  return failure ? { failure } : {};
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
function bridge(event, input, { root, settings, run = runHook }) {
  let output = event === 'PostToolUse' ? {} : { decision: 'allow' };
  const notes = [];
  const payload = toClaudePayload(event, input, root);
  if (!payload) return { output, notes };

  for (const hook of hooksFor(settings, event, payload, root, notes)) {
    let result;
    try { result = run(hook, payload, root); } catch (error) { result = { status: null, error }; }
    const { decision, reason, failure } = verdict(event, hook, result);
    if (failure) notes.push(`[antigravity-bridge] No pudo correr un hook (${label(hook)}): ${failure}`);
    if (!decision) continue;
    if (event !== 'PreToolUse') notes.push(reason);
    else if (decision === 'deny') return { output: { decision, reason }, notes };
    else if (output.decision === 'allow') output = { decision: 'force_ask', reason };
  }
  return { output, notes };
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
      // Algunos editores de Windows guardan con un BOM adelante: Claude Code lo lee igual, y `JSON.parse` no.
      const settings = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'settings.json'), 'utf8').replace(/^\uFEFF/, ''));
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

module.exports = { TOOL_NAMES, toClaudePayload, matches, applies, hooksFor, runHook, verdict, findRoot, bridge };
