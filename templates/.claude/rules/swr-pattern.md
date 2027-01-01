---
enforcement: mecanizada  # ARCH-43
paths:
  - "src/app/core/facades/**/*.ts"
  - "src/app/features/**/*.ts"
---

# Patrón SWR (Stale-While-Revalidate) + Realtime + Mutaciones

## Principio

**Nunca mostrar skeleton si ya tenemos datos cacheados.** El usuario ve datos inmediatos (posiblemente stale) mientras el Facade refresca silenciosamente en background. El skeleton solo aparece en la primera carga real (sin datos previos).

## BaseFacade — SWR incorporado

**No implementes el patrón SWR manualmente** (ARCH-43). Extiende `BaseFacade<T>` de `@core/facades/base.facade`:

```typescript
@Injectable({ providedIn: 'root' })
export class ProductosFacade extends BaseFacade<Producto[]> {
  private repo = inject(ProductosRepository);
  private toast = inject(ToastService);

  protected override async fetchData(): Promise<Producto[]> {
    return this.repo.findAll();
  }
}
```

`BaseFacade` expone: `data`, `isLoading`, `error`, `hasData`, `refreshFailed`, `initialize()`, `retryLoad()`, `reset()`, `dispose()`.
El Smart Component solo llama `this.facade.initialize()` en `ngOnInit`.

## Cuando una carga falla

Una lectura que falla nunca se muestra como «no hay nada»: con un $0 o una lista vacía que no son
reales, alguien decide mal.

| Caso | Signal | Qué ve la persona |
|---|---|---|
| Primera carga, o cambió la consulta (`queryKey()`, ver `facades.md`) | `error()` | `<app-error-state>` en lugar de la lista **y** de los KPIs, con `retryLoad()` |
| Refresco de lo mismo: re-visita, Realtime, después de guardar | `refreshFailed()` | Los datos, más un `<app-alert-card severity="warning">` con «Reintentar» → `initialize()` |

- Si un total sale de varias consultas, basta que una falle para que falle la carga completa.
- Con `refreshFailed()`, bloquea la acción que guarda un valor calculado con esos datos (cerrar una
  caja, emitir un total). Las demás escrituras siguen disponibles: las valida la BD.

## Cuando aplicar cada estrategia

| Estrategia | Cuando usar | Ejemplo |
|------------|------------|---------|
| **SWR** | Cualquier Facade con datos que persisten entre navegaciones | Agenda, Dashboard, Clientes |
| **SWR + Realtime** | Recursos compartidos con alta contención multi-usuario | Agenda (slots), Notificaciones |
| **Solo fetch** | Datos que cambian en cada vista y no se revisitan | Detalle de alumno (por `:id`) |

## Integración con Realtime

Para recursos compartidos (agenda, notificaciones), combinar SWR con Supabase Realtime:

### El canal, en el Repository

```typescript
/** Avisa cada cambio de la tabla. Devuelve la función que cierra el canal. */
onChange(callback: () => void): () => void {
  const channel = this.client
    .channel('productos-cambios')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, callback)
    .subscribe();
  return () => void this.client.removeChannel(channel);
}
```

### Suscribirse y cerrar, en el Facade

```typescript
private cerrarCanal: (() => void) | null = null;

override async initialize(): Promise<void> {
  this.cerrarCanal ??= this.repo.onChange(() => this.refreshSilently());
  await super.initialize();
}

override dispose(): void {
  this.cerrarCanal?.();
  this.cerrarCanal = null;
}
```

### Lifecycle en Smart Components

El Smart component controla el ciclo de vida del Realtime:

```typescript
export class MiPageComponent implements OnInit {
  private readonly facade = inject(MiFacade);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.facade.initialize();
    this.destroyRef.onDestroy(() => this.facade.dispose());
  }
}
```

## Limitaciones Supabase Realtime

- **Solo tablas publicadas** — `ALTER PUBLICATION supabase_realtime ADD TABLE public.productos;` en una migración, dentro del `IF NOT EXISTS` de la skill `supabase-data-model`: suelta, falla si ya estaba publicada. Con una sola sin publicar, el canal entero queda mudo, también para las demás tablas, y sigue diciendo `SUBSCRIBED`.
- **Solo tablas base** — las VIEWs (`v_*`) NO disparan eventos Realtime.
- **Los borrados no pasan por la RLS ni por `filter`** — un canal con filtro no se entera de un `DELETE`; uno sin filtro recibe también los de filas ajenas, solo con su `id`.
- **Idempotencia** — el `??=` de `initialize()` evita abrir un segundo canal en cada re-visita.

## Patrón de Mutaciones (Optimistic-First)

**Una sola forma para todos los writes.** La UI responde al instante; si el servidor falla, se
deshace y se avisa. Salga bien o mal, termina refrescando:

```typescript
async eliminarProducto(id: string): Promise<boolean> {
  const prev = this._data();
  this._data.update(items => items?.filter(i => i.id !== id) ?? null); // optimista

  try {
    await this.repo.remove(id);
    return true;
  } catch {
    this._data.set(prev); // rollback
    this.toast.error('No se pudo eliminar el producto');
    return false;
  } finally {
    void this.refreshSilently();
  }
}
```

Crear y actualizar cambian solo dos líneas:

| | Cambio optimista | Dentro del `try` |
|---|---|---|
| Crear | `items => items && [temporal, ...items]`, con `id: crypto.randomUUID()` | Reemplazar `temporal` por la fila que devuelve `repo.create()`: trae el `id` real |
| Actualizar | `items => items?.map(i => i.id === id ? { ...i, ...patch } : i) ?? null` | `await this.repo.update(id, patch, leido)` (`leido`: el `updated_at` al abrir el formulario) |

| Regla | Razón |
|---|---|
| `refreshSilently()` al final de toda mutación | Descarta la carga que ya estaba en camino: leyó la BD antes del cambio, y al llegar borraría lo creado o reviviría lo eliminado |
| Si la lista no cargó (`null`), sigue en `null`: nunca `?? []` | «No cargó» se vería como «no hay nada», o como una lista de una sola fila |
| `this.toast.error()` en el catch, con `toast` inyectado como campo | Feedback visible; `inject()` dentro del `catch` lanza `NG0203` |
| Retornar `boolean` (true=éxito, false=error) | El Smart Component puede reaccionar si necesita |
| **NUNCA** llamar `initialize()` post-mutación | Es la entrada del Smart Component; el Facade refresca con `refreshSilently()` |

## Prohibiciones

- **NUNCA** mostrar skeleton si `_data()` ya tiene valor (SWR activo).
- **NUNCA** usar `setInterval`/polling — Supabase Realtime existe para esto.
- **NUNCA** suscribir Realtime sin su correspondiente `dispose()` en el ciclo de vida.
- **NUNCA** suscribir Realtime a VIEWs de Supabase — usar la tabla base subyacente.
- **NUNCA** implementar SWR manualmente — extender `BaseFacade<T>` de `@core/facades/base.facade`.
