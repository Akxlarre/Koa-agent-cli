import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertTriangle, Check, Info, LucideAngularModule, X, XCircle } from 'lucide-angular';
import { vi } from 'vitest';
import { ToastService } from '@core/services/toast.service';
import { ToastsComponent } from './toasts.component';

describe('ToastsComponent', () => {
  let fixture: ComponentFixture<ToastsComponent>;
  let service: ToastService;
  const alerts = () => [...fixture.nativeElement.querySelectorAll('[role="alert"]')] as HTMLElement[];

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      imports: [ToastsComponent, LucideAngularModule.pick({ AlertTriangle, Check, Info, X, XCircle })],
    });
    service = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(ToastsComponent);
    document.body.appendChild(fixture.nativeElement);
  });
  afterEach(() => vi.useRealTimers());

  it('muestra cada aviso, con el más nuevo abajo', () => {
    service.success('Guardado');
    service.error('No se pudo enviar', 'Revisa tu conexión');
    fixture.detectChanges();
    expect(alerts().map((el) => el.dataset['severity'])).toEqual(['success', 'error']);
    expect(alerts()[1].textContent).toContain('Revisa tu conexión');
  });

  it('con la X se cierra ese', () => {
    service.info('Uno');
    service.info('Dos');
    fixture.detectChanges();
    alerts()[0].querySelector('button')!.click();
    fixture.detectChanges();
    expect(alerts().map((el) => el.textContent?.trim())).toEqual(['Dos']);
  });

  it('con el foco en uno no se va, aunque el mouse pase y salga', () => {
    service.info('Uno');
    fixture.detectChanges();
    const [toast] = alerts();
    toast.querySelector('button')!.focus();
    toast.dispatchEvent(new MouseEvent('mouseenter'));
    toast.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(60_000);
    expect(service.toasts()).toHaveLength(1);

    toast.querySelector('button')!.blur();
    vi.advanceTimersByTime(3000);
    expect(service.toasts()).toHaveLength(0);
  });
});
