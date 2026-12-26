/**
 * unsafe-html.js — ARCH-48: HTML o una dirección que llega al DOM sin pasar por el sanitizador.
 *
 * Angular limpia lo que entra por un binding: a `[innerHTML]` le saca los scripts, y el `[src]` de un
 * <iframe> ni siquiera acepta una variable. Se puede saltar de dos maneras, y las dos dejan que un dato
 * que guardó una persona corra como código en la sesión de otra:
 *
 *   · `bypassSecurityTrust*`, que marca un valor como confiable sin mirarlo;
 *   · escribir en el DOM desde TypeScript: `el.innerHTML = html`, `insertAdjacentHTML`, `document.write`.
 *
 * El único lugar del boilerplate que lo necesita es core/pipes/safe.pipe.ts, que antes comprueba de qué
 * sitio es la dirección. Está declarado en `sanitizer.exempt` de qa-guardrails.allowlist.json.
 *
 * `srcdoc` en un <iframe sandbox> sin `allow-scripts` pasa: ahí adentro no corre nada. Es la forma de
 * mostrar un HTML ajeno con sus estilos, como la vista previa de un correo.
 *
 * Función pura: recibe el texto y devuelve datos. El disco lo lee scripts/architect.js.
 */
import { stripComments } from './pattern-guards.js';

const BYPASSES = [
  /\b(bypassSecurityTrust(?:Html|Style|Script|Url|ResourceUrl))\b/g,
  // `el.innerHTML = ''` solo vacía el elemento.
  /\.(innerHTML|outerHTML|srcdoc)\s*\+?=(?!=)(?!\s*(?:''|""|``))/g,
  /\.setProperty\(\s*[^,]+,\s*['"`](innerHTML|outerHTML|srcdoc)['"`]/g,
  /\.(insertAdjacentHTML|createContextualFragment)\s*\(/g,
  /\b(document\.write(?:ln)?)\s*\(/g,
];

/** Todos los <iframe> del archivo tienen `sandbox` y ninguno deja correr scripts. */
function framesAreSandboxed(code) {
  const frames = code.match(/<iframe\b[^>]*>/g) ?? [];
  return frames.length > 0 && frames.every((tag) => /\bsandbox\b/.test(tag) && !/\ballow-scripts\b/.test(tag));
}

/**
 * Con qué se salta el sanitizador un archivo, sin repetir. [] si no lo hace.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function findSanitizerBypasses(source) {
  const code = stripComments(source);
  const found = new Set(BYPASSES.flatMap((re) => [...code.matchAll(re)].map((m) => m[1])));
  if (framesAreSandboxed(code)) found.delete('srcdoc');
  return [...found];
}
