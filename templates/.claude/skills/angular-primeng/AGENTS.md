# PrimeNG — ejemplos

Las reglas están en [SKILL.md](SKILL.md).

## Tabla paginada en el servidor

El Facade trae una página por vez; la tabla le avisa cuál, y con qué orden.

```typescript
@Component({
  selector: 'app-productos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TableModule, EmptyStateComponent],
  template: `
    <p-table
      [value]="facade.data() ?? []"
      [lazy]="true"
      [paginator]="true"
      [rows]="20"
      [totalRecords]="facade.total()"
      [loading]="facade.isLoading()"
      [pt]="{ table: { 'aria-label': 'Productos' } }"
      (onLazyLoad)="load($event)"
    >
      <ng-template #header>
        <tr>
          <th scope="col" pSortableColumn="nombre">Nombre <p-sortIcon field="nombre" /></th>
        </tr>
      </ng-template>
      <ng-template #body let-producto>
        <tr>
          <td>{{ producto.nombre }}</td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr>
          <td><app-empty-state message="No hay productos todavía" /></td>
        </tr>
      </ng-template>
    </p-table>
  `,
})
export class ProductosComponent {
  protected readonly facade = inject(ProductosFacade);

  protected load(event: TableLazyLoadEvent): void {
    this.facade.loadPage({
      from: event.first ?? 0,
      size: event.rows ?? 20,
      orderBy: event.sortField as string | undefined,
      ascending: event.sortOrder !== -1,
    });
  }
}
```

## Campo de un formulario

```html
<label class="field-label" for="estado">Estado</label>
<p-select inputId="estado" class="w-full" [options]="estados" optionLabel="nombre" optionValue="id" formControlName="estado" />
```
