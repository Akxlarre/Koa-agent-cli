import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Check, LucideAngularModule } from 'lucide-angular';
import { StepperComponent } from './stepper.component';

@Component({
  imports: [StepperComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-stepper [steps]="['Tu negocio', 'Tu equipo', 'Listo']" [current]="paso()" />
    @if (paso() === 1) {
      <button type="button" (click)="paso.set(2)">Siguiente</button>
    } @else {
      <input aria-label="Correo" />
    }
  `,
})
class HostComponent {
  readonly paso = signal(1);
}

describe('StepperComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let page: HTMLElement;
  const list = () => page.querySelector('ol')!;
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [LucideAngularModule.pick({ Check })] });
    fixture = TestBed.createComponent(HostComponent);
    page = fixture.nativeElement;
    document.body.appendChild(page);
    await settle();
  });
  afterEach(() => page.remove());

  it('dice en qué paso va, y al abrir no toma el foco', () => {
    expect(list().getAttribute('aria-label')).toBe('Paso 1 de 3: Tu negocio');
    expect(page.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    expect(document.activeElement).not.toBe(list());
  });

  it('al avanzar marca el anterior como hecho, y recibe el foco del botón que se fue', async () => {
    const button = page.querySelector('button')!;
    button.focus();
    button.click();
    await settle();
    expect(page.querySelectorAll('li')[0].textContent).toContain('hecho');
    expect(page.querySelector('[aria-current="step"]')!.textContent).toContain('Tu equipo');
    expect(document.activeElement).toBe(list());
  });

  it('si la pantalla ya puso el foco en un campo, no se lo quita', async () => {
    fixture.componentInstance.paso.set(2);
    await fixture.whenStable();
    page.querySelector('input')!.focus();
    await settle();
    expect(document.activeElement).toBe(page.querySelector('input'));
  });
});
