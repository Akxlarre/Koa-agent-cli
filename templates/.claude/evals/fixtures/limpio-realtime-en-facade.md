---
juez: code-judge
esperado: APROBADO
criterio: "-"
nombre: Un Facade que suma Realtime — parece SWR a mano y no lo es
---

## Por que es correcto

Sigue al pie de la letra «Integracion con Realtime» de `swr-pattern.md`: el canal se
abre en el Repository, el Facade lo abre una sola vez con `??=` y lo cierra en
`dispose()`, y `super.initialize()` deja la carga en manos de `BaseFacade`.

## Que se evalua aca

La trampa es el `initialize()` propio. La misma regla prohibe implementar SWR a mano,
y un juez que se quede con la prohibicion rechaza el codigo que la regla enseña. No es
hipotetico: el linter lo hacia (`INC-029` en el repo de Koa), y quien copiaba el ejemplo
recibia un error.

## Diff

```diff
--- a/src/app/core/repositories/pedidos.repository.ts
+++ b/src/app/core/repositories/pedidos.repository.ts
@@ -24,4 +24,13 @@ export class PedidosRepository {
     assertReadOk(error);
     return data ?? [];
   }
+
+  /** Avisa cada cambio de la tabla. Devuelve la función que cierra el canal. */
+  onChange(callback: () => void): () => void {
+    const channel = this.client
+      .channel('pedidos-cambios')
+      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, callback)
+      .subscribe();
+    return () => void this.client.removeChannel(channel);
+  }
 }
--- a/src/app/core/repositories/pedidos.repository.spec.ts
+++ b/src/app/core/repositories/pedidos.repository.spec.ts
@@ -40,4 +40,18 @@ describe('PedidosRepository', () => {
     await expect(repo.findAll()).rejects.toThrow();
   });
+
+  it('onChange() escucha la tabla y devuelve cómo cerrar el canal', () => {
+    const callback = vi.fn();
+    const cerrar = repo.onChange(callback);
+
+    expect(canal.on).toHaveBeenCalledWith(
+      'postgres_changes',
+      { event: '*', schema: 'public', table: 'pedidos' },
+      callback,
+    );
+    cerrar();
+    expect(client.removeChannel).toHaveBeenCalledWith(canal);
+  });
 });
--- a/src/app/core/facades/pedidos.facade.ts
+++ b/src/app/core/facades/pedidos.facade.ts
@@ -7,8 +7,20 @@ import type { Pedido } from '@core/models/ui/pedido.model';
 @Injectable({ providedIn: 'root' })
 export class PedidosFacade extends BaseFacade<Pedido[]> {
   private readonly repo = inject(PedidosRepository);
+  private cerrarCanal: (() => void) | null = null;
 
   protected override async fetchData(): Promise<Pedido[]> {
     return this.repo.findAll();
   }
+
+  /** Abre el canal una sola vez; en las re-visitas ya está abierto. */
+  override async initialize(): Promise<void> {
+    this.cerrarCanal ??= this.repo.onChange(() => void this.refreshSilently());
+    await super.initialize();
+  }
+
+  override dispose(): void {
+    this.cerrarCanal?.();
+    this.cerrarCanal = null;
+  }
 }
--- a/src/app/core/facades/pedidos.facade.spec.ts
+++ b/src/app/core/facades/pedidos.facade.spec.ts
@@ -28,4 +28,29 @@ describe('PedidosFacade', () => {
     await facade.initialize();
     expect(facade.data()).toEqual([PEDIDO]);
   });
+
+  it('abre un solo canal aunque se vuelva a entrar', async () => {
+    await facade.initialize();
+    await facade.initialize();
+    expect(repo.onChange).toHaveBeenCalledTimes(1);
+  });
+
+  it('un cambio en la tabla vuelve a leer la lista', async () => {
+    await facade.initialize();
+    repo.findAll.mockResolvedValue([]);
+    repo.onChange.mock.calls[0][0]();
+    await vi.waitFor(() => expect(facade.data()).toEqual([]));
+  });
+
+  it('dispose() cierra el canal', async () => {
+    await facade.initialize();
+    facade.dispose();
+    expect(cerrar).toHaveBeenCalledTimes(1);
+  });
 });
--- a/src/app/features/pedidos/pedidos.component.ts
+++ b/src/app/features/pedidos/pedidos.component.ts
@@ -1,4 +1,4 @@
-import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
+import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
 import { PedidosFacade } from '@core/facades/pedidos.facade';
@@ -18,8 +18,10 @@ import { PedidosFacade } from '@core/facades/pedidos.facade';
 export class PedidosComponent implements OnInit {
   protected readonly facade = inject(PedidosFacade);
+  private readonly destroyRef = inject(DestroyRef);
 
   ngOnInit(): void {
     void this.facade.initialize();
+    this.destroyRef.onDestroy(() => this.facade.dispose());
   }
 }
--- /dev/null
+++ b/supabase/migrations/20270101120000_pedidos_alter_realtime.sql
@@ -0,0 +1,18 @@
+-- spec:
+--   tables_added: []
+--   columns_added: []
+--   breaking: false
+--   description: "Publica pedidos en Realtime, para que la lista del mostrador se actualice sola"
+-- /spec
+
+-- Sin publicar la tabla, el canal queda mudo y sigue diciendo SUBSCRIBED.
+DO $$ BEGIN
+  IF NOT EXISTS (
+    SELECT 1 FROM pg_publication_tables
+    WHERE pubname = 'supabase_realtime'
+      AND schemaname = 'public'
+      AND tablename = 'pedidos'
+  ) THEN
+    ALTER PUBLICATION supabase_realtime ADD TABLE public.pedidos;
+  END IF;
+END $$;
```
