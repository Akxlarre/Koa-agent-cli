import { Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Lock, LucideAngularModule } from 'lucide-angular';
import type { MenuOption } from '@core/models/menu.model';
import { MenuComponent } from './menu.component';

@Component({
  imports: [MenuComponent],
  template: `
    <button id="abrir" type="button" [attr.aria-expanded]="menu.isOpen()" (click)="menu.toggle($event)">Exportar</button>
    <app-menu #menu ariaLabel="Exportar" [options]="options" (selected)="choose($event)">Ana</app-menu>
    <button id="otro" type="button">Otro</button>
  `,
})
class HostComponent {
  options: MenuOption[] = [
    { id: 'todo', label: 'Todo' },
    { id: 'h1', label: 'Por formato', header: true },
    { id: 'pdf', label: 'PDF', disabled: true, hint: 'Todavía no hay datos' },
    { id: 'csv', label: 'CSV', separator: true },
  ];
  chosen: string[] = [];
  focusWhenChosen: Element | null = null;
  choose(id: string): void {
    this.chosen.push(id);
    this.focusWhenChosen = document.activeElement;
  }
}

describe('MenuComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let page: HTMLElement;
  const $ = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector)!;
  const option = (id: string) => $(`[data-llm-action="${id}"]`);
  const menu = () => page.querySelector('[role="menu"]');

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent, LucideAngularModule.pick({ Lock })] });
    fixture = TestBed.createComponent(HostComponent);
    page = fixture.nativeElement;
    document.body.appendChild(page);
  });
  afterEach(() => page.remove());

  async function open(): Promise<void> {
    await fixture.whenStable();
    $('#abrir').focus();
    $('#abrir').click();
    await fixture.whenStable();
  }

  async function press(key: string): Promise<void> {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
  }

  it('el botón lo abre y lo cierra, y lleva el foco adentro', async () => {
    await open();
    expect(document.activeElement).toBe(menu());
    expect($('#abrir').getAttribute('aria-expanded')).toBe('true');

    $('#abrir').click();
    await fixture.whenStable();
    expect(menu()).toBeNull();
    expect($('#abrir').getAttribute('aria-expanded')).toBe('false');
  });

  it('elegir avisa cuál, cierra y devuelve el foco antes de avisar', async () => {
    await open();
    option('csv').click();
    await fixture.whenStable();
    expect(fixture.componentInstance.chosen).toEqual(['csv']);
    expect(fixture.componentInstance.focusWhenChosen).toBe($('#abrir'));
    expect(menu()).toBeNull();
  });

  it('una deshabilitada dice por qué y no se elige', async () => {
    await open();
    expect(option('pdf').getAttribute('aria-label')).toBe('PDF. Todavía no hay datos');
    option('pdf').click();
    await fixture.whenStable();
    expect(fixture.componentInstance.chosen).toEqual([]);
    expect(menu()).not.toBeNull();
  });

  it('un título agrupa las que siguen', async () => {
    await open();
    const group = $('[role="group"]');
    expect(group.getAttribute('aria-label')).toBe('Por formato');
    expect(group.querySelectorAll('[role="menuitem"]')).toHaveLength(2);
    expect(group.contains(option('todo'))).toBe(false);
  });

  it('las flechas dan la vuelta; Inicio y Fin van a las puntas', async () => {
    await open();
    const path: [string, string][] = [
      ['ArrowDown', 'todo'],
      ['ArrowDown', 'pdf'],
      ['End', 'csv'],
      ['ArrowDown', 'todo'],
      ['ArrowUp', 'csv'],
      ['Home', 'todo'],
    ];
    for (const [key, id] of path) {
      await press(key);
      expect(document.activeElement, key).toBe(option(id));
    }
  });

  it.each(['Escape', 'Tab'])('%s lo cierra y devuelve el foco al botón', async (key) => {
    await open();
    await press('ArrowDown');
    await press(key);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe($('#abrir'));
  });

  it('un clic en otro control lo cierra y no le saca el foco', async () => {
    await open();
    $('#otro').focus();
    $('#otro').click();
    await fixture.whenStable();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe($('#otro'));
  });
});
