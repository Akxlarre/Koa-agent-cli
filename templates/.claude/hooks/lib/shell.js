/**
 * lib/shell.js — Qué comandos corre una línea de Bash, y en qué carpeta cada uno
 *
 * El destino de `cat > core/x.ts` depende de dónde corre, y un `cd` de la misma línea lo cambia:
 * buscar `src/app/` en el texto no lo ve (HUE-043). Acá la línea se parte en sus comandos y se sigue
 * cada `cd`, para que quien pregunta decida sobre la ruta completa.
 *
 * Lee lo que cambia el sentido de un `>` o de un `cd`: comillas, escapes, comentarios, heredocs y
 * subshells. No expande variables: `$SALIDA/x.ts` puede ser una ruta absoluta, así que no se le suma la
 * carpeta del agente. Queda como está escrita, vista desde la raíz del proyecto.
 */

const os = require('os');
const path = require('path');

const ESPACIO = /(?:[^\S\n]|\\\n)+/y;
const SEPARADOR = /&&|\|[|&]?|;+&?|&(?!>)/y;
const REDIRECCION = /\d*(&>>?|<<-|<<<|<<|<>|>>|>\||>&|<&|[<>](?!\())/y;
/** Va delante de un comando y no es el comando: `if cd x; then`, `X=1 cp a b`. */
const PREFIJO = /^(?:if|then|elif|else|while|until|do|time|!|\{|[A-Za-z_]\w*\+?=[\s\S]*)$/;

/** La ruta absoluta que nombra una palabra, en un comando que corre en `carpeta`. */
function resolver(palabra, carpeta) {
  if (/^[$`<>]/.test(palabra)) return path.resolve(palabra);
  return path.resolve(carpeta, palabra.replace(/^~(?=\/|$)/, os.homedir()));
}

/** Lo que un `cd` les hace a los comandos que siguen. */
function mover(donde, [programa, ...args]) {
  if (!/^(?:cd|pushd|popd)$/.test(programa)) return;
  const a = args.find((p) => p === '-' || !p.startsWith('-')) ?? (programa === 'cd' ? '~' : '-');
  [donde.carpeta, donde.anterior] = [a === '-' ? donde.anterior : resolver(a, donde.carpeta), donde.carpeta];
}

/**
 * Los comandos de una línea, para un agente parado en `carpeta`.
 *
 *   palabras  el programa y sus argumentos, sin comillas
 *   escribe   los destinos de `>`, `>>`, `&>`…
 *   carpeta   dónde corre
 *   texto     las palabras como se escribieron. Sirve para mirar un script entre comillas; el cuerpo
 *             de un heredoc llega como un comando que solo trae esto.
 *   tubo      si lee lo que escribe el comando anterior (`a | b`)
 *   para      en un heredoc, el comando que lo recibe
 *
 * @returns {{ palabras: string[], escribe: string[], carpeta: string, texto: string, tubo: boolean, para?: object }[]}
 */
function leer(linea, carpeta) {
  const comandos = [];
  const heredocs = []; // esperan su cuerpo, que empieza en el renglón siguiente
  let i = 0;

  /** Avanza sobre lo que coincida justo acá; si no, `null` y no se mueve. */
  const come = (re) => {
    re.lastIndex = i;
    const m = re.exec(linea);
    if (m) i = re.lastIndex;
    return m;
  };

  /** Una palabra, sin sus comillas. Lo de `$(…)` se lee aparte, como los comandos que es. */
  function palabra(donde) {
    let valor = '';
    let comillas = false;
    for (;;) {
      const desde = i;
      let m;
      if (come(/\\\n/y)) continue; // renglón cortado con `\`
      if (come(/"/y)) comillas = !comillas;
      // $(…), y afuera de las comillas también <(…) y >(…)
      else if (come(comillas ? /\$\(/y : /[$<>]\(/y)) {
        lista({ ...donde }, true);
        valor += linea.slice(desde, i);
      }
      // `…` y ${…}
      else if ((m = come(/`(?:\\[\s\S]|[^`\\])*`|\$\{[^}]*\}/y))) valor += m[0];
      // \x: adentro de las comillas, la barra solo escapa a estos cuatro
      else if ((m = come(/\\([\s\S]?)/y))) valor += comillas && !/["$`\\]/.test(m[1]) ? m[0] : m[1];
      // '…' y $'…'
      else if (!comillas && (m = come(/\$'((?:\\[\s\S]|[^'\\])*)'|'([^']*)'/y))) valor += m[1] ?? m[2];
      // lo demás, hasta algo de lo anterior
      else if ((m = come(comillas ? /[^"\\$`]+|[$`]/y : /[^\s|&;<>()'"\\$`]+|[$`']/y))) valor += m[0];
      else return valor;
    }
  }

  /** Los comandos hasta el `)` que cierra, o hasta el final. Un subshell recibe una copia de `donde`. */
  function lista(donde, anidada) {
    let cmd;
    let tubo = false;
    const abrir = () => { cmd = { palabras: [], escribe: [], carpeta: donde.carpeta, texto: '', tubo }; tubo = false; };
    const cerrar = () => {
      while (PREFIJO.test(cmd.palabras[0])) cmd.palabras.shift();
      if (cmd.texto || cmd.escribe.length) comandos.push(cmd);
      mover(donde, cmd.palabras);
      abrir();
    };

    abrir();
    while (i < linea.length) {
      if (come(ESPACIO) || come(/#[^\n]*/y)) continue;
      if (come(/\n/y)) { cerrar(); cuerpos(donde); continue; }
      const sep = come(SEPARADOR);
      if (sep) { tubo = /^\|&?$/.test(sep[0]); cerrar(); continue; }
      if (come(/\(/y)) { cerrar(); lista({ ...donde }, true); continue; }
      if (come(/\)/y)) {
        if (anidada) break;
        cerrar();
        continue;
      }

      const op = come(REDIRECCION)?.[1] ?? '';
      if (op) come(ESPACIO);
      const desde = i;
      const valor = palabra(donde);
      if (!op) cmd.palabras.push(valor);
      else if (/^<<-?$/.test(op)) heredocs.push({ fin: valor, tabs: op === '<<-', para: cmd });
      // `2>&1` y `>&-` manejan descriptores: no escriben ningún archivo.
      else if (op.includes('>') && !(op === '>&' && /^\d*-?$/.test(valor))) cmd.escribe.push(valor);
      if (!op.includes('>')) cmd.texto += `${linea.slice(desde, i)} `;
    }
    cerrar();
  }

  function cuerpos(donde) {
    for (const { fin, tabs, para } of heredocs.splice(0)) {
      const hasta = new RegExp(`([\\s\\S]*?)^${tabs ? '\\t*' : ''}${fin.replace(/\W/g, '\\$&')}(?=\\)|$)`, 'my');
      const [, texto] = come(hasta) ?? come(/([\s\S]*)/y);
      comandos.push({ palabras: [], escribe: [], carpeta: donde.carpeta, texto, tubo: false, para });
    }
  }

  // De dónde venía el agente antes de esta línea no se sabe: `cd -` va a la raíz.
  lista({ carpeta, anterior: process.cwd() }, false);
  return comandos;
}

module.exports = { leer, resolver };
