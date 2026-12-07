import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { LayoutDrawerService } from './layout-drawer.service';

@Component({ standalone: true, template: '' })
class StubPanel {}

describe('LayoutDrawerService', () => {
  let service: LayoutDrawerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LayoutDrawerService);
  });

  it('arranca cerrado y sin componente', () => {
    expect(service.isOpen()).toBe(false);
    expect(service.component()).toBeNull();
  });

  it('open() inyecta el componente y abre', () => {
    service.open(StubPanel, 'Detalle', 'user');
    expect(service.isOpen()).toBe(true);
    expect(service.component()).toBe(StubPanel);
    expect(service.title()).toBe('Detalle');
    expect(service.icon()).toBe('user');
  });

  it('close() cierra pero MANTIENE el componente montado', () => {
    // Es intencional: el componente se destruye recién en clear(), después de
    // la animación de salida. Limpiarlo acá produciría un salto visual.
    service.open(StubPanel, 'Detalle');
    service.close();
    expect(service.isOpen()).toBe(false);
    expect(service.component()).toBe(StubPanel);
  });

  it('clear() destruye la vista', () => {
    service.open(StubPanel, 'Detalle');
    service.close();
    service.clear();
    expect(service.component()).toBeNull();
    expect(service.title()).toBe('');
  });

  it('setActions() actualiza acciones sin cerrar el drawer', () => {
    service.open(StubPanel, 'Detalle');
    service.setActions([{ label: 'Guardar', icon: 'save', callback: () => {} }]);
    expect(service.actions().length).toBe(1);
    expect(service.isOpen()).toBe(true);
  });

  it('actions() nunca es undefined', () => {
    expect(service.actions()).toEqual([]);
  });

  it('pasa inputs al componente renderizado', () => {
    // Sin esto el drawer solo servía para pantallas sin datos: no había forma de
    // decirle a un detalle CUÁL registro mostrar.
    service.open(StubPanel, 'Detalle', 'inbox', [], { id: 'abc' });
    expect(service.inputs()).toEqual({ id: 'abc' });
  });

  it('cada nivel de la navegación lleva sus propios inputs', () => {
    service.open(StubPanel, 'Lista', undefined, [], { id: 'lista' });
    service.open(StubPanel, 'Detalle', undefined, [], { id: 'detalle' });
    expect(service.inputs()).toEqual({ id: 'detalle' });

    service.back();
    expect(service.inputs()).toEqual({ id: 'lista' });
  });

  it('abrir de cero no arrastra los inputs de la sesión anterior', () => {
    service.open(StubPanel, 'Detalle', undefined, [], { id: 'abc' });
    service.close();
    service.clear();
    service.open(StubPanel, 'Otro');
    expect(service.inputs()).toBeUndefined();
  });

  describe('ancho fijo', () => {
    it('sin ancho, width() es undefined y la animación usa el default', () => {
      service.open(StubPanel, 'X');
      expect(service.width()).toBeUndefined();
    });

    it('open() guarda el ancho pedido', () => {
      service.open(StubPanel, 'X', undefined, undefined, undefined, 520);
      expect(service.width()).toBe(520);
    });
  });

  describe('pregunta de cierre', () => {
    it('requestClose() sin pregunta registrada cierra', async () => {
      service.open(StubPanel, 'X');
      await service.requestClose();
      expect(service.isOpen()).toBe(false);
    });

    it('si la pregunta responde que no, el panel sigue abierto', async () => {
      service.open(StubPanel, 'X');
      service.setCloseGuard(() => false);
      await service.requestClose();
      expect(service.isOpen()).toBe(true);
    });

    it('si responde que sí (también async), cierra', async () => {
      service.open(StubPanel, 'X');
      service.setCloseGuard(() => Promise.resolve(true));
      await service.requestClose();
      expect(service.isOpen()).toBe(false);
    });

    it('close() no pregunta: es el cierre que decide el propio componente', () => {
      service.open(StubPanel, 'X');
      const guard = vi.fn(() => false);
      service.setCloseGuard(guard);
      service.close();
      expect(guard).not.toHaveBeenCalled();
      expect(service.isOpen()).toBe(false);
    });

    it('dos pedidos mientras la pregunta espera no la hacen dos veces', async () => {
      service.open(StubPanel, 'X');
      let responder!: (ok: boolean) => void;
      const guard = vi.fn(() => new Promise<boolean>((r) => (responder = r)));
      service.setCloseGuard(guard);
      const primero = service.requestClose();
      const segundo = service.requestClose();
      responder(true);
      await Promise.all([primero, segundo]);
      expect(guard).toHaveBeenCalledTimes(1);
      expect(service.isOpen()).toBe(false);
    });

    it('si la pregunta falla, el panel no se cierra y se puede volver a pedir', async () => {
      service.open(StubPanel, 'X');
      service.setCloseGuard(() => Promise.reject(new Error('boom')));
      await expect(service.requestClose()).rejects.toThrow('boom');
      expect(service.isOpen()).toBe(true);
      service.setCloseGuard(() => true);
      await service.requestClose();
      expect(service.isOpen()).toBe(false);
    });

    it('abrir otro componente descarta la pregunta del anterior', async () => {
      service.open(StubPanel, 'X');
      service.setCloseGuard(() => false);
      service.open(StubPanel, 'Otro');
      await service.requestClose();
      expect(service.isOpen()).toBe(false);
    });

    it('back() descarta la pregunta: el componente restaurado registra la suya', async () => {
      service.open(StubPanel, 'Lista');
      service.open(StubPanel, 'Detalle');
      service.setCloseGuard(() => false);
      service.back();
      await service.requestClose();
      expect(service.isOpen()).toBe(false);
    });

    it('clear() descarta la pregunta', async () => {
      service.open(StubPanel, 'X');
      service.setCloseGuard(() => false);
      service.close();
      service.clear();
      service.open(StubPanel, 'Y');
      await service.requestClose();
      expect(service.isOpen()).toBe(false);
    });
  });
});
