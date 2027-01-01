#!/usr/bin/env node
/**
 * spec-gate.js — PreToolUse Hook (Edit|Write|MultiEdit)
 *
 * Bloquea escrituras en codigo de produccion si no hay una spec SDD activa.
 *
 * COMPORTAMIENTO (fail-open por defecto):
 *   - Si el proyecto NO tiene carpeta `specs/` -> permite (SDD no esta activo)
 *   - Si el archivo a tocar NO es codigo de produccion (es .md, config, spec, etc.) -> permite
 *   - Si hay `specs/.active` con ID valido y `specs/<id>/spec.md` existe -> permite
 *   - Si la spec activa no está aprobada -> BLOQUEA (la aprueba la persona: harness-gate pregunta)
 *   - Si la spec activa NO tiene `plan.md` -> BLOQUEA (debe correr /spec-plan)
 *   - Si la spec activa no tiene la forma del SDD -> BLOQUEA (lib/sdd-forma.js):
 *     mas de una historia, o un `tasks.md` cortado por capas / con un slice que
 *     no termina usado y revisado
 *   - Si NO hay spec activa -> BLOQUEA (debe correr /spec-new o /spec-activate)
 *
 * «Tiene plan.md» significa que tiene PLAN, no que el archivo exista: /spec-new
 * crea `plan.md` con un placeholder de una linea para que la carpeta nazca con
 * su forma final, y este gate lo daba por plan. El chequeo no podia fallar en
 * el flujo normal — justo despues de /spec-new, que es cuando mas importa.
 *
 * Exit codes:
 *   0 = permitir
 *   2 = bloquear (stderr se envia a Claude como feedback)
 *
 * Lee stdin por `lib/payload.js`, que trae el cap SEC-04: este hook y
 * `context-enrichment-guard` eran los dos ultimos que acumulaban stdin sin tope
 * (HUE-010). Y la pregunta «¿esto es codigo de produccion?» sale de
 * `lib/paths.js`, la misma que usa plan-injector (INC-005).
 */

require('../lib/raiz.js').entrar();

const fs = require('fs');
const path = require('path');
const payload = require('../lib/payload.js');
const paths = require('../lib/paths.js');
const forma = require('../lib/sdd-forma.js');

payload.read().then((PAYLOAD) => {
  try {
    const filePath = PAYLOAD.filePath;
    if (!filePath) return process.exit(0);

    const cwd = PAYLOAD.cwd;
    const specsDir = path.join(cwd, 'specs');

    // GATE 1 - Proyecto sin SDD -> permitir
    if (!fs.existsSync(specsDir) || !fs.statSync(specsDir).isDirectory()) {
      return process.exit(0);
    }

    // GATE 2 - Archivo exento -> permitir
    //
    // INC-005: esta lista vivia acá y otra distinta en plan-injector, y por eso
    // divergieron. Medido antes de unificarlas: `src/guia.mdx` pasaba este gate
    // («no es producto») y aun asi recibia el contrato SDD entero del injector
    // («si es producto»). Y ninguna de las dos servia para los dotfiles:
    // `path.extname('.npmrc')` devuelve '', asi que `.env` y `.npmrc` figuraban
    // como exentos y el gate los bloqueaba igual (DEC-007).
    //
    // La pregunta tiene ahora un nombre y un test: lib/paths.js.
    const rel = paths.rel(filePath, cwd);
    if (!paths.isProductCode(filePath, cwd)) {
      return process.exit(0);
    }

    // GATE 3 - Spec activa?
    const activeFile = path.join(specsDir, '.active');
    let activeId = '';
    if (fs.existsSync(activeFile)) {
      activeId = fs.readFileSync(activeFile, 'utf8').trim().split('\n')[0].trim();
    }

    if (!activeId) {
      process.stderr.write(
        '\u{1F6E1}\u{FE0F} SPEC GATE: No hay spec SDD activa.\n' +
        'Estas intentando tocar codigo de produccion (' + rel + ') sin un contrato declarado.\n\n' +
        'Que hacer:\n' +
        '  - Si la feature ya tiene spec: /spec-activate <ID>\n' +
        '  - Si no existe: /spec-new "titulo de la feature"\n' +
        '  - Para bypass de emergencia: el usuario debe escribir en specs/.active la linea:\n' +
        '    --bypass <motivo>\n'
      );
      process.exit(2);
    }

    // GATE 3.5 - Bypass
    if (activeId.startsWith('--bypass')) {
      return process.exit(0);
    }

    // GATE 3.6 - Hotfix track (solo requiere hotfix.md, auto-close al terminar sesión)
    if (activeId.startsWith('hotfix-')) {
      const hotfixMd =
        [
          path.join(specsDir, 'hotfixes', activeId, 'hotfix.md'),
          path.join(specsDir, 'fixes', 'hotfixes', activeId, 'hotfix.md'), // legacy pre-migracion
        ].find((p) => fs.existsSync(p)) ||
        path.join(specsDir, 'hotfixes', activeId, 'hotfix.md');
      if (!fs.existsSync(hotfixMd)) {
        process.stderr.write(
          '\u{1F6E1}\u{FE0F} SPEC GATE: El hotfix track "' + activeId + '" no tiene hotfix.md.\n' +
          'Esperaba encontrar: ' + path.relative(process.cwd(), hotfixMd) + '\n\n' +
          'Que hacer:\n' +
          '  - /hotfix "descripcion" para crear el contrato del hotfix\n' +
          '  - O revisa el contenido de specs/.active\n'
        );
        process.exit(2);
      }
      return process.exit(0);
    }

    // GATE 3.7 - Fix track (solo requiere fix.md, no plan.md)
    if (activeId.startsWith('fix-')) {
      const fixDir =
        [path.join(specsDir, 'fixes', activeId), path.join(specsDir, activeId)].find((d) =>
          fs.existsSync(path.join(d, 'fix.md')),
        ) || path.join(specsDir, 'fixes', activeId);
      const fixMd = path.join(fixDir, 'fix.md');
      if (!fs.existsSync(fixMd)) {
        process.stderr.write(
          '\u{1F6E1}\u{FE0F} SPEC GATE: El fix track "' + activeId + '" no tiene fix.md.\n' +
          'Esperaba encontrar: ' + path.relative(process.cwd(), fixMd) + '\n\n' +
          'Que hacer:\n' +
          '  - /fix-new "descripcion" para crear el contrato del fix\n' +
          '  - O revisa el contenido de specs/.active\n'
        );
        process.exit(2);
      }
      return process.exit(0);
    }

    // GATE 4 - Spec + plan existen?
    const specDir =
      [path.join(specsDir, 'specs', activeId), path.join(specsDir, activeId)].find((d) =>
        fs.existsSync(path.join(d, 'spec.md')),
      ) || path.join(specsDir, 'specs', activeId);
    const specMd = path.join(specDir, 'spec.md');
    const planMd = path.join(specDir, 'plan.md');

    if (!fs.existsSync(specMd)) {
      process.stderr.write(
        '\u{1F6E1}\u{FE0F} SPEC GATE: La spec activa "' + activeId + '" no existe en disco.\n' +
        'Esperaba encontrar: ' + path.relative(cwd, specMd) + '\n\n' +
        'Que hacer:\n' +
        '  - Verifica el contenido de specs/.active\n' +
        '  - /spec-new si necesitas crearla\n' +
        '  - /spec-activate <ID_valido> si querias activar otra\n'
      );
      process.exit(2);
    }

    const leer = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');

    if (!forma.aprobada(leer(specMd))) {
      process.stderr.write(
        '\u{1F6E1}\u{FE0F} SPEC GATE: La spec "' + activeId + '" no esta aprobada (Status: '
        + (forma.estado(leer(specMd)) || 'no lo dice') + ').\n\n' +
        'Que hacer:\n' +
        '  - Mostrale la spec a la persona y preguntale si la aprueba\n' +
        '  - Con su si, cambia `> **Status:**` a `approved` en ' + path.relative(cwd, specMd) + ' con Edit\n'
      );
      process.exit(2);
    }

    if (forma.esPlaceholder(leer(planMd))) {
      process.stderr.write(
        '\u{1F6E1}\u{FE0F} SPEC GATE: La spec "' + activeId + '" no tiene plan.md.\n' +
        'No podes escribir codigo sin un plan tecnico aprobado.\n\n' +
        'Que hacer:\n' +
        '  - /spec-plan  (Claude genera plan.md basado en spec.md + indices)\n' +
        '  - Revisa y aprueba el plan antes de continuar\n'
      );
      process.exit(2);
    }

    // GATE 5 - La forma: una historia, tareas por slice (lib/sdd-forma.js).
    // Es la misma pregunta que `npm run lint:specs`, hecha en el unico momento
    // en que no se puede olvidar: cuando se va a escribir el codigo.
    const problemas = [
      ...forma.revisarSpec(leer(specMd)).map((p) => 'spec.md ' + p),
      ...forma.revisarTareas(leer(path.join(specDir, 'tasks.md'))).map((p) => 'tasks.md ' + p),
    ];
    if (problemas.length > 0) {
      process.stderr.write(
        '\u{1F6E1}\u{FE0F} SPEC GATE: La spec "' + activeId + '" no tiene la forma del SDD.\n' +
        problemas.map((p) => '  - ' + p).join('\n') + '\n\n' +
        'Por que: una spec con varias historias, o unas tareas por capas, dejan todo sin\n' +
        'poder usarse hasta el final y llegan a revision como un diff enorme. Se entrega por\n' +
        'slices: cada uno usable, verificado y revisado antes del siguiente.\n' +
        'Arreglala y volve a intentar; `npm run lint:specs` hace la misma pregunta.\n'
      );
      process.exit(2);
    }

    process.exit(0);
  } catch (e) {
    process.exit(0);
  }
});