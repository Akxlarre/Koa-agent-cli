#!/usr/bin/env node
/**
 * aviso-controles.js — Stop Hook (command)
 *
 * Si la tarea dejó pasar algo que el último commit no dejaba —una excepción nueva, una línea base que
 * subió, una regla del linter que ya no marca— o cambió lo que vigila al agente, se lo dice a la persona.
 * No frena ni le pide nada al agente: el aviso va directo, con `systemMessage`, y no depende de que el
 * agente lo cuente.
 *
 * Una vez por resultado. La pregunta la hace commit-guard.js, cuando va a quedar en el historial.
 *
 * Exit codes: 0 siempre.
 */

require('./lib/raiz.js').entrar();

const payload = require('./lib/payload.js');
const budget = require('./lib/budget.js');
const { aflojes } = require('./lib/controles.js');

const lista = (titulo, lineas) => (lineas.length > 0 ? [`${titulo}\n${lineas.map((l) => `- ${l}`).join('\n')}`] : []);

payload.read().then((input) => {
  try {
    const { deja, vigila } = aflojes(input.cwd);
    const mensaje = [
      ...lista('Este cambio deja pasar algo que el último commit no dejaba:', deja),
      ...lista('Este cambio toca lo que vigila al agente o lo que puede hacer:', vigila),
    ].join('\n');
    if (mensaje && budget.avisar(input, 'controles', mensaje)) {
      process.stdout.write(JSON.stringify({ systemMessage: mensaje }));
    }
  } catch { /* fail-open: un aviso nunca frena el cierre */ }
  process.exit(0);
});
