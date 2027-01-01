import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  AlertTriangle,
  Bell,
  CheckCircle,
  ChevronRight,
  Home,
  Info,
  LogOut,
  LucideAngularModule,
  Menu,
  Moon,
  Settings,
  Sun,
  User,
} from 'lucide-angular';
import { vi } from 'vitest';
import { AuthFacade } from '@core/services/auth.facade';
import { NotificationsService } from '@core/services/notifications.service';
import { LayoutDrawerService } from '@core/services/layout-drawer.service';
import { ThemeService } from '@core/services/theme.service';
import { AccountDrawerComponent } from './account-drawer.component';
import { TopbarComponent } from './topbar.component';

describe('TopbarComponent', () => {
  let fixture: ComponentFixture<TopbarComponent>;
  let host: HTMLElement;
  let drawer: LayoutDrawerService;
  const logout = vi.fn();

  beforeEach(async () => {
    logout.mockClear();
    const icons = {
      AlertTriangle,
      Bell,
      CheckCircle,
      ChevronRight,
      Home,
      Info,
      LogOut,
      Menu,
      Moon,
      Settings,
      Sun,
      User,
    };
    const currentUser = signal({ name: 'Ana Rojas', email: 'ana@ejemplo.com', initials: 'AR' });
    TestBed.configureTestingModule({
      imports: [TopbarComponent, LucideAngularModule.pick(icons)],
      providers: [
        provideRouter([]),
        { provide: AuthFacade, useValue: { currentUser, logout } },
      ],
    });
    drawer = TestBed.inject(LayoutDrawerService);
    fixture = TestBed.createComponent(TopbarComponent);
    host = fixture.nativeElement;
    await fixture.whenStable();
  });

  const button = (action: string) =>
    host.querySelector<HTMLButtonElement>(`button[data-llm-action="${action}"]`)!;

  async function chooseFromUserMenu(action: string): Promise<void> {
    button('open-user-profile-menu').click();
    await fixture.whenStable();
    // PrimeNG lo dibuja en <body>, fuera del componente.
    document.querySelector<HTMLElement>(`.p-menu [data-llm-action="${action}"]`)!.click();
    await fixture.whenStable();
  }

  it('desde el menú de usuario se puede cerrar la sesión', async () => {
    await chooseFromUserMenu('sign-out');
    expect(logout).toHaveBeenCalledOnce();
  });

  it('«Mi perfil» y «Ajustes» abren la misma cuenta, cada uno en su pestaña', async () => {
    await chooseFromUserMenu('open-profile');
    expect(drawer.component()).toBe(AccountDrawerComponent);
    expect(drawer.inputs()).toEqual({ tab: 'profile' });

    await chooseFromUserMenu('open-settings');
    expect(drawer.inputs()).toEqual({ tab: 'settings' });
    expect(drawer.canGoBack()).toBe(false);
  });

  it('el botón de la cuenta empieza por las iniciales que se ven', () => {
    const boton = button('open-user-profile-menu');
    expect(boton.textContent?.trim()).toBe('AR');
    expect(boton.getAttribute('aria-label')).toBe('AR, menú de Ana Rojas');
  });

  it('la campana dice cuántas hay sin leer', async () => {
    const aviso = { title: 'Un aviso', message: '', createdAt: new Date() };
    TestBed.inject(NotificationsService).setNotifications([
      { ...aviso, id: '1', read: false },
      { ...aviso, id: '2', read: false },
      { ...aviso, id: '3', read: true },
    ]);
    await fixture.whenStable();
    expect(button('open-notifications-panel').getAttribute('aria-label')).toBe(
      'Notificaciones: 2 sin leer',
    );
  });

  it('el botón del tema dice lo que va a pasar al tocarlo, y es lo que pasa', async () => {
    TestBed.inject(ThemeService).setColorMode('light');
    await fixture.whenStable();
    expect(button('toggle-theme').getAttribute('aria-label')).toBe('Usar el modo oscuro');

    button('toggle-theme').click();
    await fixture.whenStable();
    expect(TestBed.inject(ThemeService).darkMode()).toBe(true);
    expect(button('toggle-theme').getAttribute('aria-label')).toBe('Usar el modo claro');
  });
});
