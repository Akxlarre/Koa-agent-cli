# FieldControlDirective

La base de un campo propio. No se pone en un template: la extiende el componente.

## Uso
```ts
@Component({
  selector: 'app-rating',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => RatingComponent), multi: true }],
  template: `
    @for (n of [1, 2, 3]; track n) {
      <button type="button" [disabled]="isDisabled()" (click)="commit(n)" (blur)="onTouched()">{{ n }}</button>
    }
  `,
})
export class RatingComponent extends FieldControlDirective<number | null> {
  readonly value = model<number | null>(null);
  protected readonly empty = null;
}
```

Con eso el campo acepta `formControlName`, `ngModel`, o `[value]` con `(valueChange)`, y se deshabilita
con `[disabled]` o desde el formulario.

## Cuándo usarlo
- Un campo que no existe: antes mira `app-select`, `app-segmented`, `app-date-input`, `app-email-input` y `app-phone-input`

## Cuándo NO usarlo
- Un `<input>` común: con `class="field-input"` alcanza
