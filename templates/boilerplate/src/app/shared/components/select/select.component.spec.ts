import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ChevronDown, LucideAngularModule, X } from 'lucide-angular';
import type { SelectOption } from '@core/models/select.model';
import { SelectComponent } from './select.component';

@Component({
  imports: [ReactiveFormsModule, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label for="estado">Estado</label>
    <app-select
      id="estado"
      placeholder="Elige uno"
      [formControl]="control"
      [options]="options()"
      [searchable]="searchable()"
      [clearable]="true"
    />
  `,
})
class HostComponent {
  readonly control = new FormControl<number | null>(null, Validators.required);
  readonly searchable = signal(false);
  readonly options = signal<SelectOption<number>[]>([
    { value: 0, label: 'Árbol' },
    { value: 1, label: 'Barco', disabled: true },
    { value: 2, label: 'Casa', hint: 'RUT 9-5' },
    { value: 3, label: 'Cerro' },
  ]);
}

describe('SelectComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let page: HTMLElement;
  const field = () => page.querySelector<HTMLButtonElement>('#estado')!;
  const options = () => [...page.querySelectorAll<HTMLElement>('[role="option"]')];
  const search = () => page.querySelector<HTMLInputElement>('input')!;
  const marked = () => document.getElementById(document.activeElement!.getAttribute('aria-activedescendant') ?? '');
  const press = async (...keys: string[]) => {
    for (const key of keys) {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      await fixture.whenStable();
    }
  };
  const type = async (text: string) => {
    search().value = text;
    search().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [LucideAngularModule.pick({ ChevronDown, X })] });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    page = fixture.nativeElement;
    document.body.appendChild(page);
    await fixture.whenStable();
    field().focus();
  });
  afterEach(() => page.remove());

  it('la etiqueta apunta al campo, y no a dos elementos con el mismo id', () => {
    expect(page.querySelectorAll('#estado')).toHaveLength(1);
    expect(page.querySelector('label')!.control).toBe(field());
  });

  it('elegir una le avisa al formulario, cierra y deja el foco en el campo', async () => {
    field().click();
    await fixture.whenStable();
    expect(field().getAttribute('aria-expanded')).toBe('true');
    options()[2].click();
    await fixture.whenStable();
    expect(host.control.value).toBe(2);
    expect(host.control.dirty).toBe(true);
    expect(field().textContent).toContain('Casa');
    expect(options()).toHaveLength(0);
    expect(document.activeElement).toBe(field());
  });

  it('un 0 es un valor elegido, no un campo vacío', async () => {
    host.control.setValue(0);
    fixture.componentRef.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(field().textContent).toContain('Árbol');
    expect(page.querySelector('[aria-label="Quitar Árbol"]')).not.toBeNull();
  });

  it('con flechas, Inicio y Fin: saltea la deshabilitada y en la punta se queda', async () => {
    await press('ArrowDown', 'ArrowDown', 'ArrowDown');
    expect(marked()!.textContent).toContain('Casa');
    await press('End', 'ArrowDown');
    expect(marked()!.textContent).toContain('Cerro');
    await press('Home', 'ArrowUp', 'Enter');
    expect(host.control.value).toBe(0);
  });

  it('la deshabilitada no se elige con un clic', async () => {
    await press('Enter');
    options()[1].click();
    await fixture.whenStable();
    expect(host.control.value).toBeNull();
    expect(options()).toHaveLength(4);
  });

  it('escribir lleva a la que empieza así, sin importar el acento', async () => {
    await press('a');
    expect(marked()!.textContent).toContain('Árbol');
  });

  it('abrir y cerrar sin elegir cuenta como tocado, y estar abierto todavía no', async () => {
    host.searchable.set(true);
    await fixture.whenStable();
    await press('Enter');
    expect(document.activeElement).toBe(search());
    expect(host.control.touched).toBe(false);
    await press('Escape');
    expect(options()).toHaveLength(0);
    expect(host.control.touched).toBe(true);
    expect(host.control.hasError('required')).toBe(true);
  });

  it('el buscador también mira el dato de al lado, avisa si no hay nada, y al reabrir empieza vacío', async () => {
    host.searchable.set(true);
    await fixture.whenStable();
    await press('Enter');
    await type('9-5');
    expect(options().map((o) => o.textContent)).toEqual([expect.stringContaining('Casa')]);
    await type('zzz');
    expect(page.querySelector('[role="status"]')!.textContent).toContain('Sin resultados');
    await press('Enter');
    expect(host.control.value).toBeNull();
    await press('Escape', 'Enter');
    expect(options()).toHaveLength(4);
  });

  it('con buscador, la letra escrita en el campo cerrado no se pierde', async () => {
    host.searchable.set(true);
    await fixture.whenStable();
    await press('c', 'e');
    expect(page.querySelector('input')!.value).toMatch(/^c/);
  });

  it('con cientos dibuja las primeras y dice cuántas faltan', async () => {
    host.searchable.set(true);
    host.options.set(Array.from({ length: 250 }, (_, value) => ({ value, label: `Cliente ${value}` })));
    await fixture.whenStable();
    await press('Enter');
    expect(options()).toHaveLength(100);
    expect(page.querySelector('[role="status"]')!.textContent).toContain('150 más');
  });

  it('la X lo vacía y devuelve el foco', async () => {
    host.control.setValue(3);
    fixture.componentRef.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    page.querySelector<HTMLElement>('[aria-label="Quitar Cerro"]')!.click();
    await fixture.whenStable();
    expect(host.control.value).toBeNull();
    expect(field().textContent).toContain('Elige uno');
    expect(document.activeElement).toBe(field());
  });

  it('deshabilitado desde el formulario, no se abre ni ofrece vaciarlo', async () => {
    host.control.setValue(3);
    host.control.disable();
    fixture.componentRef.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(field().disabled).toBe(true);
    expect(page.querySelector('[aria-label="Quitar Cerro"]')).toBeNull();
  });
});
