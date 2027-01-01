import { ChangeDetectionStrategy, Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SegmentedComponent } from './segmented.component';

@Component({
  imports: [ReactiveFormsModule, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-segmented ariaLabel="Período" [formControl]="control" [options]="options" />`,
})
class HostComponent {
  readonly control = new FormControl('mes');
  readonly options = [
    { value: 'semana', label: 'Semana' },
    { value: 'mes', label: 'Mes' },
    { value: 'anio', label: 'Año', disabled: true },
  ];
}

describe('SegmentedComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let page: HTMLElement;
  const radios = () => [...page.querySelectorAll<HTMLInputElement>('input')];

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    page = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('es un grupo con nombre, con la del formulario elegida', () => {
    expect(page.querySelector('[role="radiogroup"]')!.getAttribute('aria-label')).toBe('Período');
    expect(radios().map((r) => r.checked)).toEqual([false, true, false]);
    expect(radios().map((r) => r.disabled)).toEqual([false, false, true]);
  });

  it('elegir otra le avisa al formulario', () => {
    page.querySelector('label')!.click();
    expect(fixture.componentInstance.control.value).toBe('semana');
    expect(fixture.componentInstance.control.dirty).toBe(true);
  });

  it('deshabilitado desde el formulario, no se puede cambiar', async () => {
    fixture.componentInstance.control.disable();
    await fixture.whenStable();
    expect(radios().every((r) => r.disabled)).toBe(true);
  });
});
