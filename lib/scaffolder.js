/**
 * lib/scaffolder.js — Filesystem operations
 *
 * Responsabilidades:
 *   - Copiar templates/ al directorio destino
 *   - Inyectar boilerplate Angular y parchear archivos de configuración
 *   - Escribir blueprint.json de trazabilidad
 *
 * Sin operaciones npm/spawn — eso es installer.js.
 */

import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import { parseJsonc, zonaDelEquipo, BLUEPRINT_VERSION, ANGULAR_MAJOR } from './config.js';
// Las piezas del payload que el CLI ejecuta: el linter del proyecto compara su `.agents/` con esta misma
// traducción (ARCH-35) y lee su catálogo de patrones así (ARCH-45). Una copia acá nacería desfasada.
import { BRIDGE, MIRRORS, compareMirror, expectedMirror, projectEntry, projectPaths, sameContent, samePath } from '../templates/boilerplate/scripts/lib/agents-mirror.js';
import { findMissingReferences } from '../templates/boilerplate/scripts/lib/harness-scope.js';
import { anteriores, borrados, comandosBorrados, conSusVariables, historial, recortado, resolver } from './entregado.js';

// ─── Helpers privados ────────────────────────────────────────────────────────

/**
 * Rutas de las que el CLI es DUEÑO: el harness y sus puntos de entrada. Son las
 * únicas que se sobrescriben en una corrida sobre un proyecto que ya tiene Koa.
 *
 * Todo lo demás (`context/`, `indices/`, `supabase/`, `.gitignore`) es contenido
 * del proyecto. Si Wikiflow ya capturó el dominio en `context/domain.md`, o el ER
 * en `indices/DATABASE.md`, el CLI NO puede reemplazarlos por skeletons vacíos:
 * son el producto de un trabajo que el CLI no hizo.
 */
const CLI_OWNED = new Set(['.claude', 'docs', 'CLAUDE.md', 'AGENTS.md']);

/**
 * Archivos DENTRO de una carpeta del harness que, una vez creados, son del proyecto.
 *
 * El CLI los siembra y no los vuelve a pisar: el proyecto les agrega filas (sus referencias,
 * sus reglas, las excepciones del linter con su motivo). Sobrescribirlos en Inject Only borraría
 * ese trabajo y, peor, haría fallar el linter por algo que el proyecto ya había hecho bien.
 *
 * `settings.local.json` es de cada persona: ahí guarda Claude Code los permisos que aprobó, y
 * suele estar fuera de git, así que pisarlo no tiene vuelta (HUE-045).
 */
const PROJECT_OWNED_FILES = [
    'docs/PATTERNS.md', 'docs/HARNESS-SCOPE.md', '.claude/settings.local.json',
    ...['bento-classes', 'date-discipline', 'qa-guardrails', 'shared-organisms'].map(l => `scripts/lib/${l}.allowlist.json`),
];

/**
 * Los otros archivos que `managedPaths` declara del proyecto (`!scripts/set-env.js`): los que ya tenía con el
 * nombre de uno de Koa. Sin anotarlos, la actualización siguiente los tomaría por una versión vieja del de Koa.
 */
const delProyecto = (blueprint) => [blueprint?.managedPaths ?? []].flat().map(String)
    .filter(p => p.startsWith('!') && !PROJECT_OWNED_FILES.includes(p.slice(1)))
    .map(p => p.slice(1));

/**
 * ¿El proyecto en el que se inyecta ya tiene su propia base en Supabase?
 *
 * Sumarle las migraciones de Koa se la rompe: son de 2024, así que `db push` las encuentra fuera de
 * orden, y cambian los permisos de una tabla `profiles` que puede ser otra. Una carpeta exportada por
 * Wikiflow trae migraciones, pero todavía ni configuración ni app: esa sí las recibe (HUE-061).
 */
function tieneBasePropia(targetDir) {
    const config = ['config.toml', 'config.jsonc'].map(f => path.join(targetDir, 'supabase', f));
    if (config.some(f => fs.existsSync(f))) return true;
    try {
        const pkg = JSON.parse(fs.readFileSync(path.join(targetDir, 'package.json'), 'utf8'));
        return '@supabase/supabase-js' in { ...pkg.dependencies, ...pkg.devDependencies };
    } catch {
        return false;
    }
}

/**
 * Los comandos que corren lo que Koa instala en `scripts/` y `.claude/`. Los nombran las reglas, las skills y los
 * hooks, así que también le llegan a un proyecto que ya existía.
 *
 * Los que dependen de una herramienta del proyecto (`test:ci`, `typecheck`, `supabase:*`) los agrega
 * `injectBoilerplate`: ahí la instaló el CLI.
 */
const COMANDOS_DE_KOA = {
    'claude:test-hooks': 'node --test .claude/tests/*.test.js',
    // docs/CONTRATOS.md se GENERA desde .claude/hooks/lib/contracts.js
    // (ACO-013). Una tabla de contratos escrita a mano vuelve a
    // desactualizarse, que es el hallazgo que ese doc cierra.
    'contracts:doc':     'node .claude/scripts/contracts-doc.js',
    'lint:arch':       'node scripts/lint-arch-wrapper.js',
    'lint:arch:test':  'node --test scripts/lib/*.test.mjs',
    // Las dos comprobaciones que preguntan si los chequeos pueden fallar,
    // no si pasan. Tardan: se corren al cerrar una sesión, no en cada
    // guardado. Ver docs/CHEQUEOS-QUE-NO-CHEQUEAN.md.
    'lint:arch:provocar': 'node scripts/provocar-reglas.mjs',
    'smoke:scripts':      'node scripts/smoke-scripts.mjs',
    // Enlaces entre specs. Sin carpeta specs/ no hace nada, igual que el
    // spec-gate: el SDD viene dormido y no molesta a quien no lo usa.
    'lint:specs':         'node scripts/verificar-specs.mjs',
    // Dónde se repiten los fixes y hotfixes cerrados. Sin specs/ tampoco hace nada.
    'specs:zonas':        'node scripts/zonas-repetidas.mjs',
    // Asignaciones — misma política: sin specs/AUTHORS.md la capa está
    // apagada y los dos salen en 0. Faltaban (INC-015): `sdd/SKILL.md` y
    // `/assign-claim` mandaban correr `assignments:sync` y el script no
    // existía en ningún proyecto generado, así que el único camino de
    // escritura de la capa no se podía recorrer.
    'assignments:audit': 'node scripts/assignments-audit.js',
    'assignments:sync':  'node scripts/assignments-sync.js',
    'indices:sync':    'node scripts/indices-sync.js',
    'check:bento':     'node scripts/check-bento-classes.js',
    // Regenera .agents/ (Antigravity) desde .claude/rules y .claude/skills. Sin el
    // adaptador sale en 0: es opcional. El desfase lo reporta ARCH-35.
    'agents:sync':     'node scripts/check-agents-mirror.mjs --fix',
};

/** Los otros que nombran las reglas. Corren una herramienta del proyecto, y acá no se sabe cuál usa. */
const COMANDOS_DEL_PROYECTO = ['test:ci', 'typecheck', 'supabase:test', 'supabase:types'];

/** Desde esta marca hasta el final, `gitignore.template` se agrega al `.gitignore` de `ng new`. */
const GITIGNORE_KOA = '# >>> koa';

/**
 * Aplica un parche sobre un archivo que la generación anterior debía haber dejado.
 *
 * HUE-022. El patrón que había —`if (existsSync) { parchear }`, diecinueve
 * veces, ninguna con `else`— confunde dos cosas distintas y las dice igual: en
 * silencio.
 *
 *   «este parche no aplica a esta configuración»   → correcto, no hay nada que hacer
 *   «el archivo que esperaba no está»              → el generador está roto
 *
 * Un `if` sin `else` sobre un archivo que `ng new` dejó de emitir no falla: no
 * hace nada, y el proyecto sale distinto de lo que el CLI dice haber generado.
 *
 * `requerido: true` se reserva para los tres archivos sin los cuales no hay
 * proyecto —`tsconfig.json`, `angular.json`, `package.json`—: si faltan, parar
 * antes de copiar cuarenta archivos encima es lo único útil que se puede hacer.
 * El resto sigue siendo condicional, pero se IMPRIME.
 *
 * @throws si el archivo es requerido y falta, o si su parche falla.
 */
function patch(rutaAbs, { requerido = false, que }, fn) {
    const nombre = path.basename(rutaAbs);

    if (!fs.existsSync(rutaAbs)) {
        if (requerido) {
            throw new Error(
                `Falta ${nombre}, que el generador necesita para ${que}.\n` +
                `   Esperado en: ${rutaAbs}\n` +
                `   El proyecto Angular no se creó como se esperaba: revisá la salida de 'ng new'.`,
            );
        }
        console.log(chalk.gray(`   · ${nombre} no está — se omite ${que}`));
        return false;
    }

    try {
        fn();
        return true;
    } catch (e) {
        if (requerido) {
            throw new Error(`No se pudo parchear ${nombre} (${que}): ${e.message}`);
        }
        console.warn(chalk.yellow(`   ⚠ No se pudo parchear ${nombre}: ${e.message}`));
        return false;
    }
}

function copyRecursiveSync(src, dest, opts = {}) {
    const { preserveExisting = false, preserved = null, keep = null, conservar = null } = opts;

    // SEC-01: Use lstatSync (not statSync) to detect symlinks without following them.
    // Symlinks in templates/ are skipped to prevent supply-chain path traversal attacks.
    let lstats;
    try {
        lstats = fs.lstatSync(src);
    } catch {
        return; // src does not exist — skip silently
    }

    if (lstats.isSymbolicLink()) {
        // Never follow symlinks during template copy — skip and warn.
        console.warn(chalk.yellow(`   ⚠ Symlink ignorado (seguridad): ${src}`));
        return;
    }

    if (lstats.isDirectory()) {
        fs.readdirSync(src).forEach(childItemName => {
            let destName = childItemName;
            if (childItemName === 'gitignore.template') destName = '.gitignore';
            copyRecursiveSync(path.join(src, childItemName), path.join(dest, destName), opts);
        });
    } else {
        // Regla de precedencia: lo que ya existe gana. El CLI aporta el skeleton
        // sólo cuando no hay nada — nunca reemplaza contenido que no escribió.
        if ((preserveExisting || keep?.has(path.resolve(dest))) && fs.existsSync(dest)) {
            if (preserved) preserved.push(dest);
            return;
        }
        if (conservar?.(src, dest)) return;
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
    }
}

function injectVars(filePath, projectName, generatedAt) {
    // `isFile`: el proyecto puede tener subcarpetas en .cursor/rules/, y acá llega todo lo que hay en ella.
    if (fs.statSync(filePath, { throwIfNoEntry: false })?.isFile()) {
        const original = fs.readFileSync(filePath, 'utf8');
        let content = original.replace(/\{\{PROJECT_NAME\}\}/g, projectName);
        content = content.replace(/\{\{BLUEPRINT_VERSION\}\}/g, BLUEPRINT_VERSION);
        content = content.replace(/\{\{ANGULAR_MAJOR\}\}/g, String(ANGULAR_MAJOR));
        if (generatedAt) {
            content = content.replace(/\{\{GENERATED_AT\}\}/g, generatedAt);
        }
        // Puede ser del proyecto y no estar en UTF-8: reescribirlo sin nada que completar lo rompería.
        if (content !== original) fs.writeFileSync(filePath, content);
    }
}

/** Donde queda la versión nueva de lo que no se pudo unir. Fuera de git, como todo `tmp/`. */
const AL_LADO = path.join('tmp', `koa-${BLUEPRINT_VERSION}`);

/** Donde se conectan los hooks: sin él no hay harness. Y donde los conecta Antigravity, en grupos con nombre. */
const SETTINGS = '.claude/settings.json';
const HOOKS_DE_AGENTS = '.agents/hooks.json';

/** Los que `injectVars` completa. En los demás —un hook, una skill— `{{…}}` es texto. */
const CON_VARIABLES = /^(?:\.claude\/)?CLAUDE\.md$|^AGENTS\.md$|^\.(?:github|cursor|windsurf)\//;

/**
 * Lo que Koa siembra cita archivos de su boilerplate, que a un proyecto que ya existía no le llega: el catálogo de
 * patrones mandaría al agente a partir de un archivo que no está, y el linter nacería en rojo por algo que el
 * proyecto no hizo (ARCH-45, ARCH-48). Cada función devuelve el texto sin las citas de lo que `falta`.
 */
const SIN_CITAR = {
    'docs/PATTERNS.md': (texto, falta) => {
        const sobra = (t) => findMissingReferences(t, r => !falta(r)).length > 0;
        const celda = (c) => (sobra(c)
            ? ` ${['Sin referencia todavía: pon acá la primera del proyecto', ...c.trim().split('. ').filter(f => !sobra(f))].join('. ')} `
            : c);
        return texto.split('\n').map(l => (l.startsWith('|') ? l.split('|').map(celda).join('|') : l)).join('\n');
    },
    'scripts/lib/qa-guardrails.allowlist.json': (texto, falta) => {
        const lista = JSON.parse(texto);
        const sobran = Object.keys(lista.sanitizer?.exempt ?? {}).filter(falta);
        sobran.forEach(f => delete lista.sanitizer.exempt[f]);
        return sobran.length > 0 ? `${JSON.stringify(lista, null, 2)}\n` : texto;
    },
};

/** ¿Un clon recortado llega hasta la versión del proyecto? Si no llega, todo parecería cambiado por la persona. */
function alcanza(versiones, templatesDir, targetDir) {
    const suya = (f) => path.join(targetDir, '.claude', 'rules', f);
    const estan = fs.readdirSync(path.join(templatesDir, '.claude', 'rules')).filter((f) => fs.existsSync(suya(f)));
    const deKoa = estan.filter((f) => versiones(`.claude/rules/${f}`).some((v) => v.texto === fs.readFileSync(suya(f), 'utf8').replace(/\r\n/g, '\n')));
    return deKoa.length * 2 >= estan.length;
}

/**
 * ¿El proyecto ya tiene Koa? `blueprint.json` se escribe desde la 6.0. A uno más viejo se lo reconoce por su guardia, que
 * lee `indices/` desde la primera versión: tomarlo por nuevo le conectaría cada hook dos veces.
 */
function tieneKoa(targetDir) {
    if (fs.existsSync(path.join(targetDir, 'blueprint.json'))) return true;
    const guardia = path.join(targetDir, '.claude', 'hooks', 'pre-write-guard.js');
    return fs.existsSync(guardia) && fs.readFileSync(guardia, 'utf8').includes('indices/');
}

/** `.agents/hooks.json` con los grupos de Koa al día. Los que tienen otro nombre son del proyecto, y quedan. */
function conSusGrupos(actual, deKoa) {
    try {
        const [mio, koa] = [actual, deKoa].map((t) => JSON.parse(t));
        const alDia = Object.entries(koa).every(([grupo, hooks]) => JSON.stringify(mio[grupo]) === JSON.stringify(hooks));
        return alDia ? actual : `${JSON.stringify({ ...koa, ...mio, ...koa }, null, 2)}\n`;
    } catch { return deKoa; } // el suyo no es un JSON válido
}

/**
 * Para un proyecto que ya existía: escribe cada archivo sin perder lo que el proyecto le cambió, y no trae de vuelta
 * lo que el proyecto sacó.
 *
 * La primera vez, con historial o sin él, lo que ya existe es del proyecto: queda, y el de Koa va al lado. Solo se une
 * donde se conectan los hooks, para que los de Koa corran junto a los suyos (HUE-070).
 *
 * @returns {{ primera: boolean, managedPaths: unknown, conservar: (src: string, dest: string, llega?: boolean) => boolean, contar: () => void, sabeQueCambio: boolean, propios: () => string[] }}
 *          `conservar` devuelve true si ya lo resolvió, y false para copiarlo tal cual; `llega` es que ese archivo viene
 *          por primera vez, aunque el proyecto ya tenga Koa. `propios` son los que quedaron del proyecto y hay que anotar
 *          en `managedPaths`
 */
function actualizacion(templatesDir, targetDir, projectName, generatedAt) {
    const unidos = [], alLado = [], pisados = [], sacados = [];
    const raizKoa = path.dirname(templatesDir);
    let versiones = historial(raizKoa);
    const clonCompleto = versiones !== null && !recortado(raizKoa);
    if (versiones && !clonCompleto && !alcanza(versiones, templatesDir, targetDir)) versiones = null;
    const primera = !tieneKoa(targetDir);
    if (primera) versiones ??= () => [];
    let blueprint = null;
    try { blueprint = JSON.parse(fs.readFileSync(path.join(targetDir, 'blueprint.json'), 'utf8')); } catch { /* todavía no tiene */ }
    const fecha = blueprint?.generatedAt; // cuándo se generó o se actualizó el proyecto por última vez
    const suyos = projectPaths(delProyecto(blueprint).map((p) => `!${p}`));
    // Sin settings.json no hay harness: quien borró `.claude/` entero lo quiere de vuelta. Y la primera vez no hay nada de
    // Koa que haya sacado: si lo tuvo antes, lo está volviendo a poner.
    const tieneHarness = !primera && fs.existsSync(path.join(targetDir, SETTINGS));
    const fuera = tieneHarness ? borrados(targetDir, [...fs.readdirSync(templatesDir), '.cursor', '.windsurf', '.github', 'scripts']) : new Set();
    // Los hooks que había antes de copiar nada: si el proyecto nunca tuvo el que conecta una versión, no partió de esa.
    const habia = new Set(['.claude/hooks', '.claude/scripts'].filter((d) => fs.existsSync(path.join(targetDir, d)))
        .flatMap((d) => fs.readdirSync(path.join(targetDir, d), { recursive: true }).map((f) => `${d}/${f.split(path.sep).join('/')}`)));
    const tuvo = (rel) => habia.has(rel) || fuera.has(rel);
    const vars = { PROJECT_NAME: projectName, BLUEPRINT_VERSION, ANGULAR_MAJOR: String(ANGULAR_MAJOR), GENERATED_AT: generatedAt };
    const enTemplates = (src) => path.relative(templatesDir, src).split(path.sep).join('/');

    const conservar = (src, dest, llega = primera) => {
        const rel = path.relative(targetDir, dest).split(path.sep).join('/');
        if (suyos.some((p) => p.covers(rel))) return true;
        if (!fs.existsSync(dest)) {
            if (fuera.has(rel)) sacados.push(rel);
            return fuera.has(rel);
        }
        const actual = fs.readFileSync(dest, 'utf8');
        const plantilla = fs.readFileSync(src, 'utf8');
        // Lo que cita Koa y al proyecto no le llegó no es una diferencia entre los dos: sale de ambos lados.
        const sinCitar = (t) => SIN_CITAR[rel]?.(t, f => !fs.existsSync(path.join(targetDir, f)) && !actual.includes(f)) ?? t;
        const conecta = rel === HOOKS_DE_AGENTS;
        const nuevo = conecta ? conSusGrupos(actual, plantilla)
            : sinCitar(CON_VARIABLES.test(rel) ? plantilla.replace(/\{\{(\w+)\}\}/g, (v, k) => vars[k] ?? v) : plantilla);
        if (actual === nuevo) return true;
        const pisar = () => { // no se sabe qué le cambió el proyecto
            pisados.push(rel);
            if (conecta) fs.writeFileSync(dest, nuevo); // sus grupos sí: tienen otro nombre
            return conecta;
        };
        if (!versiones && !llega) return pisar();

        const entregadas = (versiones?.(enTemplates(src)) ?? []).map((v) => ({ ...v, texto: sinCitar(conSusVariables(v.texto, actual)) }));
        const json = llega ? conecta || rel === SETTINGS : rel.endsWith('.json');
        const { que, texto } = resolver(actual, nuevo, entregadas, { json, fecha, primera: llega, anteriores: json && !llega ? anteriores(targetDir, rel) : [], tuvo });
        if (que === 'no-se-sabe') return PROJECT_OWNED_FILES.includes(rel) || pisar(); // lo mismo que sin historial
        const donde = que === 'al-lado' ? path.join(targetDir, AL_LADO, rel) : dest;
        fs.mkdirSync(path.dirname(donde), { recursive: true });
        fs.writeFileSync(donde, texto);
        if (que === 'al-lado') alLado.push(rel);
        if (que === 'unir') unidos.push(rel);
        return true;
    };

    // Desde un clon completo se comparan cada vez. Si no, la corrida siguiente los tomaría por una versión vieja de Koa.
    const propios = () => (primera && !clonCompleto ? alLado.filter((r) => r !== SETTINGS && r !== HOOKS_DE_AGENTS) : []);

    const contar = () => {
        const lista = (titulo, rutas) => {
            if (rutas.length === 0) return;
            console.log(chalk.cyan(`   ℹ ${titulo}`));
            rutas.forEach(r => console.log(chalk.gray(`     · ${r}`)));
        };
        lista(primera
            ? `${unidos.length} archivo(s) que ya tenías: les sumé lo de Koa. Revísalo con git diff:`
            : `${unidos.length} archivo(s) que cambiaste: uní tu cambio con la versión nueva. Revísalo con git diff:`, unidos);
        lista(primera
            ? `${alLado.length} archivo(s) que ya tenías con el nombre de uno de Koa: quedaron como estaban. El de Koa está en ${AL_LADO}/, para que tomes lo que te sirva:`
            : `${alLado.length} archivo(s) que cambiaste y chocan con la versión nueva: quedaron como los tenías. La nueva está en ${AL_LADO}/:`, alLado);
        if (propios().length > 0) console.log(chalk.gray('     Quedan anotados con «!» en blueprint.json: al actualizar no se tocan.'));
        lista(`${sacados.length} archivo(s) que sacaste del proyecto: no los volví a poner:`, sacados);
        lista(`${pisados.length} archivo(s) tenían otro contenido y se reemplazaron. Sin el historial de Koa no se sabe si los cambiaste: míralo con git diff:`, pisados);
        for (const f of [primera && SETTINGS, HOOKS_DE_AGENTS].filter((r) => alLado.includes(r))) {
            console.log(chalk.yellow(`   ⚠ ${f} no es un JSON válido: los hooks de Koa no quedaron conectados. Súmalos a mano.`));
        }
        // Un `package.json` propio ahí: los de Koa son CommonJS.
        for (const d of ['.claude/hooks', '.claude/scripts']) if (fs.existsSync(path.join(targetDir, d, 'package.json'))) avisarTipo(targetDir, d, 'module');
        if ([...unidos, ...alLado].some((r) => r.startsWith('.claude/hooks/') || (r === SETTINGS && !primera))) {
            console.log(chalk.cyan(`   ℹ ${primera ? 'En .claude/hooks/ quedó algo tuyo en lugar de lo de Koa' : 'Cambiaste hooks'}: corre \`node --test .claude/tests/*.test.js\` antes de seguir.`));
        }
    };
    return { primera, managedPaths: blueprint?.managedPaths, conservar, contar, sabeQueCambio: versiones !== null, propios };
}

/**
 * Lo que hay en `.agents/` y no es copia de `.claude/`. Se mira antes de copiar nada: después `.claude/` ya es otra.
 *
 * Mientras no esté el puente es del proyecto, que pudo poner ahí reglas y skills: otras herramientas usan la misma
 * carpeta. Con él, es una copia que quedó vieja o que alguien cambió ahí y no en `.claude/`.
 */
function agentsDeAntes(targetDir, managedPaths) {
    const llega = !fs.existsSync(path.join(targetDir, BRIDGE));
    const distintos = MIRRORS.flatMap((par) => {
        const { sourceFiles, stale, orphan, linked } = compareMirror(targetDir, par, managedPaths);
        // Las primeras versiones del adaptador copiaban las reglas sin traducir: esas no las cambió nadie.
        const sinTraducir = (rel) => !llega && sameContent(rel, sourceFiles.get(rel), fs.readFileSync(path.join(targetDir, par.mirror, rel)));
        return [...stale.filter((rel) => !sinTraducir(rel)), ...orphan, ...linked].map((rel) => `${par.mirror}/${rel}`);
    });
    return { llega, distintos: new Set(distintos), managedPaths };
}

/** El `type` con que Node corre los `.js` de una carpeta: lo dice su `package.json` o, si no tiene, el del proyecto. */
function tipoDe(targetDir, carpeta) {
    const cercano = [`${carpeta}/package.json`, 'package.json'].find(f => fs.existsSync(path.join(targetDir, f)));
    try { return { cercano, tipo: JSON.parse(fs.readFileSync(path.join(targetDir, cercano), 'utf8')).type }; } catch { return {}; }
}

/** Avisa si el `type` que le toca a una carpeta deja sin correr lo que Koa puso ahí. */
function avisarTipo(targetDir, carpeta, rompe) {
    const { cercano, tipo } = tipoDe(targetDir, carpeta);
    if (tipo !== rompe) return;
    console.log(chalk.yellow(`   ⚠ ${cercano} dice "type": "${tipo}", y así lo de Koa en ${carpeta}/ no corre. Quita esa línea:`));
    console.log(chalk.yellow('     sin ella Node reconoce cada archivo por cómo está escrito, y lo tuyo sigue igual.'));
}

/**
 * `scripts/` —el linter, el auto-indexer y lo que corren los hooks— en un proyecto que ya existía. A uno nuevo le
 * llega con el boilerplate.
 *
 * Si ya los tiene, se actualizan como el resto del harness. Si no, llegan sin tocar lo suyo: un archivo con el mismo
 * nombre queda como está, y `scripts/package.json`, que vuelve ESM a la carpeta, no se agrega si ahí hay `.js` o
 * `.ts` del proyecto: dejarían de correr (HUE-069). Sin él, Node reconoce los de Koa por su sintaxis.
 *
 * @returns {{ nuevos: boolean, suyos: string[] }} si llegaron en esta corrida, y qué archivos siguen siendo del proyecto
 */
function instalarScripts(templatesDir, targetDir, { conservar, keep }) {
    const [desde, hasta] = [path.join(templatesDir, 'boilerplate', 'scripts'), path.join(targetDir, 'scripts')];
    const linter = [desde, hasta].map(c => path.join(c, 'architect.js'));
    if (fs.existsSync(linter[1])) copyRecursiveSync(desde, hasta, { conservar, keep });
    // Si el proyecto sacó el linter, `conservar` lo deja afuera y lo nombra: con él, el resto.
    if (!fs.existsSync(linter[0]) || fs.existsSync(linter[1]) || conservar(...linter)) return { nuevos: false, suyos: [] };

    const marca = path.join(hasta, 'package.json');
    const sinMarca = tipoDe(targetDir, 'scripts').tipo !== 'module' && !fs.existsSync(marca) && fs.existsSync(hasta)
        && fs.readdirSync(hasta, { recursive: true }).some(f => /\.[jt]sx?$/.test(f) && !f.includes('node_modules'));
    const yaEstaban = [];
    copyRecursiveSync(desde, hasta, {
        preserveExisting: true, preserved: yaEstaban, conservar: (_, dest) => sinMarca && dest === marca,
    });

    const suyos = [...yaEstaban, ...(sinMarca ? [marca] : [])].map(f => path.relative(targetDir, f).split(path.sep).join('/'));
    console.log(chalk.green('   ✓ scripts/ agregado (el linter, el auto-indexer y lo que corren los hooks)'));
    yaEstaban.forEach(f => console.log(chalk.gray(`     · ${path.relative(targetDir, f)} ya estaba: queda el tuyo`)));
    if (sinMarca) console.log(chalk.gray('     · sin su package.json: los .js y .ts que ya tenías ahí dejarían de correr'));
    avisarTipo(targetDir, 'scripts', 'commonjs');
    return { nuevos: true, suyos };
}

/** Suma a `package.json` los comandos de Koa que faltan. Los que el proyecto ya tiene, o sacó, quedan como están. */
function sumarComandos(targetDir, primera) {
    const ruta = path.join(targetDir, 'package.json');
    patch(ruta, { que: 'agregar los comandos que usa el harness. Cuando exista, vuelve a correr Inject Only' }, () => {
        const texto = fs.readFileSync(ruta, 'utf8');
        const pkg = JSON.parse(texto);
        const sacados = primera ? new Set() : comandosBorrados(targetDir);
        const nuevos = Object.keys(COMANDOS_DE_KOA).filter(c => !(c in (pkg.scripts ?? {})) && !sacados.has(c));
        if (nuevos.length === 0) return;
        // Sin `type`, Node avisa en cada corrida y recomienda ponerle "module" al proyecto: rompería sus scripts.
        const callar = tipoDe(targetDir, 'scripts').tipo === 'module' ? '' : '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON ';
        const comando = (c) => COMANDOS_DE_KOA[c].replace(/^node (?=(?:--test )?scripts\/)/, `node ${callar}`);
        pkg.scripts = { ...pkg.scripts, ...Object.fromEntries(nuevos.map(c => [c, comando(c)])) };
        const sangria = /^([ \t]+)\S/m.exec(texto)?.[1] ?? 2;
        const salida = JSON.stringify(pkg, null, sangria) + (texto.endsWith('\n') ? '\n' : '');
        fs.writeFileSync(ruta, texto.includes('\r\n') ? salida.replace(/\n/g, '\r\n') : salida);
        console.log(chalk.green(`   ✓ package.json: agregados ${nuevos.length} comando(s) que usa el harness`));
        console.log(chalk.gray(`     · ${nuevos.join(', ')}`));
        const faltan = COMANDOS_DEL_PROYECTO.filter(c => !(c in pkg.scripts));
        if (faltan.length > 0) console.log(chalk.gray(`     · Las reglas también nombran ${faltan.join(', ')}: agrégalos con la herramienta que uses`));
    });
}

/**
 * Suma el navegador de `/verify` a un `.mcp.json` que ya existía (HUE-077). Si el proyecto ya lo tiene, o lo sacó, no se
 * toca. Se inserta su texto en vez de reescribir el archivo: el resto queda escrito como lo dejó el proyecto.
 */
function sumarNavegador(templatesDir, targetDir, { primera, managedPaths }) {
    const ruta = path.join(targetDir, '.mcp.json');
    const usaVerify = fs.existsSync(path.join(targetDir, '.claude', 'skills', 'verify', 'SKILL.md'));
    if (!usaVerify || !fs.existsSync(ruta) || projectPaths(managedPaths).some((p) => p.covers('.mcp.json'))) return;
    patch(ruta, { que: 'agregar el navegador de /verify' }, () => {
        const texto = fs.readFileSync(ruta, 'utf8');
        const conf = JSON.parse(texto);
        const loSaco = () => !primera && anteriores(targetDir, '.mcp.json').some((t) => /"playwright"\s*:/.test(t));
        if (conf.mcpServers?.playwright || loSaco()) return;

        const { playwright } = JSON.parse(fs.readFileSync(path.join(templatesDir, '.mcp.json'), 'utf8')).mcpServers;
        const junto = { ...conf, mcpServers: { playwright, ...conf.mcpServers } };
        const sangria = /^([ \t]+)\S/m.exec(texto)?.[1] ?? '  ';
        const entrada = `\n"playwright": ${JSON.stringify(playwright, null, sangria)}`.replace(/\n/g, `\n${sangria.repeat(2)}`);
        const cierre = Object.keys(conf.mcpServers ?? {}).length > 0 ? ',' : `\n${sangria}`;
        let salida = texto.replace(/"mcpServers"\s*:\s*\{/, (abre) => abre + entrada + cierre);
        // No estaba, o el que se encontró primero era de otra cosa: se escribe entero.
        if (JSON.stringify(JSON.parse(salida)) !== JSON.stringify(junto)) salida = `${JSON.stringify(junto, null, sangria)}\n`;
        fs.writeFileSync(ruta, texto.includes('\r\n') ? salida.replace(/\r?\n/g, '\r\n') : salida);
        console.log(chalk.green('   ✓ .mcp.json: agregado el servidor playwright, el navegador que usa /verify'));
        console.log(chalk.gray('     · Claude Code te pregunta una vez si lo habilitas'));
    });
}

/** Lo que acaba de llegar, o ya estaba, sin las citas del boilerplate que no le tocan. Lo que cita el proyecto queda. */
function sinCitarElBoilerplate(templatesDir, targetDir) {
    const falta = (f) => !fs.existsSync(path.join(targetDir, f)) && ['', 'boilerplate'].some(d => fs.existsSync(path.join(templatesDir, d, f)));
    for (const [rel, sinCitar] of Object.entries(SIN_CITAR)) {
        const ruta = path.join(targetDir, rel);
        if (!fs.existsSync(ruta)) continue;
        patch(ruta, { que: 'sacarle las citas del boilerplate' }, () => {
            const texto = fs.readFileSync(ruta, 'utf8');
            if (sinCitar(texto, falta) !== texto) fs.writeFileSync(ruta, sinCitar(texto, falta));
        });
    }
}

// ─── API pública ─────────────────────────────────────────────────────────────

/**
 * Copia todo templates/ (excepto boilerplate/ y adapters/) al directorio destino
 * e inyecta {{PROJECT_NAME}} y {{BLUEPRINT_VERSION}} en los archivos procesados.
 *
 * El harness (`CLI_OWNED`) se actualiza uniendo lo que el proyecto le cambió; la primera vez, lo
 * que ya había queda (`actualizacion`). El resto respeta lo que ya haya: correr el CLI dentro de
 * una carpeta exportada por Wikiflow tiene que dejar intacto el contexto capturado.
 *
 * `proyectoNuevo`: lo acaba de crear este CLI, así que su `@supabase/supabase-js` lo puso Koa y `scripts/` le llega
 * con el boilerplate.
 *
 * @returns {{ scriptsNuevos: boolean, suyos: string[] }} si a un proyecto que ya existía le llegó `scripts/`, y qué
 *          archivos con el nombre de uno de Koa son del proyecto: los anota `writeBlueprintJson`
 */
export function copyTemplates(templatesDir, targetDir, projectName, stack = {}, { proyectoNuevo = false } = {}) {
    const EXCLUDED = new Set(['boilerplate', 'boilerplate-e2e', 'boilerplate-ngrx', 'adapters']);
    if (!proyectoNuevo && tieneBasePropia(targetDir)) {
        EXCLUDED.add('supabase');
        console.log(chalk.cyan('   ℹ Este proyecto ya tiene su base en Supabase: no se agregan las migraciones ni la configuración de Koa.'));
    }
    const preserved = [];
    const generatedAt = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const { primera, managedPaths, conservar, contar, sabeQueCambio, propios } = proyectoNuevo ? {} : actualizacion(templatesDir, targetDir, projectName, generatedAt);
    // Quien ya tiene el puente lo recibe al día sin repetir la opción: uno viejo deja pasar lo que `.claude/` frena (HUE-076).
    const conAntigravity = stack.antigravity || fs.existsSync(path.join(targetDir, BRIDGE));
    const agents = conAntigravity ? agentsDeAntes(targetDir, managedPaths) : null;
    // Sabiendo qué cambió el proyecto, sus documentos también se actualizan; los permisos de cada uno, nunca.
    const keep = new Set(PROJECT_OWNED_FILES.filter(rel => !sabeQueCambio || rel === '.claude/settings.local.json').map(rel => path.resolve(targetDir, rel)));

    const { nuevos: scriptsNuevos, suyos } = conservar ? instalarScripts(templatesDir, targetDir, { conservar, keep }) : { nuevos: false, suyos: [] };
    if (conservar && fs.existsSync(path.join(targetDir, 'scripts', 'architect.js'))) sumarComandos(targetDir, primera);

    // docs/ al final: su catálogo de patrones cita archivos de las otras carpetas.
    fs.readdirSync(templatesDir).sort((a, b) => (a === 'docs') - (b === 'docs')).forEach(item => {
        if (!EXCLUDED.has(item)) {
            let destName = item;
            if (item === 'gitignore.template') destName = '.gitignore';
            copyRecursiveSync(
                path.join(templatesDir, item),
                path.join(targetDir, destName),
                { preserveExisting: !CLI_OWNED.has(destName), preserved, keep, conservar },
            );
        }
    });

    if (preserved.length > 0) {
        const rel = preserved.map(p => path.relative(targetDir, p));
        console.log(chalk.cyan(`   ℹ ${rel.length} archivo(s) preservado(s) — ya existían y no los pisa el CLI:`));
        rel.slice(0, 8).forEach(r => console.log(chalk.gray(`     · ${r}`)));
        if (rel.length > 8) console.log(chalk.gray(`     · … y ${rel.length - 8} más`));
    }

    if (conservar) {
        sinCitarElBoilerplate(templatesDir, targetDir);
        sumarNavegador(templatesDir, targetDir, { primera, managedPaths });
    }

    injectVars(path.join(targetDir, 'CLAUDE.md'), projectName, generatedAt);
    injectVars(path.join(targetDir, 'AGENTS.md'), projectName, generatedAt);
    injectVars(path.join(targetDir, '.claude', 'CLAUDE.md'), projectName, generatedAt);
    // INC-018: el major de Angular del servidor MCP sale de la misma constante que
    // usa `ng new`. Estaba escrito `@angular/cli@latest` — exactamente lo que
    // `lib/config.js` prohíbe con tres párrafos, en la propia configuración del CLI.
    injectVars(path.join(targetDir, '.mcp.json'), projectName, generatedAt);

    // Inyectar variables en índices
    const indicesDir = path.join(targetDir, 'indices');
    if (fs.existsSync(indicesDir)) {
        fs.readdirSync(indicesDir).forEach(file => {
            if (file.endsWith('.md')) {
                injectVars(path.join(indicesDir, file), projectName, generatedAt);
            }
        });
    }

    // Inyectar variables en archivos de contexto semántico (context/)
    // Solo los .md directos — decisions/ contiene plantillas de ADRs sin {{PROJECT_NAME}}
    const contextDir = path.join(targetDir, 'context');
    if (fs.existsSync(contextDir)) {
        fs.readdirSync(contextDir).forEach(file => {
            if (file.endsWith('.md')) {
                injectVars(path.join(contextDir, file), projectName, generatedAt);
            }
        });
    }

    // Adapters de AI tools (siempre: Copilot; condicional: Cursor, Windsurf, Antigravity)
    copyAiAdapters(templatesDir, targetDir, projectName, stack, generatedAt, { conservar, primera });
    const deAgents = agents ? installAntigravityAdapter(templatesDir, targetDir, { ...agents, conservar }) : [];
    contar?.();
    return { scriptsNuevos, suyos: [...suyos, ...deAgents, ...(propios?.() ?? [])] };
}

/**
 * Copia los adapters de AI tools opcionales desde templates/adapters/.
 * GitHub Copilot siempre se genera. Cursor y Windsurf solo con su flag en el stack.
 */
function copyAiAdapters(templatesDir, targetDir, projectName, stack, generatedAt, { conservar, primera }) {
    const adaptersDir = path.join(templatesDir, 'adapters');
    if (!fs.existsSync(adaptersDir)) return;

    // GitHub Copilot — siempre generado (archivo mínimo, universal)
    const copilotSrc = path.join(adaptersDir, 'github', 'copilot-instructions.md');
    const copilotDest = path.join(targetDir, '.github', 'copilot-instructions.md');
    if (fs.existsSync(copilotSrc)) {
        if (!fs.existsSync(path.join(targetDir, '.github'))) {
            fs.mkdirSync(path.join(targetDir, '.github'), { recursive: true });
        }
        const quedaElSuyo = primera && fs.existsSync(copilotDest);
        if (!conservar?.(copilotSrc, copilotDest)) fs.copyFileSync(copilotSrc, copilotDest);
        injectVars(copilotDest, projectName, generatedAt);
        if (!quedaElSuyo) console.log(chalk.green('   ✓ .github/copilot-instructions.md generado'));
    }

    // Cursor — solo con --with-cursor o selección en prompt
    if (stack.cursor) {
        const cursorSrc = path.join(adaptersDir, 'cursor', 'rules');
        const cursorDest = path.join(targetDir, '.cursor', 'rules');
        if (fs.existsSync(cursorSrc)) {
            copyRecursiveSync(cursorSrc, cursorDest, { conservar });
            fs.readdirSync(cursorDest).forEach(file => {
                injectVars(path.join(cursorDest, file), projectName, generatedAt);
            });
            console.log(chalk.green('   ✓ .cursor/rules/ generado (workflow.mdc + architecture.mdc)'));
        }
    }

    // Windsurf — solo con --with-windsurf o selección en prompt
    if (stack.windsurf) {
        const windsurfSrc = path.join(adaptersDir, 'windsurf', 'rules');
        const windsurfDest = path.join(targetDir, '.windsurf', 'rules');
        if (fs.existsSync(windsurfSrc)) {
            copyRecursiveSync(windsurfSrc, windsurfDest, { conservar });
            fs.readdirSync(windsurfDest).forEach(file => {
                injectVars(path.join(windsurfDest, file), projectName, generatedAt);
            });
            console.log(chalk.green('   ✓ .windsurf/rules/ generado (project.md)'));
        }
    }
}

/**
 * Antigravity — con --with-antigravity o selección en prompt, y siempre que el proyecto ya tenga el puente. Instala
 * `.agents/`: hooks.json + el puente, y un espejo de `.claude/rules` y `.claude/skills`.
 *
 * El puente lee los hooks de `.claude/settings.json`, así que no hay nada más que conectar.
 * El espejo no puede ser un symlink: Windows sin modo desarrollador no los crea, y las
 * reglas llevan otro frontmatter. `npm run agents:sync` y ARCH-35 lo mantienen al día.
 *
 * Sale del `.claude/` YA instalado en el destino, con la comparación del linter: nace en verde.
 *
 * La primera vez, las reglas y skills que el proyecto ya tenía ahí quedan como estaban, y la versión de Koa de las que
 * se llaman igual va al lado. El linter y `agents:sync` no las tocan porque quedan anotadas (HUE-075).
 *
 * @param {ReturnType<typeof agentsDeAntes> & { conservar?: Function }} antes
 * @returns {string[]} las que son del proyecto, para `managedPaths`
 */
function installAntigravityAdapter(templatesDir, targetDir, { llega, distintos, managedPaths, conservar }) {
    const src = path.join(templatesDir, 'adapters', 'antigravity');
    if (!fs.existsSync(src)) return [];
    const escribir = (rel, contenido) => {
        const dest = path.join(targetDir, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, contenido);
    };
    copyRecursiveSync(src, path.join(targetDir, '.agents'), { conservar: conservar && ((s, d) => conservar(s, d, llega)) });

    const suyas = new Map(); // cada una, y si Koa trae otra con ese nombre
    const [enlazadas, rehechas] = [[], []];
    for (const par of MIRRORS) {
        const { source, mirror, transform } = par;
        const { sourceFiles, missing, stale, orphan, linked } = compareMirror(targetDir, par, managedPaths);
        if (llega && linked.length > 0 && samePath(path.join(targetDir, source), path.join(targetDir, mirror))) {
            enlazadas.push(par);
            continue;
        }
        const entrada = (rel) => projectEntry(mirror, rel);
        if (llega) [...stale, ...orphan, ...linked].filter((rel) => distintos.has(`${mirror}/${rel}`)).forEach((rel) => suyas.set(entrada(rel), false));

        for (const rel of [...missing, ...stale, ...linked]) {
            const deKoa = path.join(templatesDir, source, rel);
            if (!suyas.has(entrada(rel))) {
                if (linked.includes(rel)) continue;
                if (distintos.has(`${mirror}/${rel}`)) rehechas.push(`${mirror}/${rel}`);
                escribir(`${mirror}/${rel}`, expectedMirror(rel, sourceFiles.get(rel), transform));
            } else if (fs.existsSync(deKoa)) {
                suyas.set(entrada(rel), true);
                escribir(path.join(AL_LADO, mirror, rel), expectedMirror(rel, fs.readFileSync(deKoa), transform));
            }
        }
    }

    console.log(chalk.green('   ✓ .agents/ generado (hooks.json + puente a .claude/hooks + espejo de rules/skills)'));
    if (suyas.size > 0) {
        console.log(chalk.cyan(`   ℹ ${suyas.size} regla(s) y skill(s) que ya tenías en .agents/: quedaron como estaban. Las anoté con «!» en blueprint.json, y ni el linter ni agents:sync las tocan:`));
        suyas.forEach((chocan, e) => console.log(chalk.gray(`     · ${e.slice(1).replace(/\*\*$/, '')}${chocan ? ` — la de Koa está en ${AL_LADO}/` : ''}`)));
    }
    for (const { source, mirror } of enlazadas) {
        console.log(chalk.yellow(`   ⚠ ${mirror} y ${source} son la misma carpeta: quedó así, anotada con «!» en blueprint.json. Antigravity descarta ahí las reglas de Koa,`));
        console.log(chalk.yellow('     que tienen el formato de Claude Code. Para que le lleguen: quita el enlace y esa línea, y corre `npm run agents:sync`.'));
    }
    if (rehechas.length > 0) {
        console.log(chalk.cyan(`   ℹ ${rehechas.length} archivo(s) de .agents/ no coincidían con .claude/ y los volví a generar. Si los cambiaste ahí, míralo con git diff y pásalo a .claude/:`));
        rehechas.forEach((r) => console.log(chalk.gray(`     · ${r}`)));
    }
    return [...enlazadas.map(({ mirror }) => `${mirror}/**`), ...[...suyas.keys()].map((e) => e.slice(1))];
}

/**
 * Copia el boilerplate Angular (src/, scripts/, configs) y parchea los
 * archivos de configuración del proyecto (tsconfig, angular.json, etc.).
 * Solo llamar en modo Full Scaffold.
 */
export function injectBoilerplate(templatesDir, targetDir, stack) {
    const boilerplateDir = path.join(templatesDir, 'boilerplate');
    const boilerplateSrc = path.join(boilerplateDir, 'src');
    const boilerplateScripts = path.join(boilerplateDir, 'scripts');

    if (!fs.existsSync(boilerplateSrc)) return;

    // 1. Código fuente Angular
    copyRecursiveSync(boilerplateSrc, path.join(targetDir, 'src'));

    // 1b. Reemplazar el root component generado por `ng new`.
    //
    // Desde Angular 21 el root se genera como `app.ts` (clase `App`) con un
    // `app.html` externo que trae la página de bienvenida de Angular, y `main.ts`
    // bootstrapea ESA clase. El boilerplate aporta su propio `app.component.ts`
    // (clase `AppComponent`), que quedaría como código muerto: la app arrancaría
    // mostrando la demo de Angular con las rutas del proyecto renderizadas debajo.
    const generatedRootFiles = ['app.ts', 'app.html', 'app.scss', 'app.css', 'app.spec.ts'];
    for (const file of generatedRootFiles) {
        try { fs.rmSync(path.join(targetDir, 'src', 'app', file), { force: true }); } catch { /* ignore */ }
    }

    // 1c. La zona del negocio. Nacía en UTC y nada lo avisaba: el «hoy» de la app cambiaba a media tarde
    // (HUE-095). La del equipo que genera acierta casi siempre, y `printSuccess` dice cuál quedó.
    const zona = zonaDelEquipo();
    const appTimePath = path.join(targetDir, 'src', 'app', 'core', 'utils', 'app-time.utils.ts');
    patch(appTimePath, { que: `poner la zona horaria ${zona}` }, () => {
        const appTime = fs.readFileSync(appTimePath, 'utf8');
        const marca = "export const APP_TIME_ZONE = 'UTC';";
        if (!appTime.includes(marca)) throw new Error(`no tiene la línea «${marca}»`);
        fs.writeFileSync(appTimePath, appTime.replace(marca, `export const APP_TIME_ZONE = '${zona}';`));
        console.log(chalk.green(`   ✓ zona horaria: ${zona}`));
    });

    const mainTsPath = path.join(targetDir, 'src', 'main.ts');
    patch(mainTsPath, { que: 'apuntar el bootstrap a AppComponent' }, () => {
        let mainTs = fs.readFileSync(mainTsPath, 'utf8');
        mainTs = mainTs.replace(
            /import\s*\{\s*App\s*\}\s*from\s*['"]\.\/app\/app['"];?/,
            "import { AppComponent } from './app/app.component';"
        );
        mainTs = mainTs.replace(/bootstrapApplication\(\s*App\s*,/, 'bootstrapApplication(AppComponent,');
        fs.writeFileSync(mainTsPath, mainTs);
        console.log(chalk.green('   ✓ main.ts apuntado a AppComponent (root de ng new eliminado)'));
    });

    patch(boilerplateScripts, { que: 'copiar scripts/ (linter arquitectónico y utilidades)' }, () => {
        copyRecursiveSync(boilerplateScripts, path.join(targetDir, 'scripts'));
        console.log(chalk.green('   ✓ scripts/ copiado'));
    });

    // `copyTemplates` respeta un `.gitignore` que ya existe, y acá existe siempre: lo crea
    // `ng new`, que no sabe de `.env`. Se le agrega el bloque de Koa. `context/` y `.claude/` traen el suyo.
    const gitignorePath = path.join(targetDir, '.gitignore');
    patch(gitignorePath, { que: 'agregar el bloque de Koa (.env, Playwright)' }, () => {
        const plantilla = fs.readFileSync(path.join(templatesDir, 'gitignore.template'), 'utf8');
        const actual = fs.readFileSync(gitignorePath, 'utf8');
        if (actual.includes(GITIGNORE_KOA)) return;
        const desde = plantilla.indexOf(GITIGNORE_KOA);
        if (desde === -1) throw new Error(`gitignore.template no tiene la marca «${GITIGNORE_KOA}»`);
        fs.writeFileSync(gitignorePath, `${actual.trimEnd()}\n\n${plantilla.slice(desde)}`);
        console.log(chalk.green('   ✓ .gitignore: .env y artefactos de Playwright'));
    });

    const vitestConfigSrc = path.join(boilerplateDir, 'vitest.config.ts');
    patch(vitestConfigSrc, { que: 'copiar vitest.config.ts' }, () => {
        fs.copyFileSync(vitestConfigSrc, path.join(targetDir, 'vitest.config.ts'));
        console.log(chalk.green('   ✓ vitest.config.ts copiado'));
    });

    // NOTA: Angular @angular/build:application solo acepta .json, ignora .js/.mjs/.cjs
    const postcssConfigSrc = path.join(boilerplateDir, 'postcss.config.json');
    patch(postcssConfigSrc, { que: 'copiar postcss.config.json' }, () => {
        fs.copyFileSync(postcssConfigSrc, path.join(targetDir, 'postcss.config.json'));
        console.log(chalk.green('   ✓ postcss.config.json copiado'));
    });

    // 2. Patch tsconfig.json — path aliases @core/*, @shared/*, etc.
    // Requerido: sin los aliases, el boilerplate que se copia a continuación —que
    // los importa en todos lados— no compila. Era un `⚠` amarillo entre veinte
    // líneas verdes; es un error.
    const tsconfigPath = path.join(targetDir, 'tsconfig.json');
    patch(tsconfigPath, { requerido: true, que: 'los path aliases @core/*, @shared/*, @features/*, @layout/*' }, () => {
        const tsconfig = parseJsonc(fs.readFileSync(tsconfigPath, 'utf8'));
        if (!tsconfig.compilerOptions) tsconfig.compilerOptions = {};
        if (!tsconfig.compilerOptions.baseUrl) tsconfig.compilerOptions.baseUrl = './';
        if (!tsconfig.compilerOptions.paths) tsconfig.compilerOptions.paths = {};
        Object.assign(tsconfig.compilerOptions.paths, {
            '@core/*':     ['src/app/core/*'],
            '@shared/*':   ['src/app/shared/*'],
            '@features/*': ['src/app/features/*'],
            '@layout/*':   ['src/app/layout/*'],
        });
        fs.writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2));
        console.log(chalk.green('   ✓ tsconfig.json configurado (path aliases @core/*, @shared/*, @features/*, @layout/*)'));
    });

    // 3. Patch angular.json — tailwind.css + inlineCritical:false + test target Vitest
    const angularJsonPath = path.join(targetDir, 'angular.json');
    patch(angularJsonPath, { requerido: true, que: 'el build (tailwind.css, Vitest, fileReplacements)' }, () => {
        const angularJson = JSON.parse(fs.readFileSync(angularJsonPath, 'utf8'));
        const projectKey = Object.keys(angularJson.projects)[0];
        const buildOptions = angularJson.projects[projectKey].architect.build.options;

        const styles = buildOptions.styles;
        if (styles && !styles.includes('src/tailwind.css')) {
            const scssIndex = styles.indexOf('src/styles.scss');
            if (scssIndex >= 0) styles.splice(scssIndex, 0, 'src/tailwind.css');
            else styles.unshift('src/tailwind.css');
        }

        if (!buildOptions.optimization || typeof buildOptions.optimization !== 'object') {
            buildOptions.optimization = {};
        }
        if (!buildOptions.optimization.styles || typeof buildOptions.optimization.styles !== 'object') {
            buildOptions.optimization.styles = {};
        }
        buildOptions.optimization.styles.inlineCritical = false;

        // fileReplacements: sin esto, `environment.prod.ts` es código muerto y un
        // build de producción sale con `production: false` y las credenciales de
        // dev embebidas. Angular ya no lo cablea solo al crear el proyecto.
        const configs = angularJson.projects[projectKey].architect.build.configurations;
        if (configs?.production && !configs.production.fileReplacements) {
            configs.production.fileReplacements = [{
                replace: 'src/environments/environment.ts',
                with: 'src/environments/environment.prod.ts',
            }];
        }

        // Los topes de `ng new` son para una app vacía. Con Supabase, PrimeNG y el design system ya
        // se cargan unos 890 kB al abrir: avisaba siempre, y a los 110 kB más no compilaba.
        const inicial = configs?.production?.budgets?.find(b => b.type === 'initial');
        if (inicial) Object.assign(inicial, { maximumWarning: '1.2MB', maximumError: '2MB' });

        if (!angularJson.projects[projectKey].architect.test) {
            angularJson.projects[projectKey].architect.test = {
                builder: '@analogjs/vitest-angular:test',
                options: { configFile: 'vitest.config.ts' },
            };
        }

        fs.writeFileSync(angularJsonPath, JSON.stringify(angularJson, null, 2));
        console.log(chalk.green('   ✓ angular.json parcheado (tailwind.css + inlineCritical: false + Vitest + fileReplacements)'));
    });

    // 4. Patch index.html — idioma y CSP meta tag
    const indexHtmlPath = path.join(targetDir, 'src', 'index.html');
    if (fs.existsSync(indexHtmlPath)) {
        let indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');

        // La app está en español. Con `en`, un lector de pantalla la lee con pronunciación inglesa y
        // el navegador ofrece traducirla.
        indexHtml = indexHtml.replace(/<html lang="en"/, '<html lang="es"');

        // SEC-T04: Content-Security-Policy meta tag.
        // Restricts resource loading to trusted origins only.
        // Supabase URL is kept as 'https://*.supabase.co' to cover all regions.
        // 'unsafe-inline' is required for Angular's component styles (view encapsulation).
        // In production, replace with nonce-based CSP via server headers for stricter control.
        if (!indexHtml.includes('Content-Security-Policy')) {
            const cspMeta =
                `\n    <!-- Lo que esta lista no nombra, el navegador no lo carga (APIs, mapas, pagos, videos). ` +
                `Cómo sumar un origen: docs/TECH-STACK-RULES.md#csp -->` +
                `\n    <meta http-equiv="Content-Security-Policy" content="` +
                `default-src 'self'; ` +
                `script-src 'self'; ` +
                `style-src 'self' 'unsafe-inline'; ` +
                `font-src 'self'; ` +
                // `blob:` es la vista previa de una foto recién elegida, y lo que se acaba de grabar.
                `img-src 'self' data: blob: https: http://localhost:54321 http://127.0.0.1:54321; ` +
                `media-src 'self' blob: https://*.supabase.co http://localhost:54321 http://127.0.0.1:54321; ` +
                // Los orígenes locales van incluidos a propósito: el proyecto nace
                // apuntando a `npx supabase start` (environment.ts), y sin esto el
                // navegador bloquea hasta el login con un error de CSP que no menciona
                // Supabase por ningún lado. En producción no abren nada: sólo permiten
                // que la propia página hable con un puerto del equipo de quien la abre.
                `connect-src 'self' https://*.supabase.co wss://*.supabase.co ` +
                `http://localhost:54321 http://127.0.0.1:54321 ` +
                `ws://localhost:54321 ws://127.0.0.1:54321; ` +
                // Un documento de Storage en un visor (`| safe: 'resourceUrl'`). Sin esto cae en
                // default-src y el navegador muestra un recuadro gris.
                `frame-src 'self' blob: https://*.supabase.co ` +
                `http://localhost:54321 http://127.0.0.1:54321; ` +
                // frame-ancestors se omite a propósito: el navegador lo IGNORA cuando
                // llega por <meta> y solo ensucia la consola con un warning. Para
                // protección real contra clickjacking, mandarlo como header HTTP
                // (o X-Frame-Options) desde el servidor/CDN.
                `base-uri 'self'; ` +
                `form-action 'self'` +
                `">`;
            indexHtml = indexHtml.replace('<head>', `<head>${cspMeta}`);
            console.log(chalk.green('   ✓ index.html parcheado (Content-Security-Policy)'));
        }

        fs.writeFileSync(indexHtmlPath, indexHtml);
    }

    // 5. Playwright E2E boilerplate (solo si --with-e2e)
    if (stack.e2e) {
        const e2eBoilerplate = path.join(templatesDir, 'boilerplate-e2e');
        if (fs.existsSync(e2eBoilerplate)) {
            const playwrightConfigSrc = path.join(e2eBoilerplate, 'playwright.config.ts');
            if (fs.existsSync(playwrightConfigSrc)) {
                fs.copyFileSync(playwrightConfigSrc, path.join(targetDir, 'playwright.config.ts'));
            }
            const calidadConfigSrc = path.join(e2eBoilerplate, 'playwright.calidad.config.ts');
            if (fs.existsSync(calidadConfigSrc)) {
                fs.copyFileSync(calidadConfigSrc, path.join(targetDir, 'playwright.calidad.config.ts'));
            }
            const e2eSrc = path.join(e2eBoilerplate, 'e2e');
            if (fs.existsSync(e2eSrc)) {
                copyRecursiveSync(e2eSrc, path.join(targetDir, 'e2e'));
            }
            console.log(chalk.green('   ✓ Playwright E2E boilerplate copiado (e2e/, playwright.config.ts, playwright.calidad.config.ts)'));
        }
    }

    // 6. NgRx Signal Store boilerplate (solo si --with-ngrx-signals)
    if (stack.ngrxSignals) {
        const ngrxBoilerplate = path.join(templatesDir, 'boilerplate-ngrx', 'src');
        if (fs.existsSync(ngrxBoilerplate)) {
            copyRecursiveSync(ngrxBoilerplate, path.join(targetDir, 'src'));
            console.log(chalk.green('   ✓ NgRx Signal Store boilerplate copiado (core/state/)'));
        }
    }

    // 7. View Transitions (solo si no hay GSAP)
    const appConfigPath = path.join(targetDir, 'src', 'app', 'app.config.ts');
    if (!stack.gsap && fs.existsSync(appConfigPath)) {
        let configStr2 = fs.readFileSync(appConfigPath, 'utf8');
        if (!configStr2.includes('withViewTransitions')) {
            configStr2 = configStr2.replace(
                /from '@angular\/router';/,
                `from '@angular/router';\nimport { withViewTransitions } from '@angular/router';`
            );
            configStr2 = configStr2.replace(
                /provideRouter\(routes\)/,
                'provideRouter(routes, withViewTransitions())'
            );
            fs.writeFileSync(appConfigPath, configStr2);
            console.log(chalk.green('   ✓ app.config.ts: withViewTransitions() agregado'));
        }
    }

    // 8. Scripts claude:* en package.json
    const pkgPath = path.join(targetDir, 'package.json');
    patch(pkgPath, { requerido: true, que: 'los scripts del proyecto (test, lint:arch, claude:*)' }, () => {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        pkg.scripts = {
            ...pkg.scripts,
            // `ng build` no mira si las claves están: sin ellas termina bien y la app publicada no abre.
            'prebuild':       'node scripts/set-env.js --revisar',
            'test':           'ng test',
            'test:watch':     'ng test --watch',
            // `--reporter` NO existe en el builder de Vitest de Angular: `ng test`
            // aborta con "Unknown argument". Y era el comando que testing-tdd.md
            // manda correr para auto-validar, o sea que la validación nunca corría.
            'test:ci':        'ng test --watch=false',
            'test:coverage':  'ng test --watch=false --coverage',
            // El `tsconfig.json` que genera el Angular CLI es solution-style:
            // `"files": []` más `references`. `tsc --noEmit -p tsconfig.json` no
            // compila NADA y sale 0 — el reflejo de "chequeo de tipos rápido"
            // devuelve verde sin haber mirado un solo archivo. Hay que apuntar a
            // los proyectos hijos, y los specs son un proyecto aparte.
            'typecheck':      'tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.spec.json',
            ...(stack.e2e ? {
                'e2e':        'playwright test',
                'e2e:ui':     'playwright test --ui',
                'e2e:headed': 'playwright test --headed',
                'e2e:report': 'playwright show-report',
                // Aprobar va aparte: si `qa:visual` guardara la captura nueva, nunca fallaría.
                'qa:visual':         'playwright test --config playwright.calidad.config.ts',
                'qa:visual:aprobar': 'playwright test --config playwright.calidad.config.ts --update-snapshots=changed',
            } : {}),
            ...(stack.supabase ? {
                'supabase:start': 'supabase start',
                'supabase:stop':  'supabase stop',
                'supabase:reset': 'supabase db reset',
                'supabase:test':  'supabase test db',
                'supabase:diff':  'supabase db diff',
                'supabase:types': 'supabase gen types typescript > src/app/core/models/supabase.types.ts',
                // Las edge functions son Deno, no Node: `node --test` no puede
                // con sus imports por URL y falla siempre. Y `--node-modules-dir=none`
                // porque si no Deno adopta el node_modules del proyecto Angular y
                // se atraganta con @types/node.
                'test:functions':  'deno test --allow-all --node-modules-dir=none supabase/functions/_shared/',
                'check:functions': 'deno check supabase/functions/*/index.ts',
            } : {}),
            'claude:review':     'claude -p "Revisa el código de esta sesión y sugiere mejoras de arquitectura" --allowedTools Read,Glob,Grep',
            'claude:sync':       'claude -p "Ejecuta /sync-indices para actualizar los índices del proyecto" --allowedTools Read,Edit,Glob,Grep',
            'claude:fix':        'claude -p "Ejecuta ng lint, identifica los errores y corrígelos" --allowedTools Read,Edit,Bash',
            // El bucle «corregí hasta que pase» es justo donde un agente edita el
            // test en vez del código. Los permisos lo impiden, no el prompt: los
            // specs no se pueden editar, Bash solo corre los tests, y el bucle
            // tiene tope. El commit-guard cubre el resto (COMMIT-01).
            'claude:tdd':        'claude -p "Ejecuta las pruebas unitarias (npm run test:ci). Si fallan, corrige el código de producción hasta que pasen. Los tests son el contrato: no los edites. Si uno parece estar mal, detente y explica por qué." --allowedTools Read Glob Grep Edit "Bash(npm run test:ci)" --disallowedTools "Edit(**/*.spec.ts)" --max-turns 25',
            ...COMANDOS_DE_KOA,
        };
        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
        console.log(chalk.green('   ✓ Scripts claude:* agregados'));
    });
}

/**
 * Escribe blueprint.json de trazabilidad en el directorio raíz del proyecto generado.
 *
 * MERGE, no reemplazo. El blueprint es un contrato compartido: Wikiflow escribe la
 * profundidad metodológica (`tier`, `team`, `product`) y el CLI escribe cómo se
 * materializó el scaffold. Sobrescribir el archivo entero borraba en silencio el
 * resultado de las fases de captura, que es justo lo que el flujo documentado pide
 * hacer (descomprimir el ZIP y correr el CLI adentro).
 *
 * El CLI sólo pisa sus propios campos. `stack` es uno de ellos a propósito: refleja
 * lo que realmente se instaló, no lo que alguien declaró.
 */
/**
 * Escribe `blueprint.json` en el proyecto generado.
 *
 * INC-021: la firma era `(targetDir, projectName, isFull, stack)` y `projectName`
 * NO se usaba — el `name` del blueprint es la constante `koa-agent-blueprint`,
 * porque identifica al BLUEPRINT, no al proyecto. Una firma que promete algo que
 * la funcion ignora es la clase de cosa que hace escribir un test equivocado, y
 * eso paso literalmente: el test de integracion nacio esperando el nombre del
 * proyecto ahi, y el que estaba mal era el test.
 */
export function writeBlueprintJson(targetDir, isFull, stack, suyos = []) {
    try {
        const blueprintPath = path.join(targetDir, 'blueprint.json');

        let existing = {};
        if (fs.existsSync(blueprintPath)) {
            try {
                existing = parseJsonc(fs.readFileSync(blueprintPath, 'utf8'));
                if (!existing || typeof existing !== 'object' || Array.isArray(existing)) existing = {};
            } catch {
                console.warn(chalk.yellow('   ⚠ blueprint.json existente ilegible — se reemplaza.'));
                existing = {};
            }
        }

        // En inject-only el CLI no instala NADA, así que no tiene autoridad sobre el
        // stack: si el blueprint ya lo declara, ese gana. En full-scaffold sí la
        // tiene — ahí `stack` refleja lo que realmente se instaló.
        const ownsStack = isFull || !existing.stack;

        const cliOwnedKeys = ['name', 'version', 'generatedAt', 'scaffoldMode', 'mode', 'managedPaths', 'presets'];
        if (ownsStack) cliOwnedKeys.push('stack');
        const preservedKeys = Object.keys(existing).filter(k => !cliOwnedKeys.includes(k));

        const blueprint = {
            ...existing,
            name: 'koa-agent-blueprint',
            version: BLUEPRINT_VERSION,
            generatedAt: new Date().toISOString(),
            // `scaffoldMode` es el nombre canónico desde el schema 6.5.0. Se elimina
            // el `mode` legacy para que no puedan divergir; validateBlueprintJson
            // sigue aceptando ambos al leer.
            scaffoldMode: isFull ? 'full-scaffold' : 'inject-only',
            // Derivado de CLI_OWNED para que el contrato declarado y el que ejecuta
            // copyTemplates no puedan divergir. `indices/**` ya NO está: los índices
            // son contenido del proyecto (Wikiflow genera DATABASE.md y MODELS.md
            // desde el ER, e indices-sync.js los regenera desde el código real).
            managedPaths: [
                ...[...CLI_OWNED].map(p => (p.endsWith('.md') ? p : `${p}/**`)),
                'scripts/**',
                '.mcp.json',
                // Del proyecto, aunque estén en una carpeta de Koa (ver PROJECT_OWNED_FILES y delProyecto).
                ...new Set([...PROJECT_OWNED_FILES, ...delProyecto(existing), ...suyos].map(p => `!${p}`)),
            ],
            stack: ownsStack
                ? {
                    angular: true,
                    tailwind: true,
                    primeng: stack.primeng,
                    gsap: stack.gsap,
                    supabase: stack.supabase,
                    ngrxSignals: stack.ngrxSignals,
                    e2e: stack.e2e,
                    cursor: stack.cursor ?? false,
                    windsurf: stack.windsurf ?? false,
                    antigravity: stack.antigravity ?? false,
                }
                : existing.stack,
        };
        // Un preset se agrega, nunca se quita en silencio: Inject Only no tiene por qué
        // recordar lo que se eligió al crear el proyecto. Para apagarlo, se edita a mano.
        const presets = [...new Set([...(existing.presets ?? []), ...(stack.presets ?? [])])];
        if (presets.length > 0) blueprint.presets = presets;
        delete blueprint.mode;
        fs.writeFileSync(blueprintPath, JSON.stringify(blueprint, null, 2));
        if (preservedKeys.length > 0) {
            console.log(chalk.cyan(`   ℹ blueprint.json: campos preservados — ${preservedKeys.join(', ')}`));
        }
    } catch (e) {
        console.warn(chalk.yellow(`   ⚠ No se pudo escribir blueprint.json: ${e.message}`));
    }
}
