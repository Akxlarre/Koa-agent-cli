import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { LucideAngularModule, AlertCircle, CheckCircle } from 'lucide-angular';
import { EmailInputComponent } from './email-input.component';

describe('EmailInputComponent', () => {
  let fixture: ComponentFixture<EmailInputComponent>;
  const input = () => fixture.nativeElement.querySelector('input') as HTMLInputElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EmailInputComponent, LucideAngularModule.pick({ AlertCircle, CheckCircle })],
    });
    fixture = TestBed.createComponent(EmailInputComponent);
    fixture.componentRef.setInput('value', 'nombre@');
    fixture.detectChanges();
  });

  it('no marca error mientras se escribe', () => {
    expect(input().getAttribute('aria-invalid')).toBe('false');
    expect(input().classList.contains('field-input--invalid')).toBe(false);
  });

  it('al salir del campo muestra el error, vinculado al input', () => {
    input().dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(input().getAttribute('aria-invalid')).toBe('true');
    const feedback = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(feedback.id).toBe(input().getAttribute('aria-describedby'));
  });

  it('al salir emite el correo normalizado', () => {
    const spy = vi.fn();
    fixture.componentInstance.valueChange.subscribe(spy);
    input().value = '  Nombre@Ejemplo.COM ';
    input().dispatchEvent(new Event('blur'));
    expect(spy).toHaveBeenLastCalledWith('nombre@ejemplo.com');
  });
});
