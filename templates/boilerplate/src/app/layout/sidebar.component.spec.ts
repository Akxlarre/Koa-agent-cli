import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home, LucideAngularModule } from 'lucide-angular';
import { LayoutService } from '@core/services/layout.service';
import { MenuConfigService, type NavItem } from '@core/services/menu-config.service';
import { SidebarComponent } from './sidebar.component';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class PageComponent {}

const item = (label: string, section?: string): NavItem => ({
  label,
  section,
  icon: 'home',
  routerLink: `/app/${label.toLowerCase()}`,
});

describe('SidebarComponent', () => {
  let fixture: ComponentFixture<SidebarComponent>;
  let host: HTMLElement;
  let layout: LayoutService;
  let opener: HTMLButtonElement;

  beforeEach(async () => {
    const menuItems = signal([
      item('Inicio'),
      item('Productos', 'Ventas'),
      item('Roles', 'Configuración'),
      item('Pedidos', 'Ventas'),
    ]);
    TestBed.configureTestingModule({
      imports: [SidebarComponent, LucideAngularModule.pick({ Home })],
      providers: [
        provideRouter([{ path: '**', component: PageComponent }]),
        { provide: MenuConfigService, useValue: { menuItems } },
      ],
    });
    opener = document.createElement('button');
    document.body.append(opener);
    layout = TestBed.inject(LayoutService);
    fixture = TestBed.createComponent(SidebarComponent);
    host = fixture.nativeElement;
    document.body.append(host);
    await fixture.whenStable();
  });

  afterEach(() => {
    opener.remove();
    host.remove();
  });

  async function open(): Promise<void> {
    opener.focus();
    layout.toggleSidebar();
    await fixture.whenStable();
  }

  it('junta las opciones de una misma sección; las que no tienen van primero y sin título', () => {
    const groups = [...host.querySelectorAll('ul')].map((list) => [
      list.getAttribute('aria-label'),
      [...list.querySelectorAll('a')].map((link) => link.textContent?.trim()),
    ]);
    expect(groups).toEqual([
      [null, ['Inicio']],
      ['Ventas', ['Productos', 'Pedidos']],
      ['Configuración', ['Roles']],
    ]);
  });

  it('al abrirlo, el foco entra al menú; con Escape se cierra y vuelve al botón', async () => {
    await open();
    expect(host.classList).toContain('is-open');
    expect(document.activeElement).toBe(host.querySelector('nav'));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(layout.sidebarOpen()).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('se cierra al elegir una pantalla', async () => {
    await open();
    host.querySelector<HTMLAnchorElement>('[data-llm-nav="/app/pedidos"]')!.click();
    expect(layout.sidebarOpen()).toBe(false);
  });

  it('se cierra al salir con el teclado, y no le quita el foco a donde fue', async () => {
    await open();
    opener.focus();
    await fixture.whenStable();
    expect(layout.sidebarOpen()).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});
