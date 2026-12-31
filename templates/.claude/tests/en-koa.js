/**
 * en-koa.js — ¿La suite corre en el repo de Koa o en un proyecto?
 *
 * En un proyecto, `context/`, `indices/`, las migraciones y las reglas son suyas. Una prueba que las compara con
 * las de la plantilla queda en rojo el día que el proyecto las llena, y entonces la suite deja de servir para lo
 * que viaja: saber si un hook que acabas de cambiar sigue andando. Esas corren solo en el repo de Koa.
 */

const fs = require('fs');
const path = require('path');

module.exports = { enKoa: fs.existsSync(path.resolve(__dirname, '..', '..', 'boilerplate')) };
