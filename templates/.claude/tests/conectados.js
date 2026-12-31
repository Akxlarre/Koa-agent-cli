/**
 * conectados.js — Los hooks que conecta settings.json, y cuáles trajo Koa
 *
 * Un proyecto suma los suyos, y de esos no se puede suponer nada: ni que los corra Node, ni que llamen a `entrar()`,
 * ni que se puedan correr para probarlos, porque uno puede mandar un mensaje. Lo que la suite exige de un hook lo
 * exige de los de Koa. De cualquiera mira una sola cosa: que su archivo esté, y que se encuentre desde la carpeta
 * donde esté parado el agente (HUE-042).
 */

const fs = require('fs');
const path = require('path');
const { leer, resolver } = require('../hooks/lib/shell.js');

const CLAUDE = path.resolve(__dirname, '..');
const PROYECTO = path.dirname(CLAUDE);

/** Los hooks que trae Koa, por su ruta en `.claude/`. En su repo, `hook-wiring.test.js` la compara con la carpeta. */
const DE_KOA = [
  'hooks/aviso-controles.js',
  'hooks/bash-guard.js',
  'hooks/commit-guard.js',
  'hooks/compact-recovery.js',
  'hooks/context-enrichment-guard.js',
  'hooks/context-guardian.js',
  'hooks/discovery-tracker.js',
  'hooks/failure-tracker.js',
  'hooks/harness-gate.js',
  'hooks/pre-write-guard.js',
  'hooks/prompt-context.js',
  'hooks/sdd/hotfix-autoclose.js',
  'hooks/sdd/plan-injector.js',
  'hooks/sdd/spec-gate.js',
  'hooks/session-start.js',
  'hooks/spec-diff-check.js',
  'hooks/spec-reflection.js',
  'hooks/subagent-cleanup.js',
  'hooks/sync-check.js',
  'hooks/validators/validate-file-contains.js',
  'hooks/write-tracker.js',
  'scripts/post-edit.js',
];

/** Lo que corre un script. Lo que corre es el primer archivo que le sigue, o la línea de su `-c`. */
const INTERPRETE = /^(?:node|deno|bun|tsx|ts-node|bash|sh|zsh|source|python[\d.]*|ruby|php)$/;
const SCRIPT = /^-\w*c$|^(?!-).*[\w-]\.(?:[cm]?[jt]s|sh|bash|zsh|py|rb|php)$/;

/** Los que están en disco: un proyecto puede haber sacado alguno. */
const enDisco = DE_KOA.filter((f) => fs.existsSync(path.join(CLAUDE, f)));

/**
 * Los archivos del proyecto que corre un hook con el agente parado en `carpeta`: `node x.js`, `bash x.sh`, `./x.sh`.
 *
 * Una línea se lee con sus `cd`; lo que depende de otra variable, de `$(…)` o de un `*` no se sabe, y no se nombra.
 * Con `args` no hay terminal: Claude Code reemplaza `${CLAUDE_PROJECT_DIR}` y nada más, ni la misma variable sin
 * llaves (medido en 2.1.358).
 */
function corre({ command = '', args }, carpeta) {
  const raiz = PROYECTO.split(path.sep).join('/');
  const comandos = args
    ? [{ palabras: [command, ...args].map((p) => p.replaceAll('${CLAUDE_PROJECT_DIR}', raiz)), carpeta }]
    : leer(command.replace(/\$\{?CLAUDE_PROJECT_DIR\}?/g, raiz), carpeta);

  return comandos.flatMap(({ palabras, carpeta: donde }) => {
    const i = palabras[0] === '.' ? 0 : palabras.findIndex((p) => INTERPRETE.test(path.basename(p)));
    const j = i < 0 ? i : palabras.findIndex((p, n) => n > i && SCRIPT.test(p));
    if (palabras[j]?.startsWith('-')) return corre({ command: palabras[j + 1] }, donde);
    return [palabras[0]?.includes('/') && palabras[0], palabras[j]].filter(Boolean)
      .map((p) => (args ? path.resolve(donde, p) : resolver(p, donde)))
      .filter((f) => f.startsWith(PROYECTO + path.sep) && (args || !/[$`*]/.test(path.relative(PROYECTO, f))));
  });
}

/** El hook de Koa que corre, por su ruta en `.claude/`. En uno del proyecto, `undefined`. */
function deKoa(hook) {
  const archivos = corre(hook, PROYECTO);
  return DE_KOA.find((f) => archivos.includes(path.join(CLAUDE, f)));
}

const { hooks: EVENTOS = {} } = JSON.parse(fs.readFileSync(path.join(CLAUDE, 'settings.json'), 'utf8'));

/** Cada hook conectado, con su evento y su `matcher`. */
const conectados = Object.entries(EVENTOS).flatMap(([evento, grupos]) => grupos.flatMap(({ matcher = '', hooks = [] }) => hooks
  .map((hook) => ({ evento, matcher, hook, deKoa: deKoa(hook) }))));

module.exports = { DE_KOA, PROYECTO, conectados, corre, deKoa, enDisco };
