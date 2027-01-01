/**
 * Los cuatro chicos de ADR-006 §5 — donde el generador se contradice a sí mismo.
 *
 * No son un bug cada uno: son cuatro sitios donde el CLI dice una cosa y hace
 * otra, y ninguno falla al hacerlo.
 *
 * `node --test test/*.test.mjs`
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateProjectName, ANGULAR_MAJOR } from '../lib/config.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

describe('INC-012 — los nombres reservados de Windows se rechazan SIEMPRE', () => {
    // Se validaban solo `process.platform === 'win32'`. Un proyecto llamado `aux`
    // generado en Linux se crea sin problema y revienta al clonarlo en la máquina
    // del compañero, que es donde el error ya no tiene arreglo barato.
    const reservados = ['con', 'prn', 'aux', 'nul', 'com1', 'com9', 'lpt1', 'lpt9'];

    for (const nombre of reservados) {
        test(`${nombre} se rechaza corriendo en ${process.platform}`, () => {
            const r = validateProjectName(nombre);
            assert.equal(r.ok, false);
            assert.match(r.reason, /reservado en Windows/);
        });
    }

    test('el chequeo no depende de la plataforma', () => {
        const src = leer('lib/config.js');
        const linea = src.split('\n').find((l) => l.includes('windowsReserved.has(lower)'));
        assert.ok(linea, 'no se encontró el chequeo');
        assert.ok(!linea.includes('win32'),
            'el nombre viaja con el repo; la plataforma de quien lo generó, no');
    });

    test('y no se lleva puesto un nombre legítimo', () => {
        for (const nombre of ['mi-app', 'console', 'auxiliar', 'com', 'lpt']) {
            assert.equal(validateProjectName(nombre).ok, true, nombre);
        }
    });
});

describe('INC-018 — el CLI cumple su propia regla sobre @latest', () => {
    // `lib/config.js` prohíbe `@angular/cli@latest` con tres párrafos, y el
    // .mcp.json que el CLI reparte lo usaba.
    const mcp = leer('templates/.mcp.json');

    test('el servidor MCP de Angular no usa @latest', () => {
        assert.ok(!/["@]angular\/cli@latest/.test(mcp),
            'es exactamente lo que lib/config.js prohíbe con más énfasis que ninguna otra cosa');
    });

    test('sale de la misma constante que usa ng new', () => {
        assert.match(mcp, /@angular\/cli@\{\{ANGULAR_MAJOR\}\}/,
            'hardcodear el número lo deja divergir de ANGULAR_MAJOR en silencio');
    });

    test('el scaffolder sustituye la variable en .mcp.json', () => {
        const scaffolder = leer('lib/scaffolder.js');
        assert.match(scaffolder, /injectVars\(path\.join\(targetDir, '\.mcp\.json'\)/,
            'una variable en un archivo que nadie procesa queda literal en el proyecto');
        assert.match(scaffolder, /ANGULAR_MAJOR/);
    });

    test('ANGULAR_MAJOR es un número, no una etiqueta móvil', () => {
        assert.equal(typeof ANGULAR_MAJOR, 'number');
    });
});

describe('HUE-077 — las skills encuentran los servidores MCP que usan', () => {
    // `/verify` pedía el de Playwright y Koa no lo repartía: había que configurarlo a mano.
    const { mcpServers } = JSON.parse(leer('templates/.mcp.json'));

    test('cada uno que nombra una skill o un agente está en .mcp.json', () => {
        const nombrados = ['skills', 'agents'].flatMap((d) => fs.readdirSync(path.join(RAIZ, 'templates', '.claude', d), { recursive: true })
            .filter((f) => f.endsWith('.md'))
            .flatMap((f) => [...leer(path.join('templates', '.claude', d, f)).matchAll(/\bmcp__(\w+?)__/g)].map((m) => m[1])));
        assert.ok(nombrados.includes('playwright'), 'el detector no encuentra el de /verify');
        assert.deepEqual(nombrados.filter((s) => !(s in mcpServers)), []);
    });

    test('el comando que da /verify instala el mismo, en la versión con la que se probó la skill', () => {
        const { command, args } = mcpServers.playwright;
        assert.match(args.join(' '), /@playwright\/mcp@\d+\.\d+\.\d+ --isolated$/, 'los controles van por nombre de herramienta: con @latest, una que cambie de nombre los esquiva');
        assert.ok(leer('templates/.claude/skills/verify/SKILL.md').includes(`playwright -- ${command} ${args.join(' ')}\n`));
    });
});

test('HUE-078 — el agente sabe cuándo no corre ningún hook, y que tiene que decirlo', () => {
    // Claude Code lee settings.json solo de la carpeta donde está abierto. Desde `src/` llega CLAUDE.md y no corre ninguno.
    // La señal es que falte settings.json. Otras dos parecen servir y dan falsas alarmas, porque ahí los hooks sí corren: un
    // subagente no recibe el bloque de Session Start, y en un worktree la ruta del CLAUDE.md es la del checkout original.
    assert.match(leer('templates/.claude/CLAUDE.md'), /directorio de trabajo principal\s+no tiene `\.claude\/settings\.json`[\s\S]{0,200}Díselo a la persona/);
});

describe('INC-011 — bin/index.js cabe en su propio techo', () => {
    // El techo lo declara .claude/rules/cli-architecture.md, que escribió este
    // mismo repo sobre sí mismo. Tenía 169 líneas.
    const TECHO = 150;

    test(`bin/index.js ≤ ${TECHO} líneas`, () => {
        const lineas = leer('bin/index.js').split('\n').length;
        assert.ok(lineas <= TECHO, `${lineas} líneas: extraé a lib/, o cambiá la regla a propósito`);
    });

    test('el techo del test es el que declara la regla', () => {
        // Si alguien sube el número en la regla y no acá, este test miente.
        assert.match(leer('.claude/rules/cli-architecture.md'), new RegExp(`~?${TECHO} líneas`));
    });

    test('bin/index.js ya no arma prompts: eso es de lib/prompts.js', () => {
        assert.ok(!leer('bin/index.js').includes("from 'inquirer'"),
            'el entry point orquesta; de dónde salen las respuestas es otra decisión');
    });
});

describe('INC-013 — la corrección del singular existe en los dos modos', () => {
    // El docblock de `deriveSingular` se defendía con «el usuario siempre puede
    // corregir en el prompt interactivo». En modo no-interactivo no hay prompt:
    // `categories` salía como `Categorie` en siete archivos, sin recurso.
    const gen = leer('lib/generator.js');

    test('parseFeatureArgs acepta --singular', () => {
        assert.match(gen, /args\[i\] === '--singular'/);
    });

    test('valida que sea PascalCase', () => {
        assert.match(gen, /--singular inválido/);
    });

    test('y cuando no se pasa, dice qué nombre derivó', () => {
        assert.match(gen, /Modelo derivado del plural/);
        assert.match(gen, /--singular <Nombre>/);
    });

    test('el docblock ya no promete una corrección que no existía', () => {
        const doc = gen.slice(gen.indexOf('Deriva el singular'), gen.indexOf('function deriveSingular'));
        assert.ok(!/el prompt permite corregirlo/.test(doc),
            'esa era la mitigación que el modo no-interactivo no tenía');
    });
});

describe('INC-015 — la capa de asignaciones tiene por dónde invocarse', () => {
    // `sdd/SKILL.md` la instruye tres veces y `/assign-claim` manda correr
    // `npm run assignments:sync`. Ese script no existía en ningún proyecto
    // generado: el único camino de escritura de la capa no se podía recorrer.
    const scaffolder = leer('lib/scaffolder.js');

    for (const script of ['assignments:audit', 'assignments:sync']) {
        test(`el scaffolder escribe ${script}`, () => {
            assert.match(scaffolder, new RegExp(`'${script}':\\s*'node scripts/`));
        });
    }

    test('y los scripts que apuntan existen en el payload', () => {
        for (const f of ['assignments-audit.js', 'assignments-sync.js']) {
            assert.ok(fs.existsSync(path.join(RAIZ, 'templates', 'boilerplate', 'scripts', f)), f);
        }
    });

    test('los comandos que los mandan correr siguen nombrándolos igual', () => {
        // Si alguien renombra el npm script y no el comando, la ruta se vuelve a
        // romper exactamente como estaba.
        const claim = leer('templates/.claude/commands/assign-claim.md');
        assert.match(claim, /assignments:sync/);
        assert.match(scaffolder, /'assignments:sync'/);
    });
});
