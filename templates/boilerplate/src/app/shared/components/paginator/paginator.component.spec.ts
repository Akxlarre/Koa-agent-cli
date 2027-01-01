import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { vi } from 'vitest';
import { PaginatorComponent } from './paginator.component';

describe('PaginatorComponent', () => {
  let fixture: ComponentFixture<PaginatorComponent>;
  const moved = vi.fn();
  const button = (name: string) =>
    fixture.nativeElement.querySelector(`[aria-label="${name}"]`) as HTMLButtonElement;
  const render = async (total: number, page: number) => {
    moved.mockReset();
    TestBed.configureTestingModule({ imports: [LucideAngularModule.pick({ ChevronLeft, ChevronRight })] });
    fixture = TestBed.createComponent(PaginatorComponent);
    fixture.componentRef.setInput('total', total);
    fixture.componentRef.setInput('page', page);
    fixture.componentInstance.pageChange.subscribe(moved);
    await fixture.whenStable();
  };

  it('dice qué filas se ven y marca la página', async () => {
    await render(45, 3);
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toBe('41–45 de 45');
    expect(button('Página 3').getAttribute('aria-current')).toBe('page');
  });

  it('pide la página; en las puntas no hace nada y no pierde el foco', async () => {
    await render(45, 1);
    button('Página siguiente').click();
    button('Página 3').click();
    button('Página anterior').click();
    button('Página 1').click();
    expect(moved.mock.calls).toEqual([[2], [3]]);
    expect(button('Página anterior').disabled).toBe(false);
    expect(button('Página anterior').getAttribute('aria-disabled')).toBe('true');
  });

  it('con una sola página no aparece', async () => {
    await render(20, 1);
    expect(fixture.nativeElement.querySelector('nav')).toBeNull();
  });
});
