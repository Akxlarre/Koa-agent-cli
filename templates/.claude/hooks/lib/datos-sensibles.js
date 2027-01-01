/**
 * lib/datos-sensibles.js — Qué no puede viajar en las notas que se comparten por git
 *
 * `context/learnings.md` y `context/decisions/` se commitean (HUE-090). Son prosa, y en prosa
 * es donde alguien pega el correo de un cliente o el token con el que probó una API. Lo que
 * entra al historial no sale borrando la línea.
 *
 * Lo usan `commit-guard` (COMMIT-04, antes de que el commit exista) y, con `createRequire`,
 * `scripts/architect.js` (ARCH-36, que también mira lo que commitea una persona).
 *
 * Detecta por forma. El nombre de una persona, el de un cliente o un dato de negocio no tienen
 * forma: eso lo cuida quien escribe. Devuelve la línea y el tipo, nunca el valor.
 */

/** Las notas que se comparten, y las demás de `context/` si alguien las suma. */
const esNotaCompartida = (rel) => /^context\/.+\.(?:md|txt)$/i.test(rel.replace(/\\/g, '/'));

const CREDENCIALES = [
  ['una clave privada', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
  ['un token de GitHub', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/],
  ['una clave de AWS', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['una clave de Google', /\bAIza[\w-]{35}/],
  ['un token de Slack', /\bxox[abeoprs]-[\w-]{10,}/],
  ['una clave secreta de API', /\b(?:sk|rk)[-_](?:live|test|proj|ant|or)[-_][\w-]{16,}/],
  ['una clave de servidor de Supabase', /\bsb_secret_[\w-]{20,}/],
  ['un token JWT', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/],
  ['una conexión con usuario y contraseña', /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@<>[\]{}]+:[^\s/@<>[\]{}$]+@/i],
];

/** Dominios reservados para ejemplos (RFC 2606) y los que usan las plantillas. */
const DE_EJEMPLO = /@(?:[\w-]+\.)*(?:example|ejemplo)\.[a-z]+$|@(?:[\w-]+\.)*(?:test|local|localhost|invalid|example)$/i;
const CORREO = /[\w.%+-]+@(?:[\w-]+\.)+[a-z]{2,}/gi;
const DEL_SISTEMA = /^(?:git@|no-?reply@)/i;
/** Con «+» y de 9 a 15 dígitos. Sin el prefijo, un monto o un ID se leería como teléfono. */
const TELEFONO = /(?<![\w+])\+\d(?:[ .()-]{0,2}\d){8,14}(?!\w)/;
/** RUT: 12.345.678-9. Los puntos y el dígito verificador no dejan confundirlo con un número. */
const RUT = /\b\d{1,2}\.\d{3}\.\d{3}-[\dkK]\b/;

/**
 * @param {string[]} lineas
 * @returns {{ linea: number, tipo: string, credencial: boolean }[]} uno por línea y tipo, sin el valor
 */
function hallar(lineas) {
  const hallazgos = [];
  lineas.forEach((texto, i) => {
    const agregar = (tipo, credencial) => hallazgos.push({ linea: i + 1, tipo, credencial });
    const clave = CREDENCIALES.find(([, re]) => re.test(texto));
    if (clave) return agregar(clave[0], true);
    if ((texto.match(CORREO) || []).some((c) => !DE_EJEMPLO.test(c) && !DEL_SISTEMA.test(c))) agregar('un correo', false);
    if (TELEFONO.test(texto)) agregar('un teléfono', false);
    if (RUT.test(texto)) agregar('un RUT', false);
  });
  return hallazgos;
}

module.exports = { esNotaCompartida, hallar };
