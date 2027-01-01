# PrimeNG — ejemplos

Las reglas están en [SKILL.md](SKILL.md).

## Campo de un formulario

```html
<label class="field-label" for="estado">Estado</label>
<app-select id="estado" [options]="estados()" formControlName="estado" />
```
