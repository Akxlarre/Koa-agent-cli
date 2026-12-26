import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AlertCircle, CheckCircle, Circle, Info, Lock, LucideAngularModule } from 'lucide-angular';
import { vi } from 'vitest';
import { AuthFacade } from '@core/services/auth.facade';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let navigate: ReturnType<typeof vi.spyOn>;
  const isAuthenticated = signal(false);
  const passwordRecovery = signal(false);
  const sessionError = signal<string | null>(null);
  const auth = {
    isAuthenticated,
    passwordRecovery,
    sessionError,
    login: vi.fn(),
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    isAuthenticated.set(false);
    passwordRecovery.set(false);
    sessionError.set(null);
    auth.login.mockResolvedValue({ error: null });
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });

    TestBed.configureTestingModule({
      imports: [
        LoginComponent,
        LucideAngularModule.pick({ AlertCircle, CheckCircle, Circle, Info, Lock }),
      ],
      providers: [provideRouter([]), { provide: AuthFacade, useValue: auth }],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(LoginComponent);
  });

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /** Abre la pantalla como lo hace el Router: los query params llegan como inputs. */
  function open(query: { returnUrl?: string; aviso?: string } = {}) {
    for (const [name, value] of Object.entries(query)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  async function submit(values: { email?: string; password?: string } = {}) {
    const component = fixture.componentInstance;
    component.email.set(values.email ?? 'ana@ejemplo.com');
    component.password.set(values.password ?? 'clave');
    await component.onSubmit();
    fixture.detectChanges();
  }

  describe('a dónde va al entrar', () => {
    it.each([
      ['la pantalla que se había pedido', '/app/pedidos?vista=mes', '/app/pedidos?vista=mes'],
      ['/app si no se pidió ninguna', undefined, '/app'],
      ['/app si la URL es de otro sitio', 'https://evil.test/app', '/app'],
      ['/app si la URL no tiene protocolo', '//evil.test/app', '/app'],
    ])('%s', (_, returnUrl, expected) => {
      open({ returnUrl });
      isAuthenticated.set(true);
      fixture.detectChanges();
      expect(navigate).toHaveBeenCalledWith(expected);
    });

    it('con una recuperación pendiente no entra: AuthFacade la lleva a la contraseña', () => {
      open();
      passwordRecovery.set(true);
      isAuthenticated.set(true);
      fixture.detectChanges();
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('iniciar sesión', () => {
    it('no exige la política de contraseñas nuevas: una cuenta vieja tiene que poder entrar', async () => {
      open();
      await submit({ password: 'corta' });
      expect(auth.login).toHaveBeenCalledWith('ana@ejemplo.com', 'corta');
    });

    it('un doble clic manda una sola petición', async () => {
      open();
      await Promise.all([submit(), submit()]);
      expect(auth.login).toHaveBeenCalledTimes(1);
    });

    it('muestra el error y deja reintentar', async () => {
      auth.login.mockResolvedValue({ error: { message: 'Correo o contraseña incorrectos.' } });
      const component = open();
      await submit();
      expect(text()).toContain('Correo o contraseña incorrectos.');
      expect(component.loading()).toBe(false);
    });

    it('con un correo inválido no llama al servidor', async () => {
      open();
      await submit({ email: 'ana' });
      expect(auth.login).not.toHaveBeenCalled();
      expect(text()).toContain('formato válido');
    });
  });

  describe('crear cuenta', () => {
    it('sí exige la política, y muestra los requisitos', async () => {
      open().switchMode('register');
      fixture.detectChanges();
      expect(text()).toContain('Al menos 10 caracteres');
      await submit({ password: 'corta1' });
      expect(auth.signUp).not.toHaveBeenCalled();
    });

    it('si hay que confirmar el correo, el aviso queda a la vista en el login', async () => {
      const component = open();
      component.switchMode('register');
      await submit({ password: 'BosqueNorte42' });
      expect(component.mode()).toBe('login');
      expect(text()).toContain('Revisa tu correo para confirmar tu cuenta');
    });
  });

  describe('por qué está acá', () => {
    it('avisa que la sesión terminó', () => {
      open({ aviso: 'sesion-terminada' });
      expect(text()).toContain('Tu sesión terminó');
    });

    it('con un enlace vencido abre directo el formulario para pedir otro', async () => {
      const component = open({ aviso: 'enlace-vencido' });
      expect(component.mode()).toBe('reset');
      await submit();
      expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('ana@ejemplo.com');
      expect(text()).not.toContain('venció');
    });

    it('pedir el enlace no revela si el correo tiene cuenta', async () => {
      open().switchMode('reset');
      await submit();
      expect(text()).toContain('Si ese correo tiene una cuenta');
    });

    it('dice si no se pudo cargar la sesión', () => {
      sessionError.set('No pudimos cargar tu sesión.');
      open();
      expect(text()).toContain('No pudimos cargar tu sesión.');
    });
  });
});
