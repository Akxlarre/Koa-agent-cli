/**
 * Los brazos del eval: el proyecto completo y el mismo proyecto sin una capa.
 *
 * Cada brazo edita una copia. `cambiar()` exige que el texto esté: si alguien renombra algo en el
 * harness, el brazo falla en vez de comparar dos proyectos iguales. `test/eval-capas.test.mjs`
 * lo comprueba sin gastar una sola llamada al modelo.
 */
import fs from 'node:fs';
import path from 'node:path';

function cambiar(dir, rel, de, a) {
    const archivo = path.join(dir, rel);
    const texto = fs.readFileSync(archivo, 'utf8');
    const veces = de instanceof RegExp ? (texto.match(de) || []).length : texto.split(de).length - 1;
    if (veces === 0) throw new Error(`${rel}: ya no dice ${de}. El brazo no quitaría nada.`);
    fs.writeFileSync(archivo, texto.replace(de, a));
}

/** Las reglas que un hook o el linter ya hacen cumplir, según su propio frontmatter. */
export function reglasMecanizadas(dir) {
    const carpeta = path.join(dir, '.claude', 'rules');
    return fs.readdirSync(carpeta)
        .filter((f) => /^enforcement:\s*mecanizada/m.test(fs.readFileSync(path.join(carpeta, f), 'utf8')));
}

export const BRAZOS = {
    completo: {
        que: 'el proyecto tal como lo genera el CLI',
        quitar() {},
    },

    'sin-indices': {
        que: 'sin índices inyectados al abrir ni Discovery Gate; los índices siguen en `indices/`',
        quitar(dir) {
            cambiar(dir, '.claude/hooks/session-start.js', /const CORE_INDICES = \[[^\]]+\];/, 'const CORE_INDICES = [];');
            cambiar(dir, '.claude/hooks/pre-write-guard.js', 'if (!descubrioIndices) {', 'if (false) {');
            cambiar(dir, '.claude/CLAUDE.md', /^- \*\*Session Start\*\*.*\n/m, '');
            cambiar(dir, '.claude/CLAUDE.md', /^- \*\*Discovery Gate\*\*.*\n/m, '');
            cambiar(dir, '.claude/CLAUDE.md', /^1\. \*\*DESCUBRIR\*\*.*$/m,
                '1. **DESCUBRIR** — Mira qué existe antes de escribir. Lee `context/domain.md` si necesitas el vocabulario del negocio.');
        },
    },

    'sin-reglas': {
        que: 'sin el texto de las reglas mecanizadas; los hooks y el linter que las hacen cumplir quedan',
        quitar(dir) {
            const reglas = reglasMecanizadas(dir);
            if (reglas.length === 0) throw new Error('ninguna regla dice `enforcement: mecanizada`');
            for (const r of reglas) fs.rmSync(path.join(dir, '.claude', 'rules', r));
            // Y sus nombres en CLAUDE.md, si los nombra: no hay que mandar al agente a un archivo que no está.
            const nombres = reglas.map((r) => r.replace(/\.md$/, '')).join('|');
            const indice = path.join(dir, '.claude', 'CLAUDE.md');
            fs.writeFileSync(indice, fs.readFileSync(indice, 'utf8').replace(new RegExp(`(?:, )?\`(?:${nombres})\``, 'g'), ''));
        },
    },

    'sin-koa': {
        que: 'control: solo el código Angular, sin `.claude/`, `CLAUDE.md`, `AGENTS.md`, las reglas para Copilot, índices ni docs',
        quitar(dir) {
            for (const r of ['.claude', '.mcp.json', 'CLAUDE.md', 'AGENTS.md', '.github', 'indices', 'docs', 'context']) {
                fs.rmSync(path.join(dir, r), { recursive: true, force: true });
            }
        },
    },
};
