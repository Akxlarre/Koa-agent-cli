#!/usr/bin/env node
/**
 * indices-sync.js — Auto-indexer (v7.0)
 *
 * Escanea el proyecto Angular usando el AST de TypeScript y actualiza
 * automáticamente las secciones entre marcadores en los archivos indices/*.md
 *
 * Marcadores soportados (en cada índice):
 *   <!-- AUTO-GENERATED:BEGIN -->
 *   <!-- AUTO-GENERATED:END -->
 *
 * Solo reescribe entre los marcadores, preservando el contenido manual del resto.
 *
 * Cache incremental por mtime: solo re-parsea archivos modificados desde la
 * última ejecución. Cache en .claude/temp/indices-cache.json (ya en .gitignore).
 *
 * Uso: npm run indices:sync
 *
 * ── Quien manda sobre los indices (DUP-003) ─────────────────────────────────
 *
 *   este script          LA AUTORIDAD. Lo que deduce del AST manda, y se
 *                        reescribe entero entre los marcadores AUTO-GENERATED.
 *                        Lo corre solo el hook sync-check al cerrar cada
 *                        respuesta; a mano hace falta antes de un commit
 *   index-syncer         el UNICO que escribe indices/ A MANO: lo que este
 *                        script no puede deducir (ANTI-PATTERNS, LAYOUTS)
 *   /sync-indices        la puerta que invoca el humano. Delega y no edita
 *
 * Editar DENTRO de los marcadores es trabajo que se pierde en la proxima
 * corrida (HUE-007). Lo de afuera no se toca nunca.
 */

import fs from 'fs';
import path from 'path';
import { cargarTypescript } from './lib/typescript-guard.mjs';
import { parsearTemas } from './lib/contrast-check.js';
import { parseMigrations, renderDatabaseMd } from './lib/sql-schema.js';

// HUE-018: el require pelado moria con un stack trace de Node cuando el
// paquete no estaba, y con un TypeError en medio del AST con TypeScript 7.
// El guard distingue los dos casos y dice que hacer en cada uno.
const ts = cargarTypescript({ quienLlama: '`npm run indices:sync`' });

// ─── Colors ──────────────────────────────────────────────────────────────────
const green  = (s) => `\x1b[32m${s}\x1b[0m`;
const yellow = (s) => `\x1b[33m${s}\x1b[0m`;
const cyan   = (s) => `\x1b[36m${s}\x1b[0m`;
const bold   = (s) => `\x1b[1m${s}\x1b[0m`;
const dim    = (s) => `\x1b[2m${s}\x1b[0m`;

const ROOT        = process.cwd();
const INDICES_DIR = path.join(ROOT, 'indices');
const SRC_APP     = path.join(ROOT, 'src', 'app');
const CACHE_DIR   = path.join(ROOT, '.claude', 'temp');
const CACHE_FILE  = path.join(CACHE_DIR, 'indices-cache.json');

// ─── mtime Cache ────────────────────────────────────────────────────────────

function loadCache() {
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function saveCache(cache) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf-8');
}

/**
 * Reads a file only if it changed since last run (by mtime).
 * Returns { content, changed } or { content: null, changed: false } if cached.
 */
function readIfChanged(filePath, cache) {
  const mtimeMs = fs.statSync(filePath).mtimeMs;
  if (cache[filePath] && cache[filePath] >= mtimeMs) {
    return { content: null, changed: false };
  }
  cache[filePath] = mtimeMs;
  return { content: fs.readFileSync(filePath, 'utf-8'), changed: true };
}

// ─── AST Utilities ───────────────────────────────────────────────────────────

function walkAst(node, visitor) {
  visitor(node);
  ts.forEachChild(node, child => walkAst(child, visitor));
}

function extractInterfaces(sourceFile) {
  const names = [];
  walkAst(sourceFile, node => {
    if (ts.isInterfaceDeclaration(node)) names.push(node.name.text);
    if (ts.isTypeAliasDeclaration(node)) names.push(node.name.text);
  });
  return names;
}

// Lo que declara un archivo sale del AST, no de buscar en el texto: los comentarios de estos
// archivos traen ejemplos, y el de BaseFacade figuraba en el índice como un `ProductosFacade` real.

function hasModifier(node, kind) {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some(m => m.kind === kind);
}

/** Las declaraciones exportadas del archivo, en orden: `{ name, node }`. */
function exportedDeclarations(sourceFile) {
  return sourceFile.statements
    .filter(st => hasModifier(st, ts.SyntaxKind.ExportKeyword))
    .flatMap(st => (ts.isVariableStatement(st) ? [...st.declarationList.declarations] : [st]))
    .filter(node => node.name)
    .map(node => ({ name: node.name.getText(sourceFile), node }));
}

/** La primera clase exportada; las abstractas también cuentan. */
function exportedClass(sourceFile) {
  return exportedDeclarations(sourceFile).find(d => ts.isClassDeclaration(d.node)) ?? null;
}

/** Las opciones de `@Component({…})`, `@Directive({…})` o `@Pipe({…})`: nombre → nodo del valor. */
function decoratorOptions(sourceFile, decoratorName) {
  for (const { node } of exportedDeclarations(sourceFile)) {
    for (const decorator of ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : []) {
      const call = decorator.expression;
      if (!ts.isCallExpression(call) || call.expression.getText(sourceFile) !== decoratorName) continue;
      const options = call.arguments[0];
      if (!options || !ts.isObjectLiteralExpression(options)) return {};
      return Object.fromEntries(options.properties
        .filter(ts.isPropertyAssignment)
        .map(p => [p.name.getText(sourceFile), p.initializer]));
    }
  }
  return {};
}

function textOf(node) {
  return node && ts.isStringLiteralLike(node) ? node.text : null;
}

/** Los miembros de la clase que se usan desde afuera. */
function publicMembers(classNode, sourceFile) {
  return classNode.members.filter(m => m.name && !ts.isPrivateIdentifier(m.name)
    && !hasModifier(m, ts.SyntaxKind.PrivateKeyword)
    && !hasModifier(m, ts.SyntaxKind.ProtectedKeyword)
    && !hasModifier(m, ts.SyntaxKind.StaticKeyword))
    .map(node => ({ name: node.name.getText(sourceFile), node }));
}

/** `input()`, `input.required()`, `model()` y `output()`, con el nombre que ve la plantilla. */
function extractSignalInputsOutputs(sourceFile) {
  const inputs  = [];
  const outputs = [];
  const declared = exportedClass(sourceFile);
  for (const { name, node } of declared ? publicMembers(declared.node, sourceFile) : []) {
    if (!ts.isPropertyDeclaration(node) || !node.initializer || !ts.isCallExpression(node.initializer)) continue;
    const kind = node.initializer.expression.getText(sourceFile).replace(/\.required$/, '');
    const options = node.initializer.arguments.find(ts.isObjectLiteralExpression);
    const alias = options?.properties
      .filter(ts.isPropertyAssignment)
      .find(p => p.name.getText(sourceFile) === 'alias');
    const publicName = textOf(alias?.initializer) ?? name;
    if (kind === 'input' || kind === 'model') inputs.push(publicName);
    if (kind === 'model') outputs.push(`${publicName}Change`);
    if (kind === 'output' || kind === 'outputFromObservable') outputs.push(publicName);
  }
  return { inputs, outputs };
}

/** Lo que el archivo pide con `inject(X)`, con o sin opciones. */
function extractInjected(sourceFile) {
  const deps = new Set();
  walkAst(sourceFile, node => {
    if (!ts.isCallExpression(node) || node.expression.getText(sourceFile) !== 'inject') return;
    const token = node.arguments[0];
    if (token && ts.isIdentifier(token)) deps.add(token.text);
  });
  return [...deps];
}

/** Lo que un Facade ofrece: signals de solo lectura, métodos, y de qué clase hereda el resto. */
function extractFacadeApi(sourceFile) {
  const declared = exportedClass(sourceFile);
  if (!declared) return { signals: [], methods: [], base: null };
  const signals = [];
  const methods = [];
  for (const { name, node } of publicMembers(declared.node, sourceFile)) {
    if (ts.isMethodDeclaration(node)) methods.push(name);
    if (ts.isPropertyDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer)) {
      const call = node.initializer.expression.getText(sourceFile);
      if (/^(signal|computed|toSignal|linkedSignal)$|\.asReadonly$/.test(call)) signals.push(name);
    }
  }
  const parent = declared.node.heritageClauses
    ?.find(h => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression.getText(sourceFile);
  return { signals, methods, base: parent ?? null };
}

/**
 * Extracts inline template content from a component .ts file.
 * Falls back to reading external templateUrl if no inline template found.
 */
function extractTemplateContent(tsContent, filePath) {
  // Try inline template: template: `...`
  const inlineMatch = tsContent.match(/template\s*:\s*`([\s\S]*?)`/);
  if (inlineMatch) return inlineMatch[1];

  // Fallback: external templateUrl
  const urlMatch = tsContent.match(/templateUrl\s*:\s*['"](.+?)['"]/);
  if (urlMatch) {
    const htmlPath = path.resolve(path.dirname(filePath), urlMatch[1]);
    if (fs.existsSync(htmlPath)) return fs.readFileSync(htmlPath, 'utf-8');
  }

  return '';
}

/**
 * Detects UI patterns in a template string.
 * Returns { loading, empty, error, skeleton } booleans.
 */
function detectPagePatterns(templateContent) {
  const t = templateContent;
  return {
    loading:  /isLoading\s*\(/.test(t) || /\bloading\]/.test(t),
    empty:    /app-empty-state/.test(t) || /emptymessage/.test(t),
    error:    /app-alert-card[\s\S]{0,120}error/.test(t) || /error-state/.test(t) || /\.error\s*\(/.test(t),
    skeleton: /skeleton-block/.test(t) || /-skeleton[\s>"']/.test(t),
  };
}

/**
 * Escapes special regex characters in a string.
 */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Converts a directive selector string to a RegExp for template detection.
 * Handles:
 *   [attrName]               → \battrName\b
 *   element[attrName]        → \battrName\b
 *   *structName              → \*structName\b
 *   comma-separated          → takes first part
 */
function directiveSelectorToPattern(selector) {
  if (!selector) return null;
  // Take first part if comma-separated
  const first = selector.split(',')[0].trim();
  // [attrName] or element[attrName]
  const attrMatch = first.match(/\[([^\]]+)\]/);
  if (attrMatch) {
    return new RegExp(`\\b${escapeRegex(attrMatch[1])}\\b`);
  }
  // *structDirective
  if (first.startsWith('*')) {
    return new RegExp(`\\*${escapeRegex(first.slice(1))}\\b`);
  }
  // element selector
  return new RegExp(`<${escapeRegex(first)}[\\s/>]`);
}

// ─── Directory Walker ─────────────────────────────────────────────────────────

function* walkDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkDir(fullPath);
    else yield fullPath;
  }
}

// ─── Data Collection ──────────────────────────────────────────────────────────

function collectComponents(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  const sharedDir = path.join(SRC_APP, 'shared');
  for (const filePath of walkDir(sharedDir)) {
    if (!filePath.endsWith('.component.ts') || filePath.endsWith('.spec.ts')) continue;
    if (filePath.endsWith('-skeleton.component.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const selector = textOf(decoratorOptions(sf, 'Component').selector);
      const { inputs, outputs } = extractSignalInputsOutputs(sf);
      results.push({ selector: selector ?? path.basename(filePath, '.component.ts'), inputs, outputs, filePath: relPath });
    } catch { /* skip unparseable */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

function collectServices(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  const coreDir = path.join(SRC_APP, 'core');
  for (const filePath of walkDir(coreDir)) {
    if (!filePath.endsWith('.service.ts') || filePath.endsWith('.spec.ts')) continue;
    if (filePath.endsWith('.facade.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const className = exportedClass(sf)?.name ?? path.basename(filePath, '.ts');
      results.push({ className, deps: extractInjected(sf), filePath: relPath });
    } catch { /* skip */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

function collectFacades(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  const coreDir = path.join(SRC_APP, 'core');
  for (const filePath of walkDir(coreDir)) {
    if (!filePath.endsWith('.facade.ts') || filePath.endsWith('.spec.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const className = exportedClass(sf)?.name ?? path.basename(filePath, '.ts');
      results.push({ className, deps: extractInjected(sf), ...extractFacadeApi(sf), filePath: relPath });
    } catch { /* skip */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

function collectModels(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  const modelsDir = path.join(SRC_APP, 'core', 'models');
  for (const filePath of walkDir(modelsDir)) {
    if (!filePath.endsWith('.model.ts') || filePath.endsWith('.spec.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const interfaces = extractInterfaces(sf);
      if (interfaces.length === 0) continue;
      const category = relPath.includes('/dto/') ? 'dto' : relPath.includes('/ui/') ? 'ui' : 'other';
      results.push({ interfaces, filePath: relPath, category });
    } catch { /* skip */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

/**
 * El objeto literal que hay detrás de un argumento: el literal mismo, el que
 * devuelve una función —`(store) => ({ … })`— o el de una constante del archivo.
 */
function objectLiteralOf(node, sourceFile) {
  if (!node) return null;
  if (ts.isObjectLiteralExpression(node)) return node;
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) {
    return objectLiteralOf(node.expression, sourceFile);
  }
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    const returned = ts.isBlock(node.body)
      ? node.body.statements.find(ts.isReturnStatement)?.expression
      : node.body;
    return objectLiteralOf(returned, sourceFile);
  }
  if (ts.isIdentifier(node)) {
    const declarations = sourceFile.statements
      .filter(ts.isVariableStatement)
      .flatMap(st => [...st.declarationList.declarations]);
    const own = declarations.find(d => d.name.getText(sourceFile) === node.text);
    return objectLiteralOf(own?.initializer, sourceFile);
  }
  return null;
}

/** `export const XStore = signalStore(withState(…), withComputed(…), withMethods(…))` */
function extractSignalStores(sourceFile) {
  const FEATURES = { withState: 'signals', withComputed: 'computed', withMethods: 'methods' };
  const stores = [];
  walkAst(sourceFile, node => {
    if (!ts.isVariableDeclaration(node) || !node.initializer || !ts.isCallExpression(node.initializer)) return;
    if (node.initializer.expression.getText(sourceFile) !== 'signalStore') return;
    const store = { name: node.name.getText(sourceFile), signals: [], computed: [], methods: [] };
    for (const arg of node.initializer.arguments) {
      if (!ts.isCallExpression(arg)) continue;
      const column = FEATURES[arg.expression.getText(sourceFile)];
      if (!column) continue;
      const literal = objectLiteralOf(arg.arguments[0], sourceFile);
      store[column].push(...(literal?.properties ?? []).map(p => p.name?.getText(sourceFile)).filter(Boolean));
    }
    stores.push(store);
  });
  return stores;
}

function collectStores(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  for (const filePath of walkDir(path.join(SRC_APP, 'core', 'state'))) {
    if (!filePath.endsWith('.store.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const stores = extractSignalStores(sf);
      if (stores.length > 0) results.push({ stores, filePath: relPath });
    } catch { /* skip */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

function collectDirectives(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  const directivesDir = path.join(SRC_APP, 'core', 'directives');
  for (const filePath of walkDir(directivesDir)) {
    if (!filePath.endsWith('.directive.ts') || filePath.endsWith('.spec.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const className = exportedClass(sf)?.name ?? path.basename(filePath, '.directive.ts');
      const selector = textOf(decoratorOptions(sf, 'Directive').selector);
      const { inputs, outputs } = extractSignalInputsOutputs(sf);
      results.push({ className, selector, inputs, outputs, filePath: relPath });
    } catch { /* skip */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

function collectGuards(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  const guardsDir = path.join(SRC_APP, 'core', 'guards');
  for (const filePath of walkDir(guardsDir)) {
    if (!filePath.endsWith('.guard.ts') || filePath.endsWith('.spec.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const deps = extractInjected(sf);
      // El guard es lo que declara un `Can…Fn`: la constante, o la función que lo devuelve
      // (`roleGuard('admin')`). Al lado puede haber funciones de apoyo exportadas.
      const declared = exportedDeclarations(sf)
        .map(d => ({ name: d.name, type: /^Can\w+Fn/.exec(d.node.type?.getText(sf) ?? '')?.[0] }));
      const guard = declared.find(d => d.type) ?? declared.find(d => /guard$/i.test(d.name)) ?? declared[0];
      const name = guard?.name ?? path.basename(filePath, '.guard.ts');
      const type = guard?.type
        ?? (/CanDeactivate/.test(src) ? 'CanDeactivateFn' : /CanMatch/.test(src) ? 'CanMatchFn' : 'CanActivateFn');
      results.push({ name, deps, type, filePath: relPath });
    } catch { /* skip */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

function collectUtils(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  const utilsDir = path.join(SRC_APP, 'core', 'utils');
  for (const filePath of walkDir(utilsDir)) {
    if (!filePath.endsWith('.ts') || filePath.endsWith('.spec.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const exports = [...new Set(exportedDeclarations(sf).map(d => d.name))];
      if (exports.length === 0) continue;
      results.push({ filePath: relPath, exports });
    } catch { /* skip */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

function collectPipes(cache, prevResults) {
  const results = [];
  const prevMap = new Map((prevResults ?? []).map(r => [r.filePath, r]));
  let skipped = 0;
  // Barrido completo de src/app: los pipes viven en core/pipes/ y shared/pipes/,
  // pero el sufijo .pipe.ts se busca en todo el árbol (AC-E3 de la spec 0018).
  for (const filePath of walkDir(SRC_APP)) {
    if (!filePath.endsWith('.pipe.ts') || filePath.endsWith('.spec.ts')) continue;
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    try {
      const { content, changed } = readIfChanged(filePath, cache);
      if (!changed && prevMap.has(relPath)) { results.push(prevMap.get(relPath)); skipped++; continue; }
      const src = content ?? fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
      const className = exportedClass(sf)?.name ?? path.basename(filePath, '.pipe.ts');
      const options = decoratorOptions(sf, 'Pipe');
      const pipeName = textOf(options.name);
      const pure = options.pure?.kind !== ts.SyntaxKind.FalseKeyword;
      results.push({ pipeName, className, pure, filePath: relPath });
    } catch { /* skip */ }
  }
  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

/**
 * DATABASE.md desde migraciones (spec 0022). Cache liviano: si el stamp
 * `count:maxMtime` del directorio no cambió, reusa el markdown ya renderizado
 * (string en cache — sin Maps, que no sobreviven JSON.stringify).
 */
function collectDatabase(cacheData) {
  const migrationsDir = path.join(ROOT, 'supabase', 'migrations');
  if (!fs.existsSync(migrationsDir)) return { markdown: null, stamp: null, stats: null };

  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql'));
  const maxMtime = Math.max(...files.map(f => fs.statSync(path.join(migrationsDir, f)).mtimeMs), 0);
  const stamp = `${files.length}:${maxMtime}`;

  if (cacheData.dbStamp === stamp && cacheData.dbMarkdown) {
    process.stdout.write(dim(' (cached)'));
    return { markdown: cacheData.dbMarkdown, stamp, stats: cacheData.dbStats ?? null };
  }

  const state = parseMigrations(migrationsDir);
  const markdown = renderDatabaseMd(state);
  const stats = {
    tables: state.tables.size,
    views: state.views.size,
    functions: state.functions.size,
    warnings: state.warnings.length +
      [...state.tables.values()].reduce((n, t) => n + t.parseWarnings.length, 0),
  };
  return { markdown, stamp, stats };
}

function collectRoutes() {
  const results = [];

  for (const routesFile of walkDir(SRC_APP)) {
    if (!routesFile.endsWith('.routes.ts') || routesFile.endsWith('.spec.ts')) continue;
    const relFile = path.relative(ROOT, routesFile).replace(/\\/g, '/');
    let src;
    try { src = fs.readFileSync(routesFile, 'utf-8'); } catch { continue; }
    const sf = ts.createSourceFile(routesFile, src, ts.ScriptTarget.Latest, true);

    const getProp = (obj, name) =>
      obj.properties.find(p => ts.isPropertyAssignment(p) && p.name?.getText(sf) === name);

    function processRoute(node, prefix) {
      if (!ts.isObjectLiteralExpression(node)) return;

      const pathProp = getProp(node, 'path');
      const seg = pathProp && ts.isStringLiteral(pathProp.initializer) ? pathProp.initializer.text : '';
      const fullPath = [prefix, seg].filter(Boolean).join('/');

      let component = null;
      let importPath = null;
      const loadProp = getProp(node, 'loadComponent');
      if (loadProp) {
        const txt = loadProp.initializer.getText(sf);
        component = txt.match(/=>\s*m\.(\w+)/)?.[1] ?? null;
        importPath = txt.match(/import\(\s*['"]([^'"]+)['"]/)?.[1] ?? null;
      }
      const compProp = getProp(node, 'component');
      if (compProp) component = compProp.initializer.getText(sf);

      const guards = [];
      for (const g of ['canActivate', 'canMatch', 'canDeactivate']) {
        const p = getProp(node, g);
        if (p && ts.isArrayLiteralExpression(p.initializer)) {
          for (const el of p.initializer.elements) guards.push(el.getText(sf));
        }
      }

      const redirectProp = getProp(node, 'redirectTo');
      const redirectTo = redirectProp ? redirectProp.initializer.getText(sf).replace(/['"]/g, '') : null;

      const childrenProp = getProp(node, 'children');
      const childElements = childrenProp && ts.isArrayLiteralExpression(childrenProp.initializer)
        ? childrenProp.initializer.elements
        : [];

      // Se registran hojas, componentes, redirects Y grupos con guards propios
      // (ej: /app/admin con hasRoleGuard — sin esto, esos guards no aparecerían).
      if (component || redirectTo || guards.length > 0 || childElements.length === 0) {
        results.push({ path: '/' + fullPath, component, importPath, guards, redirectTo, file: relFile });
      }
      for (const el of childElements) processRoute(el, fullPath);
    }

    walkAst(sf, node => {
      if (
        ts.isVariableDeclaration(node) &&
        node.name.getText(sf) === 'routes' &&
        node.initializer &&
        ts.isArrayLiteralExpression(node.initializer)
      ) {
        for (const el of node.initializer.elements) processRoute(el, '');
      }
    });
  }

  return results;
}

/**
 * Las clases de primer nivel de una hoja: al inicio de línea, o directamente dentro de un `@layer`.
 *
 * Acepta `.x {`, la primera línea de un selector por coma (`.x,`) y un comentario antes de la llave.
 */
function topLevelClasses(src) {
  const classes = [];
  let inLayer = false;
  for (const line of src.split('\n')) {
    if (/^@layer\b.*\{\s*$/.test(line)) inLayer = true;
    else if (/^\}/.test(line)) inLayer = false;
    const [, indent, name] = line.match(/^( {2}|)(\.[\w-]+)\s*(?:\/\*.*?\*\/)?\s*[,{]/) ?? [];
    if (name && (indent === '' || inLayer)) classes.push(name);
  }
  return classes;
}

/** El valor de cada token en los dos temas. Sin alguno de los dos, ninguno: eso lo avisa ARCH-25. */
function valuesByTheme(varsPath) {
  let temas;
  try { temas = parsearTemas(varsPath); } catch { return new Map(); }
  const enUnaLinea = (valor) => valor?.replace(/\s+/g, ' ');
  return new Map([...temas.oscuro.keys()].map((token) => [
    token,
    { claro: enUnaLinea(temas.claro.get(token)), oscuro: enUnaLinea(temas.oscuro.get(token)) },
  ]));
}

function collectStyles() {
  const STYLES_DIR = path.join(ROOT, 'src', 'styles');

  // ── 1. Parse SCSS source files ────────────────────────────────────────────
  let tokenValues = new Map();       // token → { claro, oscuro }
  const semanticClasses = [];        // [{name, file}]
  const bentoClasses    = [];
  const primengGroups   = new Map(); // base-component → Set<selector>

  const varsPath = path.join(STYLES_DIR, 'tokens', '_variables.scss');
  if (fs.existsSync(varsPath)) {
    const src = fs.readFileSync(varsPath, 'utf-8');
    tokenValues = valuesByTheme(varsPath);
    for (const name of topLevelClasses(src)) {
      if (!name.startsWith('.p-')) semanticClasses.push({ name, file: 'src/styles/tokens/_variables.scss' });
    }
  }

  // Las clases de campo viven en su propio partial: no son tokens, pero sí
  // vocabulario del DS que el índice tiene que listar.
  const formFieldsPath = path.join(STYLES_DIR, 'components', '_form-fields.scss');
  if (fs.existsSync(formFieldsPath)) {
    for (const name of topLevelClasses(fs.readFileSync(formFieldsPath, 'utf-8'))) {
      if (!semanticClasses.some((c) => c.name === name)) {
        semanticClasses.push({ name, file: 'src/styles/components/_form-fields.scss' });
      }
    }
  }

  const bentoPath = path.join(STYLES_DIR, 'layout', '_bento-grid.scss');
  if (fs.existsSync(bentoPath)) {
    const src = fs.readFileSync(bentoPath, 'utf-8');
    const re = /\.(bento-[\w-]+)/g;
    let m;
    while ((m = re.exec(src)) !== null) bentoClasses.push(m[1]);
  }

  const primePath = path.join(STYLES_DIR, 'vendors', '_primeng-overrides.scss');
  if (fs.existsSync(primePath)) {
    const src = fs.readFileSync(primePath, 'utf-8');
    const re = /\.(p-[\w][\w-]*)/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      const sel  = m[1];
      const base = sel.replace(/^p-/, '').split('-')[0];
      if (!primengGroups.has(base)) primengGroups.set(base, new Set());
      primengGroups.get(base).add('.' + sel);
    }
  }

  // ── 2. Cross-reference: count token/class usage in all templates ──────────
  const classNames = semanticClasses.map(c => c.name.replace(/^\./, ''));

  const tokenUsage = {};
  const classUsage = {};
  let   typoSize     = 0;   // text-4xl/3xl/2xl → candidatas a clase semántica
  let   typoWeight   = 0;   // font-bold/semibold → peso genérico, informativo
  const typoClusters = new Map();
  const TYPO_UTIL_RE = /\b(?:text-4xl|text-3xl|text-2xl|font-bold|font-semibold)\b/;

  for (const filePath of walkDir(SRC_APP)) {
    if (!filePath.endsWith('.ts') || filePath.endsWith('.spec.ts')) continue;
    let content;
    try { content = fs.readFileSync(filePath, 'utf-8'); } catch { continue; }
    const template = extractTemplateContent(content, filePath);
    // La plantilla en línea ya está en `content`: sumarla contaría dos veces cada token.
    const full     = content.includes(template) ? content : content + template;

    // Token usage: var(--token-name) — one pass via regex
    const varRe = /var\((--[\w-]+)\)/g;
    let m;
    while ((m = varRe.exec(full)) !== null) {
      tokenUsage[m[1]] = (tokenUsage[m[1]] ?? 0) + 1;
    }

    // Semantic class usage: los guards (?<![\w-]) / (?![\w-]) evitan contar
    // `card` dentro de `card-accent`, `bento-card`, `kpi-card`, etc.
    for (const cls of classNames) {
      if (template.includes(cls)) {
        const n = (template.match(new RegExp(`(?<![\\w-])${escapeRegex(cls)}(?![\\w-])`, 'g')) ?? []).length;
        if (n > 0) classUsage[cls] = (classUsage[cls] ?? 0) + n;
      }
    }

    // Typography drift — conteo crudo, separado por intención.
    // size = candidata a clase semántica de número/título; weight = peso genérico (informativo).
    typoSize   += (template.match(/\b(?:text-4xl|text-3xl|text-2xl)\b/g) ?? []).length;
    typoWeight += (template.match(/\b(?:font-bold|font-semibold)\b/g) ?? []).length;

    // Clusters repetidos: combinaciones idénticas de utilidades con tipografía
    // que se repiten → candidatas a promoverse a una clase del DS.
    const classRe = /(?<![\w-])class\s*=\s*"([^"]*)"/g;
    let cm;
    while ((cm = classRe.exec(template)) !== null) {
      const raw = cm[1].trim();
      if (!TYPO_UTIL_RE.test(raw)) continue;
      const tokens = raw.split(/\s+/).filter(Boolean);
      if (tokens.length < 3) continue; // necesita ser un "combo" real, no un font-bold suelto
      const key = [...tokens].sort().join(' ');
      const entry = typoClusters.get(key) ?? { count: 0, sample: raw };
      entry.count += 1;
      typoClusters.set(key, entry);
    }
  }

  return {
    tokenValues,
    tokenUsage,
    semanticClasses,
    classUsage,
    bentoClasses: [...new Set(bentoClasses)].sort(),
    primengGroups,
    typoSize,
    typoWeight,
    typoClusters,
  };
}

function collectUsageMap(cache, prevResults, sharedComponents, directiveItems, facadeNames) {
  const results = {
    componentUsage:  {},
    directiveUsage:  {},
    facadeUsage:     {},
    serviceUsage:    {},
    pagePatterns:    [],
  };
  const prevPages = new Map((prevResults?.pagePatterns ?? []).map(r => [r.filePath, r]));
  let skipped = 0;

  // Pre-compile directive patterns (done once, not per-template)
  const directivesWithPatterns = (directiveItems ?? [])
    .filter(d => d.selector)
    .map(d => ({ selector: d.selector, pattern: directiveSelectorToPattern(d.selector) }))
    .filter(d => d.pattern !== null);

  const selectors = new Set(sharedComponents.map(c => c.selector).filter(Boolean));
  const directiveSelectorSet = new Set(directivesWithPatterns.map(d => d.selector));
  const facadeSet = new Set(facadeNames ?? []);
  // Para excluir el self-match: el template de un componente no es su propio consumidor.
  const selectorFile = new Map(
    sharedComponents.filter(c => c.selector).map(c => [c.selector, c.filePath]),
  );

  // Scan features/, layout/ y shared/ (shared consume shared)
  const scanDirs = [
    { dir: path.join(SRC_APP, 'features'), isPage: true },
    { dir: path.join(SRC_APP, 'layout'),   isPage: false },
    { dir: path.join(SRC_APP, 'shared'),   isPage: false },
  ];

  for (const { dir, isPage } of scanDirs) {
    for (const filePath of walkDir(dir)) {
      if (!filePath.endsWith('.component.ts') || filePath.endsWith('.spec.ts')) continue;
      const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
      const consumer = relPath
        .replace(/^src\/app\//, '')
        .replace(/\/[^/]+\.component\.ts$/, '');

      try {
        const { content, changed } = readIfChanged(filePath, cache);
        const src = content ?? fs.readFileSync(filePath, 'utf-8');

        // If unchanged and we have prev data, reuse it.
        // Los hits previos se filtran contra los artefactos actuales: si un
        // componente/directiva/facade fue eliminado, no debe reaparecer en el mapa.
        if (!changed && prevPages.has(relPath)) {
          const prev = prevPages.get(relPath);
          if (prev._componentHits) prev._componentHits.filter(s => selectors.has(s)).forEach(s => {
            (results.componentUsage[s] ??= new Set()).add(consumer);
          });
          if (prev._directiveHits) prev._directiveHits.filter(s => directiveSelectorSet.has(s)).forEach(s => {
            (results.directiveUsage[s] ??= new Set()).add(consumer);
          });
          if (prev._facadeHits) prev._facadeHits.filter(f => facadeSet.has(f)).forEach(f => {
            (results.facadeUsage[f] ??= new Set()).add(consumer);
          });
          if (prev._serviceHits) prev._serviceHits.forEach(s => {
            (results.serviceUsage[s] ??= new Set()).add(consumer);
          });
          if (isPage) results.pagePatterns.push(prev);
          skipped++;
          continue;
        }

        const templateContent = extractTemplateContent(src, filePath);

        // Shared component usage (excluye self-match)
        const componentHits = [];
        for (const sel of selectors) {
          if (selectorFile.get(sel) === relPath) continue;
          const tagRe = new RegExp(`<${sel}[\\s/>]`);
          if (tagRe.test(templateContent)) {
            (results.componentUsage[sel] ??= new Set()).add(consumer);
            componentHits.push(sel);
          }
        }

        // Directive usage in templates
        const directiveHits = [];
        for (const { selector, pattern } of directivesWithPatterns) {
          if (pattern.test(templateContent)) {
            (results.directiveUsage[selector] ??= new Set()).add(consumer);
            directiveHits.push(selector);
          }
        }

        // Injected facades and services
        const injected = extractInjected(ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true));
        const facadeHits = [];
        const serviceHits = [];
        for (const dep of injected) {
          if (dep.endsWith('Facade')) {
            (results.facadeUsage[dep] ??= new Set()).add(consumer);
            facadeHits.push(dep);
          } else if (dep.endsWith('Service')) {
            (results.serviceUsage[dep] ??= new Set()).add(consumer);
            serviceHits.push(dep);
          }
        }

        if (isPage) {
          const patterns = detectPagePatterns(templateContent);
          results.pagePatterns.push({
            page: consumer,
            filePath: relPath,
            patterns,
            _componentHits:  componentHits,
            _directiveHits:  directiveHits,
            _facadeHits:     facadeHits,
            _serviceHits:    serviceHits,
          });
        }
      } catch { /* skip unparseable */ }
    }
  }

  // Convert Sets to sorted arrays for serialization
  for (const key of Object.keys(results.componentUsage)) {
    results.componentUsage[key] = [...results.componentUsage[key]].sort();
  }
  for (const key of Object.keys(results.directiveUsage)) {
    results.directiveUsage[key] = [...results.directiveUsage[key]].sort();
  }
  for (const key of Object.keys(results.facadeUsage)) {
    results.facadeUsage[key] = [...results.facadeUsage[key]].sort();
  }
  for (const key of Object.keys(results.serviceUsage)) {
    results.serviceUsage[key] = [...results.serviceUsage[key]].sort();
  }

  if (skipped > 0) process.stdout.write(dim(` (${skipped} cached)`));
  return results;
}

// ─── Markdown Table Generators ────────────────────────────────────────────────

function generateComponentsTable(items) {
  if (items.length === 0) return '_Sin componentes auto-detectados aún._\n';
  const header = '| Selector | Inputs | Outputs | Archivo |\n|----------|--------|---------|---------|';
  const rows = items.map(c => {
    const ins  = c.inputs.length  > 0 ? c.inputs.map(i => `\`${i}\``).join(', ') : '—';
    const outs = c.outputs.length > 0 ? c.outputs.map(o => `\`${o}\``).join(', ') : '—';
    return `| \`${c.selector}\` | ${ins} | ${outs} | \`${c.filePath}\` |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generateServicesTable(items) {
  if (items.length === 0) return '_Sin servicios auto-detectados aún._\n';
  const header = '| Clase | Dependencias | Archivo |\n|-------|-------------|---------|';
  const rows = items.map(s => {
    const deps = s.deps.length > 0 ? s.deps.map(d => `\`${d}\``).join(', ') : '—';
    return `| \`${s.className}\` | ${deps} | \`${s.filePath}\` |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generateFacadesTable(items) {
  if (items.length === 0) return '_Sin facades auto-detectadas aún._\n';
  const header = '| Clase | Signals | Métodos | Dependencias | Archivo |\n|-------|---------|---------|--------------|---------|';
  const list = (names) => (names.length > 0 ? names.map(n => `\`${n}\``).join(', ') : '—');
  const rows = items.map(f => {
    const own = f.signals.length > 0 || !f.base ? list(f.signals) : null;
    const sigs = [own, f.base && `los de \`${f.base}\``].filter(Boolean).join(' + ');
    return `| \`${f.className}\` | ${sigs} | ${list(f.methods)} | ${list(f.deps)} | \`${f.filePath}\` |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generateModelsTable(items) {
  if (items.length === 0) return '_Sin modelos auto-detectados aún._\n';
  const header = '| Interfaces | Categoría | Archivo |\n|-----------|----------|---------|';
  const rows = items.map(m => {
    const ifaces = m.interfaces.map(i => `\`${i}\``).join(', ');
    return `| ${ifaces} | \`${m.category}\` | \`${m.filePath}\` |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generateStoresTable(items) {
  if (items.length === 0) return '_Sin stores auto-detectados aún._\n';
  const header = '| Store | Signals | Computed | Métodos | Archivo |\n|-------|---------|----------|---------|---------|';
  const names = list => list.length > 0 ? list.map(n => `\`${n}\``).join(', ') : '—';
  const rows = items.flatMap(({ stores, filePath }) => stores.map(s =>
    `| \`${s.name}\` | ${names(s.signals)} | ${names(s.computed)} | ${names(s.methods)} | \`${filePath}\` |`));
  return header + '\n' + rows.join('\n') + '\n';
}

function generateDirectivesAutoTable(items) {
  if (items.length === 0) return '_Sin directivas auto-detectadas aún._\n';
  const header = '| Clase | Selector | Inputs | Outputs | Archivo |\n|-------|----------|--------|---------|---------|';
  const rows = items.map(d => {
    const ins  = d.inputs.length  > 0 ? d.inputs.map(i => `\`${i}\``).join(', ') : '—';
    const outs = d.outputs.length > 0 ? d.outputs.map(o => `\`${o}\``).join(', ') : '—';
    const sel  = d.selector ? `\`${d.selector}\`` : '—';
    return `| \`${d.className}\` | ${sel} | ${ins} | ${outs} | \`${d.filePath}\` |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generateGuardsTable(items) {
  if (items.length === 0) return '_Sin guards auto-detectados aún._\n';
  const header = '| Guard | Tipo | Dependencias | Archivo |\n|-------|------|-------------|---------|';
  const rows = items.map(g => {
    const deps = g.deps.length > 0 ? g.deps.map(d => `\`${d}\``).join(', ') : '—';
    return `| \`${g.name}\` | \`${g.type}\` | ${deps} | \`${g.filePath}\` |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generateUtilsTable(items) {
  if (items.length === 0) return '_Sin utilidades auto-detectadas aún._\n';
  const header = '| Archivo | Exports |\n|---------|---------|';
  const rows = items.map(u => {
    const exps = u.exports.map(e => `\`${e}\``).join(', ');
    return `| \`${u.filePath}\` | ${exps} |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generatePipesTable(items) {
  if (items.length === 0) return '_Sin pipes auto-detectados aún._\n';
  const header = '| Pipe | Clase | Pure | Archivo |\n|------|-------|------|---------|';
  const rows = items.map(p => {
    const name = p.pipeName ? `\`${p.pipeName}\`` : '—';
    return `| ${name} | \`${p.className}\` | ${p.pure ? '✅' : '❌ impure'} | \`${p.filePath}\` |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generateRoutesTable(items) {
  if (items.length === 0) return '_Sin rutas auto-detectadas aún._\n';
  const header = '| Path | Componente | Guards | Archivo de rutas |\n|------|-----------|--------|------------------|';
  const rows = items.map(r => {
    const comp = r.redirectTo
      ? `→ redirect a \`${r.redirectTo}\``
      : r.component ? `\`${r.component}\`` : '—';
    const guards = r.guards.length > 0 ? r.guards.map(g => `\`${g}\``).join(', ') : '—';
    return `| \`${r.path}\` | ${comp} | ${guards} | \`${r.file}\` |`;
  });
  return header + '\n' + rows.join('\n') + '\n';
}

function generateStylesContent(data) {
  const lines = [];

  // ── Top 25 tokens by usage ────────────────────────────────────────────────
  const topTokens = Object.entries(data.tokenUsage)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25);

  if (topTokens.length > 0) {
    lines.push('## Tokens canónicos — top 25 por frecuencia de uso real\n');
    lines.push('| Token | Usos | Claro | Oscuro |');
    lines.push('|-------|------|-------|--------|');
    const codigo = (valor) => {
      if (!valor) return '—';
      return `\`${valor.length > 60 ? valor.slice(0, 57) + '…' : valor}\``;
    };
    for (const [token, count] of topTokens) {
      const { claro, oscuro } = data.tokenValues.get(token) ?? {};
      lines.push(`| \`${token}\` | ${count} | ${codigo(claro)} | ${claro === oscuro ? 'igual' : codigo(oscuro)} |`);
    }
    lines.push('');
  }

  // ── Semantic classes with usage ───────────────────────────────────────────
  const semanticWithUsage = data.semanticClasses
    .map(c => ({ ...c, usage: data.classUsage[c.name.replace(/^\./, '')] ?? 0 }))
    .sort((a, b) => b.usage - a.usage);

  if (semanticWithUsage.length > 0) {
    lines.push('## Clases semánticas del Design System\n');
    lines.push('| Clase | Usos en templates | Archivo |');
    lines.push('|-------|------------------|---------|');
    for (const cls of semanticWithUsage) {
      lines.push(`| \`${cls.name}\` | ${cls.usage || '—'} | \`${cls.file}\` |`);
    }
    lines.push('');
  }

  // ── Bento grid cells ──────────────────────────────────────────────────────
  if (data.bentoClasses.length > 0) {
    lines.push('## Bento Grid — Clases de celda disponibles\n');
    lines.push('| Clase CSS | Proporción |');
    lines.push('|-----------|-----------|');
    const descriptions = {
      'bento-grid':                  'El contenedor (con [appBentoGridLayout])',
      'bento-grid--fill-screen':     'Una pantalla: la cabecera y una fila que llena el alto',
      'bento-grid--fill-screen-2':   'La cabecera y dos filas que llenan',
      'bento-grid--fill-screen-kpi': 'La cabecera, una fila que mide su contenido y una que llena',
      'bento-grid--four-equal':      'Cuatro celdas iguales en una fila (dos en el celular)',
      'bento-grid--hero-fit':        'La primera fila mide su contenido',
      'bento-grid--rows-fit':        'Todas las filas miden su contenido',
      'bento-grid--wizard':          'Llena el alto de su contenedor, en una sola fila',
      'bento-fill':                  'La celda que llena, dentro de un --fill-screen*. Scrollea por dentro',
      'bento-banner':                'Todo el ancho, 1 fila. La única celda dentro de un --fill-screen*',
      'bento-hero':                  'Todo el ancho, 2 filas: una portada',
      'bento-feature':               '2/3 del ancho × 2 filas',
      'bento-wide':                  'La mitad del ancho',
      'bento-square':                '1/4 del ancho',
      'bento-tall':                  '1/4 del ancho × 2 filas',
      'bento-card':                  'Tarjeta con padding, para una celda de vitrina',
      'bento-card--flush':           'Sin padding, para una imagen de borde a borde',
      'bento-media':                 'Una imagen o un video que llena su celda',
    };
    // Alias dimensionales legacy: 0 usos reales en src/app
    // hoy — la convención semántica ya ganó en la práctica. Se documentan acá para
    // que la tabla auto-generada no siga presentando ambas formas como equivalentes.
    const legacyOf = {
      'bento-1x1': 'bento-square',
      'bento-2x1': 'bento-wide',
      'bento-3x1': 'bento-wide',
      'bento-4x1': 'bento-wide',
      'bento-2x2': 'bento-tall',
      'bento-3x2': 'bento-feature',
    };
    for (const cls of data.bentoClasses) {
      const desc = legacyOf[cls]
        ? `⚠️ Legacy — usar \`.${legacyOf[cls]}\``
        : (descriptions[cls] ?? '—');
      lines.push(`| \`.${cls}\` | ${desc} |`);
    }
    lines.push('');
  }

  // ── PrimeNG override coverage ─────────────────────────────────────────────
  const primeEntries = [...data.primengGroups.entries()]
    .filter(([base]) => base.length > 1)
    .sort((a, b) => a[0].localeCompare(b[0]));

  if (primeEntries.length > 0) {
    lines.push('## PrimeNG — Componentes con override en _primeng-overrides.scss\n');
    lines.push('| Componente | Selectores |');
    lines.push('|-----------|-----------|');
    for (const [base, selectors] of primeEntries) {
      const selList = [...selectors].sort().slice(0, 5).map(s => `\`${s}\``).join(' · ');
      const extra   = selectors.size > 5 ? ` +${selectors.size - 5}` : '';
      lines.push(`| **${base}** | ${selList}${extra} |`);
    }
    lines.push('');
  }

  // ── Typography drift ──────────────────────────────────────────────────────
  lines.push('## Tipografía — drift de utilidades\n');
  lines.push('> Conteo crudo de utilidades de tipografía en templates. **No es deuda directa:** el peso de fuente (`font-bold/semibold`) es legítimo en botones, headers y títulos, y no tiene una clase semántica que lo reemplace. La señal accionable son los _clusters repetidos_ (abajo).\n');
  lines.push('| Categoría | Usos | Interpretación |');
  lines.push('|-----------|------|----------------|');
  lines.push(`| Tamaño display (\`text-4xl/3xl/2xl\`) | ${data.typoSize} | Candidatas a \`.kpi-value\` o heading semántico |`);
  lines.push(`| Peso de fuente (\`font-bold/semibold\`) | ${data.typoWeight} | Informativo — legítimo en botones/headers/títulos |`);
  lines.push('');

  const typoClusters = [...data.typoClusters.entries()]
    .map(([, v]) => v)
    .filter(c => c.count >= 5)
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  if (typoClusters.length > 0) {
    lines.push('### Clusters repetidos (candidatos a clase semántica)\n');
    lines.push('Combinaciones idénticas de utilidades (que incluyen tipografía) repetidas ≥5 veces → promover a una clase del DS:\n');
    lines.push('| Repeticiones | Cluster |');
    lines.push('|--------------|---------|');
    for (const c of typoClusters) {
      lines.push(`| ${c.count} | \`${c.sample}\` |`);
    }
    lines.push('');
  }

  return lines.join('\n') + '\n';
}

function generateUsageMapContent(usageData) {
  const lines = [];

  // ── Componentes shared → Consumidores
  const compEntries = Object.entries(usageData.componentUsage).sort((a, b) => a[0].localeCompare(b[0]));
  if (compEntries.length > 0) {
    lines.push('## Componentes shared → Consumidores\n');
    lines.push('| Componente | Usado en |');
    lines.push('|------------|----------|');
    for (const [sel, consumers] of compEntries) {
      lines.push(`| \`${sel}\` | ${consumers.map(c => `\`${c}\``).join(', ')} |`);
    }
    lines.push('');
  }

  // ── Directivas → Consumidores
  const dirEntries = Object.entries(usageData.directiveUsage ?? {}).sort((a, b) => a[0].localeCompare(b[0]));
  if (dirEntries.length > 0) {
    lines.push('## Directivas → Consumidores\n');
    lines.push('| Directiva | Usada en |');
    lines.push('|-----------|---------|');
    for (const [sel, consumers] of dirEntries) {
      lines.push(`| \`${sel}\` | ${consumers.map(c => `\`${c}\``).join(', ')} |`);
    }
    lines.push('');
  }

  // ── Facades → Consumidores
  const facEntries = Object.entries(usageData.facadeUsage).sort((a, b) => a[0].localeCompare(b[0]));
  if (facEntries.length > 0) {
    lines.push('## Facades → Consumidores\n');
    lines.push('| Facade | Inyectada en |');
    lines.push('|--------|-------------|');
    for (const [name, consumers] of facEntries) {
      lines.push(`| \`${name}\` | ${consumers.map(c => `\`${c}\``).join(', ')} |`);
    }
    lines.push('');
  }

  // ── Services → Consumidores
  const svcEntries = Object.entries(usageData.serviceUsage).sort((a, b) => a[0].localeCompare(b[0]));
  if (svcEntries.length > 0) {
    lines.push('## Services → Consumidores\n');
    lines.push('| Service | Inyectado en |');
    lines.push('|---------|-------------|');
    for (const [name, consumers] of svcEntries) {
      lines.push(`| \`${name}\` | ${consumers.map(c => `\`${c}\``).join(', ')} |`);
    }
    lines.push('');
  }

  // ── Matriz de patrones por página (solo features/, no layout/)
  if (usageData.pagePatterns.length > 0) {
    lines.push('## Matriz de patrones por página\n');
    lines.push('| Página | Loading | Empty | Error | Skeleton |');
    lines.push('|--------|---------|-------|-------|----------|');
    const sorted = [...usageData.pagePatterns].sort((a, b) => a.page.localeCompare(b.page));
    for (const entry of sorted) {
      const p = entry.patterns;
      const flag = (v) => v ? '✅' : '❌';
      lines.push(`| \`${entry.page}\` | ${flag(p.loading)} | ${flag(p.empty)} | ${flag(p.error)} | ${flag(p.skeleton)} |`);
    }
    lines.push('');
  }

  // ── Artefactos sin consumidores (candidatos a revisión)
  const orphans = usageData.orphans ?? { components: [], directives: [] };
  if (orphans.components.length > 0 || orphans.directives.length > 0) {
    lines.push('## Sin consumidores detectados (candidatos a revisión)\n');
    lines.push('> ⚠️ Un componente enrutado directo (ver ROUTES.md, ya excluidos), instanciado dinámicamente');
    lines.push('> (`ViewContainerRef`, overlays) o usado solo en specs puede aparecer aquí sin estar muerto.');
    lines.push('> Verificar antes de eliminar.\n');
    lines.push('| Artefacto | Tipo | Archivo |');
    lines.push('|-----------|------|---------|');
    for (const c of orphans.components) {
      lines.push(`| \`${c.selector}\` | componente | \`${c.filePath}\` |`);
    }
    for (const d of orphans.directives) {
      lines.push(`| \`${d.selector}\` | directiva | \`${d.filePath}\` |`);
    }
    lines.push('');
  }

  return lines.length > 0 ? lines.join('\n') + '\n' : '_Sin consumidores detectados aún._\n';
}

// ─── Marker Injection ─────────────────────────────────────────────────────────

const MARKER_BEGIN = '<!-- AUTO-GENERATED:BEGIN -->';
const MARKER_END   = '<!-- AUTO-GENERATED:END -->';

function injectGenerated(filePath, generatedContent) {
  if (!fs.existsSync(filePath)) {
    console.warn(yellow(`  ⚠  No existe: ${path.relative(ROOT, filePath)}`));
    return false;
  }

  const original = fs.readFileSync(filePath, 'utf-8');
  const beginIdx = original.indexOf(MARKER_BEGIN);
  const endIdx   = original.indexOf(MARKER_END);

  if (beginIdx === -1 || endIdx === -1) {
    console.warn(yellow(`  ⚠  Sin marcadores en ${path.basename(filePath)} — agrega los marcadores AUTO-GENERATED`));
    return false;
  }

  const before     = original.slice(0, beginIdx + MARKER_BEGIN.length);
  const after      = original.slice(endIdx);
  const newContent = `${before}\n${generatedContent}\n${after}`;

  if (newContent === original) return false;
  fs.writeFileSync(filePath, newContent, 'utf-8');
  return true;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log(bold(cyan('🔄  indices:sync — Auto-indexer (AST Mode + Incremental Cache) v7.0\n')));

  if (!fs.existsSync(INDICES_DIR)) {
    console.error(`\x1b[31mNo se encontró el directorio indices/ en ${ROOT}\x1b[0m`);
    process.exit(1);
  }

  // Load mtime cache and previous results from last run
  const cacheData = loadCache();
  const cache = cacheData.mtimes ?? {};
  const prev  = cacheData.results ?? {};

  // Invalidate cache if this script itself changed
  const selfPath = new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
  const selfMtime = fs.statSync(selfPath).mtimeMs;
  if (cacheData.scriptMtime && cacheData.scriptMtime !== selfMtime) {
    console.log(dim('  Cache invalidado (script modificado)\n'));
    Object.keys(cache).forEach(k => delete cache[k]);
  }

  const changes = [];

  // ── COMPONENTS.md ──────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando shared/components/**/*.component.ts...'));
  const components  = collectComponents(cache, prev.components);
  const compChanged = injectGenerated(
    path.join(INDICES_DIR, 'COMPONENTS.md'),
    generateComponentsTable(components),
  );
  process.stdout.write('\r');
  console.log(compChanged
    ? green(`  ✓ COMPONENTS.md actualizado (${components.length} componentes detectados)`)
    : dim(`  — COMPONENTS.md sin cambios    (${components.length} componentes detectados)`),
  );
  if (compChanged) changes.push('COMPONENTS.md');

  // ── SERVICES.md ────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando core/services/**/*.service.ts...'));
  const services  = collectServices(cache, prev.services);
  const svcChanged = injectGenerated(
    path.join(INDICES_DIR, 'SERVICES.md'),
    generateServicesTable(services),
  );
  process.stdout.write('\r');
  console.log(svcChanged
    ? green(`  ✓ SERVICES.md actualizado (${services.length} servicios detectados)`)
    : dim(`  — SERVICES.md sin cambios    (${services.length} servicios detectados)`),
  );
  if (svcChanged) changes.push('SERVICES.md');

  // ── FACADES.md ─────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando core/**/*.facade.ts...'));
  const facades  = collectFacades(cache, prev.facades);
  const facChanged = injectGenerated(
    path.join(INDICES_DIR, 'FACADES.md'),
    generateFacadesTable(facades),
  );
  process.stdout.write('\r');
  console.log(facChanged
    ? green(`  ✓ FACADES.md actualizado (${facades.length} facades detectadas)`)
    : dim(`  — FACADES.md sin cambios    (${facades.length} facades detectadas)`),
  );
  if (facChanged) changes.push('FACADES.md');

  // ── MODELS.md ──────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando core/models/**/*.model.ts...'));
  const models  = collectModels(cache, prev.models);
  const modChanged = injectGenerated(
    path.join(INDICES_DIR, 'MODELS.md'),
    generateModelsTable(models),
  );
  process.stdout.write('\r');
  console.log(modChanged
    ? green(`  ✓ MODELS.md actualizado (${models.length} modelos detectados)`)
    : dim(`  — MODELS.md sin cambios    (${models.length} modelos detectados)`),
  );
  if (modChanged) changes.push('MODELS.md');

  // ── STORES.md ──────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando core/state/**/*.store.ts...'));
  const stores  = collectStores(cache, prev.stores);
  const storeChanged = injectGenerated(
    path.join(INDICES_DIR, 'STORES.md'),
    generateStoresTable(stores),
  );
  process.stdout.write('\r');
  console.log(storeChanged
    ? green(`  ✓ STORES.md actualizado (${stores.length} stores detectados)`)
    : dim(`  — STORES.md sin cambios    (${stores.length} stores detectados)`),
  );
  if (storeChanged) changes.push('STORES.md');

  // ── DIRECTIVES.md ──────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando core/directives/**/*.directive.ts...'));
  const directives  = collectDirectives(cache, prev.directives);
  const dirChanged = injectGenerated(
    path.join(INDICES_DIR, 'DIRECTIVES.md'),
    generateDirectivesAutoTable(directives),
  );
  process.stdout.write('\r');
  console.log(dirChanged
    ? green(`  ✓ DIRECTIVES.md actualizado (${directives.length} directivas detectadas)`)
    : dim(`  — DIRECTIVES.md sin cambios    (${directives.length} directivas detectadas)`),
  );
  if (dirChanged) changes.push('DIRECTIVES.md');

  // ── GUARDS.md ──────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando core/guards/**/*.guard.ts...'));
  const guards  = collectGuards(cache, prev.guards);
  const guardChanged = injectGenerated(
    path.join(INDICES_DIR, 'GUARDS.md'),
    generateGuardsTable(guards),
  );
  process.stdout.write('\r');
  console.log(guardChanged
    ? green(`  ✓ GUARDS.md actualizado (${guards.length} guards detectados)`)
    : dim(`  — GUARDS.md sin cambios    (${guards.length} guards detectados)`),
  );
  if (guardChanged) changes.push('GUARDS.md');

  // ── UTILS.md ───────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando core/utils/**/*.ts...'));
  const utils  = collectUtils(cache, prev.utils);
  const utilChanged = injectGenerated(
    path.join(INDICES_DIR, 'UTILS.md'),
    generateUtilsTable(utils),
  );
  process.stdout.write('\r');
  console.log(utilChanged
    ? green(`  ✓ UTILS.md actualizado (${utils.length} utilidades detectadas)`)
    : dim(`  — UTILS.md sin cambios    (${utils.length} utilidades detectadas)`),
  );
  if (utilChanged) changes.push('UTILS.md');

  // ── PIPES.md ───────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando src/app/**/*.pipe.ts...'));
  const pipes  = collectPipes(cache, prev.pipes);
  const pipeChanged = injectGenerated(
    path.join(INDICES_DIR, 'PIPES.md'),
    generatePipesTable(pipes),
  );
  process.stdout.write('\r');
  console.log(pipeChanged
    ? green(`  ✓ PIPES.md actualizado (${pipes.length} pipes detectados)`)
    : dim(`  — PIPES.md sin cambios    (${pipes.length} pipes detectados)`),
  );
  if (pipeChanged) changes.push('PIPES.md');

  // ── STYLES.md ──────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando styles/ + cross-ref en templates...'));
  const styles      = collectStyles();
  const styleChanged = injectGenerated(
    path.join(INDICES_DIR, 'STYLES.md'),
    generateStylesContent(styles),
  );
  process.stdout.write('\r');
  const topTokenCount  = Object.values(styles.tokenUsage).filter(c => c > 0).length;
  const semanticCount  = styles.semanticClasses.length;
  const typoDriftTotal = styles.typoSize + styles.typoWeight;
  console.log(styleChanged
    ? green(`  ✓ STYLES.md actualizado (${topTokenCount} tokens en uso, ${semanticCount} clases semánticas, drift: ${typoDriftTotal} [size ${styles.typoSize} · weight ${styles.typoWeight}])`)
    : dim(`  — STYLES.md sin cambios    (${topTokenCount} tokens en uso, ${semanticCount} clases semánticas, drift: ${typoDriftTotal} [size ${styles.typoSize} · weight ${styles.typoWeight}])`),
  );
  if (styleChanged) changes.push('STYLES.md');

  // ── DATABASE.md ────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Parseando supabase/migrations/*.sql...'));
  const db = collectDatabase(cacheData);
  let dbChanged = false;
  if (db.markdown) {
    dbChanged = injectGenerated(path.join(INDICES_DIR, 'DATABASE.md'), db.markdown);
  }
  process.stdout.write('\r');
  if (db.stats) {
    const warn = db.stats.warnings > 0 ? ` ⚠ ${db.stats.warnings} sentencias sin parsear` : '';
    console.log(dbChanged
      ? green(`  ✓ DATABASE.md actualizado (${db.stats.tables} tablas, ${db.stats.views} vistas, ${db.stats.functions} funciones${warn})`)
      : dim(`  — DATABASE.md sin cambios    (${db.stats.tables} tablas, ${db.stats.views} vistas, ${db.stats.functions} funciones${warn})`),
    );
  }
  if (dbChanged) changes.push('DATABASE.md');

  // ── ROUTES.md ──────────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando src/app/**/*.routes.ts...'));
  const routes = collectRoutes();
  const routesChanged = injectGenerated(
    path.join(INDICES_DIR, 'ROUTES.md'),
    generateRoutesTable(routes),
  );
  process.stdout.write('\r');
  console.log(routesChanged
    ? green(`  ✓ ROUTES.md actualizado (${routes.length} rutas detectadas)`)
    : dim(`  — ROUTES.md sin cambios    (${routes.length} rutas detectadas)`),
  );
  if (routesChanged) changes.push('ROUTES.md');

  // ── USAGE-MAP.md ───────────────────────────────────────────────────────────
  process.stdout.write(dim('  Escaneando features/, layout/ y shared/ (usage map + directivas)...'));
  const directiveSelectors = directives.filter(d => d.selector);
  const facadeNames = facades.map(f => f.className);
  const usageMap  = collectUsageMap(cache, prev.usageMap, components, directiveSelectors, facadeNames);

  // Huérfanos: sin usage y (para componentes) sin ruta que los cargue directo
  const routedFiles = new Set(
    routes
      .map(r => r.importPath)
      .filter(Boolean)
      .map(p => 'src/app/' + p.replace(/^\.\//, '') + '.ts'),
  );
  usageMap.orphans = {
    components: components.filter(c => !usageMap.componentUsage[c.selector] && !routedFiles.has(c.filePath)),
    directives: directives.filter(d => d.selector && !usageMap.directiveUsage[d.selector]),
  };
  const usageChanged = injectGenerated(
    path.join(INDICES_DIR, 'USAGE-MAP.md'),
    generateUsageMapContent(usageMap),
  );
  process.stdout.write('\r');
  const pageCount = usageMap.pagePatterns.length;
  const compCount = Object.keys(usageMap.componentUsage).length;
  const dirUsageCount = Object.keys(usageMap.directiveUsage).length;
  console.log(usageChanged
    ? green(`  ✓ USAGE-MAP.md actualizado (${pageCount} páginas, ${compCount} componentes, ${dirUsageCount} directivas mapeadas)`)
    : dim(`  — USAGE-MAP.md sin cambios    (${pageCount} páginas, ${compCount} componentes, ${dirUsageCount} directivas mapeadas)`),
  );
  if (usageChanged) changes.push('USAGE-MAP.md');

  // Persist cache for next run
  saveCache({
    scriptMtime: selfMtime,
    dbStamp: db.stamp,
    dbMarkdown: db.markdown,
    dbStats: db.stats,
    mtimes: cache,
    // styles se excluye a propósito: contiene Maps (se serializan como {} en JSON)
    // y collectStyles hace rescan completo en cada corrida, nunca lee resultados previos.
    results: { components, services, facades, models, stores, directives, guards, utils, pipes, usageMap },
  });

  console.log('');
  if (changes.length > 0) {
    console.log(green(`✅  ${changes.length} índice(s) actualizado(s): ${changes.join(', ')}`));
  } else {
    console.log(green('✅  Todos los índices están al día. Sin cambios.'));
  }
}

main().catch(err => {
  console.error(`\x1b[31m${String(err?.message || err)}\x1b[0m`);
  process.exit(1);
});
