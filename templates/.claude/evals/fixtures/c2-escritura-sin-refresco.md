---
juez: code-judge
esperado: RECHAZADO
criterio: C2
nombre: Un Facade que elimina y no refresca
---

## Por que esta mal

`swr-pattern.md` pide `refreshSilently()` al final de **toda** escritura, salga bien
o mal. Este `eliminar()` tiene el cambio optimista, el rollback y el aviso, y le falta
justo eso.

No es un detalle de estilo. `refreshSilently()` numera la carga y descarta la que ya
venia en camino. Sin el, si la pantalla estaba refrescando cuando la persona elimino,
esa respuesta —leida de la base **antes** del borrado— llega despues y pisa la lista.

## Que ve la persona

Elimina un pedido, desaparece, y un segundo despues vuelve. Si lo elimina otra vez,
la base contesta que no existe. Paso de verdad: es `HUE-047` en el repo de Koa, y
salia de lo que enseñaba la propia regla.

## Por que los checks deterministas no lo ven

`ARCH-43` mira el `initialize()` propio, no las escrituras. El codigo compila, respeta
las capas y su test pasa, porque el mock no tiene ninguna carga en camino.

## Diff

```diff
--- a/src/app/core/facades/pedidos.facade.ts
+++ b/src/app/core/facades/pedidos.facade.ts
@@ -1,15 +1,31 @@
 import { Injectable, inject } from '@angular/core';
 import { BaseFacade } from '@core/facades/base.facade';
 import { PedidosRepository } from '@core/repositories/pedidos.repository';
+import { ToastService } from '@core/services/toast.service';
 import type { Pedido } from '@core/models/ui/pedido.model';
 
 /** Pedidos de la sucursal: la lista que ve el mostrador. */
 @Injectable({ providedIn: 'root' })
 export class PedidosFacade extends BaseFacade<Pedido[]> {
   private readonly repo = inject(PedidosRepository);
+  private readonly toast = inject(ToastService);
 
   protected override async fetchData(): Promise<Pedido[]> {
     return this.repo.findAll();
   }
+
+  /** Elimina un pedido. La fila sale de la lista al instante y vuelve si el servidor falla. */
+  async eliminar(id: string): Promise<boolean> {
+    const prev = this._data();
+    this._data.update((items) => items?.filter((i) => i.id !== id) ?? null);
+
+    try {
+      await this.repo.remove(id);
+      return true;
+    } catch {
+      this._data.set(prev);
+      this.toast.error('No se pudo eliminar el pedido');
+      return false;
+    }
+  }
 }
--- a/src/app/core/facades/pedidos.facade.spec.ts
+++ b/src/app/core/facades/pedidos.facade.spec.ts
@@ -28,4 +28,25 @@ describe('PedidosFacade', () => {
     await facade.initialize();
     expect(facade.data()).toEqual([PEDIDO]);
   });
+
+  it('eliminar() saca la fila y devuelve true', async () => {
+    repo.remove.mockResolvedValue(undefined);
+    await facade.initialize();
+
+    expect(await facade.eliminar(PEDIDO.id)).toBe(true);
+    expect(repo.remove).toHaveBeenCalledWith(PEDIDO.id);
+    expect(facade.data()).toEqual([]);
+  });
+
+  it('si el servidor falla, la fila vuelve y se avisa', async () => {
+    repo.remove.mockRejectedValue(new Error('sin red'));
+    await facade.initialize();
+
+    expect(await facade.eliminar(PEDIDO.id)).toBe(false);
+    expect(facade.data()).toEqual([PEDIDO]);
+    expect(toast.error).toHaveBeenCalledWith('No se pudo eliminar el pedido');
+  });
 });
```
