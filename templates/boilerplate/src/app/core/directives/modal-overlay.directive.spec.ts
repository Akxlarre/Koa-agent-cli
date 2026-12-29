import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalOverlayService } from '@core/services/modal-overlay.service';
import { ModalOverlayDirective } from './modal-overlay.directive';

@Component({
  imports: [ModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <p>antes</p>
      <div id="host" [appModalOverlay]="open()">
        @if (open()) { <div role="dialog">contenido</div> }
      </div>
      @if (sibling()) { <p>después</p> }
    </section>
    <div id="otro" [appModalOverlay]="other()"></div>
  `,
})
class PageComponent {
  readonly open = signal(false);
  readonly other = signal(false);
  readonly sibling = signal(true);
}

describe('ModalOverlayDirective', () => {
  const create = () => {
    const fixture = TestBed.createComponent(PageComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const set = (changes: Partial<Record<'open' | 'other' | 'sibling', boolean>>) => {
      for (const [name, value] of Object.entries(changes)) {
        fixture.componentInstance[name as 'open'].set(value);
      }
      fixture.detectChanges();
    };
    return { fixture, page: fixture.nativeElement as HTMLElement, set };
  };
  const dialog = () => document.querySelector('[role="dialog"]');
  const wrappers = () => document.querySelectorAll('.modal-overlay__wrapper').length;
  const scrollLocked = () => document.body.classList.contains('modal-open');

  it('abierto va al final del body y bloquea el scroll; cerrado vuelve a su lugar', () => {
    const { page, set } = create();
    set({ open: true });
    expect(dialog()!.closest('.modal-overlay__wrapper')!.parentElement).toBe(document.body);
    expect(page.contains(dialog())).toBe(false);
    expect(scrollLocked()).toBe(true);

    set({ open: false });
    expect([...page.querySelector('section')!.children].map((el) => el.id || el.textContent)).toEqual([
      'antes',
      'host',
      'después',
    ]);
    expect([wrappers(), scrollLocked()]).toEqual([0, false]);
  });

  it('salir de la página con el modal abierto no deja nada encima', () => {
    const { fixture, page, set } = create();
    set({ open: true });
    fixture.destroy();
    page.remove(); // lo que hace el router con la página que se va
    expect([dialog(), wrappers(), scrollLocked()]).toEqual([null, 0, false]);
  });

  it('vuelve bien aunque el elemento de al lado ya no esté', () => {
    const { page, set } = create();
    set({ open: true });
    set({ sibling: false });
    set({ open: false });
    expect(page.querySelector('section')!.contains(document.querySelector('#host'))).toBe(true);
  });

  it('con dos abiertos, cerrar uno no devuelve el scroll', () => {
    const { set } = create();
    set({ open: true, other: true });
    set({ open: false });
    expect([wrappers(), scrollLocked()]).toEqual([1, true]);
    set({ other: false });
    expect(scrollLocked()).toBe(false);
  });

  it('usa el contenedor del layout si hay uno registrado', () => {
    const container = document.createElement('div');
    TestBed.inject(ModalOverlayService).setContainer(container);
    create().set({ open: true });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  });
});
