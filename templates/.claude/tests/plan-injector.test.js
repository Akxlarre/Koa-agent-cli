#!/usr/bin/env node
/**
 * plan-injector.test.js — Contract tests de sdd/plan-injector.js
 *
 * CAR-001 (S1) — CERRADO en la tanda 3.
 *
 * El hook inyecta el contrato SDD vivo en cada Edit de codigo de produccion.
 * Tenia tope por seccion (MAX_SECTION_CHARS = 8000 por spec, plan y tasks) pero
 * ninguna DEDUP: diez ediciones con la misma spec activa pagaban diez veces el
 * mismo contenido, identico byte por byte — 246.220 chars medidos.
 *
 * Migrado a lib/budget.js, que dedupica por CONTENIDO: si la spec cambia se
 * vuelve a emitir porque es informacion nueva; si no cambio, calla. Y a
 * lib/paths.js, que le da la misma respuesta que spec-gate sobre que es codigo
 * de produccion — antes cada uno llevaba su lista de exentos y divergian.
 */

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.resolve(__dirname, '..', 'hooks', 'sdd', 'plan-injector.js');
let proyecto;

function correr(filePath) {
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({
      tool_name: 'Edit',
      tool_input: { file_path: path.join(proyecto, filePath), new_string: 'x' },
    }),
    encoding: 'utf8',
    cwd: proyecto,
  });
  const out = r.stdout || '';
  let contexto = '';
  if (out.trim()) {
    try { contexto = JSON.parse(out).hookSpecificOutput.additionalContext; } catch { /* */ }
  }
  return { exit: r.status, bytes: out.length, contexto };
}

function escribir(rel, contenido = 'contenido') {
  const full = path.join(proyecto, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, contenido);
}

function conSpec(id = '0001-reportes', tam = 100) {
  escribir('specs/.active', id);
  escribir(`specs/specs/${id}/spec.md`, '# SPEC\n' + 'a'.repeat(tam));
  escribir(`specs/specs/${id}/plan.md`, '# PLAN\n' + 'b'.repeat(tam));
  escribir(`specs/specs/${id}/tasks.md`, '# TASKS\n' + 'c'.repeat(tam));
}

beforeEach(() => { proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-pi-')); });
afterEach(() => { fs.rmSync(proyecto, { recursive: true, force: true }); });

describe('NUNCA BLOQUEA — solo enriquece', () => {
  test('siempre sale en 0, con o sin spec', () => {
    assert.equal(correr('src/app/x.component.ts').exit, 0);
    conSpec();
    assert.equal(correr('src/app/x.component.ts').exit, 0);
  });

  test('sin carpeta specs/, no inyecta nada', () => {
    assert.equal(correr('src/app/x.component.ts').bytes, 0);
  });

  test('sin .active, no inyecta nada', () => {
    fs.mkdirSync(path.join(proyecto, 'specs'), { recursive: true });
    assert.equal(correr('src/app/x.component.ts').bytes, 0);
  });

  test('con --bypass, no inyecta nada', () => {
    conSpec();
    escribir('specs/.active', '--bypass incidente');
    assert.equal(correr('src/app/x.component.ts').bytes, 0);
  });
});

describe('QUE INYECTA — un contrato distinto por tipo de track', () => {
  test('spec track: spec + plan + tasks', () => {
    conSpec();
    const c = correr('src/app/x.component.ts').contexto;
    assert.match(c, /SDD CONTEXT/);
    assert.match(c, /SPEC \(contrato\)/);
    assert.match(c, /PLAN \(como\)/);
    assert.match(c, /TASKS \(estado\)/);
  });

  test('fix track: solo fix.md', () => {
    escribir('specs/.active', 'fix-001-kpi');
    escribir('specs/fixes/fix-001-kpi/fix.md', '# FIX\ncausa raiz');
    const c = correr('src/app/x.component.ts').contexto;
    assert.match(c, /FIX TRACK/);
    assert.match(c, /FIX \(contrato\)/);
    assert.ok(!c.includes('PLAN (como)'), 'un fix no lleva plan');
  });

  test('hotfix track: solo hotfix.md', () => {
    escribir('specs/.active', 'hotfix-001-ts');
    escribir('specs/hotfixes/hotfix-001-ts/hotfix.md', '# HOTFIX\n');
    const c = correr('src/app/x.component.ts').contexto;
    assert.match(c, /HOTFIX TRACK/);
    assert.ok(!c.includes('TASKS'), 'un hotfix no lleva tasks');
  });

  test('cada track trae sus propias instrucciones', () => {
    conSpec();
    assert.match(correr('src/app/x.component.ts').contexto, /mapear a un AC/);
  });
});

describe('CAR-001 — tope por seccion, y ahora dedup por contenido', () => {
  test('HUE-097: todo entra en lo que Claude Code deja pasar, con las tres partes y las instrucciones', () => {
    for (const tam of [2500, 7900, 40000]) {
      conSpec(`0001-x${tam}`, tam);
      const c = correr('src/app/x.component.ts').contexto;
      assert.ok(c.length <= 10000, `${c.length} con ${tam}`);
      for (const parte of ['SPEC (contrato)', 'PLAN (como)', 'TASKS (estado)', 'INSTRUCCIONES']) assert.ok(c.includes(parte), parte);
    }
  });

  test('lo recortado dice que archivo leer, y lo corto entra entero', () => {
    conSpec('0001-x', 20000);
    escribir('specs/specs/0001-x/plan.md', '# PLAN corto');
    const c = correr('src/app/x.component.ts').contexto;
    assert.match(c, /recortado: lee specs\/specs\/0001-x\/spec\.md/);
    assert.match(c, /recortado: lee specs\/specs\/0001-x\/tasks\.md/);
    assert.ok(c.includes('# PLAN corto') && !c.includes('lee specs/specs/0001-x/plan.md'));
  });

  test('si las tareas no entran, empiezan por el primer slice abierto', () => {
    conSpec('0001-x', 9000);
    escribir('specs/specs/0001-x/tasks.md',
      `# T\n## Slice 1 — hecho\n- [x] ${'a'.repeat(6000)}\n## Slice 2 — ahora\n- [ ] lo que sigue\n`);
    const c = correr('src/app/x.component.ts').contexto;
    assert.ok(c.includes('lo que sigue') && !c.includes('Slice 1'));
  });

  test('CERRADO: diez ediciones inyectan el contrato UNA vez', () => {
    conSpec('0001-x', 7900);
    const tamanos = Array.from({ length: 10 }, () => correr('src/app/x.component.ts').bytes);

    const emisiones = tamanos.filter((t) => t > 0);
    assert.equal(emisiones.length, 1, 'antes eran diez, identicas byte por byte');
    assert.ok(emisiones[0] > 5000, 'la primera si trae el contrato');

    const total = tamanos.reduce((a, b) => a + b, 0);
    assert.ok(total < 11000, `${total} chars en 10 ediciones — antes eran 246.220`);
  });

  test('si la spec CAMBIA se vuelve a emitir — es informacion nueva', () => {
    conSpec('0001-x', 200);
    assert.ok(correr('src/app/x.component.ts').bytes > 0, 'primera vez');
    assert.equal(correr('src/app/x.component.ts').bytes, 0, 'sin cambios, calla');

    escribir('specs/specs/0001-x/tasks.md', '# TASKS\n- [x] la primera tarea quedo lista');
    assert.ok(correr('src/app/x.component.ts').bytes > 0, 'tasks.md cambio: hay que decirlo');
  });

  test('cambiar de track tambien se emite', () => {
    conSpec('0001-x', 200);
    correr('src/app/x.component.ts');
    escribir('specs/.active', 'fix-001-kpi');
    escribir('specs/fixes/fix-001-kpi/fix.md', '# FIX\ncausa raiz distinta');
    assert.ok(correr('src/app/x.component.ts').bytes > 0);
  });
});

describe('SOBRE QUE ARCHIVOS ACTUA', () => {
  beforeEach(() => conSpec());

  const inyecta = ['src/app/x.component.ts', 'src/main.ts', 'app/x.ts', 'lib/x.ts',
    'supabase/migrations/1.sql', 'supabase/functions/enviar-mail/index.ts', 'packages/ui/src/boton.ts'];
  const noInyecta = ['specs/notas.ts', '.claude/hooks/x.js', 'docs/x.ts', 'indices/x.ts',
    'scripts/x.js', 'README.md', 'package.json', 'x.yaml', 'otro/x.ts'];

  for (const p of inyecta) {
    test(`inyecta en ${p}`, () => assert.ok(correr(p).bytes > 0));
  }
  for (const p of noInyecta) {
    test(`no inyecta en ${p}`, () => assert.equal(correr(p).bytes, 0));
  }

  test('CERRADO: .mdx ya no recibe el contrato — misma respuesta que spec-gate', () => {
    assert.equal(correr('src/guia.mdx').bytes, 0,
      'antes pasaba el gate como "no producto" y aun asi recibia el contrato entero');
  });

  test('los dotfiles tampoco (DEC-007)', () => {
    for (const p of ['src/.npmrc', 'src/.env', 'src/.gitignore']) {
      assert.equal(correr(p).bytes, 0, `${p} no es codigo de produccion`);
    }
  });

  test('docs/ejemplos/src/app/ no es codigo de la app', () => {
    assert.equal(correr('docs/ejemplos/src/app/demo.component.ts').bytes, 0);
  });
});

describe('FAIL-OPEN', () => {
  test('stdin invalido: exit 0, sin salida', () => {
    const r = spawnSync('node', [HOOK], { input: '{ roto', encoding: 'utf8', cwd: proyecto });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  });

  test('sin file_path: exit 0', () => {
    const r = spawnSync('node', [HOOK], {
      input: JSON.stringify({ tool_name: 'Edit', tool_input: {} }),
      encoding: 'utf8', cwd: proyecto,
    });
    assert.equal(r.status, 0);
  });

  test('spec activa cuyo directorio no existe: no inyecta, no rompe', () => {
    escribir('specs/.active', '0009-fantasma');
    const r = correr('src/app/x.component.ts');
    assert.equal(r.exit, 0);
    assert.equal(r.bytes, 0);
  });

  test('spec con directorio pero sin archivos: inyecta solo el encabezado', () => {
    escribir('specs/.active', '0001-x');
    fs.mkdirSync(path.join(proyecto, 'specs', 'specs', '0001-x'), { recursive: true });
    const c = correr('src/app/x.component.ts').contexto;
    assert.match(c, /SDD CONTEXT/);
    assert.ok(!c.includes('SPEC (contrato)'));
  });
});
