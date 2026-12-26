---
enforcement: social
paths:
  - "src/app/core/facades/**/*.ts"
  - "src/app/features/**/*.ts"
---

# Patrón SWR (Stale-While-Revalidate) + Realtime + Mutaciones

## Principio

**Nunca mostrar skeleton si ya tenemos datos cacheados.** El usuario ve datos inmediatos (posiblemente stale) mientras el Facade refresca silenciosamente en background. El skeleton solo aparece en la primera carga real (sin datos previos).

## BaseFacade — SWR incorporado

**No implementes el patrón SWR manualmente.** Extiende `BaseFacade<T>` de `@core/facades/base.facade`:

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

`BaseFacade` expone: `data`, `isLoading`, `error`, `hasData`, `initialize()`, `retryLoad()`, `reset()`, `dispose()`.
El Smart Component solo llama `this.facade.initialize()` en `ngOnInit`.

## Cuando aplicar cada estrategia

| Estrategia | Cuando usar | Ejemplo |
|------------|------------|---------|
| **SWR** | Cualquier Facade con datos que persisten entre navegaciones | Agenda, Dashboard, Alumnos |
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

- **Solo tablas base** — las VIEWs (`v_*`) NO disparan eventos Realtime.
- **Filtros limitados** — solo `eq`, no rangos (`gte`, `lt`). Para filtrar por rango de fechas, escuchar todos los eventos y refrescar incondicionalmente.
- **Idempotencia** — el `??=` de `initialize()` evita abrir un segundo canal en cada re-visita.

## Patrón de Mutaciones (Optimistic-First)

**Una sola estrategia para todos los writes.** La UI responde inmediato; si el servidor falla, se hace rollback y se muestra toast de error.

### CREATE — Insertar un ítem

```typescript
async crearProducto(payload: NuevoProducto): Promise<boolean> {
  // 1. Optimistic: añadir al inicio de la lista antes de ir al servidor
  const optimisticItem = { id: crypto.randomUUID(), ...payload };
  const prev = this._data();
  this._data.update(items => [optimisticItem, ...(items ?? [])]);

  try {
    const creado = await this.repo.create(payload);
    // Reemplazar el ítem optimístico con el real (id correcto del servidor)
    this._data.update(items => items?.map(i => i.id === optimisticItem.id ? creado : i) ?? []);
    return true;
  } catch {
    this._data.set(prev); // Rollback
    this.toast.error('No se pudo crear el producto');
    return false;
  }
}
```

### UPDATE — Actualizar un ítem

```typescript
async actualizarProducto(id: string, patch: Partial<Producto>): Promise<boolean> {
  // 1. Optimistic: mutar en la lista inmediatamente
  const prev = this._data();
  this._data.update(items => items?.map(i => i.id === id ? { ...i, ...patch } : i) ?? []);

  try {
    await this.repo.update(id, patch);
    await this.refreshSilently(); // sync final con BD
    return true;
  } catch {
    this._data.set(prev); // Rollback
    this.toast.error('No se pudo actualizar el producto');
    return false;
  }
}
```

### DELETE — Eliminar un ítem

```typescript
async eliminarProducto(id: string): Promise<boolean> {
  // 1. Optimistic: eliminar de la lista inmediatamente
  const prev = this._data();
  this._data.update(items => items?.filter(i => i.id !== id) ?? []);

  try {
    await this.repo.remove(id);
    return true;
  } catch {
    this._data.set(prev); // Rollback
    this.toast.error('No se pudo eliminar el producto');
    return false;
  }
}
```

### Reglas del patrón de mutaciones

| Regla | Razón |
|---|---|
| Siempre guardar `prev` antes del optimistic update | Permite rollback exacto |
| `refreshSilently()` solo en UPDATE | En CREATE y DELETE la lista ya quedó igual a la del servidor |
| `this.toast.error()` en el catch, con `toast` inyectado como campo | Feedback visible; `inject()` dentro del `catch` lanza `NG0203` |
| Retornar `boolean` (true=éxito, false=error) | El Smart Component puede reaccionar si necesita |
| **NUNCA** llamar `initialize()` post-mutación | Es la entrada del Smart Component; el Facade refresca con `refreshSilently()` |

## Prohibiciones

- **NUNCA** mostrar skeleton si `_data()` ya tiene valor (SWR activo).
- **NUNCA** usar `setInterval`/polling — Supabase Realtime existe para esto.
- **NUNCA** suscribir Realtime sin su correspondiente `dispose()` en el ciclo de vida.
- **NUNCA** suscribir Realtime a VIEWs de Supabase — usar la tabla base subyacente.
- **NUNCA** implementar SWR manualmente — extender `BaseFacade<T>` de `@core/facades/base.facade`.
