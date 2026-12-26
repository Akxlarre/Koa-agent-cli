/**
 * Pruebas de ARCH-48.
 *
 *   node --test scripts/lib/unsafe-html.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findSanitizerBypasses } from './unsafe-html.js';

test('marcar un valor como confiable, en cualquiera de sus formas', () => {
  for (const name of ['Html', 'Style', 'Script', 'Url', 'ResourceUrl']) {
    assert.deepEqual(findSanitizerBypasses(`this.sanitizer.bypassSecurityTrust${name}(value)`), [`bypassSecurityTrust${name}`]);
  }
});

test('escribir HTML en el DOM desde TypeScript es el mismo agujero', () => {
  assert.deepEqual(findSanitizerBypasses('this.box().nativeElement.innerHTML = row.notes;'), ['innerHTML']);
  assert.deepEqual(findSanitizerBypasses('el.innerHTML += `<b>${name}</b>`;'), ['innerHTML']);
  assert.deepEqual(findSanitizerBypasses("el.insertAdjacentHTML('beforeend', html);"), ['insertAdjacentHTML']);
  assert.deepEqual(findSanitizerBypasses('ventana.document.write(html);'), ['document.write']);
  assert.deepEqual(findSanitizerBypasses("this.renderer.setProperty(el, 'innerHTML', html);"), ['innerHTML']);
  assert.deepEqual(findSanitizerBypasses('frame.srcdoc = html;'), ['srcdoc']);
});

test('srcdoc en un <iframe sandbox> sin scripts, pasa; con scripts o sin sandbox, no', () => {
  const preview = (frame) => `template: \`${frame}</iframe>\`,\nshow() { this.frame().nativeElement.srcdoc = this.html(); }`;
  assert.deepEqual(findSanitizerBypasses(preview('<iframe #frame sandbox="" title="Correo">')), []);
  assert.deepEqual(findSanitizerBypasses(preview('<iframe #frame title="Correo">')), ['srcdoc']);
  assert.deepEqual(findSanitizerBypasses(preview('<iframe #frame sandbox="allow-scripts">')), ['srcdoc']);
  // El sandbox no arregla lo demás.
  assert.deepEqual(findSanitizerBypasses(`${preview('<iframe sandbox="">')} el.innerHTML = html;`), ['innerHTML']);
});

test('una vez por cada forma, aunque se repita', () => {
  assert.deepEqual(findSanitizerBypasses('a.innerHTML = x; b.innerHTML = y;'), ['innerHTML']);
});

test('lo que no se salta nada, pasa', () => {
  for (const source of [
    'template: `<p [innerHTML]="note()"></p>`',
    "el.innerHTML = '';",
    'if (el.innerHTML === html) return;',
    'const before = el.innerHTML;',
    'el.textContent = row.notes;',
    '// nunca bypassSecurityTrustHtml',
    '/** `el.innerHTML = html` no pasa por el sanitizador. */',
  ]) {
    assert.deepEqual(findSanitizerBypasses(source), [], source);
  }
});
