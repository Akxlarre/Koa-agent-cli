#!/usr/bin/env node
/**
 * frenos.js — Qué frenó el harness, contado por regla
 *
 * Lee `.claude/logs/frenos.jsonl`, que escribe `hooks/lib/frenos.js`. Informa, no decide: una regla que nunca frenó
 * puede ser la que el agente ya cumple porque la leyó.
 *
 *   npm run frenos
 */

const fs = require('fs');
const path = require('path');
const { hoy } = require('../hooks/lib/fecha.js');
const { ids } = require('../hooks/lib/guard-rules.js');

const registro = path.resolve(__dirname, '..', 'logs', 'frenos.jsonl');
const texto = fs.existsSync(registro) ? fs.readFileSync(registro, 'utf8') : '';
const entradas = texto.split('\n').flatMap((l) => {
  try {
    const e = JSON.parse(l);
    return Array.isArray(e?.reglas) ? [e] : [];
  } catch { return []; }
});

if (entradas.length === 0) {
  console.log('Todavía no hay frenos registrados en esta máquina.');
  process.exit(0);
}

const dia = (e) => hoy(new Date(e.fecha));
const sesiones = new Set(entradas.map((e) => e.sesion)).size;
console.log(`${entradas.length} registro(s) en ${sesiones} sesión(es), del ${dia(entradas[0])} al ${dia(entradas.at(-1))}.\n`);

const filas = new Map();
for (const e of entradas) {
  for (const regla of e.reglas) {
    const clave = `${e.tipo}\0${e.hook}\0${regla}`;
    if (!filas.has(clave)) filas.set(clave, { tipo: e.tipo, hook: e.hook, regla, veces: 0, insiste: 0, vistos: new Set(), ultimo: '' });
    const f = filas.get(clave);
    const donde = `${e.sesion}\0${e.archivo}`;
    f.veces += 1;
    // Otra vez en el mismo archivo y la misma sesión: el mensaje no alcanzó para corregirlo.
    if (e.archivo && f.vistos.has(donde)) f.insiste += 1;
    f.vistos.add(donde);
    f.ultimo = dia(e);
  }
}

console.log('| Veces | Insistió | Qué hizo | Regla | Hook | Última vez |\n|---|---|---|---|---|---|');
for (const f of [...filas.values()].sort((a, b) => b.veces - a.veces)) {
  console.log(`| ${f.veces} | ${f.insiste} | ${f.tipo} | ${f.regla.replace(/\|/g, '/')} | ${f.hook} | ${f.ultimo} |`);
}

const vistas = new Set(entradas.flatMap((e) => e.reglas));
const calladas = ids().filter((id) => !vistas.has(id));
console.log('\n«Insistió»: volvió a frenar por lo mismo en el mismo archivo y la misma sesión. Si es alto, el mensaje no explica cómo corregirlo.');
if (calladas.length > 0) console.log(`Reglas de pre-write-guard que no frenaron en estas fechas: ${calladas.join(', ')}.`);
console.log('No están acá: lo que marca `lint:arch`, lo que pregunta Claude Code por su cuenta, y qué respondiste a cada pregunta.');
