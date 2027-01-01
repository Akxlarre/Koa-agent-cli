/**
 * Las migraciones de fábrica, en una base de verdad: `npm run test:sql`.
 *
 * El proyecto generado trae estos mismos tests, pero ahí los corre el usuario. Acá no los corría nadie, y
 * `historial` nació guardando filas vacías en su uso más común (HUE-094). Falla si no hay Postgres: un
 * control que se saltea solo es uno que no está.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { levantarPostgres, migrar } from '../../evals/capas/base-datos.mjs';

const SUPABASE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'templates', 'supabase');
const sql = (carpeta) => fs.readdirSync(path.join(SUPABASE, carpeta)).filter((f) => f.endsWith('.sql')).sort()
    .map((f) => path.join(SUPABASE, carpeta, f));

describe('templates/supabase contra Postgres', () => {
    let pg;
    before(async () => {
        pg = await levantarPostgres();
        assert.equal(migrar(pg, 'koa', path.join(SUPABASE, 'migrations')), null);
        const pgtap = pg.sql('koa', { texto: "SELECT count(*) FROM pg_extension WHERE extname = 'pgtap'" }).texto;
        assert.equal(pgtap, '1', 'falta pgTAP: en Debian o Ubuntu es el paquete postgresql-<versión>-pgtap');
    });
    after(() => pg?.cerrar());

    test('cada migración se puede correr dos veces', () => {
        for (const archivo of sql('migrations')) {
            const r = pg.sql('koa', { archivo });
            assert.ok(r.ok, `${path.basename(archivo)}: ${r.texto}`);
        }
    });

    for (const archivo of sql('tests/database')) {
        test(path.basename(archivo), () => {
            const { ok, texto } = pg.sql('koa', { archivo });
            const plan = Number(/^1\.\.(\d+)$/m.exec(texto)?.[1]);
            assert.ok(ok && plan > 0, texto);
            assert.doesNotMatch(texto, /^not ok/m, texto);
            assert.equal((texto.match(/^ok /gm) ?? []).length, plan, texto);
        });
    }
});
