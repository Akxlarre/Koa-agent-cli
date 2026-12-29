/**
 * Compila los ejemplos que el proyecto generado le da al agente: skills, reglas, índices, README y los
 * `@example` del código. Uno con un componente o un input que ya no existe se copia igual, y el error
 * aparece después, en otra pantalla.
 *
 * Cada ejemplo va en un componente suelto donde todo miembro es `any`: lo único que puede fallar es la
 * plantilla. Los `app-*` que no existen se ignoran, son nombres de ejemplo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CARPETA = path.join('tmp', 'ejemplos-docs');
/** Piden una librería que el proyecto no instala. */
const SIN_DEPENDENCIA = /^primeng-(chart|editor)\.d\.ts$/;

const archivos = (dir) => !fs.existsSync(dir) ? [] : fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => e.isDirectory() ? archivos(path.join(dir, e.name)) : [path.join(dir, e.name)]);

const lineaDe = (texto, indice) => texto.slice(0, indice).split('\n').length;

/** Los bloques `html` y los `template:` de un .md, con la línea donde empiezan. */
function deMarkdown(texto) {
    return [...texto.matchAll(/```(html|typescript|ts)\n([\s\S]*?)```/g)].flatMap((bloque) => {
        const [, lenguaje, codigo] = bloque;
        const inicio = lineaDe(texto, bloque.index) + 1;
        if (lenguaje === 'html') return [{ html: codigo, linea: inicio }];
        return [...codigo.matchAll(/template:\s*`([\s\S]*?)`/g)]
            .map((t) => ({ html: t[1], linea: inicio + lineaDe(codigo, t.index) - 1 }));
    });
}

/** Los `@example` de un JSDoc que son HTML. */
function deJsdoc(texto) {
    return [...texto.matchAll(/\/\*\*([\s\S]*?)\*\//g)].flatMap((comentario) => {
        const doc = comentario[1].replace(/^[ \t]*\* ?/gm, '');
        return [...doc.matchAll(/@example([\s\S]*?)(?=\n@|$)/g)]
            .map((e) => ({
                html: e[1].replace(/```\w*/g, ''),
                linea: lineaDe(texto, comentario.index) + lineaDe(doc, e.index) - 1,
            }))
            .filter(({ html }) => /^\s*(<!--[\s\S]*?-->\s*)*</.test(html));
    });
}

/** Todo lo que un ejemplo puede usar: las piezas del proyecto y PrimeNG. `[clase, archivo]` */
function importables(proyecto) {
    const propias = archivos(path.join(proyecto, 'src', 'app'))
        .filter((f) => /[\\/](core|shared)[\\/].*\.(component|directive|pipe)\.ts$/.test(f))
        .flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/@(?:Component|Directive|Pipe)\([\s\S]*?export class (\w+)/g)]
            .map((m) => [m[1], path.relative(path.join(proyecto, CARPETA), f).split(path.sep).join('/').replace(/\.ts$/, '')]));

    const tipos = path.join(proyecto, 'node_modules', 'primeng', 'types');
    const primeng = fs.readdirSync(tipos)
        .filter((f) => f.endsWith('.d.ts') && !SIN_DEPENDENCIA.test(f))
        .flatMap((f) => {
            const modulo = fs.readFileSync(path.join(tipos, f), 'utf8').match(/declare class (\w+Module)\b/);
            return modulo ? [[modulo[1], `primeng/${f.replace(/^primeng-|\.d\.ts$/g, '')}`]] : [];
        });
    return { propias, primeng };
}

/** @returns {{ revisados: number, errores: string[] }} Los errores, como `archivo:línea mensaje`. */
export function revisarEjemplos(proyecto) {
    const docs = ['.claude', 'docs', 'indices', path.join('src', 'app'), path.join('src', 'styles')]
        .flatMap((dir) => archivos(path.join(proyecto, dir)))
        .concat(path.join(proyecto, 'AGENTS.md'));
    const ejemplos = docs.flatMap((archivo) => {
        const leer = archivo.endsWith('.md') ? deMarkdown : /(?<!\.spec)\.ts$/.test(archivo) ? deJsdoc : null;
        return (leer?.(fs.readFileSync(archivo, 'utf8')) ?? []).map((e) => ({ ...e, archivo }));
    }).filter(({ html }) => /<(p|app)-|\sp[A-Z]\w+|\[?app[A-Z]/.test(html));

    const { propias, primeng } = importables(proyecto);
    const clases = [...primeng, ...propias];
    const cabecera = [
        `import { ChangeDetectionStrategy, Component } from '@angular/core';`,
        `import { CommonModule } from '@angular/common';`,
        `import { FormsModule, ReactiveFormsModule } from '@angular/forms';`,
        `import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';`,
        ...clases.map(([clase, desde]) => `import { ${clase} } from '${desde}';`),
        `const imports = [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, RouterLinkActive, RouterOutlet, ${clases.map(([c]) => c).join(', ')}] as const;`,
    ].join('\n');

    const destino = path.join(proyecto, CARPETA);
    fs.mkdirSync(destino, { recursive: true });
    ejemplos.forEach(({ html }, i) => {
        fs.writeFileSync(path.join(destino, `e${i}.html`), html);
        fs.writeFileSync(path.join(destino, `e${i}.ts`), `${cabecera}
@Component({ selector: 'app-ejemplo-${i}', changeDetection: ChangeDetectionStrategy.OnPush, imports: [imports], templateUrl: './e${i}.html' })
export class Ejemplo${i} { [miembro: string]: any }
`);
    });
    fs.writeFileSync(path.join(destino, 'tsconfig.json'), JSON.stringify({
        extends: '../../tsconfig.app.json', include: [], files: ejemplos.map((_, i) => `e${i}.ts`),
    }));

    const r = spawnSync('npx', ['ngc', '-p', path.join(CARPETA, 'tsconfig.json'), '--noEmit'], {
        cwd: proyecto, encoding: 'utf8', maxBuffer: 1e9, timeout: 3 * 60 * 1000,
    });
    const salida = `${r.stdout}${r.stderr}`.replace(/\x1b\[[0-9;]*m/g, '');
    const conocidos = new Set(propias.flatMap(([, f]) => {
        const texto = fs.readFileSync(path.join(destino, `${f}.ts`), 'utf8');
        return [...texto.matchAll(/selector:\s*['"](app-[\w-]+)['"]/g)].map((m) => m[1]);
    }));
    const errores = new Set();
    for (const [, i, linea, codigo, mensaje] of salida.matchAll(/e(\d+)\.html:(\d+):\d+ - (?:error|warning) ([\w-]+):? ([^\n]*)/g)) {
        if (/^TS/.test(codigo)) continue;
        const inventado = mensaje.match(/'(app-[\w-]+)'/)?.[1];
        if (inventado && !conocidos.has(inventado)) continue;
        const { archivo, linea: base } = ejemplos[i];
        errores.add(`${path.relative(proyecto, archivo)}:${base + Number(linea) - 1} ${codigo} ${mensaje}`);
    }
    // Un error fuera de las plantillas (un import que no resuelve) dejaría todo sin revisar.
    const ajeno = salida.match(/^.*\.ts:\d+:\d+ - error (?!TS7053|TS4111).*$/m);
    if (ajeno) errores.add(`no se pudieron revisar: ${ajeno[0]}`);
    return { revisados: ejemplos.length, errores: [...errores] };
}
