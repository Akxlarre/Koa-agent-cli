import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { vi } from 'vitest';
import { ConfirmModalService } from './confirm-modal.service';
import { LayoutDrawerFacadeService } from './layout-drawer.facade.service';
import { LayoutDrawerService } from './layout-drawer.service';

@Component({ standalone: true, template: '' })
class StubPanel {}

describe('LayoutDrawerFacadeService', () => {
  let facade: LayoutDrawerFacadeService;
  let service: LayoutDrawerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    facade = TestBed.inject(LayoutDrawerFacadeService);
    service = TestBed.inject(LayoutDrawerService);
  });

  it('expone el estado del service subyacente', () => {
    service.open(StubPanel, 'Título');
    expect(facade.isOpen()).toBe(true);
    expect(facade.title()).toBe('Título');
  });

  it('open() delega en el service', () => {
    facade.open(StubPanel, 'Desde la facade', 'settings');
    expect(service.isOpen()).toBe(true);
    expect(service.icon()).toBe('settings');
  });

  it('close() delega en el service', () => {
    facade.open(StubPanel, 'X');
    facade.close();
    expect(service.isOpen()).toBe(false);
  });

  it('setActions() delega en el service', () => {
    facade.open(StubPanel, 'X');
    facade.setActions([{ label: 'A', icon: 'check', callback: () => {} }]);
    expect(service.actions().length).toBe(1);
  });

  it('setBadge() y back() delegan en el service', () => {
    facade.open(StubPanel, 'Lista');
    facade.open(StubPanel, 'Alta');
    facade.setBadge('Paso 2 de 6');
    expect([facade.badge(), facade.canGoBack()]).toEqual(['Paso 2 de 6', true]);
    facade.back();
    expect([facade.title(), facade.badge(), facade.canGoBack()]).toEqual(['Lista', null, false]);
  });

  it('NO re-expone clear() — es responsabilidad del componente del drawer', () => {
    // El facade es la superficie que ve la UI. clear() destruye la vista y solo
    // debe llamarlo el componente del drawer cuando GSAP terminó la salida.
    // Exponerlo acá invitaría a cualquier componente a matar la animación.
    expect((facade as unknown as { clear?: unknown }).clear).toBeUndefined();
  });

  it('requestClose() respeta la pregunta registrada con setCloseGuard()', async () => {
    facade.open(StubPanel, 'X');
    facade.setCloseGuard(() => false);
    await facade.requestClose();
    expect(service.isOpen()).toBe(true);
    facade.setCloseGuard(null);
    await facade.requestClose();
    expect(service.isOpen()).toBe(false);
  });

  it('open() pasa el ancho fijo al service', () => {
    facade.open(StubPanel, 'X', undefined, undefined, undefined, 480);
    expect(service.width()).toBe(480);
  });

  describe('guardUnsavedChanges()', () => {
    it('sin cambios, cierra sin preguntar', async () => {
      const confirm = vi.spyOn(TestBed.inject(ConfirmModalService), 'confirm');
      facade.open(StubPanel, 'Editar');
      facade.guardUnsavedChanges(() => false);
      await facade.requestClose();
      expect(confirm).not.toHaveBeenCalled();
      expect(facade.isOpen()).toBe(false);
    });

    it('con cambios, pregunta: «Seguir editando» lo deja abierto y «Descartar» lo cierra', async () => {
      const confirm = vi.spyOn(TestBed.inject(ConfirmModalService), 'confirm');
      facade.open(StubPanel, 'Editar');
      facade.guardUnsavedChanges(() => true);

      confirm.mockResolvedValue(false);
      await facade.requestClose();
      expect(facade.isOpen()).toBe(true);

      confirm.mockResolvedValue(true);
      await facade.requestClose();
      expect(facade.isOpen()).toBe(false);
    });
  });
});
