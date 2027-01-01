#!/usr/bin/env node
/**
 * settings.test.js — Contract tests de .claude/settings.json
 *
 * HUE-009. El cableado es la unica pieza sin la cual NADA del harness corre, y
 * no habia ningun test que lo mirara: un hook renombrado, un typo en la ruta o
 * un evento mal escrito no fallan ruidoso — el hook simplemente no corre nunca,
 * y el guardrail queda apagado en todos los proyectos generados.
 *
 * Se verifica lo que se puede verificar sin el runtime:
 *   1. Cada comando cableado apunta a un archivo que existe.
 *   2. Cada archivo referenciado se parsea (node --check).
 *   3. Los eventos son eventos que Claude Code emite de verdad.
 *   4. Los dos matchers que llevan semantica estan puestos.
 *
 * 1 y 2 valen para cualquier hook, tambien los que agrego el proyecto. Lo demas, para los de Koa.
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { PROYECTO, conectados, corre } = require('./conectados.js');

const CLAUDE = path.resolve(__dirname, '..');
const SETTINGS = JSON.parse(fs.readFileSync(path.join(CLAUDE, 'settings.json'), 'utf-8'));
const DE_KOA = conectados.filter((h) => h.deKoa);
/** Los hooks de Koa que corren cuando el agente usa una herramienta, en orden. */
const deKoaPara = (evento, tool) => DE_KOA.filter((h) => h.evento === evento
  && (['', '*'].includes(h.matcher) || new RegExp(`^(?:${h.matcher})$`).test(tool)));

/** Los eventos que el runtime emite. Un typo aca es un hook que no corre jamas. */
const EVENTOS = new Set([
  'SessionStart', 'SessionEnd', 'UserPromptSubmit',
  'PreToolUse', 'PostToolUse', 'PostToolUseFailure',
  'PreCompact', 'PostCompact',
  'Stop', 'StopFailure', 'SubagentStart', 'SubagentStop', 'Notification',
]);

/** Los archivos que corre un hook, con el agente en `src/app`: despues de un `cd`, una ruta relativa sale de ahi. */
const desdeSrcApp = (hook) => corre(hook, path.join(PROYECTO, 'src', 'app')).map((f) => path.relative(PROYECTO, f).split(path.sep).join('/'));
const noEstan = (hook) => desdeSrcApp(hook).filter((f) => !fs.existsSync(path.join(PROYECTO, f)));
const nombre = ({ type, command = type, args = [] }) => [command, ...args].join(' ');

describe('CADA COMANDO CABLEADO APUNTA A UN ARCHIVO QUE EXISTE (HUE-009)', () => {
  for (const { evento, hook } of conectados.filter((h) => desdeSrcApp(h.hook).length > 0)) {
    test(`${evento} → ${nombre(hook)}`, () => {
      assert.deepEqual(noEstan(hook), [], 'con el agente en src/app no esta. Si la ruta es relativa, va desde ${CLAUDE_PROJECT_DIR}');
    });
  }

  test('el detector encuentra rutas de verdad', () => {
    // Si fallara, el describe pasaria en verde sin mirar nada.
    assert.ok(DE_KOA.length >= 10, `solo ${DE_KOA.length} hooks de Koa cableados?`);
  });

  // Cada forma de escribir un hook, y los archivos que corre.
  for (const [hook, ...archivos] of [
    [{ command: 'node "${CLAUDE_PROJECT_DIR}/.claude/a b.js" --rapido' }, '.claude/a b.js'],
    [{ command: '"$CLAUDE_PROJECT_DIR"/x.sh' }, 'x.sh'],
    [{ command: 'cd "$CLAUDE_PROJECT_DIR" && python3 x.py; bash y.sh' }, 'x.py', 'y.sh'],
    [{ command: `bash -eu -o pipefail -c 'node "$CLAUDE_PROJECT_DIR/x.mjs" | tee x.log'` }, 'x.mjs'],
    [{ command: 'bash', args: ['${CLAUDE_PROJECT_DIR}/x.sh'] }, 'x.sh'],
    [{ command: '${CLAUDE_PROJECT_DIR}/x', args: [] }, 'x'],
    [{ command: 'node .claude/hooks/x.js' }, 'src/app/.claude/hooks/x.js'],
    [{ command: './x' }, 'src/app/x'],
    [{ command: 'bash', args: ['$CLAUDE_PROJECT_DIR/x.sh'] }, 'src/app/$CLAUDE_PROJECT_DIR/x.sh'],
    [{ command: 'npx prettier --write . --config x.mjs' }],
    [{ command: 'node --version' }],
    [{ command: `jq -r '.tool_input.file_path' | xargs npx eslint --fix` }],
    [{ command: '"$(git rev-parse --show-toplevel)"/x.sh' }],
    [{ command: 'cd "$(git rev-parse --show-toplevel)" && node x.js' }],
    [{ command: 'bash ~/.claude/hooks/x.sh' }],
    [{ type: 'prompt', prompt: 'node x.js' }],
  ]) {
    test(`${nombre(hook)} → ${archivos.join(' y ') || 'ninguno del proyecto'}`, () => assert.deepEqual(desdeSrcApp(hook), archivos));
  }

  test('y una ruta inventada lo romperia', () => {
    assert.deepEqual(noEstan({ command: 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/no-existe.js"' }), ['.claude/hooks/no-existe.js']);
  });

  test('una ruta relativa no cuenta: tras un `cd` ese hook no arranca (HUE-042)', () => {
    assert.deepEqual(noEstan({ command: 'node .claude/hooks/sync-check.js' }), ['src/app/.claude/hooks/sync-check.js']);
  });
});

describe('CADA HOOK CABLEADO SE PARSEA', () => {
  for (const archivo of new Set(conectados.flatMap((h) => corre(h.hook, PROYECTO)).filter((f) => /\.[cm]?js$/.test(f)))) {
    test(path.relative(PROYECTO, archivo), () => {
      if (!fs.existsSync(archivo)) return; // lo cubre el describe anterior
      const r = spawnSync('node', ['--check', archivo], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
    });
  }
});

describe('LOS EVENTOS EXISTEN', () => {
  // De uno del proyecto avisa Claude Code al arrancar, que suma eventos seguido: con esta lista, uno nuevo daria rojo.
  for (const evento of new Set(DE_KOA.map((h) => h.evento))) {
    test(`${evento} es un evento del runtime`, () => {
      assert.ok(EVENTOS.has(evento), `"${evento}" no lo emite nadie: el hook nunca corre`);
    });
  }

  test('todo hook es de tipo command', () => {
    for (const h of DE_KOA) assert.equal(h.hook.type, 'command', h.deKoa);
  });
});

describe('EL ORDEN QUE LLEVA SEMANTICA (ACO-004)', () => {
  // El orden de los hooks dentro de un evento era un contrato tacito: tres
  // dependencias reales y solo una escrita, en el docblock de plan-injector.
  // Reordenar settings.json no rompia ningun test — rompia el harness en silencio.
  //
  // Se declaran las que existen HOY. Una de las tres que encontro la auditoria ya
  // no existe: `sync-check` borraba session-writes.json y por eso tenia que ir
  // DESPUES de spec-reflection; desde ACO-001 no borra nada y la dependencia se
  // disolvio en vez de documentarse. Un contrato que deja de ser necesario se
  // saca, no se hereda.
  const DEPENDENCIAS = [
    {
      evento: 'PreToolUse',
      antes: 'hooks/sdd/spec-gate.js',
      despues: 'hooks/sdd/plan-injector.js',
      porque: 'el injector inyectaria el contrato SDD sobre una escritura que el gate iba a bloquear',
    },
    {
      evento: 'PostToolUse',
      antes: 'hooks/write-tracker.js',
      despues: 'scripts/post-edit.js',
      porque: 'post-edit corre prettier y puede tardar: el tracker registra la escritura primero',
    },
  ];

  const ordenDe = (evento) => deKoaPara(evento, 'Edit').map((h) => h.deKoa);

  for (const d of DEPENDENCIAS) {
    test(`${d.antes} antes que ${d.despues} — ${d.porque}`, () => {
      const orden = ordenDe(d.evento);
      const i = orden.indexOf(d.antes);
      const j = orden.indexOf(d.despues);
      assert.ok(i !== -1, `${d.antes} no esta cableado en ${d.evento}`);
      assert.ok(j !== -1, `${d.despues} no esta cableado en ${d.evento}`);
      assert.ok(i < j, `el orden actual es ${orden.join(' → ')}`);
    });
  }

  test('el detector lee el orden real, no uno inventado', () => {
    const orden = ordenDe('PreToolUse');
    assert.ok(orden.length >= 4, `solo ${orden.length} hooks en PreToolUse`);
    const texto = JSON.stringify(SETTINGS.hooks.PreToolUse);
    assert.deepEqual(orden, [...orden].sort((a, b) => texto.indexOf(a) - texto.indexOf(b)));
  });

  test('la dependencia ENTRE eventos tambien queda escrita', () => {
    // discovery-tracker (PostToolUse Read) tiene que haber corrido antes de que
    // el Gate (PreToolUse Edit) mire el flag. No es orden DENTRO de un evento:
    // es que el evento que lo escribe ocurra antes que el que lo lee, y eso no
    // se puede fijar en settings.json — solo documentarse.
    const doc = fs.readFileSync(path.join(CLAUDE, '..', 'docs', 'HOOKS-SYSTEM.md'), 'utf-8');
    assert.match(doc, /Orden que importa/,
      'HOOKS-SYSTEM.md debe declarar las dependencias de orden');
    assert.match(doc, /discovery-tracker/);
  });
});

describe('LO QUE SE LE PREGUNTA A LA PERSONA', () => {
  // La regla nativa es lo unico que pregunta tambien con bypassPermissions (medido en Claude Code 2.1.358).
  for (const ruta of ['/.claude/hooks/**', '/.claude/settings.json', '/.claude/settings.local.json']) {
    test(`Edit y Write sobre ${ruta}`, () => assert.ok(SETTINGS.permissions.ask.includes(`Edit(${ruta})`)));
  }
});

test('LO QUE NADIE PUEDE USAR: `browser_run_code_unsafe` corre comandos en la maquina, y el Bash Guard no los ve (HUE-077)', () => {
  // Con `*`, tambien si el servidor del navegador tiene otro nombre: con un plugin es `plugin_playwright_playwright`.
  assert.ok(SETTINGS.permissions.deny.includes('mcp__*__browser_run_code_unsafe'));
});

describe('UN HOOK QUE NO ARRANCA', () => {
  // Por defecto Claude Code sigue adelante: con `lib/raiz.js` roto, `supabase db push` pasaba.
  const antesDe = (tool) => deKoaPara('PreToolUse', tool);

  test('frena la terminal: ahi se cuida lo que git no recupera', () => {
    assert.ok(antesDe('Bash').length >= 3);
    for (const h of antesDe('Bash')) assert.equal(h.hook.onFailure, 'block', h.deKoa);
  });

  for (const tool of ['mcp__claude_ai_Supabase__execute_sql', 'mcp__playwright__browser_evaluate', 'mcp__plugin_playwright_playwright__browser_snapshot']) {
    test(`y las MCP de Supabase y del navegador, se llame como se llame el servidor: ${tool}`, () => {
      const [h] = antesDe(tool);
      assert.equal(h?.deKoa, 'hooks/bash-guard.js');
      assert.equal(h.hook.onFailure, 'block');
    });
  }

  test('y no las ediciones: el agente no podria arreglar el hook', () => {
    for (const h of antesDe('Edit')) assert.notEqual(h.hook.onFailure, 'block', h.deKoa);
  });
});

describe('LOS MATCHERS QUE LLEVAN SEMANTICA', () => {
  test('SessionStart excluye compact (INC-020, CAR-004)', () => {
    const { matcher } = DE_KOA.find((h) => h.deKoa === 'hooks/session-start.js');
    assert.ok(matcher, 'sin matcher corre tambien en compact y duplica la inyeccion');
    assert.ok(!matcher.includes('compact'), matcher);
    assert.ok(matcher.includes('startup'), matcher);
  });

  test('el auto-cierre del hotfix vive en SessionEnd, no en Stop (INC-007)', () => {
    const donde = DE_KOA.filter((h) => h.deKoa === 'hooks/sdd/hotfix-autoclose.js').map((h) => h.evento);
    assert.deepEqual(donde, ['SessionEnd']);
  });
});
