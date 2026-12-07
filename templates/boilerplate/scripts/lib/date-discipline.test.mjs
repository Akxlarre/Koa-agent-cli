/**
 * Pruebas de ARCH-32 / ARCH-33.
 *
 *   node --test scripts/lib/date-discipline.test.mjs
 *
 * Lo que se prueba es que la regla DETECTE cada forma de convertir un instante en día
 * sin la zona del negocio, y que NO marque lo que se le parece y está bien (un instante
 * completo, una duración, una unión de tipos).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  findCodeDateViolations,
  findSqlDateViolations,
  findTemplateDateViolations,
  fixHint,
  isAllowed,
  isDateDisciplineExempt,
  validateAllowlist,
} from './date-discipline.js';

const FACADE = 'src/app/core/facades/example.facade.ts';
const kinds = (content, file = FACADE) => findCodeDateViolations(content, file).map((v) => v.kind);
const tplKinds = (content) => findTemplateDateViolations(content).map((v) => v.kind);
const sqlKinds = (sql) => findSqlDateViolations(sql).map((v) => v.kind);

describe('ARCH-32 — código', () => {
  test('toISOString().slice(0, 10) detectado', () => {
    assert.ok(kinds(`const hoy = new Date().toISOString().slice(0, 10);`).includes('utc-slice'));
  });

  test("toISOString().split('T')[0] detectado", () => {
    assert.ok(kinds(`const hoy = d.toISOString().split('T')[0];`).includes('utc-slice'));
  });

  test('toISOString() completo (un instante) NO marcado', () => {
    assert.deepEqual(kinds(`const at = new Date().toISOString();`), []);
  });

  test("new Date('YYYY-MM-DD') detectado: es la medianoche UTC, otro día en América", () => {
    assert.ok(kinds(`const d = new Date('2026-10-06');`).includes('date-only-parse'));
    assert.ok(kinds('const d = new Date(`2026-10-06`);').includes('date-only-parse'));
  });

  test('new Date() de un instante completo NO marcado', () => {
    assert.deepEqual(kinds(`const d = new Date('2026-10-06T12:00:00Z');`), []);
    assert.deepEqual(kinds(`const d = new Date(row.created_at);`), []);
  });

  test('rango de día sin zona detectado (las dos puntas)', () => {
    const hits = kinds('q.gte("paid_at", `${dia}T00:00:00`).lte("paid_at", `${dia}T23:59:59`)');
    assert.equal(hits.filter((k) => k === 'naive-time-suffix').length, 2);
  });

  test("mediodía local ('T12:00:00') detectado", () => {
    assert.ok(kinds(`const d = new Date(iso + 'T12:00:00');`).includes('naive-time-suffix'));
  });

  test('hora con Z u offset interpolado NO marcada', () => {
    assert.deepEqual(kinds('const s = `${dia}T00:00:00Z`;'), []);
    assert.deepEqual(kinds('const s = `${dia}T00:00:00${offset}`;'), []);
  });

  test('toLocaleDateString sin timeZone detectado; con timeZone, no', () => {
    assert.ok(kinds(`d.toLocaleDateString('es', { day: '2-digit' })`).includes('format-no-zone'));
    assert.deepEqual(kinds(`d.toLocaleDateString('es', { timeZone: tz, day: '2-digit' })`), []);
  });

  test('Intl.DateTimeFormat sin timeZone detectado; con timeZone en varias líneas, no', () => {
    assert.ok(kinds(`new Intl.DateTimeFormat('es', { month: 'long' }).format(d)`).includes('format-no-zone'));
    assert.deepEqual(kinds(`new Intl.DateTimeFormat('es', {\n  month: 'long',\n  timeZone: tz,\n}).format(d)`), []);
  });

  test('toLocaleString de un número NO marcado; de una fecha, sí', () => {
    assert.deepEqual(kinds(`total.toLocaleString('es')`), []);
    assert.ok(kinds(`x.toLocaleString('es', { hour: '2-digit' })`).includes('format-no-zone'));
    assert.ok(kinds(`new Date(row.created_at).toLocaleString('es')`).includes('format-no-zone'));
  });

  test('getters/setters locales detectados', () => {
    assert.ok(kinds(`const y = d.getFullYear();`).includes('local-date-parts'));
    assert.equal(kinds(`d.setDate(d.getDate() + 1);`).length, 2);
    assert.ok(kinds(`const t = new Date().toTimeString();`).includes('local-date-parts'));
  });

  test('getTime(), Date.now() y getters UTC NO marcados', () => {
    assert.deepEqual(kinds(`const ms = d.getTime() - Date.now();`), []);
    assert.deepEqual(kinds(`const w = d.getUTCDay();`), []);
  });

  test('restar instantes y dividir por un día detectado', () => {
    assert.ok(kinds(`const dias = Math.ceil((exp.getTime() - Date.now()) / 86_400_000);`).includes('ms-day-diff'));
    assert.ok(kinds(`const dias = Math.floor(diffMs / (1000 * 60 * 60 * 24));`).includes('ms-day-diff'));
  });

  test('multiplicar por un día (restar una duración) NO marcado', () => {
    assert.deepEqual(kinds(`const t = Date.now() - 60 * 86_400_000;`), []);
  });

  test('un patrón dentro de un comentario NO es una violación', () => {
    assert.deepEqual(kinds(`// antes: new Date().toISOString().slice(0, 10)`), []);
    assert.deepEqual(kinds(`/**\n * d.getFullYear()\n */\nconst a = 1;`), []);
  });

  test('la línea reportada no se mueve por los comentarios', () => {
    assert.equal(findCodeDateViolations(`/* uno\n dos */\nconst y = d.getFullYear();`, FACADE)[0].line, 3);
  });

  test('la util y los specs están exentos; un facade cualquiera, no', () => {
    assert.ok(isDateDisciplineExempt('src/app/core/utils/app-time.utils.ts'));
    assert.ok(isDateDisciplineExempt('src/app/core/facades/x.facade.spec.ts'));
    assert.ok(!isDateDisciplineExempt(FACADE));
    assert.deepEqual(kinds(`d.getFullYear()`, 'src/app/core/utils/app-time.utils.ts'), []);
  });

  test('el mensaje nombra la función y la util', () => {
    assert.match(fixHint('utc-slice'), /todayIso\(\).*app-time\.utils\.ts/);
  });
});

describe('ARCH-32 — templates', () => {
  test("pipe date detectado", () => {
    assert.ok(tplKinds(`<td>{{ pago.fecha | date }}</td>`).includes('angular-date-pipe'));
    assert.ok(tplKinds(`<span>{{ row.createdAt | date: 'dd/MM/yyyy' }}</span>`).includes('angular-date-pipe'));
  });

  test('pipe appDate NO marcado', () => {
    assert.deepEqual(tplKinds(`{{ row.createdAt | appDate }}`), []);
  });

  test('slice: 0 : 10 detectado, con y sin espacios', () => {
    assert.ok(tplKinds(`{{ doc.createdAt | slice: 0 : 10 }}`).includes('slice-pipe'));
    assert.ok(tplKinds(`{{ x.at | slice:0:10 }}`).includes('slice-pipe'));
  });

  test('slice de otro largo NO marcado', () => {
    assert.deepEqual(tplKinds(`{{ nombre | slice: 0 : 20 }}`), []);
  });

  test('un pipe comentado en HTML NO marcado', () => {
    assert.deepEqual(tplKinds(`<!-- {{ x | date }} -->`), []);
  });

  test('el mensaje de slice-pipe nombra appDate', () => {
    assert.match(fixHint('slice-pipe'), /appDate/);
  });
});

describe('ARCH-33 — migraciones', () => {
  test('CURRENT_DATE detectado', () => {
    assert.ok(sqlKinds(`WHERE end_date < CURRENT_DATE;`).includes('current-date'));
  });

  test('now()::date y (now())::date detectados', () => {
    assert.ok(sqlKinds(`SELECT now()::date;`).includes('now-cast-date'));
    assert.ok(sqlKinds(`SELECT (now())::date;`).includes('now-cast-date'));
  });

  test('conversión explícita con AT TIME ZONE NO marcada', () => {
    assert.deepEqual(sqlKinds(`SELECT (now() AT TIME ZONE 'Europe/Madrid')::date;`), []);
  });

  test('LOCALTIMESTAMP detectado', () => {
    assert.ok(sqlKinds(`SELECT LOCALTIMESTAMP;`).includes('local-timestamp'));
  });

  test('columna o cast timestamp sin zona detectado', () => {
    assert.ok(sqlKinds(`ALTER TABLE t ADD COLUMN at TIMESTAMP NOT NULL;`).includes('timestamp-without-zone'));
    assert.ok(sqlKinds(`SELECT x::timestamp;`).includes('timestamp-without-zone'));
  });

  test('timestamptz y timestamp with time zone NO marcados', () => {
    assert.deepEqual(sqlKinds(`ALTER TABLE t ADD COLUMN at TIMESTAMPTZ;`), []);
    assert.deepEqual(sqlKinds(`ADD COLUMN at timestamp with time zone;`), []);
  });

  test('en un comentario SQL NO marcado', () => {
    assert.deepEqual(sqlKinds(`-- antes usaba CURRENT_DATE\nSELECT 1;`), []);
  });
});

describe('allowlist', () => {
  test('una entrada completa no reporta problemas', () => {
    assert.deepEqual(
      validateAllowlist([{ file: FACADE, kind: 'ms-day-diff', reason: 'Mide cuánto falta para expires_at: una duración, no un día.' }]),
      [],
    );
  });

  test('sin justificación, o con un tipo desconocido, reporta problema', () => {
    assert.equal(validateAllowlist([{ file: FACADE, kind: 'utc-slice', reason: '' }]).length, 1);
    assert.equal(validateAllowlist([{ file: FACADE, kind: 'otro', reason: 'x'.repeat(30) }]).length, 1);
  });

  test('acepta tipos SQL', () => {
    assert.deepEqual(validateAllowlist([{ file: 'supabase/migrations/x.sql', kind: 'current-date', reason: 'x'.repeat(30) }]), []);
  });

  test('isAllowed exige archivo Y tipo', () => {
    const entries = [{ file: FACADE, kind: 'utc-slice' }];
    assert.ok(isAllowed(entries, FACADE, 'utc-slice'));
    assert.ok(!isAllowed(entries, FACADE, 'format-no-zone'));
  });
});
