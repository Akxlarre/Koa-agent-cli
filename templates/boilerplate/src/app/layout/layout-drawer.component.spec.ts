import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ArrowLeft, LucideAngularModule, X } from 'lucide-angular';
import { vi } from 'vitest';
import { drawerChangesGuard } from '@core/guards/drawer-changes.guard';
import { GsapAnimationsService } from '@core/services/gsap-animations.service';
import { LayoutDrawerService } from '@core/services/layout-drawer.service';
import { LayoutDrawerComponent } from './layout-drawer.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p>{{ id() }}</p><input aria-label="Nombre" />`,
})
class PersonComponent {
  readonly id = input('');
}

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class PageComponent {}

describe('LayoutDrawerComponent', () => {
  let fixture: ComponentFixture<LayoutDrawerComponent>;
  let drawer: LayoutDrawerService;
  let router: Router;
  let opener: HTMLButtonElement;
  /** La salida queda esperando: cada prueba decide cuándo termina. */
  let finishLeaving: (() => void) | null;
  const enter = vi.fn((host: HTMLElement) => (host.style.display = 'flex'));
  const place = vi.fn();

  beforeEach(async () => {
    vi.clearAllMocks();
    finishLeaving = null;
    const noop = () => () => undefined;
    TestBed.configureTestingModule({
      imports: [LayoutDrawerComponent, LucideAngularModule.pick({ ArrowLeft, X })],
      providers: [
        provideRouter([
          {
            path: '',
            canActivateChild: [drawerChangesGuard],
            children: [
              { path: 'personas', component: PageComponent },
              { path: 'pagos', component: PageComponent },
            ],
          },
        ]),
        {
          provide: GsapAnimationsService,
          useValue: {
            addPressFeedback: noop,
            addInteractiveFeedback: noop,
            addCardHover: noop,
            killTweensOf: vi.fn(),
            animateLayoutDrawerEnter: enter,
            placeLayoutDrawer: place,
            animateLayoutDrawerLeave: (_host: HTMLElement, _backdrop: HTMLElement, done: () => void) =>
              (finishLeaving = done),
          },
        },
      ],
    });
    drawer = TestBed.inject(LayoutDrawerService);
    router = TestBed.inject(Router);
    await router.navigateByUrl('/personas');

    opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    fixture = TestBed.createComponent(LayoutDrawerComponent);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
  });
  afterEach(() => opener.remove());

  const open = (id: string, width?: number) => {
    drawer.open(PersonComponent, id, undefined, [], { id }, width);
    fixture.detectChanges();
  };
  const field = () => fixture.nativeElement.querySelector('input') as HTMLInputElement;
  const escape = (target: Element = document.body) => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    target.dispatchEvent(event);
  };

  it('otro registro es otro panel: no hereda lo escrito, y toma su ancho', () => {
    open('ana');
    field().value = 'a medio escribir';
    open('luis', 480);
    expect(fixture.nativeElement.querySelector('p').textContent).toBe('luis');
    expect(field().value).toBe('');
    expect(place.mock.lastCall![2]).toBe(480);
  });

  it('el foco entra al panel y al cerrar vuelve a quien lo abrió', () => {
    open('ana');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('[role="dialog"]'));
    drawer.close();
    fixture.detectChanges();
    finishLeaving!();
    expect(document.activeElement).toBe(opener);
    expect(drawer.component()).toBeNull();
  });

  it('se puede reabrir mientras se cierra', () => {
    open('ana');
    drawer.close();
    fixture.detectChanges();
    open('luis');
    expect(enter).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('p').textContent).toBe('luis');
  });

  it('se acomoda si cambia la ventana, solo si está abierto', () => {
    window.dispatchEvent(new Event('resize'));
    expect(place).not.toHaveBeenCalled();
    open('ana');
    window.dispatchEvent(new Event('resize'));
    expect(place).toHaveBeenCalledTimes(1);
  });

  it('se cierra al ir a otra pantalla, no al cambiar un filtro de la URL', async () => {
    open('ana');
    await router.navigateByUrl('/personas?estado=activo');
    expect(drawer.isOpen()).toBe(true);
    await router.navigateByUrl('/pagos');
    expect(drawer.isOpen()).toBe(false);
  });

  it('con cambios sin guardar pregunta antes de ir a otra pantalla', async () => {
    open('ana');
    drawer.setCloseGuard(() => Promise.resolve(false));
    await router.navigateByUrl('/pagos');
    expect([router.url, drawer.isOpen()]).toEqual(['/personas', true]);
    drawer.setCloseGuard(() => Promise.resolve(true));
    await router.navigateByUrl('/pagos');
    expect([router.url, drawer.isOpen()]).toEqual(['/pagos', false]);
  });

  it('Escape cierra, salvo que sea de otro: una lista desplegada o un modal encima', async () => {
    open('ana');
    field().addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    escape(field());
    await Promise.resolve();
    expect(drawer.isOpen()).toBe(true);

    const modal = document.createElement('div');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
    escape();
    await Promise.resolve();
    expect(drawer.isOpen()).toBe(true);

    modal.remove();
    escape();
    await Promise.resolve();
    expect(drawer.isOpen()).toBe(false);
  });

  it('si el layout desaparece con el panel abierto, al volver a entrar está cerrado', () => {
    open('ana');
    fixture.destroy();
    expect([drawer.isOpen(), drawer.component()]).toEqual([false, null]);
  });
});
