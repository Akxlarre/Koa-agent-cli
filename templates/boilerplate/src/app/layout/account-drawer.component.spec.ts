import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Circle,
  Lock,
  LucideAngularModule,
  Mail,
  Settings,
  User,
} from 'lucide-angular';
import { vi } from 'vitest';
import { AuthFacade } from '@core/services/auth.facade';
import { LayoutDrawerFacadeService } from '@core/services/layout-drawer.facade.service';
import { ThemeService } from '@core/services/theme.service';
import { ToastService } from '@core/services/toast.service';
import { AccountDrawerComponent } from './account-drawer.component';

const NEW_PASSWORD = 'cuaderno-azul-27';

describe('AccountDrawerComponent', () => {
  let fixture: ComponentFixture<AccountDrawerComponent>;
  let host: HTMLElement;
  const auth = {
    currentUser: signal({
      name: 'Ana Rojas',
      email: 'ana@ejemplo.com',
      initials: 'AR',
      role: 'admin',
    }),
    changePassword: vi.fn(),
  };
  const theme = { mode: signal('system'), setColorMode: vi.fn() };
  const toast = { success: vi.fn() };
  let hasChanges: () => boolean;

  beforeEach(async () => {
    vi.clearAllMocks();
    const icons = { CheckCircle, ChevronDown, ChevronUp, Circle, Lock, Mail, Settings, User };
    TestBed.configureTestingModule({
      imports: [AccountDrawerComponent, LucideAngularModule.pick(icons)],
      providers: [
        { provide: AuthFacade, useValue: auth },
        { provide: ThemeService, useValue: theme },
        { provide: ToastService, useValue: toast },
        {
          provide: LayoutDrawerFacadeService,
          useValue: { guardUnsavedChanges: (check: () => boolean) => (hasChanges = check) },
        },
      ],
    });
    fixture = TestBed.createComponent(AccountDrawerComponent);
    host = fixture.nativeElement;
    await fixture.whenStable();
  });

  const field = (id: string) => host.querySelector<HTMLInputElement>(`#account-${id}-password`)!;
  const save = () => host.querySelector<HTMLButtonElement>('[data-llm-action="save-password"]')!;
  const panel = (id: string) => host.querySelector<HTMLElement>(`#account-panel-${id}`)!;

  async function write(values: Record<string, string>): Promise<void> {
    for (const [id, value] of Object.entries(values)) {
      field(id).value = value;
      field(id).dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
  }

  it('abre en la pestaña que le piden', async () => {
    fixture.componentRef.setInput('tab', 'settings');
    await fixture.whenStable();
    expect(panel('profile').classList).toContain('hidden');
    expect(panel('settings').classList).not.toContain('hidden');
  });

  it('deja cambiar la contraseña cuando la nueva cumple y está escrita dos veces igual', async () => {
    await write({ current: 'la-de-antes', new: NEW_PASSWORD, confirm: 'otra-cosa' });
    expect(save().disabled).toBe(true);
    expect(host.textContent).toContain('Las contraseñas no coinciden.');

    await write({ confirm: NEW_PASSWORD });
    expect(save().disabled).toBe(false);
  });

  it('al cambiarla avisa y vacía los campos', async () => {
    auth.changePassword.mockResolvedValue({ error: null });
    await write({ current: 'la-de-antes', new: NEW_PASSWORD, confirm: NEW_PASSWORD });
    expect(hasChanges()).toBe(true);

    save().click();
    await fixture.whenStable();

    expect(auth.changePassword).toHaveBeenCalledWith('la-de-antes', NEW_PASSWORD);
    expect(toast.success).toHaveBeenCalledOnce();
    expect(hasChanges()).toBe(false);
  });

  it('si la actual no es correcta, lo dice y no borra lo escrito', async () => {
    const error = new Error('La contraseña actual no es correcta.');
    auth.changePassword.mockResolvedValue({ error });
    await write({ current: 'mala', new: NEW_PASSWORD, confirm: NEW_PASSWORD });

    save().click();
    await fixture.whenStable();

    expect(host.querySelector('form [role="alert"]')!.textContent).toContain(error.message);
    expect(hasChanges()).toBe(true);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('el tema se elige entre claro, oscuro y el del equipo', async () => {
    const dark = [...panel('settings').querySelectorAll<HTMLElement>('p-togglebutton')].find((el) =>
      el.textContent?.includes('Oscuro'),
    )!;
    dark.click();
    expect(theme.setColorMode).toHaveBeenCalledWith('dark');
  });
});
