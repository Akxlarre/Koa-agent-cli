import { ChangeDetectionStrategy, Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { AlertCircle, Calendar, ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { DateInputComponent } from './date-input.component';

@Component({
  imports: [ReactiveFormsModule, DateInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-date-input id="desde" label="Desde" [formControl]="control" min="2026-03-05" max="2026-12-31" />
    <button id="otro" type="button">Otro</button>
  `,
})
class HostComponent {
  readonly control = new FormControl('2026-03-10', { nonNullable: true });
}

describe('DateInputComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let control: FormControl<string>;
  let page: HTMLElement;
  const field = () => page.querySelector<HTMLInputElement>('#desde')!;
  const calendar = () => page.querySelector<HTMLElement>('[role="dialog"]');
  const alert = () => page.querySelector('[role="alert"]')?.textContent ?? '';
  const toggle = () => page.querySelector<HTMLElement>('[aria-label="Elegir fecha"]')!;
  /** Como lo escribe el teclado de un celular: sin avisar las teclas. */
  const write = async (text: string) => {
    field().focus();
    field().value = text;
    field().setSelectionRange(text.length, text.length);
    field().dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true }));
    await fixture.whenStable();
  };
  const leave = async () => {
    page.querySelector<HTMLElement>('#otro')!.focus();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [LucideAngularModule.pick({ AlertCircle, Calendar, ChevronLeft, ChevronRight })],
    });
    fixture = TestBed.createComponent(HostComponent);
    control = fixture.componentInstance.control;
    page = fixture.nativeElement;
    document.body.appendChild(page);
    await fixture.whenStable();
  });
  afterEach(() => page.remove());

  it('muestra la fecha como se escribe acá, con la etiqueta apuntando al campo', () => {
    expect(field().value).toBe('10/03/2026');
    expect(page.querySelector('label')!.control).toBe(field());
  });

  it('al completarla el formulario ya la tiene; a medio escribir vale vacío', async () => {
    await write('1504');
    expect(field().value).toBe('15/04/');
    expect(control.value).toBe('');
    await write('15/04/2026');
    expect(control.value).toBe('2026-04-15');
    expect(alert()).toBe('');
  });

  it('una que no existe o que no se permite se avisa al salir, y lo escrito queda', async () => {
    await write('31/04/2026');
    expect(alert()).toBe('');
    await leave();
    expect(alert()).toContain('no existe');
    expect(field().value).toBe('31/04/2026');
    await write('01/03/2026');
    await leave();
    expect(alert()).toContain('desde el 05/03/2026');
    await write('01/01/2027');
    await leave();
    expect(alert()).toContain('hasta el 31/12/2026');
    expect(control.value).toBe('');
  });

  it('si el formulario se limpia, se va también lo que quedó mal escrito', async () => {
    await write('31/04/2026');
    await leave();
    control.reset('');
    fixture.componentRef.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(field().value).toBe('');
    expect(alert()).toBe('');
  });

  it('desde el botón el foco pasa al calendario, y al elegir vuelve', async () => {
    toggle().click();
    await fixture.whenStable();
    expect(document.activeElement!.getAttribute('aria-label')).toContain('10 de marzo');
    calendar()!.querySelector<HTMLElement>('[aria-label^="viernes 20"]')!.click();
    await fixture.whenStable();
    expect(control.value).toBe('2026-03-20');
    expect(calendar()).toBeNull();
    expect(document.activeElement).toBe(toggle());
  });

  it('desde el campo se abre y se sigue escribiendo; al salir se cierra y cuenta como tocado', async () => {
    field().focus();
    field().click();
    await fixture.whenStable();
    expect(calendar()).not.toBeNull();
    expect(document.activeElement).toBe(field());
    expect(control.touched).toBe(false);
    await leave();
    expect(calendar()).toBeNull();
    expect(control.touched).toBe(true);
  });

  it('deshabilitado desde el formulario, no se abre', async () => {
    control.disable();
    fixture.componentRef.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(field().disabled).toBe(true);
    toggle().click();
    await fixture.whenStable();
    expect(calendar()).toBeNull();
  });
});
