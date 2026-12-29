import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LucideAngularModule, X } from 'lucide-angular';
import { vi } from 'vitest';
import { GsapAnimationsService } from '@core/services/gsap-animations.service';
import { DrawerComponent } from './drawer.component';

@Component({
  imports: [DrawerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" id="opener">Editar</button>
    <app-drawer title="Editar" [isOpen]="open()" (closed)="onClosed()">
      <input data-modal-autofocus aria-label="Nombre" />
    </app-drawer>
  `,
})
class PageComponent {
  readonly open = signal(false);
  readonly onClosed = vi.fn(() => this.open.set(false));
}

describe('DrawerComponent', () => {
  /** Las salidas quedan esperando: cada prueba decide cuándo terminan. */
  let leaves: (() => void)[];

  const setup = async () => {
    leaves = [];
    TestBed.configureTestingModule({
      imports: [PageComponent, LucideAngularModule.pick({ X })],
      providers: [
        {
          provide: GsapAnimationsService,
          useValue: {
            addPressFeedback: () => () => undefined,
            addInteractiveFeedback: () => () => undefined,
            animateDrawerEnter: vi.fn(),
            animateDrawerLeave: (_b: HTMLElement, _p: HTMLElement, done: () => void) => leaves.push(done),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(PageComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    document.querySelector<HTMLElement>('#opener')!.focus();
    const page = fixture.componentInstance;
    const settle = async () => {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 40));
      fixture.detectChanges();
    };
    page.open.set(true);
    await settle();
    return { fixture, page, settle };
  };
  const panel = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const press = (el: Element, init: KeyboardEventInit = {}) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init }));

  it('se abre fuera de la página, con el foco adentro, y lo devuelve al cerrar', async () => {
    const { fixture, page, settle } = await setup();
    expect(fixture.nativeElement.contains(panel())).toBe(false);
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Nombre');

    panel()!.querySelector<HTMLButtonElement>('[aria-label="Cerrar panel"]')!.click();
    expect(page.onClosed).not.toHaveBeenCalled();
    leaves[0]();
    await settle();
    expect(page.onClosed).toHaveBeenCalledTimes(1);
    expect(panel()).toBeNull();
    expect(document.activeElement!.id).toBe('opener');
  });

  it('cerrado desde la página (al guardar), no deja el scroll bloqueado', async () => {
    const { page, settle } = await setup();
    expect(document.body.classList.contains('modal-open')).toBe(true);
    page.open.set(false);
    await settle();
    expect(document.body.classList.contains('modal-open')).toBe(false);
  });

  it('Escape no sigue hacia lo que haya debajo', async () => {
    await setup();
    const underneath = vi.fn();
    document.addEventListener('keydown', underneath);
    press(document.activeElement!);
    expect(leaves).toHaveLength(1);
    expect(underneath).not.toHaveBeenCalled();
    document.removeEventListener('keydown', underneath);
  });

  it('Escape no lo cierra si ya la usó un control de adentro', async () => {
    await setup();
    const input = document.activeElement!;
    input.addEventListener('keydown', (event) => event.preventDefault());
    press(input);
    expect(leaves).toHaveLength(0);
  });

  it('una salida vieja no cierra el panel que se volvió a abrir', async () => {
    const { page, settle } = await setup();
    document.querySelector<HTMLButtonElement>('[aria-label="Cerrar panel"]')!.click();
    page.open.set(false);
    await settle();
    page.open.set(true);
    await settle();
    leaves[0]();
    await settle();
    expect(page.onClosed).not.toHaveBeenCalled();
    expect(panel()).not.toBeNull();
  });
});
