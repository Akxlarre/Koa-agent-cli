#!/usr/bin/env node
/**
 * compact-recovery.js — PostCompact Hook
 *
 * Se ejecuta automáticamente después de cada compactación de contexto.
 * Re-inyecta los índices del proyecto al contexto de Claude.
 *
 * Mejoras v2:
 *   - Inyección SELECTIVA: solo los índices que el agente ya había leído
 *     (más los 3 core siempre). Lee el discovery flag para decidir.
 *   - Inyección PARCIAL: corta en <!-- DETAIL:BEGIN --> para inyectar
 *     solo las tablas de Quick Reference, no los ejemplos de código, y de lo
 *     que queda afuera dice el nombre (HUE-050).
 *
 * stdout → se agrega directamente al contexto de Claude.
 */

require('./lib/raiz.js').entrar();

const fs = require('fs');
const path = require('path');
const os = require('os');

const payload = require('./lib/payload.js');
const session = require('./lib/session.js');
const budget = require('./lib/budget.js');

// Lee su payload por stdin como el resto: de ahi sale el `session_id` que los
// cuatro hooks del discovery flag deben compartir. Con un id distinto,
// compact-recovery no encontraria lo que discovery-tracker escribio.
payload.read().then((PAYLOAD) => {
  // La dedup de budget.js significa «ya lo dije y vos todavia lo tenes». Tras una
  // compactacion la segunda mitad es falsa, asi que se olvida: los hooks que
  // dedupican vuelven a emitir en la proxima oportunidad.
  budget.olvidar(PAYLOAD);
  reinyectar(PAYLOAD, PAYLOAD.cwd);
});

function reinyectar(PAYLOAD, cwd) {
// El mismo techo por indice que session-start. Sin el, HUE-017: los indices
// entraban enteros y los cuatro context/*.md en crudo.
const MAX_INDEX_CHARS = 2500;

// Índices siempre inyectados (base de todo proyecto). Estos tres SÍ son una
// decisión, no un mapa: son los que valen aunque el agente no los haya abierto.
const CORE_INDICES = new Set(['COMPONENTS', 'SERVICES', 'FACADES']);

/**
 * Los índices del proyecto, leídos del disco (HUE-003, HUE-030).
 *
 * Antes esto era un objeto literal con diez entradas escritas a mano. El
 * template trae quince: GUARDS, LAYOUTS, ROUTES, USAGE-MAP y UTILS se agregaron
 * después y nadie volvió acá. El agente podía leer `indices/ROUTES.md` antes de
 * la compactación, el flag lo registraba, y el índice no volvía nunca — sin un
 * solo error. LAYOUTS era el más visible: el propio Discovery Gate lo ofrece en
 * su lista de archivos que levantan el bloqueo.
 *
 * Un mapa a mano de algo que ya está en el filesystem se vuelve a desincronizar.
 * Este se deriva: agregar `indices/NUEVO.md` alcanza, acá no hay nada que tocar.
 */
function indicesEnDisco(raiz) {
  try {
    return fs.readdirSync(path.join(raiz, 'indices'))
      .filter((f) => f.endsWith('.md'))
      .map((f) => f.replace(/\.md$/, ''))
      .sort((a, b) => {
        const ca = CORE_INDICES.has(a) ? 0 : 1;
        const cb = CORE_INDICES.has(b) ? 0 : 1;
        return ca - cb || a.localeCompare(b);
      })
      .map((nombre) => [nombre, `indices/${nombre}.md`]);
  } catch {
    return []; // sin carpeta indices/ no hay nada que re-inyectar
  }
}

// ─── Leer discovery flag: qué índices leyó el agente antes del compact ───────
const touchedIndexNames = new Set(CORE_INDICES);
try {
  const flagContent = session.readText(PAYLOAD, 'discovery.flag');
  if (flagContent) {
    for (const line of flagContent.split('\n')) {
      const match = line.match(/indices\/([\w-]+)\.md/i);
      if (match) touchedIndexNames.add(match[1].toUpperCase());
    }
  }
} catch { /* fail-open — solo CORE */ }

// ─── Juntar lo que vuelve ───────────────────────────────────────────────────
// Todo comparte el techo de un hook: lo que se pasa no llega (HUE-097). `repartir` recorta las largas.
const secciones = [];

// Context Offloading: del task-spec vuelve solo lo que sigue ABIERTO. El agente no necesita recordar lo que
// ya hizo.
try {
  const specDir = path.join(cwd, 'tmp');
  const specs = fs.existsSync(specDir)
    ? fs.readdirSync(specDir).filter((f) => f.startsWith('task-spec-') && f.endsWith('.md')).sort()
    : [];
  const latest = specs[specs.length - 1];
  const pending = latest
    ? fs.readFileSync(path.join(specDir, latest), 'utf-8').split('\n')
      .filter((l) => /^\s*-\s*\[ \]/.test(l)).map((l) => l.trim())
    : [];
  if (pending.length > 0) {
    secciones.push({
      ruta: `tmp/${latest}`,
      texto: `─── Task-spec activo: ${latest} ───\n`
        + `Lee tmp/${latest} si necesitas el objetivo completo.\n`
        + 'Pendiente (los pasos completados se omiten a proposito):\n'
        + pending.join('\n'),
    });
  }
} catch { /* fail-open */ }

// Lo que escribio la persona en context/. Una plantilla sin llenar no vale ni un token (DEC-006).
for (const ruta of ['context/domain.md', 'context/brief.md', 'context/constraints.md', 'context/learnings.md']) {
  const fullPath = path.join(cwd, ruta);
  if (!fs.existsSync(fullPath)) continue;
  const raw = fs.readFileSync(fullPath, 'utf-8').trim();
  if (budget.isPlaceholder(raw)) continue;
  secciones.push({ ruta, texto: `--- ${ruta} ---\n${budget.recortar(raw, { maxChars: MAX_INDEX_CHARS, cutAt: null })}` });
}

// Los indices que estabas usando, sin los ejemplos de codigo (HUE-017).
let injectedCount = 0;
for (const [name, ruta] of indicesEnDisco(cwd)) {
  if (!touchedIndexNames.has(name.toUpperCase())) continue;
  const seccion = budget.seccionDeIndice(ruta, fs.readFileSync(path.join(cwd, ruta), 'utf-8'), MAX_INDEX_CHARS);
  if (!seccion) continue;
  secciones.push(seccion);
  injectedCount++;
}

const output = [
  '══════════════════════════════════════════════════════════════\n'
  + ' CONTEXTO RE-INYECTADO (post-compactacion por Koa Hooks)\n'
  + '══════════════════════════════════════════════════════════════',
  injectedCount === 0
    ? '(No se encontraron archivos de indices en el proyecto)'
    : `${injectedCount} indices restaurados (Quick Reference). Para ver ejemplos completos: lee el archivo de indice.`,
  // El encabezado y los renglones entre secciones ocupan menos de 500.
  ...budget.repartir(secciones, budget.TOPE_HOOK - 500),
].join('\n\n') + '\n';

process.stdout.write(output);
} // fin de reinyectar()
