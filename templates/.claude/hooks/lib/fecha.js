/**
 * lib/fecha.js — Qué día es hoy para quien trabaja en el proyecto
 *
 * `toISOString()` da el día en UTC: en América, desde las 18:00–21:00 ya es mañana. Un hotfix cerrado
 * el martes a la noche quedaba fechado el miércoles (HUE-063). Es lo que ARCH-32 prohíbe en la app.
 */

const dos = (n) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` en la zona horaria del equipo. */
const hoy = (ahora = new Date()) =>
  `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;

module.exports = { hoy };
