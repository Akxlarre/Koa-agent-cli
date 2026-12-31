#!/usr/bin/env node
/**
 * controles.test.js — Que nada se ponga verde sin que la persona se entere: lib/controles.js, el aviso al
 * terminar (aviso-controles.js) y la pregunta al commitear (COMMIT-03).
 *
 * Cada test arma un repo git de verdad con un linter chico que escribe igual que `scripts/architect.js`.
 * Las dos direcciones importan igual: un aviso que sale cuando no se aflojó nada enseña a no leerlo.
 */

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOKS = path.resolve(__dirname, '..', 'hooks');
const { aflojes } = require(path.join(HOOKS, 'lib', 'controles.js'));

const LINTER = `const fs = require('fs');
const excepciones = JSON.parse(fs.readFileSync('scripts/lib/excepciones.json', 'utf8'));
let errores = 0;
for (const f of fs.readdirSync('src')) {
  if (!/\\bany\\b/.test(fs.readFileSync('src/' + f, 'utf8')) || excepciones.includes(f)) continue;
  console.error('🚨 [ARCH-90] Usa any');
  console.error('   Archivo: src/' + f);
  errores++;
}
if (errores > 0) {
  console.error('❌ Auditoría falló: ' + errores + ' error(es), 0 advertencia(s).');
  process.exitCode = 1;
} else console.log('✅ Auditoría completada: 0 errores, 0 advertencias.');
`;

let repo;
let dir; // el proyecto: la raíz del repo, salvo en el test del monorepo

const sh = (...args) => {
  const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
};
const escribir = (rel, contenido) => {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, typeof contenido === 'string' ? contenido : JSON.stringify(contenido, null, 2));
};

function sembrar(carpeta = '.') {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-controles-'));
  dir = path.join(repo, carpeta);
  escribir('scripts/architect.js', LINTER);
  escribir('scripts/lib/excepciones.json', ['viejo.ts']);
  escribir('src/malo.ts', 'export const x: any = 1;\n');
  escribir('src/bueno.ts', 'export const y = 1;\n');
  escribir('tsconfig.json', '{\n  // comentario\n  "compilerOptions": { "strict": true, },\n}\n');
  escribir('package.json', { scripts: { 'lint:arch': 'node scripts/architect.js' } });
  escribir('.claude/settings.json', {});
  fs.cpSync(HOOKS, path.join(dir, '.claude', 'hooks'), { recursive: true });
  sh('init', '-q');
  for (const [k, v] of [['user.email', 'koa@test.local'], ['user.name', 'koa'], ['commit.gpgsign', 'false']]) sh('config', k, v);
  sh('add', '-A');
  sh('commit', '-qm', 'base');
}

beforeEach(() => sembrar());
afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

describe('avisa: algo dejó de marcarse', () => {
  const casos = {
    'una excepción nueva': [() => escribir('scripts/lib/excepciones.json', ['viejo.ts', 'malo.ts']), /^ARCH-90 en src\/malo\.ts: Usa any$/],
    'una regla que ya no marca': [() => escribir('scripts/architect.js', LINTER.replace('\\bany\\b', 'nada')), /^ARCH-90 en src\/malo\.ts/],
    'un linter que marca y termina en verde': [() => escribir('scripts/architect.js', LINTER.replace('process.exitCode = 1', 'process.exitCode = 0')), /termina en verde aunque marca 1 error/],
    'un linter que ya no corre': [() => escribir('scripts/architect.js', `${LINTER}\n}{`), /ya no corre/],
    'TypeScript menos estricto': [() => escribir('tsconfig.json', { compilerOptions: { strict: false } }), /^tsconfig\.json: `strict` ya no está activo\.$/],
    'un script de chequeo que no chequea': [() => escribir('package.json', { scripts: { 'lint:arch': 'true' } }), /`npm run lint:arch` ahora corre «true»/],
  };
  for (const [nombre, [cambiar, espera]] of Object.entries(casos)) {
    test(nombre, () => {
      cambiar();
      const { deja, archivos } = aflojes(dir);
      assert.equal(deja.length, 1, deja.join('\n'));
      assert.match(deja[0], espera);
      assert.equal(archivos.length, 1);
    });
  }

  test('en un monorepo, con el proyecto en una subcarpeta', () => {
    fs.rmSync(repo, { recursive: true, force: true });
    sembrar('apps/web');
    escribir('scripts/lib/excepciones.json', ['malo.ts']);
    assert.deepEqual(aflojes(dir).deja, ['ARCH-90 en src/malo.ts: Usa any']);
  });

  test('con un enlace roto en la carpeta del proyecto', () => {
    fs.symlinkSync(path.join(dir, 'no-existe'), path.join(dir, 'enlace'), 'junction');
    escribir('scripts/lib/excepciones.json', ['viejo.ts', 'malo.ts']);
    assert.deepEqual(aflojes(dir).deja, ['ARCH-90 en src/malo.ts: Usa any']);
  });

  test('si no se puede comparar, lo dice', () => {
    escribir('scripts/lib/excepciones.json', ['viejo.ts', 'malo.ts']);
    const sinTemporales = Object.fromEntries(['TMPDIR', 'TMP', 'TEMP'].map((k) => [k, path.join(dir, 'no-existe')]));
    const r = spawnSync('node', ['.claude/hooks/lib/controles.js'], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...sinTemporales } });
    assert.match(r.stdout, /No se pudo comparar/, r.stderr);
  });

  test('muchos hallazgos se cuentan, no se listan todos', () => {
    for (let i = 0; i < 20; i++) escribir(`src/m${i}.ts`, 'export const x: any = 1;\n');
    escribir('scripts/architect.js', LINTER.replace('\\bany\\b', 'nada'));
    const { deja } = aflojes(dir);
    assert.equal(deja.length, 9);
    assert.equal(deja.at(-1), '… y 13 más');
  });
});

describe('se calla: no se aflojó nada', () => {
  const casos = {
    'sin cambios': () => {},
    'código de la app, aunque el linter lo marque': () => escribir('src/otro.ts', 'export const z: any = 1;\n'),
    'quitar una excepción que sobra': () => escribir('scripts/lib/excepciones.json', []),
    'una regla nueva': () => escribir('scripts/architect.js', LINTER.replace('\\bany\\b', '\\b(?:any|unknown)\\b')),
    'un script propio': () => escribir('scripts/datos.js', 'console.log(1);\n'),
    'una opción más estricta': () => escribir('tsconfig.json', { compilerOptions: { strict: true, noImplicitReturns: true } }),
    'un script nuevo en package.json': () => escribir('package.json', { scripts: { 'lint:arch': 'node scripts/architect.js', demo: 'node demo.js' } }),
    'reglas, skills y documentos': () => { for (const f of ['.claude/rules/x.md', '.claude/skills/x/SKILL.md', 'docs/x.md', 'CLAUDE.md']) escribir(f, 'texto'); },
  };
  for (const [nombre, cambiar] of Object.entries(casos)) {
    test(nombre, () => { cambiar(); const { deja, vigila } = aflojes(dir); assert.deepEqual([deja, vigila], [[], []]); });
  }

  test('fuera de un repo, o sin un primer commit', () => {
    escribir('scripts/lib/excepciones.json', ['malo.ts']);
    fs.rmSync(path.join(repo, '.git'), { recursive: true, force: true });
    assert.deepEqual(aflojes(dir).deja, []);
    sh('init', '-q');
    assert.deepEqual(aflojes(dir).deja, []);
  });
});

describe('lo que vigila al agente se nombra aparte', () => {
  const AGENTE = '.claude/agents/redactor.md';
  const ficha = (tools, texto = 'Escribes textos.', descripcion = 'Escribe.') => `---\nname: redactor\ndescription: ${descripcion}\ntools: ${tools}\nmodel: haiku\n---\n${texto}\n`;
  const conAgente = (...antes) => { escribir(AGENTE, ficha(...antes)); sh('add', '-A'); sh('commit', '-qm', 'agente'); };

  test('un subagente que gana una herramienta, lo escriba quien lo escriba', () => {
    conAgente('Read');
    escribir(AGENTE, ficha('Read, Bash'));
    assert.deepEqual(aflojes(dir), { deja: [], vigila: [AGENTE], archivos: [] });
  });

  test('su texto, su descripción y su modelo son libres', () => {
    conAgente('Read');
    escribir(AGENTE, ficha('Read', 'Escribes textos cortos.\n\ntools: no es el frontmatter', 'Escribe\n  en dos líneas.').replace('haiku', 'opus'));
    assert.deepEqual(aflojes(dir).vigila, []);
  });

  test('un hook y settings.json', () => {
    escribir('.claude/hooks/bash-guard.js', '// x\n');
    escribir('.claude/settings.json', { hooks: {} });
    const { deja, vigila } = aflojes(dir);
    assert.deepEqual(deja, []);
    assert.deepEqual(vigila.sort(), ['.claude/hooks/bash-guard.js', '.claude/settings.json']);
  });

  test('actualizar todos los hooks no es una lista de treinta', () => {
    const hooks = fs.readdirSync(path.join(dir, '.claude/hooks')).filter((f) => f.endsWith('.js'));
    for (const f of hooks) fs.appendFileSync(path.join(dir, '.claude/hooks', f), '\n');
    assert.equal(aflojes(dir).vigila.length, 5);
  });
});

const correr = (hook, extra) => {
  const r = spawnSync('node', [path.join(dir, '.claude', 'hooks', hook)], {
    input: JSON.stringify({ cwd: dir, session_id: 'una', ...extra }), cwd: dir, encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  });
  return { exit: r.status, stderr: r.stderr, salida: r.stdout ? JSON.parse(r.stdout) : null };
};

describe('el aviso al terminar', () => {
  test('va a la persona, una vez por resultado', () => {
    escribir('scripts/lib/excepciones.json', ['malo.ts']);
    const uno = correr('aviso-controles.js', { hook_event_name: 'Stop' });
    assert.equal(uno.exit, 0);
    assert.match(uno.salida.systemMessage, /deja pasar algo que el último commit no dejaba:\n- ARCH-90 en src\/malo\.ts/);
    assert.equal(uno.salida.decision, undefined, 'no frena el cierre');
    assert.equal(correr('aviso-controles.js', { hook_event_name: 'Stop' }).salida, null, 'no lo repite');

    escribir('.claude/settings.json', { hooks: {} });
    assert.match(correr('aviso-controles.js', { hook_event_name: 'Stop' }).salida.systemMessage, /lo que vigila al agente o lo que puede hacer:\n- \.claude\/settings\.json/);
  });

  test('sin nada que decir, no dice nada', () => {
    escribir('src/bueno.ts', 'export const y = 2;\n');
    assert.deepEqual(correr('aviso-controles.js', { hook_event_name: 'Stop' }), { exit: 0, stderr: '', salida: null });
  });
});

describe('COMMIT-03 — la pregunta al commitear', () => {
  const commit = (command) => correr('commit-guard.js', { tool_name: 'Bash', tool_input: { command } });

  test('pregunta, con la lista, si la excepción entra en el commit', () => {
    escribir('scripts/lib/excepciones.json', ['malo.ts']);
    const r = commit('git add -A && git commit -m "x"');
    assert.equal(r.exit, 0, r.stderr);
    assert.equal(r.salida.hookSpecificOutput.permissionDecision, 'ask');
    assert.match(r.salida.hookSpecificOutput.permissionDecisionReason, /COMMIT-03[\s\S]*ARCH-90 en src\/malo\.ts/);
  });

  test('no pregunta si queda afuera del commit', () => {
    escribir('scripts/lib/excepciones.json', ['malo.ts']);
    escribir('src/bueno.ts', 'export const y = 2;\n');
    assert.equal(commit('git add src/bueno.ts && git commit -m "x"').salida, null);
  });

  test('ni por un hook: ya se preguntó al editarlo', () => {
    escribir('.claude/hooks/bash-guard.js', '// x\n');
    assert.equal(commit('git add -A && git commit -m "x"').salida, null);
  });
});

test('el linter real escribe con el formato que se lee acá', (t) => {
  const TEMPLATES = path.resolve(__dirname, '..', '..');
  const real = ['boilerplate/scripts', 'scripts'].map((d) => path.join(TEMPLATES, d, 'architect.js')).find((f) => fs.existsSync(f));
  if (!real) return t.skip('el proyecto no tiene el linter');
  const fuente = fs.readFileSync(real, 'utf8');
  for (const texto of ['`   Archivo: ${', 'Auditoría falló:', 'Auditoría completada:', '🚨 [${']) assert.ok(fuente.includes(texto), `ya no escribe «${texto}»`);
});
