---
enforcement: mecanizada  # A11Y-01, A11Y-02, A11Y-03, LLM-01, LLM-02
paths:
  - "src/app/**/*.html"
  - "src/app/features/**/*.ts"
  - "src/app/layout/**/*.ts"
---

# Regla: A11y Spec (Accesibilidad)

Los templates Angular deben cumplir contratos mínimos de accesibilidad.
El Architect Guard valida estos contratos automáticamente en cada escritura.

## Contratos obligatorios

### A11Y-01 — `<app-icon>` dice si es decorativo o si significa algo
- Prohibido: `<app-icon name="trash-2" />`
- Decorativo (el botón ya se nombra con texto visible o `aria-label`): `<app-icon name="plus" [ariaHidden]="true" />`
- Con significado propio: `<app-icon name="alert-circle" [ariaHidden]="false" ariaLabel="Error de validación" />`

### A11Y-02 — `<p-table>` requiere caption o aria-label
- **PROHIBIDO**: `<p-table [value]="datos()">`  
- **OBLIGATORIO**: `<p-table [value]="datos()" [attr.aria-label]="'Tabla de usuarios'">` o con `<ng-template pTemplate="caption">`

<a id="a11y-03"></a>
### A11Y-03 — botones de solo icono requieren aria-label
- Prohibido: `<button (click)="borrar()"><app-icon name="trash-2" [ariaHidden]="true" /></button>`
- Obligatorio: `<button (click)="borrar()" aria-label="Eliminar registro"><app-icon name="trash-2" [ariaHidden]="true" /></button>`

### `data-llm-action` en botones de mutación — lo emiten `LLM-01` y `LLM-02`
- Toda acción que modifica datos (`save`, `delete`, `submit`) debe tener `data-llm-action`.

## Por qué importa
Los guardrails agénticos (y los tests de accesibilidad automatizados) dependen de atributos
semánticos correctos. Un icono sin `aria-label` no es un error visual — es un contrato roto
para usuarios de lectores de pantalla y para otros agentes AI que navegan la UI.
