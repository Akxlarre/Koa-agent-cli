---
description: Cerrar el fix track activo (marca como done, limpia .active)
argument-hint: ""
allowed-tools: Read, Write, Bash, Glob
---

# /fix-close — Cerrar el Fix Track Activo

## Procedimiento

1. Leer `specs/.active`:
   - Si está vacío → error "No hay fix track activo. Nada que cerrar."
   - Si el ID NO empieza con `fix-` → error "El activo es una spec, no un fix. Usa /spec-verify para cerrarla."

2. Leer `specs/fixes/<id>/fix.md`:
   - Si no existe, probar `specs/<id>/fix.md` (ruta legacy pre-migración, igual que `/hotfix-close`)
   - Si tampoco existe → error "fix.md no encontrado en specs/fixes/<id>/. El fix track está corrupto."

3. Verificar el test de regresión:
   - Leer la sección "Test de Regresión" del fix.md
   - Si hay un test listado, mostrar al usuario:
     ```
     ⚠️  Antes de cerrar, verificá que el test de regresión esté verde:
         <test listado en fix.md>
     ¿Confirmás que el test está verde? (el cierre no lo corre automáticamente)
     ```
   - Continuar con el cierre (el usuario es responsable de confirmar)

4. Actualizar `fix.md`:
   - Cambiar `status: in_progress` → `status: done`
   - Agregar `closed: <fecha de hoy>` después del campo `status:`

5. Limpiar `specs/.active`:
   - Escribir contenido vacío (una línea en blanco)

5.5. Si `fix.md` tiene `refs: ASG-X-NNN` (viene de una Asignación reclamada):
   - Correr `npm run assignments:sync` para que `specs/ASSIGNMENTS.md` refleje el cierre
     en la tabla "Completadas" (se deriva del `status: done` que acabas de escribir, no
     hace falta editar la tabla a mano).

5.6. Si el "Root Cause" de este fix reveló un gotcha de **dominio/esquema/RLS/regla de
   negocio no obvia** (no visual — eso es `indices/ANTI-PATTERNS.md`) que alguien sin
   contexto de este fix volvería a pisar, agrégalo a `context/learnings.md`, que es
   donde vive el conocimiento de negocio y entorno que el código no expresa. Si el fix
   fue puramente visual/UI o no dejó ningún hallazgo reutilizable, sáltalo.

   Escríbelo como **principio + criterio de aplicabilidad en el mismo párrafo**, no como
   la crónica del fix: el `harness-gate` bloquea una lección que cita un track ID sin
   decir cuándo aplica (`GATE-A1`). "En fix-042 el saldo salía negativo" no sirve;
   "cuando una cuenta tiene movimientos en dos monedas, el saldo se calcula sobre la
   moneda base — la conversión va después (visto en fix-042)" sí.

6. Correr `npm run specs:zonas`. Cuenta los fixes y hotfixes cerrados por zona del código.
   - Si no nombra ninguna zona, seguir sin comentarlo.
   - Si nombra la zona que se acaba de tocar, leer el problema de cada track que lista. Si
     comparten causa, proponerle al usuario **un** control que la corte: un test, una regla
     en `.claude/rules/` o un cambio de diseño con `/spec-new`. Si no la comparten, decirlo
     y no proponer nada. No escribir el control sin su sí.

7. Imprimir confirmación:
   ```
   ✅ Fix <id> cerrado.
   
   Resumen:
     - specs/fixes/<id>/fix.md → status: done
     - specs/.active → vacío
   
   El spec-gate volverá a bloquear escrituras en código de producto.
   Si quieres continuar con una spec, usa /spec-activate <id>.
   ```

## Notas

- `/fix-close` NO hace commit. El usuario commitea cuando quiera.
- Si el fix descubrió scope adicional durante la implementación → crear spec nueva ANTES de cerrar.
- Un fix cerrado no se reabre. Si surge otro problema → `/fix-new` con nuevo ID.
