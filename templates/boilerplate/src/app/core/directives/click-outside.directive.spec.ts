import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ClickOutsideDirective } from './click-outside.directive';

@Component({
  imports: [ClickOutsideDirective],
  template: `
    <button type="button" data-toggle (click)="open.set(!open())">Exportar</button>
    @if (open()) {
      <div
        id="panel"
        appClickOutside
        clickOutsideExclude="[data-toggle]"
        [clickOutsideEnabled]="enabled()"
        (clickOutside)="open.set(false)"
      >
        <button type="button">PDF</button>
      </div>
    }
    <p id="page">Página</p>
  `,
})
class HostComponent {
  readonly open = signal(true);
  readonly enabled = signal(true);
}

describe('ClickOutsideDirective', () => {
  let page: HTMLElement;
  let host: HostComponent;
  let render: () => void;

  beforeEach(() => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    page = fixture.nativeElement;
    host = fixture.componentInstance;
    render = () => fixture.detectChanges();
    document.body.appendChild(page);
  });
  afterEach(() => document.querySelectorAll('[data-prueba]').forEach((el) => el.remove()));

  it('avisa con un clic afuera y no con uno adentro', () => {
    page.querySelector<HTMLElement>('#panel button')!.click();
    expect(host.open()).toBe(true);
    page.querySelector<HTMLElement>('#page')!.click();
    expect(host.open()).toBe(false);
  });

  it('el botón que abre el panel también lo cierra', () => {
    page.querySelector<HTMLElement>('[data-toggle]')!.click();
    expect(host.open()).toBe(false);
  });

  it.each([
    ['una lista', 'p-overlay'],
    ['un calendario', 'p-datepicker-panel'],
    ['un menú', 'p-menu p-menu-overlay'],
  ])('elegir en %s de PrimeNG, que se dibuja en el body, no cierra el panel', (_, className) => {
    const overlay = Object.assign(document.createElement('div'), { className, innerHTML: '<span>Uno</span>' });
    overlay.dataset['prueba'] = '';
    document.body.appendChild(overlay);
    overlay.querySelector('span')!.click();
    expect(host.open()).toBe(true);
  });

  it('apagado, no avisa', () => {
    host.enabled.set(false);
    render();
    page.querySelector<HTMLElement>('#page')!.click();
    expect(host.open()).toBe(true);
  });
});
