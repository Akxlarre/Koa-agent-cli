/**
 * Un dato escrito en dos lugares termina diciendo dos cosas (INC-033).
 *
 * 32 fichas de HALLAZGOS.md decían «abierto» con la tabla en «resuelto»: un agente que abría
 * la ficha salía a arreglar algo arreglado. Y el `CLAUDE.md` que se carga en cada sesión de
 * este repo anunciaba la v6.1.0 con el blueprint en 7.2.0.
 *
 * `node --test test/hallazgos.test.mjs`
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { BLUEPRINT_VERSION } from '../lib/config.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lee = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

describe('HALLAZGOS.md dice lo mismo en la tabla y en la ficha', () => {
    const texto = lee('docs/auditoria/HALLAZGOS.md');
    // «resueltos» vale en la ficha que cierra varios.
    const palabra = (s) => /^(abierto|en análisis|aceptado|resuelto|descartado)/.exec(s.trim())?.[1];
    const tabla = new Map([...texto.matchAll(/^\| `([A-Z]{3}-\d{3})` \|.*\| ((?:[^|\\]|\\.)*) \|$/gm)].map((m) => [m[1], palabra(m[2])]));
    const fichas = texto.split(/^(?=## [A-Z]{3}-\d{3})/m).slice(1)
        .map((f) => [/^## ([A-Z]{3}-\d{3})/.exec(f)[1], /^\*\*Estado:\*\* (.+)$/m.exec(f)?.[1]])
        .filter(([, estado]) => estado);

    test('la tabla y las fichas se pudieron leer', () => {
        assert.ok(tabla.size > 150, `solo ${tabla.size} filas`);
        assert.ok(fichas.length > 100, `solo ${fichas.length} fichas`);
        assert.deepEqual([...tabla].filter(([, e]) => !e).map(([id]) => id), [], 'estado fuera de los cinco declarados');
    });

    test('ninguna ficha contradice a la tabla', () => {
        const mal = fichas.filter(([id, e]) => palabra(e) !== tabla.get(id)).map(([id, e]) => `${id}: ficha «${e}», tabla «${tabla.get(id)}»`);
        assert.deepEqual(mal, []);
    });
});

test('el CLAUDE.md de este repo nombra la versión que se publica', () => {
    assert.equal(/Blueprint v(\d+\.\d+\.\d+)/.exec(lee('CLAUDE.md'))?.[1], BLUEPRINT_VERSION);
});
