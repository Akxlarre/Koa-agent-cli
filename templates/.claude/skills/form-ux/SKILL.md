---
name: form-ux
description: >
  Layout UX/UI de formularios: responsive grid, anatomía de campos, secciones,
  footers de acción y patrones de feedback visual. Activar cuando se cree o
  modifique un formulario, en el panel lateral o en una página. Complementa
  angular-forms (lógica) y design-system (tokens). Define la estructura visual
  canónica de todos los formularios del proyecto.
user-invocable: true
allowed-tools: Read, Edit, Write, Glob, Grep
---

# Form UX — Layout, Responsive y Feedback Visual

> Este skill define la **capa visual** de los formularios. Para la lógica de
> validación usa `angular-forms`. Para tokens de color usa `design-system`.

---

## 1. Contextos de formulario

| Contexto | Cuándo | Columnas | Footer |
|---|---|---|---|
| **Drawer** | Todo formulario | 1, o 2 para un par de datos cortos | Fijo, lo pone `app-drawer-form` (§6) |
| **Página** | Solo las dos excepciones de `screen-contract.md`: el login y la revisión contra un documento (§7) | 1 | Fijo, al pie del panel |
| **Wizard** | El primer uso (`onboarding`) | 1, una pregunta por paso | Anterior / Siguiente (§8) |

`create-koa-agent generate feature <dominio> --type form` crea uno completo, con sus tests.

---

## 2. Anatomía de un campo (Field Anatomy)

Cada campo sigue esta estructura vertical **sin excepciones**:

```html
<div class="flex flex-col gap-1.5">
  <!-- 1. Label -->
  <label class="field-label" for="campo-id">
    Nombre del campo <span style="color: var(--state-error)">*</span>
  </label>

  <!-- 2. Input (ver variantes abajo) -->
  <input
    id="campo-id"
    type="text"
    class="field-input"
    [class.field-input--invalid]="isInvalid('campo')"
    placeholder="Placeholder descriptivo"
    data-llm-description="Descripción semántica para agentes IA"
    aria-required="true"
  />

  <!-- 3. Hint (opcional, siempre visible) -->
  <span class="field-hint">Texto de ayuda contextual sin condicional.</span>

  <!-- 4. Error (condicional, reemplaza hint cuando hay error) -->
  @if (isInvalid('campo')) {
    <span class="field-error" role="alert">
      <app-icon name="alert-circle" [size]="12" />
      Mensaje de error específico y accionable.
    </span>
  }
</div>
```

### CSS de campos — GLOBAL, no se duplica

`.field-label`, `.field-input` (con `::placeholder`, `:focus`, `:disabled`),
`.field-input--invalid`, `.field-input--valid`, `.field-hint`, `.field-error`,
`.field-success` y `.section-title` viven en `src/styles/components/_form-fields.scss`
y se estilizan con los tokens del tema (`--input-*`, `--state-*`, `--text-*`).
**No los redeclares en el SCSS del componente**: una copia local deja de seguir al
tema (modo oscuro, densidad, foco) en cuanto alguien toque el global, y no hay
guardrail que lo note.

Si un campo necesita algo distinto, compón utilidades en el template
(`class="field-input font-mono"`) en vez de sobrescribir la clase.

---

## 3. Variantes de input

### Input estándar
```html
<input type="text" class="field-input" formControlName="nombre" />
```

### Textarea
```html
<textarea
  formControlName="descripcion"
  rows="4"
  class="field-input resize-none"
  placeholder="Describe..."
></textarea>
```

### Lista desplegable
```html
<!-- Opciones: { value, label, hint?, disabled? }[]. Más de 10: [searchable]="true" -->
<app-select
  id="tipo"
  formControlName="tipo"
  [options]="tipoOptions"
  placeholder="Seleccionar tipo"
  [invalid]="isInvalid('tipo')"
  data-llm-description="Selector de tipo"
/>
```

### Fecha
```html
<!-- Entra y sale como 'YYYY-MM-DD', no como Date. Trae su etiqueta. -->
<app-date-input id="fecha" label="Fecha" formControlName="fecha" [invalid]="isInvalid('fecha')" />
```

### Input numérico
```html
<!-- type="number": el formulario recibe un número. inputmode elige el teclado del celular -->
<input id="stock" type="number" inputmode="numeric" min="0" step="1" class="field-input" formControlName="stock" />
```

### Casilla, radio e interruptor
```html
<label class="flex items-center gap-2 text-sm">
  <input type="checkbox" class="checkbox" formControlName="activo" /> Activo
</label>
<!-- Interruptor: cuando el cambio vale al instante, sin botón de guardar -->
<label class="flex items-center justify-between gap-4 text-sm">
  Avisos por correo
  <input type="checkbox" role="switch" class="switch" formControlName="avisos" />
</label>
```

### Input con prefijo (icono o símbolo)
```html
<div class="relative">
  <span class="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">$</span>
  <input type="number" class="field-input pl-7" formControlName="precio" />
</div>
```

---

## 4. Grid responsive

### 1 columna (la de siempre)
```html
<div class="flex flex-col gap-5">
  <!-- campos apilados -->
</div>
```

### 2 columnas pareadas (datos relacionados)
```html
<div class="grid grid-cols-2 gap-4">
  <div class="flex flex-col gap-1.5">
    <label class="field-label" for="precio">Precio *</label>
    <input id="precio" type="number" inputmode="decimal" min="0" class="field-input" formControlName="precio" />
  </div>
  <div class="flex flex-col gap-1.5">
    <label class="field-label" for="stock">Stock</label>
    <input id="stock" type="number" inputmode="numeric" min="0" class="field-input" formControlName="stock" />
  </div>
</div>
```

### 2 columnas si entran (página)
```html
<!-- @2xl: mide el lugar que hay, no la ventana: con el panel lateral abierto vuelve a una -->
<div class="grid grid-cols-1 @2xl:grid-cols-2 gap-x-6 gap-y-5">
  <div class="flex flex-col gap-1.5">...</div>
  <div class="flex flex-col gap-1.5">...</div>
  <!-- campo full-width: ocupa ambas columnas -->
  <div class="flex flex-col gap-1.5 @2xl:col-span-2">...</div>
</div>
```

### 3 columnas (tablas de datos/precios)
```html
<div class="grid grid-cols-1 @2xl:grid-cols-3 gap-4">
  <div class="flex flex-col gap-1.5">...</div>
  <div class="flex flex-col gap-1.5">...</div>
  <div class="flex flex-col gap-1.5">...</div>
</div>
```

---

## 5. Secciones con título (Section Headers)

Para formularios con más de 4-5 campos, agrupar con secciones:

```html
<!-- Sección con separador -->
<h3 class="section-title">Información Personal</h3>
<div class="flex flex-col gap-4 mb-6">
  <!-- campos de la sección -->
</div>

<h3 class="section-title">Preferencias</h3>
<div class="flex flex-col gap-4 mb-6">
  <!-- campos de la sección -->
</div>
```

`.section-title` es global (`_form-fields.scss`): no la redeclares.

---

## 6. Estructura de Drawer con formulario

`<app-drawer-form>` trae la superficie, el cuerpo con scroll y el pie fijo. El componente se abre con
`LayoutDrawerFacadeService.open(MiFormComponent, 'Agregar producto', 'plus')`.

```html
<form [formGroup]="form" (ngSubmit)="onSubmit()">
  <app-drawer-form [maxWidthRem]="36">
    <div class="flex flex-col gap-6">

      <!-- Info banner (opcional) -->
      <div class="flex items-start gap-3 rounded-lg p-3"
           style="background: color-mix(in srgb, var(--ds-brand) 6%, transparent);
                  border: 1px solid color-mix(in srgb, var(--ds-brand) 20%, transparent);">
        <app-icon name="info" [size]="16" color="var(--ds-brand)" />
        <p class="text-xs leading-relaxed text-brand">
          Texto informativo del contexto del formulario.
        </p>
      </div>

      <!-- Sección 1 -->
      <h3 class="section-title">Datos principales</h3>
      <div class="flex flex-col gap-4 mb-2">
        <div class="flex flex-col gap-1.5">
          <label class="field-label" for="nombre">Nombre *</label>
          <input id="nombre" type="text" class="field-input"
                 [class.field-input--invalid]="isInvalid('nombre')"
                 formControlName="nombre" placeholder="Ej: Juan" />
          @if (isInvalid('nombre')) {
            <span class="field-error" role="alert">
              <app-icon name="alert-circle" [size]="12" />
              El nombre es obligatorio (mínimo 2 caracteres).
            </span>
          }
        </div>

        <!-- Par de campos -->
        <div class="grid grid-cols-2 gap-4">
          <div class="flex flex-col gap-1.5">
            <label class="field-label" for="precio">Precio *</label>
            <input id="precio" type="number" inputmode="decimal" min="0" class="field-input" formControlName="precio" />
          </div>
          <div class="flex flex-col gap-1.5">
            <label class="field-label" for="stock">Stock</label>
            <input id="stock" type="number" inputmode="numeric" min="0" class="field-input" formControlName="stock" />
          </div>
        </div>
      </div>

      <!-- Error global del formulario -->
      @if (errorMsg()) {
        <app-alert-card severity="error" title="No se pudo guardar">{{ errorMsg() }}</app-alert-card>
      }

    </div>

    <!-- ── Footer fijo: directo dentro de app-drawer-form, con los @if adentro ── -->
    <ng-container ngProjectAs="[drawer-form-footer]">
      <button type="button" class="btn-secondary" (click)="onCancel()">
        Cancelar
      </button>
      <button type="submit" class="btn-primary"
              data-llm-action="guardar-producto" [disabled]="form.invalid || isSaving()">
        @if (isSaving()) {
          <app-icon name="loader-circle" [size]="16" class="animate-spin" />
          Guardando...
        } @else {
          <app-icon name="check" [size]="16" />
          Guardar
        }
      </button>
    </ng-container>
  </app-drawer-form>
</form>
```

---

**Lo escrito no se pierde sin avisar.** Cerrar el panel, ir a otra pantalla o abrir otro panel encima
pregunta primero, si el formulario se registra al crearse. «Cancelar» también pasa por ahí:

```typescript
constructor() {
  this.drawer.guardUnsavedChanges(() => this.form.dirty); // drawer = inject(LayoutDrawerFacadeService)
}

onCancel(): void {
  this.drawer.requestClose(); // después de guardar, close(): ya no hay nada que perder
}
```

---

## 7. Formulario en una página: la revisión contra un documento

Dos paneles en la misma fila: el documento y lo que se comprueba. Cada uno scrollea por su lado, y el
pie del formulario queda a la vista.

```html
<section class="bento-grid bento-grid--fill-screen" aria-label="Revisar factura" appBentoReveal appBentoGridLayout>
  <app-section-hero density="slim" backRoute="../" backLabel="Facturas" title="Revisar factura" />

  <div class="bento-banner bento-fill card overflow-hidden p-0" data-col-span="7">
    <!-- El documento -->
  </div>

  <form
    class="bento-banner bento-fill card flex flex-col overflow-hidden p-0"
    data-col-span="5"
    data-llm-form="revisar-factura"
    [formGroup]="form"
    (ngSubmit)="onSubmit()"
  >
    <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
      <!-- campos -->
    </div>
    <div class="flex shrink-0 justify-end gap-3 border-t border-border-subtle p-4">
      <button type="submit" class="btn-primary" data-llm-action="aprobar-factura" [disabled]="form.invalid || isSaving()">
        Aprobar
      </button>
    </div>
  </form>
</section>
```

El login es la otra excepción: `src/app/features/auth/login/login.component.ts`.

---

## 8. Footer de acciones — Patrones

### Drawer
El pie lo pone `app-drawer-form` (§6). Primero «Cancelar» (`btn-secondary`), después la acción
(`btn-primary`): el alto y el padding vienen con la clase.

Un drawer de solo lectura no lleva pie: `<app-drawer-form [hasFooter]="false">`. Se cierra con la X.

### Wizard con prev/next
```html
<div class="flex items-center justify-between gap-3 pt-4"
     style="border-top: 1px solid var(--border-subtle)">
  <button class="btn-secondary flex items-center gap-2"
          [disabled]="isFirstStep()" (click)="prevStep()">
    <app-icon name="arrow-left" [size]="16" />
    Anterior
  </button>
  <button class="btn-primary flex items-center gap-2"
          [disabled]="!stepValid() || saving()" (click)="nextStep()">
    @if (isLastStep()) { Finalizar } @else { Siguiente }
    @if (!isLastStep()) { <app-icon name="arrow-right" [size]="16" /> }
  </button>
</div>
```

---

## 9. Estados de feedback visual

### Éxito inline
```html
@if (saveSuccess()) {
  <div class="flex items-center gap-2 p-3 rounded-lg"
       style="background: color-mix(in srgb, var(--state-success) 8%, transparent);
              border: 1px solid color-mix(in srgb, var(--state-success) 20%, transparent);">
    <app-icon name="check-circle" [size]="16" color="var(--state-success)" />
    <span class="text-sm" style="color: var(--state-success)">Guardado correctamente.</span>
  </div>
}
```

### Error global
```html
@if (saveError()) {
  <div class="flex items-center gap-2 p-3 rounded-lg"
       style="background: color-mix(in srgb, var(--state-error) 8%, transparent);
              border: 1px solid color-mix(in srgb, var(--state-error) 20%, transparent);">
    <app-icon name="alert-circle" [size]="16" color="var(--state-error)" />
    <span class="text-sm" style="color: var(--state-error)">{{ saveError() }}</span>
  </div>
}
```

### Preview de estado (badge inline)
```html
<span [class.badge-success]="status === 'valid'"
      [class.badge-warning]="status === 'expiring_soon'"
      [class.badge-error]="status === 'expired'">
  {{ statusLabel }}
</span>
```

`badge-success`, `badge-warning` y `badge-error` son globales (`tailwind.css`) y ya traen forma,
padding y color: no las redeclares ni les sumes utilities de pill.

---

## 10. Campos especiales

### RUT chileno (con formateo en tiempo real)
```html
<input
  type="text"
  class="field-input font-mono"
  [class.field-input--invalid]="rut().length > 0 && !rutValido()"
  [class.field-input--valid]="rutValido()"
  maxlength="12"
  placeholder="12.345.678-9"
  [ngModel]="rut()"
  (input)="onRutInput($event)"
  data-llm-description="RUT chileno, formato 12.345.678-9"
/>
@if (rut().length > 0 && !rutValido()) {
  <span class="field-error">
    <app-icon name="alert-circle" [size]="12" />
    RUT inválido. Verifica el dígito verificador.
  </span>
} @else if (rutValido()) {
  <span class="flex items-center gap-1 text-xs" style="color: var(--state-success)">
    <app-icon name="check-circle" [size]="12" />
    RUT válido
  </span>
}
```

### Toggle activo/inactivo (estado de cuenta)
```html
<div class="flex items-center gap-3">
  <button class="estado-btn" [class.estado-btn--active]="activo()"
          (click)="activo.set(true)">
    <app-icon name="check-circle" [size]="14" />
    Activo
  </button>
  <button class="estado-btn" [class.estado-btn--inactive]="!activo()"
          (click)="activo.set(false)">
    <app-icon name="circle" [size]="14" />
    Inactivo
  </button>
</div>
```

```scss
.estado-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 0;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: transparent;
  color: var(--text-muted);
  font-size: var(--text-sm);
  font-family: inherit;
  font-weight: 500;
  cursor: pointer;
  transition: all var(--duration-fast);
}
.estado-btn--active {
  border-color: var(--state-success);
  background: color-mix(in srgb, var(--state-success) 10%, transparent);
  color: var(--state-success);
}
.estado-btn--inactive {
  border-color: var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-secondary);
}
```

### Chips multi-select (especialidades/categorías)
```html
<div class="grid grid-cols-2 gap-2">
  @for (opt of options; track opt.value) {
    <button type="button"
            class="spec-chip"
            [class.spec-chip--active]="isSelected(opt.value)"
            (click)="toggleOption(opt.value)">
      <span class="spec-badge" [style.background]="opt.color">{{ opt.code }}</span>
      <span class="text-sm">{{ opt.label }}</span>
    </button>
  }
</div>
```

```scss
.spec-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: var(--bg-base);
  color: var(--text-secondary);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--duration-fast);
  text-align: left;
}
.spec-chip:hover { border-color: var(--ds-brand); }
.spec-chip--active {
  border-color: var(--ds-brand);
  background: color-mix(in srgb, var(--ds-brand) 6%, transparent);
  color: var(--text-primary);
}
.spec-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  color: white;
}
```

---

## 11. Reglas de UX obligatorias

### Accesibilidad
- Todo `<input>` tiene `id` único y `<label for="id">` explícito
- Campos requeridos con `aria-required="true"` y asterisco `*` visible
- Errores con `role="alert"` para screen readers
- Botón submit deshabilitado con `[disabled]` cuando `form.invalid || saving()`

### Semántica AI (`data-llm-*`)
- Todo input crítico: `data-llm-description="qué captura el campo, en una frase"`
- Botones de mutación: `data-llm-action="accion-kebab-case"`
- Formularios: `data-llm-form="nombre-del-formulario"`

### Placeholders
- Siempre descriptivos: `"Ej: Juan Carlos"`, `"Ej: 45.000"`, no `"Ingrese aquí"`
- En selects: `"Seleccionar [concepto]"` — nunca `"Seleccione..."`

### Mensajes de error
- Específicos y accionables: `"Ingresa el nombre (mínimo 2 caracteres)"` ✅
- No genéricos: `"Campo inválido"` ❌
- Mostrar solo cuando el campo fue tocado (`touched`) o el form fue submitido

### Layout de botones
- **Primario a la derecha** siempre (convención universal)
- **Nunca más de 2 botones** en un footer de drawer

---

## 12. Checklist antes de entregar un formulario

- [ ] Cada campo tiene `label`, `id` coincidente y `placeholder` descriptivo
- [ ] Errores solo aparecen post-`touched` o post-submit
- [ ] Mensaje de error específico con ícono `<app-icon>`
- [ ] Botón submit deshabilitado cuando `form.invalid || saving()`
- [ ] Spinner en botón durante `saving()` con `animate-spin`
- [ ] Footer con `btn-primary` + `btn-secondary` (utilities globales), sin alto ni padding propios
- [ ] En un drawer, `guardUnsavedChanges(() => this.form.dirty)`
- [ ] `data-llm-action` en botones de mutación
- [ ] `data-llm-description` en inputs críticos
- [ ] Responsive: 1-col en mobile, 2-col en pares cuando el espacio lo permite
- [ ] Secciones agrupadas si hay más de 5 campos
- [ ] Sin colores hardcodeados — solo tokens `var(--...)`
- [ ] Sin `@Input()` ni `@Output()` — usar `input()` y `output()`
- [ ] `ChangeDetectionStrategy.OnPush`
