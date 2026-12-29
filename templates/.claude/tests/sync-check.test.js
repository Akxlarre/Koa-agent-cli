#!/usr/bin/env node
/**
 * sync-check.test.js — Contract tests de sync-check.js
 *
 * El hook corre el auto-indexer cuando la sesión escribió algo después de la
 * última sincronización. Casi todos los casos usan un auto-indexer de mentira
 * que anota cada corrida: lo que se prueba acá es CUÁNDO corre y qué se dice. El
 * último describe usa el script de verdad.
 */

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.resolve(__dirname, '..', 'hooks', 'sync-check.js');
const TEMPLATES = path.resolve(__dirname, '..', '..');
let proyecto;

const enProyecto = (...p) => path.join(proyecto, ...p);
const trackerPath = () => enProyecto('.claude', 'temp', 'session-writes.json');

function conTracker(rutas) {
  fs.mkdirSync(path.dirname(trackerPath()), { recursive: true });
  fs.writeFileSync(trackerPath(), JSON.stringify(rutas));
}

/** Crea un archivo con un mtime explícito, para controlar la comparación. */
function archivo(rel, hace_ms = 0) {
  const full = enProyecto(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, 'contenido');
  fechar(full, hace_ms);
  return full;
}

function fechar(full, hace_ms) {
  const t = (Date.now() - hace_ms) / 1000;
  fs.utimesSync(full, t, t);
}

/**
 * Un auto-indexer de mentira. Anota la corrida, hace lo que pida el caso y, como
 * el de verdad, guarda la caché al final: si `cuerpo` sale antes, no la guarda.
 */
function conScript(cuerpo = '') {
  const f = enProyecto('scripts', 'indices-sync.js');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, `
    const fs = require('fs');
    fs.appendFileSync('corridas.txt', 'x');
    ${cuerpo}
    fs.mkdirSync('.claude/temp', { recursive: true });
    fs.writeFileSync('.claude/temp/indices-cache.json', '{}');
  `);
}

function corridas() {
  try { return fs.readFileSync(enProyecto('corridas.txt'), 'utf-8').length; } catch { return 0; }
}

function correr(payload = {}) {
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: 's1', cwd: proyecto, ...payload }),
    encoding: 'utf8',
    cwd: proyecto,
  });
  return {
    exit: r.status,
    stderr: r.stderr || '',
    alHumano: r.stdout ? JSON.parse(r.stdout).systemMessage : '',
  };
}

beforeEach(() => { proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-sc-')); });
afterEach(() => { fs.rmSync(proyecto, { recursive: true, force: true }); });

describe('CUÁNDO SINCRONIZA', () => {
  test('si la sesión escribió algo, corre el auto-indexer y cierra', () => {
    conScript();
    archivo('src/app/x.component.ts');
    conTracker(['src/app/x.component.ts']);

    const r = correr();
    assert.equal(r.exit, 0, r.stderr);
    assert.equal(corridas(), 1);
    assert.equal(r.stderr, '', 'sincronizar es trabajo del hook: al agente no se le pide nada');
  });

  test('le dice al humano qué índices cambiaron, y solo esos', () => {
    archivo('indices/COMPONENTS.md', 60_000);
    archivo('indices/MODELS.md', 60_000);
    conScript("fs.writeFileSync('indices/COMPONENTS.md', 'nuevo');");
    archivo('src/app/x.component.ts');
    conTracker(['src/app/x.component.ts']);

    const { alHumano } = correr();
    assert.match(alHumano, /COMPONENTS\.md/);
    assert.doesNotMatch(alHumano, /MODELS\.md/);
  });

  test('una migración también: DATABASE.md sale de ahí (HUE-015)', () => {
    conScript();
    archivo('supabase/migrations/001_pedidos.sql');
    conTracker(['supabase/migrations/001_pedidos.sql']);
    correr();
    assert.equal(corridas(), 1);
  });

  test('lo escrito después de sincronizar vuelve a correr', () => {
    conScript();
    const f = archivo('src/app/x.ts');
    conTracker(['src/app/x.ts']);
    correr();
    fechar(f, -60_000);
    correr();
    assert.equal(corridas(), 2);
  });

  test('borrar un archivo rastreado también: el índice lo sigue nombrando', () => {
    conScript();
    const f = archivo('src/app/features/x.component.ts');
    conTracker(['src/app/features/x.component.ts']);
    correr();

    fs.rmSync(f);
    fechar(path.dirname(f), -60_000);
    correr();
    assert.equal(corridas(), 2);
  });

  test('un archivo borrado no lo hace correr en cada cierre', () => {
    conScript();
    archivo('src/app/otro.ts');
    conTracker(['src/app/features/borrado.component.ts']);
    correr(); correr(); correr();
    assert.equal(corridas(), 1);
  });

  test('acepta rutas absolutas en el tracker', () => {
    conScript();
    conTracker([archivo('src/app/x.ts')]);
    correr();
    assert.equal(corridas(), 1, 'write-tracker guarda absolutas si así llegan');
  });
});

describe('CUÁNDO CALLA', () => {
  const nadaQueHacer = (nombre, montar) => test(nombre, () => {
    conScript();
    montar();
    const r = correr();
    assert.deepEqual([r.exit, r.stderr, r.alHumano, corridas()], [0, '', '', 0]);
  });

  nadaQueHacer('sin tracker', () => {});
  nadaQueHacer('con tracker vacío', () => conTracker([]));
  nadaQueHacer('con tracker corrupto', () => {
    fs.mkdirSync(path.dirname(trackerPath()), { recursive: true });
    fs.writeFileSync(trackerPath(), '{ roto');
  });
  nadaQueHacer('si lo escrito es anterior a la última sincronización', () => {
    archivo('src/app/x.ts', 60_000);
    archivo('.claude/temp/indices-cache.json');
    conTracker(['src/app/x.ts']);
  });
});

describe('HUE-035 — un refactor no deja al agente en un bucle', () => {
  // El hook comparaba la fecha de los fuentes con la de los índices y salía en 2.
  // El auto-indexer no reescribe un índice que no cambió, así que después de un
  // refactor esas fechas no se movían nunca: el aviso volvía en cada cierre y
  // correr el script —lo que el aviso pedía— no lo apagaba.
  test('sin cambios en los índices: cierra, no dice nada y no vuelve a correr', () => {
    archivo('indices/COMPONENTS.md', 60_000);
    conScript();
    archivo('src/app/x.component.ts');
    conTracker(['src/app/x.component.ts']);

    for (let i = 0; i < 3; i++) {
      const r = correr({ stop_hook_active: i > 0 });
      assert.deepEqual([r.exit, r.stderr, r.alHumano], [0, '', ''], `cierre ${i + 1}`);
    }
    assert.equal(corridas(), 1, 'la referencia es la última corrida, no la fecha del índice');
  });
});

describe('SI EL AUTO-INDEXER NO PUEDE CORRER', () => {
  beforeEach(() => {
    archivo('src/app/x.ts');
    conTracker(['src/app/x.ts']);
  });

  const falla = (motivo) => conScript(`console.error('${motivo}'); process.exit(1);`);

  test('se lo dice al agente con la causa y la salida', () => {
    falla('falta typescript');
    const r = correr();
    assert.equal(r.exit, 2);
    assert.match(r.stderr, /falta typescript/);
    assert.match(r.stderr, /npm run indices:sync/);
  });

  test('una sola vez por causa', () => {
    falla('falta typescript');
    assert.equal(correr().exit, 2);
    assert.equal(correr().exit, 0, 'misma causa: ya lo sabe');
    falla('otra cosa');
    assert.equal(correr().exit, 2, 'otra causa es información nueva');
  });

  test('nunca encadena continuaciones: con stop_hook_active cierra', () => {
    falla('falta typescript');
    assert.equal(correr({ stop_hook_active: true }).exit, 0);
    assert.equal(correr().exit, 2, 'y no gastó el aviso: el agente todavía no lo leyó');
  });

  test('un proyecto sin el script también se entera', () => {
    const r = correr();
    assert.equal(r.exit, 2);
    assert.match(r.stderr, /scripts\/indices-sync\.js/);
  });

  test('un índice que el script no puede escribir se le avisa al humano, una vez', () => {
    conScript("console.warn('  ⚠  Sin marcadores en MODELS.md');");
    const r = correr();
    assert.equal(r.exit, 0);
    assert.match(r.alHumano, /Sin marcadores en MODELS\.md/);

    fechar(enProyecto('src/app/x.ts'), -60_000);
    assert.equal(correr().alHumano, '');
    assert.equal(corridas(), 2);
  });
});

describe('ACO-001 — CERRADO: sync-check no borra el tracker', () => {
  // Stop corre por RESPUESTA, no por sesión. El hook borraba session-writes.json
  // «para la próxima sesión» y dejaba sin datos a spec-diff-check y a
  // spec-reflection desde el primer cierre. La limpieza vive en session-start.
  test('el tracker sobrevive a un cierre que sincroniza y a uno que no', () => {
    conScript();
    archivo('src/app/x.ts');
    conTracker(['src/app/x.ts']);
    correr(); correr();
    assert.deepEqual(JSON.parse(fs.readFileSync(trackerPath(), 'utf-8')), ['src/app/x.ts']);
  });

  test('el hook no llama a unlinkSync ni a rmSync', () => {
    const codigo = fs.readFileSync(HOOK, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    assert.ok(!/unlinkSync|rmSync/.test(codigo),
      'ningun hook de Stop borra estado de ciclo sesion');
  });
});

describe('CON EL AUTO-INDEXER DE VERDAD', () => {
  // Los de arriba suponen que el script guarda su caché en cada corrida. Si eso
  // cambiara, el hook correría en cada cierre y ninguno lo notaría.
  let modulos = null;
  try { modulos = path.resolve(path.dirname(require.resolve('typescript/package.json')), '..'); } catch { /* */ }
  const SCRIPTS = [path.join(TEMPLATES, 'scripts'), path.join(TEMPLATES, 'boilerplate', 'scripts')]
    .find((d) => fs.existsSync(path.join(d, 'indices-sync.js')));

  test('un componente nuevo queda en COMPONENTS.md; un refactor no toca nada', {
    skip: modulos ? false : 'typescript no está instalado',
  }, () => {
    fs.writeFileSync(enProyecto('package.json'), '{"type":"module"}');
    fs.symlinkSync(modulos, enProyecto('node_modules'), 'junction');
    fs.cpSync(SCRIPTS, enProyecto('scripts'), { recursive: true });
    fs.mkdirSync(enProyecto('indices'));
    fs.writeFileSync(enProyecto('indices', 'COMPONENTS.md'),
      '# C\n<!-- AUTO-GENERATED:BEGIN -->\n<!-- AUTO-GENERATED:END -->\n');

    const rel = 'src/app/shared/components/saldo/saldo.component.ts';
    const f = archivo(rel);
    const fuente = "@Component({ selector: 'app-saldo' })\nexport class SaldoComponent { total = input(0); }\n";
    fs.writeFileSync(f, fuente);
    conTracker([rel]);

    const r = correr();
    assert.equal(r.exit, 0, r.stderr);
    assert.match(r.alHumano, /COMPONENTS\.md/);
    const indice = fs.readFileSync(enProyecto('indices', 'COMPONENTS.md'), 'utf-8');
    assert.match(indice, /app-saldo/);

    fs.writeFileSync(f, `${fuente}// refactor\n`);
    fechar(f, -1_000);
    assert.equal(correr().exit, 0);
    assert.equal(fs.readFileSync(enProyecto('indices', 'COMPONENTS.md'), 'utf-8'), indice);
  });
});
