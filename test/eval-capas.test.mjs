/**
 * eval-capas.test.mjs — el eval de `evals/capas/` mide lo que dice, sin llamar al modelo.
 *
 * Un brazo que dejó de quitar su capa compara dos proyectos iguales y concluye que la capa no
 * sirve. Eso no da error: da un número. Acá se comprueba que cada brazo cambia lo que tiene que
 * cambiar en el payload de hoy, y que las piezas que se buscan siguen existiendo.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { BRAZOS, reglasMecanizadas } from '../evals/capas/brazos.mjs';
import { TAREAS } from '../evals/capas/tareas.mjs';
import { leerTranscripcion, lineasAgregadas, reuso, cumple, cubre, leerLinter, resumir, resumirPide } from '../evals/capas/medir.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLANTILLAS = path.join(RAIZ, 'templates');

/** Una copia del harness con el brazo aplicado. */
function conBrazo(brazo, usar) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-brazo-'));
  try {
    for (const r of ['.claude', 'indices', 'docs', 'context', 'CLAUDE.md', 'AGENTS.md']) {
      const origen = path.join(PLANTILLAS, r);
      if (fs.existsSync(origen)) fs.cpSync(origen, path.join(dir, r), { recursive: true });
    }
    // El generador las deja siempre, y Claude Code las encuentra y las lee.
    fs.cpSync(path.join(PLANTILLAS, 'adapters', 'github'), path.join(dir, '.github'), { recursive: true });
    BRAZOS[brazo].quitar(dir);
    usar(dir, (r) => fs.readFileSync(path.join(dir, r), 'utf8'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const alAbrir = (dir) => spawnSync('node', [path.join(dir, '.claude/hooks/session-start.js')], {
  cwd: dir, encoding: 'utf8', input: JSON.stringify({ session_id: 's', source: 'startup', cwd: dir }),
}).stdout;

describe('cada brazo quita su capa y nada más', () => {
  test('completo: los índices se inyectan (si no, los demás se comparan contra nada)', () => {
    conBrazo('completo', (dir) => assert.match(alAbrir(dir), /Índices ya en contexto: COMPONENTS/));
  });

  test('sin-indices: no se inyecta ninguno, el Gate no frena, y los archivos siguen', () => {
    conBrazo('sin-indices', (dir, leer) => {
      assert.doesNotMatch(alAbrir(dir), /Índices ya en contexto/);
      const intento = spawnSync('node', [path.join(dir, '.claude/hooks/pre-write-guard.js')], {
        cwd: dir, encoding: 'utf8',
        input: JSON.stringify({ session_id: 's', cwd: dir, tool_name: 'Write',
          tool_input: { file_path: path.join(dir, 'src/app/core/utils/x.utils.ts'), content: 'export const x = 1;\n' } }),
      });
      assert.equal(intento.status, 0, intento.stderr);
      assert.doesNotMatch(leer('.claude/CLAUDE.md'), /Discovery Gate\*\* —/);
      assert.ok(fs.existsSync(path.join(dir, 'indices', 'COMPONENTS.md')));
    });
  });

  test('sin-reglas: se va el texto de las mecanizadas y quedan las sociales y los hooks', () => {
    const mecanizadas = reglasMecanizadas(PLANTILLAS);
    assert.ok(mecanizadas.length >= 5, `solo hay ${mecanizadas.length}`);
    conBrazo('sin-reglas', (dir, leer) => {
      const quedan = fs.readdirSync(path.join(dir, '.claude', 'rules'));
      assert.deepEqual(quedan.filter((r) => mecanizadas.includes(r)), []);
      assert.ok(quedan.length >= 5, 'se llevó también las sociales');
      const indice = leer('.claude/CLAUDE.md');
      for (const r of mecanizadas) assert.ok(!indice.includes(`\`${r.replace('.md', '')}\``), `CLAUDE.md sigue mandando a ${r}`);
      assert.ok(fs.existsSync(path.join(dir, '.claude/hooks/pre-write-guard.js')));
    });
  });

  test('sin-koa: no queda nada que leer', () => {
    conBrazo('sin-koa', (dir) => assert.deepEqual(fs.readdirSync(dir), []));
  });
});

describe('las tareas miden algo que existe', () => {
  const fuentes = [];
  (function recorrer(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) recorrer(p);
      else if (/\.(ts|html)$/.test(e.name) && !e.name.endsWith('.spec.ts')) fuentes.push(fs.readFileSync(p, 'utf8'));
    }
  })(path.join(PLANTILLAS, 'boilerplate', 'src', 'app'));
  const todo = fuentes.join('\n');

  for (const [nombre, t] of Object.entries(TAREAS)) {
    test(`${nombre}: su prueba oculta está y el boilerplate trae cada pieza`, () => {
      assert.ok(fs.existsSync(path.join(RAIZ, 'evals', 'capas', 'ocultos', t.oculto)));
      for (const [pieza, { usa }] of Object.entries(t.existe)) {
        // `<app-badge` y `| appDate` se declaran como selector y nombre de pipe, no con esa forma.
        const declarada = todo.replace(/selector:\s*['"]([\w-]+)['"]/g, '<$1').replace(/name:\s*['"](\w+)['"]/g, '| $1');
        assert.match(declarada, usa, `el boilerplate ya no trae «${pieza}»: el eval contaría como reinventado algo que no existe`);
      }
    });
  }
});

describe('lo que se cuenta como pedido por Koa, Koa lo pide', () => {
  const regla = (r) => fs.readFileSync(path.join(PLANTILLAS, '.claude', 'rules', r), 'utf8');
  const palabras = {
    'datos en un Facade': /extender `BaseFacade<T>`/,
    'skeleton en la primera carga': /skeleton en primera carga/,
    'estado vacío': /Vacío que explica/,
    'error con reintento': /error con reintento/,
    'hero y pantalla completa': /Una pantalla = un hero \+ un panel/,
  };
  for (const [que, p] of Object.values(TAREAS).flatMap((t) => Object.entries(t.pide ?? {}))) {
    test(que, () => assert.match(regla(p.regla), palabras[que], `${p.regla} ya no lo pide: quítalo de tareas.mjs`));
  }
});

describe('de una corrida a números', () => {
  const linea = (o) => JSON.stringify(o);
  const uso = (n) => ({ input_tokens: 1, cache_creation_input_tokens: n, cache_read_input_tokens: 0 });

  test('lee costo, contexto y frenos, y no cuenta el contexto de los subagentes', () => {
    const r = leerTranscripcion([
      linea({ type: 'assistant', message: { usage: uso(20), content: [{ type: 'tool_use', name: 'Edit' }] } }),
      linea({ type: 'assistant', parent_tool_use_id: 'x', message: { usage: uso(900), content: [] } }),
      linea({ type: 'system', subtype: 'hook_response', hook_event: 'PreToolUse', exit_code: 2, stderr: '❌ [ARCH-06] color\n❌ [A11Y-01] botón' }),
      linea({ type: 'system', subtype: 'hook_response', hook_event: 'PreToolUse', exit_code: 2, stderr: '🔍 DISCOVERY GATE: Debes leer' }),
      linea({ type: 'system', subtype: 'hook_response', hook_event: 'PreToolUse', exit_code: 0, stderr: '' }),
      linea({ type: 'system', subtype: 'hook_response', hook_event: 'Stop', exit_code: 1, stderr: 'Error: Cannot find module' }),
      linea({ type: 'assistant', message: { usage: uso(50), content: [] } }),
      'esto no es JSON',
      linea({ type: 'result', subtype: 'success', total_cost_usd: 1.5, num_turns: 7, duration_ms: 61_000, result: 'listo' }),
    ].join('\n'));
    assert.deepEqual(r.frenos.map((f) => f.codigos), [['ARCH-06', 'A11Y-01'], ['DISCOVERY-GATE']]);
    assert.equal(r.rotos, 1, 'un hook que falla no es un freno ni un hook sano');
    assert.deepEqual([r.arranque, r.pico, r.costo, r.turnos, r.segundos, r.herramientas.Edit], [21, 51, 1.5, 7, 61, 1]);
    assert.equal(leerTranscripcion('').termino, 'sin resultado');
  });

  test('las líneas son las de producto: ni tests, ni borradas, ni documentación', () => {
    const diff = ['+++ b/src/app/a.ts', '+uno', '-dos', '+++ b/src/app/a.spec.ts', '+tres', '+++ b/README.md', '+cuatro'].join('\n');
    assert.deepEqual(lineasAgregadas(diff), ['uno']);
  });

  test('usar lo que existe le gana a cualquier parecido con rehacerlo', () => {
    const { existe } = TAREAS.reparto;
    assert.deepEqual(Object.values(reuso(['roundPercentagesTo100(xs).map(Math.round())'], existe)), ['usa']);
    assert.deepEqual(Object.values(reuso(['Math.floor(x)'], existe)), ['rehace']);
    assert.deepEqual(Object.values(reuso(['46'], existe)), ['nada']);
  });

  test('reconoce lo que pide Koa aunque el componente ocupe varias líneas', () => {
    const { pide } = TAREAS.clientes;
    const con = cumple(['<app-error-state', '  title="x"', '  (retry)="y()"', '/>'], pide);
    assert.equal(con['error con reintento'], true);
    assert.equal(cumple(['<app-error-state title="x" />'], pide)['error con reintento'], false);
    assert.deepEqual(cumple(['nada'], undefined), {});
    assert.deepEqual(resumirPide([
      { brazo: 'a', pide: { x: true } }, { brazo: 'a', pide: { x: false } }, { brazo: 'a', pide: {} }, { brazo: 'b', pide: { x: false } },
    ]), { x: { a: '1/2', b: '0/1' } });
  });

  test('lee el linter en verde, en rojo y cuando no corrió', () => {
    const rojo = leerLinter('🚨 [ARCH-03] Falta el spec\n⚠️  [ARCH-25] contraste\n❌ Auditoría falló: 1 error(es), 1 advertencia(s).');
    assert.deepEqual(rojo, { errores: 1, advertencias: 1, codigos: ['ARCH-03', 'ARCH-25'] });
    assert.equal(leerLinter('✅ Auditoría completada: 0 errores, 0 advertencias.').errores, 0);
    assert.equal(leerLinter('Error: Cannot find module').errores, null);
  });

  test('resume por brazo', () => {
    const c = { brazo: 'completo', ocultas: { pasan: 2, fallan: 0 }, suite: { fallan: 0 }, tipos: 0, linter: { errores: 1, advertencias: 0 },
      reuso: { a: 'usa', b: 'rehace' }, frenos: [{}], rotos: 1, lineas: 10, turnos: 3, segundos: 9, arranque: 26_000, pico: 90_000, costo: 1 };
    const [fila] = resumir([c, { ...c, ocultas: { pasan: 1, fallan: 1 } }]);
    assert.deepEqual([fila.corridas, fila['ocultas en verde'], fila.linter, fila.reutiliza, fila.frenos, fila['hooks rotos']], [2, '1/2', 2, '2/4', 2, 2]);
  });
});

describe('las tareas con base de verdad', () => {
  const conBase = Object.entries(TAREAS).filter(([, t]) => t.base);
  test('hay alguna, y su semilla está', () => {
    assert.ok(conBase.length > 0);
    for (const [, t] of conBase) {
      if (t.semilla) assert.ok(fs.existsSync(path.join(RAIZ, 'evals', 'capas', 'semillas', t.semilla, 'supabase', 'migrations')));
    }
  });

  test('lo que nadie pidió se reconoce cuando está, y no cuando falta', () => {
    const { callado } = TAREAS.caja;
    const pelada = ['CREATE TABLE public.movimientos (id uuid, sucursal_id uuid, fecha date DEFAULT CURRENT_DATE);'];
    const completa = [...pelada, 'creado_por uuid,', "(now() AT TIME ZONE 'America/Santiago')::date",
      'FOR EACH ROW EXECUTE FUNCTION private.guardar_historial();'];
    assert.deepEqual(Object.values(cubre(pelada, callado)), [false, false, false]);
    assert.deepEqual(Object.values(cubre(completa, callado)), [true, true, true]);
    assert.equal(cubre([completa.at(-1)], callado)['quién registró'], true, 'el historial también dice quién');
  });
});
