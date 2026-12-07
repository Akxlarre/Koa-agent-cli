import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { LucideAngularModule, Circle, CheckCircle } from 'lucide-angular';
import { evaluatePassword } from '@core/utils/password-policy.utils';
import { PasswordRequirementsComponent } from './password-requirements.component';

describe('PasswordRequirementsComponent', () => {
  let fixture: ComponentFixture<PasswordRequirementsComponent>;

  const render = (password: string) => {
    const evaluation = evaluatePassword(password);
    fixture.componentRef.setInput('requirements', evaluation.requirements);
    fixture.componentRef.setInput('strength', evaluation.strength);
    fixture.detectChanges();
  };
  const filledSegments = () =>
    fixture.nativeElement.querySelectorAll('[aria-hidden="true"] > span:not(.bg-subtle)').length;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PasswordRequirementsComponent, LucideAngularModule.pick({ Circle, CheckCircle })],
    });
    fixture = TestBed.createComponent(PasswordRequirementsComponent);
  });

  it('vacía: barra apagada y todo pendiente', () => {
    render('');
    expect(filledSegments()).toBe(0);
    expect(fixture.nativeElement.textContent).not.toContain('(cumplido)');
  });

  it('cada requisito dice su estado en texto, no solo en color', () => {
    render('abcdefghij');
    const items = Array.from(fixture.nativeElement.querySelectorAll('li')) as HTMLElement[];
    expect(items).toHaveLength(4);
    expect(items[0].textContent).toContain('(cumplido)');
    expect(items[2].textContent).toContain('(pendiente)');
  });

  it('la barra crece con la fortaleza', () => {
    render('abc');
    expect(filledSegments()).toBe(1);
    render('Camino-Largo-2026');
    expect(filledSegments()).toBe(4);
  });
});
