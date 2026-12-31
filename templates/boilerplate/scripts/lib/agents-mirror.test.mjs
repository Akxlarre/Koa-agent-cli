/**
 * Pruebas de ARCH-35 (.agents/ desfasado respecto de .claude/).
 *
 *   node --test scripts/lib/agents-mirror.test.mjs
 *
 * Cubre las dos direcciones: que detecte cada forma de desfase, y que NO marque como
 * desfasado un espejo correcto (incluido el caso CRLF/LF, que en Windows es lo normal) ni lo
 * que el proyecto tiene en .agents/ por su cuenta (HUE-075).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ALWAYS_ON, BRIDGE, MIRRORS, checkMirrors, diffMirror, expectedMirror, projectEntry, projectPaths, readTree,
  sameContent, toAntigravityRule,
} from './agents-mirror.js';

const b = (s) => Buffer.from(s, 'utf8');
const files = (obj) => new Map(Object.entries(obj).map(([k, v]) => [k, b(v)]));

test('espejo idéntico → sin diferencias', () => {
  const src = files({ 'facades.md': 'a\nb\n', 'sdd/SKILL.md': 'x' });
  assert.deepEqual(diffMirror(src, files({ 'facades.md': 'a\nb\n', 'sdd/SKILL.md': 'x' })), {
    missing: [], stale: [], orphan: [],
  });
});

test('texto con CRLF vs LF no es un desfase; en un binario sí', () => {
  assert.equal(sameContent('facades.md', b('a\r\nb\r\n'), b('a\nb\n')), true);
  assert.equal(sameContent('assets/hero.png', b('a\r\nb'), b('a\nb')), false);
});

test('regla cambiada en .claude → stale', () => {
  const r = diffMirror(files({ 'facades.md': 'nueva' }), files({ 'facades.md': 'vieja' }));
  assert.deepEqual(r.stale, ['facades.md']);
});

test('regla nueva sin copiar → missing', () => {
  const r = diffMirror(files({ 'a.md': '1', 'b.md': '2' }), files({ 'a.md': '1' }));
  assert.deepEqual(r.missing, ['b.md']);
});

test('regla borrada en .claude → orphan', () => {
  const r = diffMirror(files({ 'a.md': '1' }), files({ 'a.md': '1', 'vieja.md': '0' }));
  assert.deepEqual(r.orphan, ['vieja.md']);
});

test('los espejos cubren reglas y skills, y solo las reglas se traducen', () => {
  assert.deepEqual(MIRRORS.map((m) => m.mirror), ['.agents/rules', '.agents/skills']);
  assert.deepEqual(MIRRORS.map((m) => Boolean(m.transform)), [true, false]);
});

test('readTree: rutas con "/" y un directorio inexistente es un árbol vacío', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-mirror-'));
  try {
    fs.mkdirSync(path.join(dir, 'sdd'));
    fs.writeFileSync(path.join(dir, 'sdd', 'SKILL.md'), 'x');
    assert.deepEqual([...readTree(dir).keys()], ['sdd/SKILL.md']);
    assert.equal(readTree(path.join(dir, 'no-existe')).size, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ── La traducción de reglas ─────────────────────────────────────────────────
//
// Antigravity descarta en silencio la regla que no trae un `trigger:` válido: con la copia
// byte a byte no cargaba ninguna, y ARCH-35 daba el espejo por bueno.

const REGLA = `---
enforcement: mecanizada  # ARCH-13
paths:
  - "supabase/**"
  - "src/app/core/services/supabase*"
---

# Reglas de Base de Datos (Supabase)

Cuerpo.
`;

test('con `paths:` → model_decision, y la descripción dice qué es y cuándo abrirla', () => {
  assert.equal(toAntigravityRule(REGLA, 'database.md'), `---
trigger: model_decision
description: "Reglas de Base de Datos (Supabase). Léela antes de leer o editar: supabase/**, src/app/core/services/supabase*"
---

# Reglas de Base de Datos (Supabase)

Cuerpo.
`);
});

test('una regla de ALWAYS_ON va entera aunque tenga `paths:`', () => {
  for (const nombre of ALWAYS_ON) {
    assert.match(toAntigravityRule(REGLA, nombre), /^---\ntrigger: always_on\n---\n\n# Reglas/);
  }
});

test('sin `paths:` → always_on: en Claude Code esa regla también se carga siempre', () => {
  assert.equal(toAntigravityRule('# Mi regla\n\nCuerpo.\n', 'mia.md'),
    '---\ntrigger: always_on\n---\n\n# Mi regla\n\nCuerpo.\n');
  assert.equal(toAntigravityRule('---\nenforcement: social\n---\n\n# Mi regla\n', 'mia.md'),
    '---\ntrigger: always_on\n---\n\n# Mi regla\n');
});

test('una regla que ya trae `trigger:` decide por sí misma', () => {
  const propia = '---\ntrigger: manual\npaths:\n  - "a/**"\n---\n\n# Propia\n';
  assert.equal(toAntigravityRule(propia, 'architecture.md'), propia);
});

test('las claves propias de una regla se conservan, y su descripción gana', () => {
  const t = toAntigravityRule(
    '---\ndescription: La mía\npaths:\n  - "a/**"\nautor: ana\n---\n\n# Propia\n', 'propia.md');
  assert.equal(t, '---\ntrigger: model_decision\ndescription: La mía\nautor: ana\n---\n\n# Propia\n');
});

test('comillas y barras del título no rompen el YAML de la descripción', () => {
  const t = toAntigravityRule('---\npaths:\n  - "a/**"\n---\n\n# Usa "x" y C:\\y\n', 'x.md');
  assert.match(t, /^description: "Usa \\"x\\" y C:\\\\y\. Léela/m);
});

test('CRLF y LF dan la misma traducción', () => {
  assert.equal(toAntigravityRule(REGLA.replace(/\n/g, '\r\n'), 'database.md'),
    toAntigravityRule(REGLA, 'database.md'));
});

test('el espejo traducido está al día; la copia byte a byte, desfasada', () => {
  const src = files({ 'database.md': REGLA });
  const traducido = new Map([['database.md', expectedMirror('database.md', b(REGLA), toAntigravityRule)]]);
  assert.deepEqual(diffMirror(src, traducido, toAntigravityRule).stale, []);
  assert.deepEqual(diffMirror(src, src, toAntigravityRule).stale, ['database.md']);
});

test('un archivo que no es texto no pasa por la traducción', () => {
  const png = Buffer.from([0x89, 0x50, 0xff, 0x00]);
  assert.equal(expectedMirror('hero.png', png, toAntigravityRule), png);
});

// ── Lo que el proyecto tiene en .agents/ (HUE-075) ──────────────────────────
//
// Otras herramientas leen la misma carpeta. ARCH-35 marcaba como desfase cualquier cosa que hubiera
// ahí, y su arreglo, `agents:sync`, reemplazaba la regla propia que se llamaba como una de Koa.

/** Un proyecto con el espejo al día, y encima lo que se le pase. */
function project(extra = {}, managedPaths = undefined) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-project-'));
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  };
  const base = {
    [BRIDGE]: '// puente\n',
    '.claude/rules/database.md': REGLA,
    '.agents/rules/database.md': toAntigravityRule(REGLA, 'database.md'),
    '.claude/skills/plan/SKILL.md': 'plan\n',
    '.claude/skills/plan/otro.md': 'otro\n',
    '.agents/skills/plan/SKILL.md': 'plan\n',
    '.agents/skills/plan/otro.md': 'otro\n',
    ...(managedPaths && { 'blueprint.json': JSON.stringify({ managedPaths }) }),
  };
  for (const [rel, text] of Object.entries({ ...base, ...extra })) if (text !== null) write(rel, text);
  return { root, write, end: () => fs.rmSync(root, { recursive: true, force: true }) };
}
/** Cada problema: su archivo, y si se arregla escribiéndolo. */
const problems = (root) => checkMirrors(root).map((p) => [p.file, Boolean(p.content)]);

test('sin el puente de Koa, lo que haya en .agents/ es de otra herramienta', () => {
  const p = project({ [BRIDGE]: null, '.agents/rules/database.md': null, '.agents/skills/ajena/SKILL.md': 'x' });
  try {
    assert.deepEqual(problems(p.root), []);
    p.write(BRIDGE, '// puente\n');
    assert.deepEqual(problems(p.root), [['.agents/rules/database.md', true], ['.agents/skills/ajena/SKILL.md', false]]);
  } finally { p.end(); }
});

test('lo declarado con «!» no se compara: una regla, o una skill entera', () => {
  const extra = {
    '.agents/rules/database.md': 'la mía\n', '.agents/rules/mia.md': 'x\n',
    '.agents/skills/plan/SKILL.md': 'el mío\n', '.agents/skills/plan/otro.md': null, '.agents/skills/mia/SKILL.md': 'x\n',
  };
  const antes = project(extra);
  const declarado = project(extra, ['.claude/**', '!.agents/rules/database.md', '!.agents/rules/mia.md', '!.agents/skills/plan/**', '!.agents/skills/mia']);
  try {
    assert.deepEqual(problems(antes.root), [
      ['.agents/rules/database.md', true], ['.agents/rules/mia.md', false],
      ['.agents/skills/plan/otro.md', true], ['.agents/skills/plan/SKILL.md', true], ['.agents/skills/mia/SKILL.md', false],
    ]);
    assert.deepEqual(problems(declarado.root), []);
    // Lo que no está declarado se sigue comparando.
    declarado.write('.claude/rules/otra.md', '# Otra\n');
    assert.deepEqual(problems(declarado.root), [['.agents/rules/otra.md', true]]);
  } finally { antes.end(); declarado.end(); }
});

test('declarar la carpeta entera vale para sus dos partes, y no sobra porque una esté al día', () => {
  const p = project({ '.agents/rules/mia.md': 'x\n' }, ['!.agents/**']);
  try {
    assert.deepEqual(problems(p.root), []);
  } finally { p.end(); }
});

test('el mensaje de un huérfano da la línea que lo declara', () => {
  const p = project({ '.agents/rules/mia.md': 'x\n', '.agents/skills/mia/SKILL.md': 'x\n' });
  try {
    const [regla, skill] = checkMirrors(p.root).map((x) => /"(!.*?)"/.exec(x.message)?.[1]);
    assert.deepEqual([regla, skill], ['!.agents/rules/mia.md', '!.agents/skills/mia/**']);
    p.write('blueprint.json', JSON.stringify({ managedPaths: [regla, skill] }));
    assert.deepEqual(problems(p.root), []);
  } finally { p.end(); }
});

test('un «!» que ya no protege nada sobra: escondería el próximo desfase', () => {
  const igual = project({}, ['!.agents/rules/database.md']);
  const borrada = project({ '.agents/rules/database.md': null }, ['!.agents/rules/database.md']);
  try {
    assert.deepEqual(problems(igual.root), [['blueprint.json', false]]);
    assert.deepEqual(problems(borrada.root), [['.agents/rules/database.md', true], ['blueprint.json', false]]);
  } finally { igual.end(); borrada.end(); }
});

test('si blueprint.json no se puede leer no se arregla nada: no se sabe qué es del proyecto', () => {
  const p = project({ '.agents/rules/database.md': 'la mía\n', 'blueprint.json': '{ "managedPaths": [' });
  try {
    assert.deepEqual(problems(p.root), [['blueprint.json', false]]);
  } finally { p.end(); }
});

test('por un enlace a .claude/ no se escribe: traducir la regla la cambiaría para Claude Code', () => {
  const p = project({ '.agents/rules/database.md': null, '.agents/skills/plan/SKILL.md': null, '.agents/skills/plan/otro.md': null });
  try {
    for (const { source, mirror } of MIRRORS) {
      fs.rmSync(path.join(p.root, mirror), { recursive: true, force: true });
      fs.symlinkSync(path.join(p.root, source), path.join(p.root, mirror), 'junction');
    }
    // Las skills se copian tal cual, así que con un enlace están al día.
    assert.deepEqual(problems(p.root), [['.agents/rules', false]]);
  } finally { p.end(); }
});

test('readTree: un enlace roto o que se contiene a sí mismo no corta la lectura', () => {
  const p = project();
  try {
    const skills = path.join(p.root, '.claude', 'skills');
    fs.symlinkSync(path.join(p.root, 'no-existe'), path.join(skills, 'rota'), 'junction');
    fs.symlinkSync(skills, path.join(skills, 'plan', 'vuelta'), 'junction');
    assert.deepEqual([...readTree(skills).keys()].sort(), ['plan/SKILL.md', 'plan/otro.md']);
  } finally { p.end(); }
});

test('projectPaths: ignora lo que no lleva «!», y una carpeta vale con o sin `/**`', () => {
  const cubre = (entry, rel) => projectPaths([entry]).some((p) => p.covers(rel));
  assert.ok(cubre('!docs/A.md', 'docs/A.md'));
  assert.ok(!cubre('!docs/A.md', 'docs/A.md.bak'));
  for (const e of ['!a/b/**', '!a/b/', '!a/b']) assert.ok(cubre(e, 'a/b/c/d.md') && !cubre(e, 'a/bc.md'), e);
  for (const raro of [undefined, null, 'docs/**', 7, ['.claude/**', 3, null, '!']]) assert.ok(!projectPaths(raro).some((p) => p.covers('docs/A.md')));
  assert.deepEqual([projectEntry('.agents/rules', 'a.md'), projectEntry('.agents/skills', 'a/b/c.md')], ['!.agents/rules/a.md', '!.agents/skills/a/**']);
});
