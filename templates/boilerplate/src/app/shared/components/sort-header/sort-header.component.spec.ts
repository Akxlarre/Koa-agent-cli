import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { LucideAngularModule, ArrowUpDown, ChevronUp, ChevronDown } from 'lucide-angular';
import { SortHeaderComponent } from './sort-header.component';

describe('SortHeaderComponent', () => {
  let fixture: ComponentFixture<SortHeaderComponent>;
  const button = () => fixture.nativeElement.querySelector('button') as HTMLButtonElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SortHeaderComponent, LucideAngularModule.pick({ ArrowUpDown, ChevronUp, ChevronDown })],
    });
    fixture = TestBed.createComponent(SortHeaderComponent);
    fixture.componentRef.setInput('label', 'Nombre');
    fixture.componentRef.setInput('field', 'name');
    fixture.componentRef.setInput('llmSubject', 'orders');
    fixture.detectChanges();
  });

  it('solo la columna ordenada se marca activa', () => {
    expect(button().classList.contains('sort-header--active')).toBe(false);
    fixture.componentRef.setInput('sort', { field: 'name', direction: 'asc' });
    fixture.detectChanges();
    expect(button().classList.contains('sort-header--active')).toBe(true);
    fixture.componentRef.setInput('sort', { field: 'total', direction: 'asc' });
    fixture.detectChanges();
    expect(button().classList.contains('sort-header--active')).toBe(false);
  });

  it('avisa el clic y nombra la acción para agentes', () => {
    const spy = vi.fn();
    fixture.componentInstance.sortClick.subscribe(spy);
    button().click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(button().getAttribute('data-llm-action')).toBe('sort-orders-by-name');
    expect(button().getAttribute('aria-label')).toBe('Ordenar por Nombre');
  });
});
