#!/usr/bin/env node
/**
 * session-start.test.js — Contract tests del hook SessionStart
 */

const { test, describe, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { enKoa } = require('./en-koa.js');

const HOOK = path.resolve(__dirname, '..', 'hooks', 'session-start.js');

const created = [];
const flags = [];
let counter = 0;

function makeProject({ indices = {}, brief, spec } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-ss-'));
  created.push(root);
  fs.mkdirSync(path.join(root, 'indices'), { recursive: true });
  fs.mkdirSync(path.join(root, '.claude', 'temp'), { recursive: true });
  fs.mkdirSync(path.join(root, 'tmp'));

  for (const [name, body] of Object.entries(indices)) {
    fs.writeFileSync(path.join(root, 'indices', `${name}.md`), body);
  }
  if (brief !== undefined) {
    fs.mkdirSync(path.join(root, 'context'), { recursive: true });
    fs.writeFileSync(path.join(root, 'context', 'brief.md'), brief);
  }
  if (spec) {
    fs.writeFileSync(path.join(root, 'tmp', spec.name), spec.body);
  }
  return root;
}

/** Como runHook pero eligiendo el origen del SessionStart. */
function runHookConOrigen(root, source) {
  const sessionId = `ss-src-${Date.now()}-${counter++}`;
  const r = spawnSync('node', [HOOK], {
    cwd: root, encoding: 'utf8',
    input: JSON.stringify({
      hook_event_name: 'SessionStart', source, session_id: sessionId, cwd: root,
    }),
  });
  return { exitCode: r.status, sessionId };
}

function runHook(root) {
  // Tanda 3: el session_id va en el PAYLOAD, no en una env var, y el flag vive
  // dentro del proyecto — la misma ubicacion que leen pre-write-guard y
  // compact-recovery (HUE-002).
  const sessionId = `ss-test-${Date.now()}-${counter++}`;
  const flagPath = path.join(root, '.claude', 'temp', 'session', sessionId, 'discovery.flag');
  const r = spawnSync('node', [HOOK], {
    cwd: root,
    encoding: 'utf8',
    input: JSON.stringify({
      hook_event_name: 'SessionStart',
      source: 'startup',
      session_id: sessionId,
      cwd: root,
    }),
  });
  return {
    exitCode: r.status,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
    flagPath,
    flagExists: fs.existsSync(flagPath),
    flagContent: fs.existsSync(flagPath) ? fs.readFileSync(flagPath, 'utf-8') : '',
  };
}

afterEach(() => {
  while (created.length) {
    try { fs.rmSync(created.pop(), { recursive: true, force: true }); } catch { /* ignore */ }
  }
  while (flags.length) {
    try { fs.unlinkSync(flags.pop()); } catch { /* ignore */ }
  }
});

describe('SESSION START — inyeccion de indices', () => {
  test('inyecta los indices core', () => {
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# COMPONENTS\n- app-kpi-card', FACADES: '# FACADES\n- ProductosFacade' },
    }));
    assert.equal(r.exitCode, 0);
    assert.ok(r.stdout.includes('app-kpi-card'));
    assert.ok(r.stdout.includes('ProductosFacade'));
  });

  test('corta en DETAIL:BEGIN — solo Quick Reference', () => {
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# C\nQUICK-VISIBLE\n<!-- DETAIL:BEGIN -->\nLARGO-OCULTO' },
    }));
    assert.ok(r.stdout.includes('QUICK-VISIBLE'));
    assert.ok(!r.stdout.includes('LARGO-OCULTO'));
  });

  test('recorta indices desmedidos (presupuesto de tokens)', () => {
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# C\n' + 'x'.repeat(9000) },
    }));
    assert.ok(r.stdout.includes('recortado'));
    assert.ok(r.stdout.length < 9000, 'no debe volcar el indice entero');
  });

  test('no inyecta indices que no son core', () => {
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# C\ncore-ok', STYLES: '# S\nNO-CORE-TOKEN' },
    }));
    assert.ok(r.stdout.includes('core-ok'));
    assert.ok(!r.stdout.includes('NO-CORE-TOKEN'));
  });
});

describe('HUE-050 — lo que no entra se nombra', () => {
  const filas = (n) => Array.from({ length: n },
    (_, i) => `| \`app-pieza-${i}\` | \`valor:string\` | ${'descripcion '.repeat(12)}| ✅ |`).join('\n');

  test('de un indice largo llegan todos los nombres, no solo los del principio', () => {
    const r = runHook(makeProject({
      indices: { COMPONENTS: `# C\n| Componente | API | Que | Estado |\n|---|---|---|---|\n${filas(40)}` },
    }));
    for (let i = 0; i < 40; i++) assert.ok(r.stdout.includes(`\`app-pieza-${i}\``), `falta app-pieza-${i}`);
    assert.ok(r.stdout.length < 5000, `sigue siendo un resumen: ${r.stdout.length} chars`);
  });

  test('los Facades del proyecto figuran: estan en la tabla generada, despues de DETAIL:BEGIN', () => {
    const r = runHook(makeProject({
      indices: {
        FACADES: '# F\n| Facade | Dominio |\n|---|---|\n| `AuthFacade` | Sesion |\n\n<!-- DETAIL:BEGIN -->\n'
          + '<!-- AUTO-GENERATED:BEGIN -->\n| Clase | Signals |\n|---|---|\n| `PedidosFacade` | — |\n'
          + '<!-- AUTO-GENERATED:END -->\n',
      },
    }));
    assert.match(r.stdout, /También existen: `PedidosFacade`/);
    assert.ok(!/AUTO-GENERATED|DETAIL:BEGIN/.test(r.stdout), 'los marcadores no le sirven al agente');
  });

  test('los indices que reparte el blueprint entran enteros, al menos por el nombre', { skip: !enKoa }, () => {
    const real = (n) => fs.readFileSync(path.resolve(__dirname, '..', '..', 'indices', `${n}.md`), 'utf-8');
    const r = runHook(makeProject({
      indices: { COMPONENTS: real('COMPONENTS'), SERVICES: real('SERVICES'), FACADES: real('FACADES') },
    }));
    for (const n of ['app-tabs', 'app-badge', 'app-section-hero', 'ConfirmModalService', 'phone.utils']) {
      assert.ok(r.stdout.includes(`\`${n}\``), `falta ${n}`);
    }
    assert.ok(!/ y \d+ más$/m.test(r.stdout), 'algun nombre quedo afuera del techo');
  });
});

describe('SESSION START — Discovery Gate', () => {
  test('escribe el discovery flag cuando inyecto indices', () => {
    const r = runHook(makeProject({ indices: { COMPONENTS: '# C\nx' } }));
    assert.ok(r.flagExists, 'el flag debe existir');
    assert.ok(r.flagContent.includes('SESSION-START'));
    assert.ok(r.flagContent.includes('indices/COMPONENTS.md'));
  });

  test('NO escribe el flag si no hay indices que inyectar', () => {
    const r = runHook(makeProject());
    assert.ok(!r.flagExists, 'sin indices el Gate debe seguir activo');
    assert.ok(r.stdout === '' || r.stdout.includes('Discovery Gate sigue activo'));
  });

  test('el flag que escribe es legible por compact-recovery', () => {
    // compact-recovery parsea /indices\/([\w-]+)\.md/i sobre el flag
    const r = runHook(makeProject({ indices: { FACADES: '# F\nx' } }));
    const m = r.flagContent.match(/indices\/([\w-]+)\.md/i);
    assert.ok(m, 'el formato del flag debe seguir el contrato');
    assert.equal(m[1].toUpperCase(), 'FACADES');
  });
});

describe('SESSION START — brief', () => {
  test('avisa si el brief tiene mas de 7 dias', () => {
    const old = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# C\nx' },
      brief: `# Brief\n**last_updated:** ${old}\n## Objetivo\n` + 'contenido real del objetivo '.repeat(5),
    }));
    assert.ok(r.stdout.includes('BRIEF DESACTUALIZADO'));
    assert.ok(r.stdout.includes('30 días') || r.stdout.includes('30 dias'));
  });

  test('no avisa si el brief esta fresco', () => {
    const today = new Date().toISOString().slice(0, 10);
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# C\nx' },
      brief: `# Brief\n**last_updated:** ${today}\n## Objetivo\n` + 'contenido real del objetivo '.repeat(5),
    }));
    assert.ok(!r.stdout.includes('BRIEF DESACTUALIZADO'));
  });

  test('salta el brief si es solo plantilla vacia', () => {
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# C\nx' },
      brief: '# Brief\n<!-- ' + 'y'.repeat(400) + ' -->\n',
    }));
    assert.ok(!r.stdout.includes('objetivo de esta sesión'));
  });

  test('DEC-006: la plantilla real de context/brief.md, sin llenar, tampoco se inyecta', { skip: !enKoa }, () => {
    const plantilla = fs.readFileSync(path.resolve(__dirname, '..', '..', 'context', 'brief.md'), 'utf-8');
    const r = runHook(makeProject({ indices: { COMPONENTS: '# C\nx' }, brief: plantilla }));
    assert.ok(!r.stdout.includes('context/brief.md (objetivo'), 'pasaba por su propio andamiaje');
  });
});

describe('SESSION START — task-spec pendiente', () => {
  test('reporta trabajo pendiente de una sesion anterior', () => {
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# C\nx' },
      spec: { name: 'task-spec-20260101-120000.md', body: '# S\n- [x] hecho\n- [ ] quedo-pendiente\n' },
    }));
    assert.ok(r.stdout.includes('quedo-pendiente'));
    assert.ok(!r.stdout.includes('hecho'));
  });

  test('no menciona el spec si esta completo', () => {
    const r = runHook(makeProject({
      indices: { COMPONENTS: '# C\nx' },
      spec: { name: 'task-spec-20260101-120000.md', body: '# S\n- [x] todo hecho\n' },
    }));
    assert.ok(!r.stdout.includes('Trabajo pendiente'));
  });
});

describe('SESSION START — fail-open', () => {
  test('proyecto vacio no revienta', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-ss-empty-'));
    created.push(root);
    const r = runHook(root);
    assert.equal(r.exitCode, 0);
    assert.equal(r.stderr, '');
  });
});

describe('ACO-001 / INC-020 — la limpieza de ciclo sesion vive aca', () => {
  const writesPath = (root) => path.join(root, '.claude', 'temp', 'session-writes.json');

  function conWrites(root) {
    fs.mkdirSync(path.dirname(writesPath(root)), { recursive: true });
    fs.writeFileSync(writesPath(root), JSON.stringify(['src/app/x.ts']));
  }

  test('con origen "startup" borra session-writes.json', () => {
    const root = makeProject();
    conWrites(root);
    runHookConOrigen(root, 'startup');
    assert.equal(fs.existsSync(writesPath(root)), false,
      'un arranque real empieza de cero');
  });

  test('y con él la foto que spec-reflection toma de ese archivo', () => {
    // Una foto de la sesión anterior haría pasar por «ya estaba» lo que se
    // vuelva a escribir en esta, y la deriva de alcance quedaría muda.
    const root = makeProject();
    conWrites(root);
    const base = path.join(root, '.claude', 'temp', 'spec-scope-base.json');
    fs.writeFileSync(base, JSON.stringify({ spec: 'task-spec-x.md', previas: ['src/app/x.ts'] }));
    runHookConOrigen(root, 'startup');
    assert.equal(fs.existsSync(base), false);
  });

  test('pero en un resume la foto sigue: la tarea está en curso', () => {
    const root = makeProject();
    conWrites(root);
    const base = path.join(root, '.claude', 'temp', 'spec-scope-base.json');
    fs.writeFileSync(base, '{}');
    runHookConOrigen(root, 'resume');
    assert.ok(fs.existsSync(base));
  });

  for (const source of ['resume', 'compact', 'fork', 'clear']) {
    test(`con origen "${source}" NO lo borra — la sesion sigue viva`, () => {
      const root = makeProject();
      conWrites(root);
      runHookConOrigen(root, source);
      assert.ok(fs.existsSync(writesPath(root)),
        'SessionStart corre en los cinco origenes: borrar aca perderia el trabajo en curso');
    });
  }

  test('sin campo source tampoco borra — solo "startup" es destructivo', () => {
    // runHook manda source:'startup', asi que aca se arma el payload a mano.
    const root = makeProject();
    conWrites(root);
    spawnSync('node', [HOOK], {
      cwd: root, encoding: 'utf8',
      input: JSON.stringify({ hook_event_name: 'SessionStart', session_id: 's', cwd: root }),
    });
    assert.ok(fs.existsSync(writesPath(root)),
      'ante la duda no se borra: el costo de no limpiar es acumular, el de limpiar es perder');
  });
});
