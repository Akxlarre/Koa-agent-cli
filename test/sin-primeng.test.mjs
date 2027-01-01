/**
 * Koa no usa PrimeNG: ni el código, ni el CLI, ni lo que se le dice al agente. Un ejemplo que lo nombre alcanza
 * para que un proyecto lo vuelva a instalar, y compilar no lo nota.
 *
 * `node --test test/*.test.mjs`
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** La librería por su nombre, sus etiquetas, sus clases y variables, y sus directivas. */
const RASTRO = new RegExp([
    /[Pp]rime[-_ ]?(?:NG|ng|Ng)|PRIMENG|primeuix|[Pp]rime[Ii]cons/,
    /<\/?p-[a-z]/,
    /`p-[a-zA-Z]{3,}/,
    /[.'" ]p-(?:button|inputtext|select|datatable|datepicker|dialog|overlay|menu|popover|component)\b/,
    /--p-[a-z]/,
    /\bp(?:Button|InputText|Textarea|Tooltip|Template|SortableColumn|Ripple)\b/,
].map((r) => r.source).join('|'));

/** Cuentan lo que pasó. */
const HISTORIA = ['CHANGELOG.md', 'docs/auditoria/', 'docs/diseno/', 'test/sin-primeng.test.mjs'];
/** Están para los proyectos que todavía lo tienen. Cuántas líneas, así una nueva no pasa. */
const PROYECTOS_DE_ANTES = {
    'lib/config.js': 4, // la clave vieja de blueprint.json y el aviso de `--no-primeng`
    'test/argumentos.test.mjs': 1,
    'test/scaffolder.test.mjs': 4,
};

const TEXTO = /\.(?:[cm]?[jt]s|json|jsonc|md|mdc|html|s?css|sql|toml|ya?ml|sh|template|example)$|(?:^|\/)[^.\/]+$/;
const AFUERA = new Set(['.git', 'node_modules', 'tmp', 'temp', 'referencias', 'package-lock.json']);

const archivos = (dir) => fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true })
    .filter((e) => !AFUERA.has(e.name))
    .flatMap((e) => {
        const ruta = path.posix.join(dir, e.name);
        return e.isDirectory() ? archivos(ruta) : TEXTO.test(ruta) ? [ruta] : [];
    });

test('PrimeNG no vuelve al código, al CLI ni a las reglas', () => {
    const revisados = archivos('.').filter((f) => !HISTORIA.some((h) => f.startsWith(h)));
    assert.ok(revisados.length > 400, `solo encontró ${revisados.length} archivos`);

    const encontrados = [];
    for (const archivo of revisados) {
        const lineas = fs.readFileSync(path.join(RAIZ, archivo), 'utf8').split('\n')
            .flatMap((l, i) => RASTRO.test(l) ? [`${archivo}:${i + 1} ${l.trim().slice(0, 120)}`] : []);
        if (lineas.length !== (PROYECTOS_DE_ANTES[archivo] ?? 0)) encontrados.push(...lineas, `(${archivo}: ${lineas.length})`);
    }
    assert.deepEqual(encontrados, []);
});

test('el detector lo ve en cada forma en que aparecía', () => {
    for (const rastro of [
        "import { Button } from 'primeng/button';", '<p-table [value]="x">', 'Usa `p-select`', 'color: var(--p-text-color)',
        '<button pButton>', "'.p-overlay'", 'npm i @primeng/themes', 'Usa PrimeNG',
    ]) assert.match(rastro, RASTRO);
    for (const ajeno of ['class="p-4 p-px"', '<p>texto</p>', 'step-list', 'gap-p-4', '`p-4`']) assert.doesNotMatch(ajeno, RASTRO);
});
