#!/usr/bin/env node
/**
 * shell.test.js — Contract tests de lib/shell.js
 *
 * En el primer describe la respuesta la pone bash: corre cada línea en una carpeta temporal y se
 * comparan los archivos que creó con los que el lector dice que escribe. Las líneas traen las trampas
 * que separan un `>` de verdad de uno que no lo es, y un `cd` que rige de uno que no.
 */

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { leer, resolver } = require(path.resolve(__dirname, '..', 'hooks', 'lib', 'shell.js'));

const HAY_BASH = spawnSync('bash', ['-c', 'true']).status === 0;
let tmp;

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'koa-shell-')));
  for (const d of ['a/b', 'con espacio']) fs.mkdirSync(path.join(tmp, d), { recursive: true });
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** Los archivos que escribe una línea según el lector, vistos desde `raiz`. */
const escritos = (linea, raiz) => leer(linea, raiz)
  .flatMap((c) => c.escribe.map((e) => path.relative(raiz, resolver(e, c.carpeta))))
  .filter((r) => !r.startsWith('..'))
  .sort();

describe('LEE LO MISMO QUE BASH', () => {
  const lineas = [
    // Dónde corre cada comando
    'cd a && echo > x; cd ..; echo > y',
    'cd a\ncd b\necho > x',
    'cd a &&\n  echo > x \\\n  2>&1',
    'cd "con espacio" && echo > "un archivo"',
    'cd a && cd b && cd - && echo > x',
    'pushd a/b; echo > x; popd; echo > y',
    '(cd a && echo > x) && echo > y',
    '(cd a; (cd b; echo > x); echo > y) > z',
    '{ cd a; echo > x; }; echo > y',
    'if cd a; then echo > x; fi; echo > y',
    'for d in b; do cd a; echo > x; done',
    'v=$(cd a; echo > x); echo > y',
    'echo "$(cd a && echo > x; echo "(")" > y',
    'cat <(cd a; echo > x) > y',
    // Qué `>` redirige
    'echo \'no > n\' "it\'s > n" no\\>n "\\" > n" $\'it\\\'s > n\' > x',
    'echo `echo "no > n"` "${v:-no > n}" > x',
    'echo no # > n\necho a#b > x',
    'echo >x>y 2>&1 >&2 3> z',
    'echo a>|x; echo &> y; echo 1 >> z',
    'cat <<< "no > n" > x; cat < x > y',
    // Dónde termina un heredoc
    'cat > x <<\'EOF\'\nit\'s > n "\n EOF\n)\nEOF\necho > y',
    'cat <<A > x; cat <<-"B C" > y\n> n\nA\n\t> n\n\tB C\ncd a; echo > z',
    'echo "$(cat <<\'EOF\'\nfix: a -> n, it\'s "b"\nEOF\n)" > x && cd a && echo > y',
  ];
  for (const linea of lineas) {
    test(linea, { skip: HAY_BASH ? false : 'sin bash' }, () => {
      const leidos = escritos(linea, tmp);
      spawnSync('bash', ['-c', linea], { cwd: tmp });
      const creados = fs.readdirSync(tmp, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => path.relative(tmp, path.join(e.parentPath ?? e.path, e.name)))
        .sort();
      assert.ok(creados.length > 0, 'bash no creó nada: la línea no prueba nada');
      assert.deepEqual(leidos, creados);
    });
  }
});

describe('LO QUE DEPENDE DE UNA VARIABLE NO SE ADIVINA', () => {
  // `path.resolve(x)` sin carpeta: desde la raíz del proyecto, que es donde un hook ya entró.
  test('un destino que empieza con una variable no es de la carpeta del agente', () => {
    assert.equal(resolver('$SALIDA/x.ts', tmp), path.resolve('$SALIDA/x.ts'));
    assert.equal(resolver('v-$N.ts', tmp), path.join(tmp, 'v-$N.ts'));
  });

  test('ni lo que sigue a un `cd` a una variable, o a un `cd -` que viene de antes', () => {
    for (const cd of ['cd "$X"', 'cd $(mktemp -d)', 'cd `pwd`', 'cd -']) {
      const { carpeta } = leer(`${cd} && cat > x`, tmp).at(-1);
      assert.notEqual(carpeta, tmp, cd);
    }
  });

  test('`~` y `cd` a secas son la carpeta personal', () => {
    assert.equal(resolver('~/x', tmp), path.join(os.homedir(), 'x'));
    assert.equal(leer('cd && cat > x', tmp).at(-1).carpeta, os.homedir());
  });
});

describe('LO QUE DEVUELVE', () => {
  test('las palabras del comando, sin comillas ni lo que va delante', () => {
    const palabras = (linea) => leer(linea, tmp).map((c) => c.palabras);
    assert.deepEqual(palabras('A=1 B="x y" cp -r "un archivo" b\\ c'), [['cp', '-r', 'un archivo', 'b c']]);
    assert.deepEqual(palabras('! rm x | tee -a y'), [['rm', 'x'], ['tee', '-a', 'y']]);
    assert.deepEqual(palabras('tee x < entrada'), [['tee', 'x']]);
  });

  test('el texto trae lo que va entre comillas y el cuerpo de los heredocs', () => {
    const texto = leer('bash -c "cat > x" > salida\nbash <<EOF\ncat > y\nEOF\n', tmp).map((c) => c.texto).join('\n');
    assert.match(texto, /cat > x/);
    assert.match(texto, /cat > y/);
    assert.doesNotMatch(texto, /salida/);
  });

  test('algo mal cerrado no lo cuelga', () => {
    for (const linea of ['"', "'", '\\', '`', '$(', '${', '(', ')', '>', '<<', '<<EOF\nx', "$'", '&>', 'a >\n']) {
      assert.ok(Array.isArray(leer(linea, tmp)), linea);
    }
  });
});
