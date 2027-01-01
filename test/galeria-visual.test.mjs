/**
 * Lo que `npm run test:visual` no puede notar solo: una pieza que nadie puso en la galería, o una
 * animación que nadie mide. Sin esto, agregar una pieza la dejaría afuera en silencio.
 *
 * `node --test test/*.test.mjs`
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(RAIZ, 'templates', 'boilerplate', 'src', 'app');
const VISUAL = path.join(RAIZ, 'test', 'visual');
const leer = (...ruta) => fs.readFileSync(path.join(...ruta), 'utf8');
const galeria = fs.readdirSync(path.join(VISUAL, 'galeria')).map((f) => leer(VISUAL, 'galeria', f)).join('\n');

test('cada pieza de shared/components está en la galería', () => {
    const piezas = fs.readdirSync(path.join(APP, 'shared', 'components'), { withFileTypes: true })
        .filter((d) => d.isDirectory()).map((d) => d.name);
    assert.ok(piezas.length > 15, 'no encontró las piezas');
    assert.deepEqual(piezas.filter((p) => !new RegExp(`<app-${p}[\\s>]`).test(galeria)), []);
});

test('cada directiva que anima está en la galería', () => {
    const dir = path.join(APP, 'core', 'directives');
    const animan = fs.readdirSync(dir)
        .filter((f) => f.endsWith('.directive.ts') && leer(dir, f).includes('GsapAnimationsService'))
        .map((f) => leer(dir, f).match(/selector:\s*'\[(\w+)\]'/)[1]);
    assert.ok(animan.length > 4, 'no encontró las directivas');
    assert.deepEqual(animan.filter((d) => !galeria.includes(d)), []);
});

test('la galería no usa la librería por su cuenta: tiene que sobrevivir a cambiarla', () => {
    assert.doesNotMatch(galeria, /from '(primeng|gsap)|<p-/);
});

test('cada captura y cada curva guardada la usa alguna prueba', () => {
    const specs = fs.readdirSync(VISUAL).filter((f) => f.endsWith('.spec.ts')).map((f) => leer(VISUAL, f)).join('\n');
    const capturas = fs.readdirSync(path.join(VISUAL, 'referencias')).filter((f) => f.endsWith('.png'));
    assert.ok(capturas.length > 100, 'faltan las referencias');
    const sueltas = capturas.filter((f) => {
        const nombre = f.replace(/-(celular|escritorio)-(light|dark)\.png$/, '');
        const abierta = nombre.replace(/^abierta-/, '');
        return abierta !== nombre
            ? !new RegExp(`['\\s]${abierta}'?: \\{`).test(specs)
            : !galeria.includes(`data-pieza="${nombre}"`) && !/^tabs-(line|segmented|pill)$/.test(nombre);
    });
    assert.deepEqual(sueltas, []);
});
