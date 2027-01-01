import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LucideAngularModule, X } from 'lucide-angular';
import { vi } from 'vitest';
import { MotionService } from '@core/services/motion.service';
import { ModalComponent } from './modal.component';

@Component({
  imports: [ModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal title="Comprobante" [isOpen]="open()" [hasFooter]="true" (closed)="onClosed()">
      <p id="texto">Pagado</p>
      <ng-container ngProjectAs="[modal-footer]"><button type="button" id="bajar">Descargar</button></ng-container>
    </app-modal>
  `,
})
class PageComponent {
  readonly open = signal(true);
  readonly onClosed = vi.fn(() => this.open.set(false));
}

describe('ModalComponent', () => {
  let fixture: ComponentFixture<PageComponent>;
  /** Las salidas quedan esperando: cada prueba decide cuándo terminan. */
  let leaves: (() => void)[];
  const box = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const escape = (el: Element) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  const mousedown = (el: Element) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

  beforeEach(async () => {
    leaves = [];
    TestBed.configureTestingModule({
      imports: [LucideAngularModule.pick({ X })],
      providers: [
        {
          provide: MotionService,
          useValue: {
            animateModalEnter: vi.fn(),
            animateModalLeave: (_b: HTMLElement, _p: HTMLElement, done: () => void) => leaves.push(done),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PageComponent);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  });
  afterEach(() => {
    fixture.destroy();
    fixture.nativeElement.remove();
    expect(box()).toBeNull();
  });

  it('se anuncia con su título, fuera de la página, con el contenido y el pie', () => {
    expect(document.getElementById(box()!.getAttribute('aria-labelledby')!)!.textContent!.trim()).toBe('Comprobante');
    expect(fixture.nativeElement.contains(box())).toBe(false);
    expect(box()!.querySelector('footer #bajar')).not.toBeNull();
  });

  it('avisa que cerró cuando terminó de salir, una sola vez', async () => {
    box()!.querySelector<HTMLElement>('[aria-label="Cerrar"]')!.click();
    escape(box()!);
    expect(leaves).toHaveLength(1);
    expect(fixture.componentInstance.onClosed).not.toHaveBeenCalled();
    leaves[0]();
    await fixture.whenStable();
    expect(fixture.componentInstance.onClosed).toHaveBeenCalledOnce();
    expect(box()).toBeNull();
  });

  it('apretar afuera lo cierra; adentro, no', () => {
    mousedown(box()!.querySelector('#texto')!);
    expect(leaves).toHaveLength(0);
    mousedown(box()!.parentElement!);
    expect(leaves).toHaveLength(1);
  });

  it('Escape no cierra además lo que haya debajo', () => {
    const below = vi.fn();
    document.addEventListener('keydown', below);
    escape(box()!);
    document.removeEventListener('keydown', below);
    expect(leaves).toHaveLength(1);
    expect(below).not.toHaveBeenCalled();
  });

  it('si la página lo cierra y lo reabre antes de que termine de salir, esa salida ya no cuenta', async () => {
    escape(box()!);
    fixture.componentInstance.open.set(false);
    await fixture.whenStable();
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    leaves[0]();
    expect(fixture.componentInstance.onClosed).not.toHaveBeenCalled();
  });
});
