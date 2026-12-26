import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SearchPanelService } from '@core/services/search-panel.service';
import { SearchShortcutDirective } from './search-shortcut.directive';

@Component({ imports: [SearchShortcutDirective], template: '<main appSearchShortcut></main>' })
class HostComponent {
  readonly search = inject(SearchPanelService);
}

describe('SearchShortcutDirective', () => {
  function press(init: KeyboardEventInit): { open: boolean; prevented: boolean } {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const event = new KeyboardEvent('keydown', { cancelable: true, ...init });
    document.dispatchEvent(event);
    return { open: fixture.componentInstance.search.isOpen(), prevented: event.defaultPrevented };
  }

  it.each([
    ['Ctrl+K', { key: 'k', ctrlKey: true }],
    ['Cmd+K', { key: 'k', metaKey: true }],
    ['Ctrl+K con Bloq Mayús', { key: 'K', ctrlKey: true }],
  ])('%s abre el buscador en lugar del atajo del navegador', (_, init) => {
    expect(press(init)).toEqual({ open: true, prevented: true });
  });

  it('una K sola se escribe', () => {
    expect(press({ key: 'k' })).toEqual({ open: false, prevented: false });
  });
});
