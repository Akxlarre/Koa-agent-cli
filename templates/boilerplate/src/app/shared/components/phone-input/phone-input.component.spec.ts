import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { LucideAngularModule, ChevronDown, AlertCircle, CheckCircle } from 'lucide-angular';
import { PhoneInputComponent } from './phone-input.component';

describe('PhoneInputComponent', () => {
  let fixture: ComponentFixture<PhoneInputComponent>;
  let emitted: string[];
  const input = () => fixture.nativeElement.querySelector('input') as HTMLInputElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PhoneInputComponent, LucideAngularModule.pick({ ChevronDown, AlertCircle, CheckCircle })],
    });
    fixture = TestBed.createComponent(PhoneInputComponent);
    emitted = [];
    fixture.componentInstance.valueChange.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
  });

  it('emite E.164 con el prefijo por defecto y solo dígitos', () => {
    fixture.componentInstance.onDigitsInput('9 1234-5678');
    expect(emitted.at(-1)).toBe('+56912345678');
  });

  it('borrar los dígitos emite vacío, no el prefijo solo', () => {
    fixture.componentInstance.onDigitsInput('');
    expect(emitted.at(-1)).toBe('');
  });

  it('cambiar el prefijo reemite el número con el nuevo', () => {
    fixture.componentInstance.onDigitsInput('1123456789');
    fixture.componentInstance.selectDialCode('+54');
    expect(emitted.at(-1)).toBe('+541123456789');
  });

  it('un valor E.164 de afuera se separa en prefijo y dígitos, con el prefijo más largo primero', () => {
    fixture.componentRef.setInput('value', '+59171234567');
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedDialCode().dialCode).toBe('+591');
    expect(input().value).toBe('71234567');
  });

  it('defaultDialCode elige el prefijo inicial', () => {
    fixture.componentRef.setInput('defaultDialCode', '+34');
    fixture.componentInstance.onDigitsInput('612345678');
    expect(emitted.at(-1)).toBe('+34612345678');
  });

  it('el feedback espera al blur, salvo forceDirty', () => {
    fixture.componentInstance.onDigitsInput('123');
    fixture.detectChanges();
    expect(input().getAttribute('aria-invalid')).toBe('false');
    fixture.componentRef.setInput('forceDirty', true);
    fixture.detectChanges();
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });
});
