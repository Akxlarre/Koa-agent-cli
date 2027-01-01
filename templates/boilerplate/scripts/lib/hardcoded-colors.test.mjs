/**
 * Pruebas de ARCH-08 y ARCH-50.
 *
 *   node --test scripts/lib/hardcoded-colors.test.mjs
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { findPaletteColors, findFixedColors, PALETTE_FAMILIES } from './hardcoded-colors.js';

const clase = (c) => `<p class="${c}">x</p>`;

describe('ARCH-08: color de la paleta de Tailwind', () => {
  test('también los grises, que son los que más se escriben', () => {
    for (const c of ['text-gray-500', 'bg-slate-50', 'border-zinc-200', 'text-neutral-950', 'bg-stone-100']) {
      assert.deepEqual(findPaletteColors(clase(c)), [c]);
    }
  });

  test('con variante, con alfa, con lado o con !important', () => {
    assert.deepEqual(findPaletteColors(clase('hover:text-red-500')), ['text-red-500']);
    assert.deepEqual(findPaletteColors(clase('bg-blue-600/80')), ['bg-blue-600']);
    assert.deepEqual(findPaletteColors(clase('border-t-gray-200')), ['border-t-gray-200']);
    assert.deepEqual(findPaletteColors(clase('fill-red-500!')), ['fill-red-500']);
    assert.deepEqual(findPaletteColors(clase('inset-ring-red-500')), ['ring-red-500']);
  });

  test('en un string del .ts es la misma clase', () => {
    assert.deepEqual(findPaletteColors("tone = computed(() => this.ok() ? 'bg-green-100' : 'bg-red-100');"),
      ['bg-green-100', 'bg-red-100']);
  });

  test('un token, un espaciado y una variable de otra librería no son colores de la paleta', () => {
    for (const s of ['text-text-muted', 'bg-surface', 'border-border-subtle', 'text-brand', 'max-w-500', 'font-black',
      'duration-200', 'grid-cols-12']) {
      assert.deepEqual(findPaletteColors(clase(s)), [], s);
    }
    assert.deepEqual(findPaletteColors('color: var(--x-zinc-500);'), []);
  });
});

describe('ARCH-50: blanco o negro opaco, y valor crudo', () => {
  test('blanco y negro opacos, uno por aparición', () => {
    assert.deepEqual(findFixedColors(clase('bg-white') + clase('bg-white text-black')), ['bg-white', 'bg-white', 'text-black']);
    assert.deepEqual(findFixedColors(clase('ring-offset-white')), ['ring-offset-white']);
  });

  test('con alfa es un velo y no cuenta; un blanco casi opaco sí', () => {
    assert.deepEqual(findFixedColors(clase('bg-black/50 text-white/90 border-white/20 bg-white/[0.08]')), []);
    assert.deepEqual(findFixedColors('<div class="absolute opacity-10 bg-white"></div>'), []);
    assert.deepEqual(findFixedColors(clase('bg-white/90 backdrop-blur-md')), ['bg-white/90']);
  });

  test('el velo se decide por atributo, no por archivo', () => {
    assert.deepEqual(findFixedColors('<i class="opacity-10 bg-white"></i><b class="bg-white">x</b>'), ['bg-white']);
    // `opacity-100` es opaco.
    assert.deepEqual(findFixedColors(clase('opacity-100 bg-white')), ['bg-white']);
  });

  test('un valor crudo entre corchetes, en cualquier notación', () => {
    for (const c of ['bg-[#ff0000]', 'text-[#fff]', 'border-[rgba(255,255,255,0.3)]', 'bg-[color:rgb(0,0,0)]',
      'text-[oklch(0.7_0.1_200)]', 'bg-[white]']) {
      assert.deepEqual(findFixedColors(clase(c)), [c]);
    }
  });

  test('un corchete con una medida o con un token no es un color crudo', () => {
    for (const c of ['w-[42px]', 'grid-cols-[1fr_auto]', 'bg-[var(--card-bg)]', 'text-(--state-error)',
      'bg-[color-mix(in_srgb,var(--ds-brand)_12%,transparent)]', 'border-current/30', 'bg-transparent']) {
      assert.deepEqual(findFixedColors(clase(c)), [], c);
    }
  });

  test('al imprimir, el papel es blanco', () => {
    assert.deepEqual(findFixedColors(clase('bg-surface print:bg-white print:text-black')), []);
  });

  test('en un comentario no cuenta', () => {
    assert.deepEqual(findFixedColors('<!-- antes: bg-white -->\n// bg-white\n/* text-black */'), []);
  });
});

/** El Tailwind del proyecto, o `null` si no está instalado (el repo del CLI no lo tiene). */
async function designSystem() {
  try {
    const require = createRequire(path.join(process.cwd(), 'package.json'));
    const { __unstable__loadDesignSystem: load } = require('tailwindcss');
    const css = fs.readFileSync(path.join(path.dirname(require.resolve('tailwindcss/package.json')), 'index.css'), 'utf-8');
    return await load(css, { base: process.cwd() });
  } catch {
    return null;
  }
}

const ds = await designSystem();

describe('contra el Tailwind instalado', { skip: ds === null && 'tailwindcss no está instalado acá' }, () => {
  const classes = ds?.getClassList().map(([name]) => name) ?? [];

  test('las familias son las de la paleta', () => {
    const real = classes.map((c) => c.match(/^bg-([a-z]+)-500$/)?.[1]).filter(Boolean);
    assert.deepEqual([...PALETTE_FAMILIES.split('|')].sort(), [...new Set(real)].sort());
  });

  test('toda utilidad que recibe un color está cubierta', () => {
    const red = classes.filter((c) => /-red-500$/.test(c));
    const white = classes.filter((c) => /-white$/.test(c));
    assert.ok(red.length > 20 && white.length > 20, 'la lista de clases vino vacía');
    assert.deepEqual(red.filter((c) => findPaletteColors(clase(c)).length === 0), []);
    assert.deepEqual(white.filter((c) => findFixedColors(clase(c)).length === 0), []);
  });

  test('ninguna clase sin color queda marcada', () => {
    const palette = new RegExp(`-(?:${PALETTE_FAMILIES})-\\d+$`);
    const plain = classes.filter((c) => !palette.test(c) && !/-(?:white|black)$/.test(c));
    assert.deepEqual(plain.filter((c) => findPaletteColors(clase(c)).length || findFixedColors(clase(c)).length), []);
  });
});
