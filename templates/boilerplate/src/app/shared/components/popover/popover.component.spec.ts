import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PopoverComponent } from './popover.component';

@Component({
  imports: [PopoverComponent],
  template: `
    @if (page()) {
      <button id="abrir" type="button" (click)="panel.toggle($event)">Filtros</button>
      <app-popover #panel ariaLabel="Filtros" (opened)="adentro.focus()">
        <button #adentro id="adentro" type="button">Aplicar</button>
      </app-popover>
    }
  `,
})
class HostComponent {
  readonly page = signal(true);
}

describe('PopoverComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let page: HTMLElement;
  const button = () => page.querySelector<HTMLElement>('#abrir')!;
  const panel = () => page.querySelector<HTMLElement>('[role="dialog"]');
  const escape = () =>
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    page = fixture.nativeElement;
    document.body.appendChild(page);
    await fixture.whenStable();
    button().focus();
    button().click();
    await fixture.whenStable();
  });
  afterEach(() => page.remove());

  it('avisa cuando ya se ve, para llevar el foco adentro', () => {
    expect(panel()!.getAttribute('aria-label')).toBe('Filtros');
    expect(document.activeElement!.id).toBe('adentro');
  });

  it('un clic adentro no lo cierra; uno afuera, sí', async () => {
    page.querySelector<HTMLElement>('#adentro')!.click();
    await fixture.whenStable();
    expect(panel()).not.toBeNull();
    document.body.click();
    await fixture.whenStable();
    expect(panel()).toBeNull();
  });

  it('Escape lo cierra, devuelve el foco y no cierra además lo que haya debajo', async () => {
    const below = vi.fn();
    document.addEventListener('keydown', below);
    escape();
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button());
    expect(below).not.toHaveBeenCalled();

    escape();
    expect(below).toHaveBeenCalledOnce();
    document.removeEventListener('keydown', below);
  });

  it('si se va la página con el panel abierto, no queda escuchando', async () => {
    fixture.componentInstance.page.set(false);
    await fixture.whenStable();
    const below = vi.fn();
    document.addEventListener('keydown', below);
    escape();
    expect(below).toHaveBeenCalledOnce();
    document.removeEventListener('keydown', below);
  });
});
