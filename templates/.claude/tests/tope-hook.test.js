/**
 * HUE-097 — lo que un hook le dice al agente entra en los 10.000 chars que Claude Code deja pasar. Lo que se
 * pasa va a un archivo que nadie abre, y el agente ve los primeros 2.000. plan-injector tiene los suyos en su test.
 */
const { test, describe, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const budget = require('../hooks/lib/budget.js');

const LIMITE = 10000;
let raiz;
afterEach(() => { if (raiz) fs.rmSync(raiz, { recursive: true, force: true }); raiz = null; });

/** Un proyecto de verdad: quince índices con cuarenta piezas, el contexto lleno y un plan a medias. */
function proyectoGrande() {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-tope-'));
  const escribir = (rel, t) => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), t);
  };
  escribir('.claude/settings.json', '{}');
  const indices = ['COMPONENTS', 'SERVICES', 'FACADES', ...Array.from({ length: 12 }, (_, i) => `OTRO${i}`)];
  for (const n of indices) {
    escribir(`indices/${n}.md`, `# ${n}\n| Nombre | Para |\n|---|---|\n`
      + Array.from({ length: 40 }, (_, i) => `| \`${n}-pieza-${i}\` | ${'hace algo '.repeat(12)} |`).join('\n'));
  }
  for (const n of ['domain', 'brief', 'constraints', 'learnings']) escribir(`context/${n}.md`, `# ${n}\n${`lo de ${n}. `.repeat(600)}`);
  escribir('tmp/task-spec-20270101-100000.md', '- [x] hecho\n- [ ] falta la pantalla\n');
  const sesion = { session_id: 's1', cwd: raiz };
  const session = require('../hooks/lib/session.js');
  for (const n of indices) session.appendState(sesion, 'discovery.flag', `x | READ | indices/${n}.md`);
  return (hook, extra) => spawnSync('node', [path.join(__dirname, '..', 'hooks', hook)], {
    cwd: raiz, encoding: 'utf8', input: JSON.stringify({ ...sesion, ...extra }),
  }).stdout;
}

describe('HUE-097 — en un proyecto grande, lo que se inyecta llega', () => {
  test('al abrir: índices, objetivo y pendientes', () => {
    const t = proyectoGrande()('session-start.js', { source: 'resume' });
    assert.ok(t.length <= LIMITE, `${t.length}`);
    for (const que of ['indices/COMPONENTS.md', 'indices/FACADES.md', 'lo de brief', 'falta la pantalla', 'Índices ya en contexto']) {
      assert.ok(t.includes(que), que);
    }
    assert.ok(t.includes('`FACADES-pieza-39`'), 'de un índice se pierde el detalle, no los nombres (HUE-050)');
  });

  test('después de compactar: pendientes, contexto e índices', () => {
    const t = proyectoGrande()('compact-recovery.js', { source: 'compact' });
    assert.ok(t.length <= LIMITE, `${t.length}`);
    for (const que of ['falta la pantalla', 'lo de domain', 'lo de learnings', 'indices/COMPONENTS.md', 'indices/OTRO11.md']) {
      assert.ok(t.includes(que), que);
    }
  });
});

describe('repartir', () => {
  const s = (n, ruta = 'x.md') => ({ texto: 'a'.repeat(n), ruta });

  test('si entra todo, no toca nada', () => {
    assert.deepEqual(budget.repartir([s(10), s(20)], 100).map((t) => t.length), [10, 20]);
  });

  test('lo que le sobra a la corta lo usa la larga, en el orden en que vinieron', () => {
    const [larga, corta] = budget.repartir([s(5000, 'larga.md'), s(100)], 1000);
    assert.equal(corta.length, 100);
    assert.equal(larga.length, 900);
    assert.match(larga, /lee larga\.md/);
  });
});
