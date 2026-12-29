import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { CheckCircle, Circle, LucideAngularModule } from 'lucide-angular';
import { vi } from 'vitest';
import { AuthFacade } from '@core/services/auth.facade';
import { ResetPasswordComponent } from './reset-password.component';

describe('ResetPasswordComponent', () => {
  let fixture: ComponentFixture<ResetPasswordComponent>;
  let navigate: ReturnType<typeof vi.spyOn>;
  const auth = {
    currentUser: signal({ name: 'Ana Rojas', email: 'ana@ejemplo.com' }),
    completePasswordRecovery: vi.fn(),
    logout: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    auth.completePasswordRecovery.mockResolvedValue({ error: null });
    TestBed.configureTestingModule({
      imports: [ResetPasswordComponent, LucideAngularModule.pick({ CheckCircle, Circle })],
      providers: [provideRouter([]), { provide: AuthFacade, useValue: auth }],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(ResetPasswordComponent);
    fixture.detectChanges();
  });

  const element = () => fixture.nativeElement as HTMLElement;
  const saveButton = () => element().querySelector<HTMLButtonElement>('button[type=submit]')!;

  function type(password: string, confirm = password) {
    fixture.componentInstance.password.set(password);
    fixture.componentInstance.confirm.set(confirm);
    fixture.detectChanges();
  }

  it('dice de qué cuenta es la contraseña', () => {
    expect(element().textContent).toContain('ana@ejemplo.com');
  });

  it.each([
    ['no cumple la política', 'corta1', 'corta1'],
    ['incluye el nombre de la persona', 'AnaRojas2026', 'AnaRojas2026'],
    ['no coincide con la repetida', 'BosqueNorte42', 'BosqueNorte43'],
  ])('no deja guardar si %s', async (_, password, confirm) => {
    type(password, confirm);
    expect(saveButton().disabled).toBe(true);
    await fixture.componentInstance.onSubmit();
    expect(auth.completePasswordRecovery).not.toHaveBeenCalled();
  });

  it('guarda una sola vez, aunque sea doble clic, y entra a la app', async () => {
    type('BosqueNorte42');
    const { componentInstance: component } = fixture;
    await Promise.all([component.onSubmit(), component.onSubmit()]);
    expect(auth.completePasswordRecovery.mock.calls).toEqual([['BosqueNorte42']]);
    expect(navigate).toHaveBeenCalledWith('/app');
  });

  it('si Supabase la rechaza, dice por qué y deja probar otra', async () => {
    auth.completePasswordRecovery.mockResolvedValue({ error: { message: 'Usa una diferente.' } });
    type('BosqueNorte42');
    await fixture.componentInstance.onSubmit();
    fixture.detectChanges();
    expect(element().textContent).toContain('Usa una diferente.');
    expect(saveButton().disabled).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('tiene salida para quien abrió el enlace de otra cuenta', () => {
    element().querySelector<HTMLButtonElement>('[data-llm-action="sign-out"]')!.click();
    expect(auth.logout).toHaveBeenCalled();
  });
});
