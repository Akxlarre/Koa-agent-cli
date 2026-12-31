/**
 * lib/controles.js — Qué deja pasar un cambio que el último commit no dejaba.
 *
 * Las excepciones, las líneas base y el propio linter tienen que poder cambiar: un proyecto los ajusta
 * de verdad. Lo que no puede pasar es que un chequeo se ponga verde sin que la persona se entere.
 *
 * No mira qué comando escribió el archivo (`sed`, `python` y Write dan lo mismo): compara el resultado.
 * Corre el linter dos veces sobre el código de ahora, una con lo que decide hoy y otra con lo que
 * decidía el último commit. Lo que solo marcaba el de antes es lo que el cambio calló.
 *
 * Sin cambios en esos archivos no corre nada.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

/** De acá saca el linter sus reglas, sus excepciones y qué partes del stack revisa. */
const LINTER = ['scripts', 'blueprint.json'];
/** Los otros chequeos: tipos, tests y compilación. */
const AJUSTES = ['tsconfig.json', 'tsconfig.app.json', 'tsconfig.spec.json', 'vitest.config.ts', 'angular.json', 'package.json'];
/** Lo que vigila al agente mientras trabaja, y los dos jueces. Acá no hay antes y después que comparar: se nombra. */
const VIGILAN = ['.claude/hooks', '.claude/scripts', '.claude/settings.json', '.claude/settings.local.json',
  '.claude/agents/security-judge.md', '.claude/agents/code-judge.md'];
/** Su texto es libre. Lo demás de su frontmatter (`tools:`, `hooks:`…) decide qué puede hacer un agente. */
const REPARTEN = ['.claude/agents', '.claude/skills', '.claude/commands'];

const ES_TEST = /\.test\.m?js$/;
const HALLAZGO = /(🚨|⚠️?)\uFE0F?\s*\[([A-Z0-9]+(?:-[A-Z]+)*-\d+)\] ([^\n]*)\n\s*Archivo: ([^\n]*)/gu;

function git(cwd, args, env = {}) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, ...env } });
  return r.error || r.status !== 0 ? null : r.stdout;
}

/** Los archivos que cambiaron desde el último commit, con los que git todavía no conoce. */
function cambiados(cwd, rutas) {
  const lista = (t) => (t ?? '').split('\n').filter(Boolean);
  return [...new Set([
    ...lista(git(cwd, ['diff', '--name-only', '--no-renames', '--relative', 'HEAD', '--', ...rutas])),
    ...lista(git(cwd, ['ls-files', '--others', '--exclude-standard', '--', ...rutas])),
  ])];
}

const enElCommit = (cwd, ruta) => git(cwd, ['show', `HEAD:./${ruta}`]);
const ahora = (cwd, ruta) => { try { return fs.readFileSync(path.join(cwd, ruta), 'utf8'); } catch { return null; } };

/** Una carpeta igual al proyecto de ahora, salvo el linter y sus listas, que son los del último commit. */
function proyectoConElLinterDeAntes(cwd) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-antes-'));
  for (const nombre of fs.readdirSync(cwd)) {
    const real = path.join(cwd, nombre);
    if (nombre === '.git' || LINTER.includes(nombre) || !fs.existsSync(real)) continue; // un enlace roto no existe
    if (fs.statSync(real).isDirectory()) fs.symlinkSync(real, path.join(dir, nombre), 'junction');
    else fs.copyFileSync(real, path.join(dir, nombre));
  }
  for (const ruta of (git(cwd, ['ls-tree', '-r', '--name-only', 'HEAD', '--', ...LINTER]) ?? '').split('\n').filter(Boolean)) {
    fs.mkdirSync(path.dirname(path.join(dir, ruta)), { recursive: true });
    fs.writeFileSync(path.join(dir, ruta), enElCommit(cwd, ruta) ?? '');
  }
  return dir;
}

/** Corre el linter en `dir`. La salida va a un archivo: por una tubería se puede cortar. */
function correr(dir, cwd) {
  const salida = path.join(os.tmpdir(), `koa-linter-${process.pid}-${Date.now()}.txt`);
  const fd = fs.openSync(salida, 'w');
  const repo = (git(cwd, ['rev-parse', '--absolute-git-dir']) ?? '').trim();
  const raiz = (git(cwd, ['rev-parse', '--show-toplevel']) ?? '').trim();
  const r = spawnSync(process.execPath, [path.join(dir, 'scripts', 'architect.js')], {
    cwd: dir, stdio: ['ignore', fd, fd], timeout: 60_000,
    env: dir === cwd ? process.env : { ...process.env, GIT_DIR: repo, GIT_WORK_TREE: raiz },
  });
  fs.closeSync(fd);
  const texto = fs.readFileSync(salida, 'utf8').replace(/\x1b\[[0-9;]*m/g, '');
  fs.rmSync(salida, { force: true });
  const hallazgos = [...texto.matchAll(HALLAZGO)].map(([, nivel, regla, que, archivo]) => (
    { error: nivel === '🚨', regla, que: que.trim(), archivo: archivo.trim() }));
  return { corrio: /Auditoría (?:completada|falló)/.test(texto), verde: r.status === 0, hallazgos };
}

/** Lo que el linter de antes marcaba en este código y el de ahora no. */
function callados(cwd) {
  if (enElCommit(cwd, 'scripts/architect.js') === null) return [];
  let dir; let antes; let hoy;
  try {
    dir = proyectoConElLinterDeAntes(cwd);
    antes = correr(dir, cwd);
    hoy = correr(cwd, cwd);
  } catch (e) {
    return [`No se pudo comparar con el linter del último commit (${e.code ?? e.message}).`];
  } finally {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }

  if (!antes.corrio) return ['No se pudo comparar: el linter del último commit no corre sobre este código.'];
  if (!hoy.corrio) return ['El linter ya no corre con este cambio.'];
  const quedan = new Map();
  const clave = (h) => `${h.regla}\t${h.archivo}`;
  for (const h of hoy.hallazgos) quedan.set(clave(h), (quedan.get(clave(h)) ?? 0) + 1);
  const lineas = [];
  for (const h of antes.hallazgos) {
    if (LINTER.some((l) => h.archivo.startsWith(l))) continue; // una entrada que sobraba en estas listas se arregla quitándola
    const n = quedan.get(clave(h)) ?? 0;
    if (n > 0) { quedan.set(clave(h), n - 1); continue; }
    lineas.push(`${h.regla} en ${h.archivo}: ${h.que}`);
  }
  const errores = hoy.hallazgos.filter((h) => h.error).length;
  if (hoy.verde && errores > 0) lineas.push(`El linter termina en verde aunque marca ${errores} error(es).`);
  return lineas;
}

// ─── Tipos, tests y compilación ──────────────────────────────────────────────

const ESTRICTAS = ['strict', 'noImplicitAny', 'strictNullChecks', 'noImplicitOverride', 'noImplicitReturns',
  'noFallthroughCasesInSwitch', 'noPropertyAccessFromIndexSignature', 'noUncheckedIndexedAccess',
  'strictTemplates', 'strictInjectionParameters', 'strictInputAccessModifiers', 'typeCheckHostBindings'];

const json = (t) => { try { return JSON.parse((t ?? '').replace(/("(?:\\.|[^"\\])*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, s) => s ?? '').replace(/,(\s*[}\]])/g, '$1')); } catch { return {}; } };
const bytes = (v) => { const m = /^([\d.]+)\s*(kb|mb|b)?$/i.exec(String(v ?? '')); return m ? Number(m[1]) * ({ kb: 1e3, mb: 1e6 }[(m[2] ?? '').toLowerCase()] ?? 1) : null; };
/** Las listas `include` y `exclude` de los tests, sin las de cobertura. */
const listas = (t) => ((t ?? '').replace(/coverage\s*:\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '').match(/\b(?:include|exclude)\s*:\s*\[[^\]]*\]/g) ?? []).join(' ').replace(/\s+/g, ' ');

function ajustesFlojos(cwd, ruta) {
  const [a, b] = [enElCommit(cwd, ruta), ahora(cwd, ruta)];
  if (a === null) return [];
  if (b === null) return [`${ruta} ya no está.`];
  if (ruta.startsWith('tsconfig')) {
    const [x, y] = [json(a), json(b)];
    return ['compilerOptions', 'angularCompilerOptions'].flatMap((g) => ESTRICTAS
      .filter((k) => x[g]?.[k] === true && y[g]?.[k] !== true)
      .map((k) => `${ruta}: \`${k}\` ya no está activo.`));
  }
  if (ruta === 'vitest.config.ts') {
    return listas(a) === listas(b) ? [] : [`${ruta}: cambió qué tests corren. Ahora: ${listas(b) || 'sin lista'}`];
  }
  if (ruta === 'package.json') {
    const [x, y] = [json(a).scripts ?? {}, json(b).scripts ?? {}];
    return ['lint:arch', 'lint:arch:provocar', 'test', 'test:ci', 'typecheck', 'check:bento', 'supabase:test', 'claude:test-hooks']
      .filter((k) => k in x && x[k] !== y[k]).map((k) => `${ruta}: \`npm run ${k}\` ahora corre «${y[k] ?? 'nada'}».`);
  }
  const topes = (j) => Object.values(j.projects ?? {}).flatMap((p) => p.architect?.build?.configurations?.production?.budgets ?? []);
  const [x, y] = [topes(json(a)), topes(json(b))];
  return x.flatMap((t) => { const u = y.find((z) => z.type === t.type); return bytes(u?.maximumError) !== null && bytes(u.maximumError) <= bytes(t.maximumError) ? [] : t.maximumError ? [`${ruta}: el tope de tamaño «${t.type}» pasó de ${t.maximumError} a ${u?.maximumError ?? 'ninguno'}.`] : []; });
}

const permisos = (t) => ((t ?? '').split(/^---\r?$/m)[1] ?? '')
  .replace(/^(?:name|description|model|argument-hint)\s*:.*(?:\n[ \t]+.*)*/gm, '').trim();

/** Los archivos que cambiaron lo que vigila al agente, o lo que puede hacer. */
const vigilancia = (cwd) => [...new Set([...cambiados(cwd, VIGILAN), ...cambiados(cwd, REPARTEN)
  .filter((f) => f.endsWith('.md') && permisos(ahora(cwd, f)) !== permisos(enElCommit(cwd, f)))])];

/** Hasta `n`, y cuántos más hay: actualizar Koa puede tocar treinta archivos, y una lista así no se lee. */
const recortar = (lista, n) => (lista.length > n ? [...lista.slice(0, n), `… y ${lista.length - n} más`] : lista);

/**
 * Lo que este cambio deja pasar y el último commit no. Vacío si no afloja nada.
 *
 * @returns {{ deja: string[], vigila: string[], archivos: string[] }} `deja`, una línea por hallazgo o ajuste;
 *          `vigila`, los hooks, la configuración, los jueces y los permisos de agentes y skills que cambiaron;
 *          `archivos`, los que producen `deja`
 */
function aflojes(cwd) {
  if (git(cwd, ['rev-parse', '--verify', '--quiet', 'HEAD']) === null) return { deja: [], vigila: [], archivos: [] };
  const delLinter = cambiados(cwd, LINTER).filter((f) => !ES_TEST.test(f));
  const ajustes = cambiados(cwd, AJUSTES);
  const deja = [...(delLinter.length ? callados(cwd) : []), ...ajustes.flatMap((f) => ajustesFlojos(cwd, f))];
  return { deja: recortar(deja, 8), vigila: recortar(vigilancia(cwd), 4), archivos: [...delLinter, ...ajustes] };
}

module.exports = { aflojes };

if (require.main === module) {
  const t = Date.now(); const { deja, vigila, archivos } = aflojes(process.cwd());
  const lineas = [...deja, ...vigila.map((f) => `Cambió ${f}, que revisa lo que hace el agente.`)];
  console.log(lineas.length ? lineas.map((l) => `- ${l}`).join('\n') : '(no afloja nada)');
  console.log(`[${Date.now() - t} ms; archivos: ${[...archivos, ...vigila].join(', ') || 'ninguno'}]`);
}
