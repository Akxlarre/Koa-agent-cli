import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { LucideAngularModule, Check, X, LoaderCircle, Save } from 'lucide-angular';
import { GsapAnimationsService } from '@core/services/gsap-animations.service';
import {
  AsyncBtnComponent,
  ASYNC_BTN_ERROR_MS,
  ASYNC_BTN_SUCCESS_MS,
} from './async-btn.component';

describe('AsyncBtnComponent', () => {
  let fixture: ComponentFixture<AsyncBtnComponent>;
  const gsap = {
    animateSuccessFeedback: vi.fn(),
    animateFormError: vi.fn(),
    killTweensOf: vi.fn(),
  };

  const button = () => fixture.nativeElement.querySelector('button') as HTMLButtonElement;
  const set = (inputs: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    Object.values(gsap).forEach((fn) => fn.mockReset());
    TestBed.configureTestingModule({
      imports: [AsyncBtnComponent, LucideAngularModule.pick({ Check, X, LoaderCircle, Save })],
      providers: [{ provide: GsapAnimationsService, useValue: gsap }],
    });
    fixture = TestBed.createComponent(AsyncBtnComponent);
    set({ label: 'Guardar' });
  });

  afterEach(() => vi.useRealTimers());

  it('en idle muestra el label con el estilo primario', () => {
    expect(button().textContent).toContain('Guardar');
    expect(button().className).toContain('btn-primary');
    expect(button().disabled).toBe(false);
  });

  it('loading deshabilita, marca aria-busy y anuncia el estado', () => {
    set({ loading: true });
    expect(button().disabled).toBe(true);
    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.querySelector('[aria-live]').textContent).toContain('Procesando');
  });

  it('success muestra el check con btn-success-soft y vuelve solo a idle', () => {
    set({ loading: true });
    set({ loading: false, success: true });
    expect(button().className).toContain('btn-success-soft');
    expect(button().textContent).toContain('Guardado');
    expect(gsap.animateSuccessFeedback).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(ASYNC_BTN_SUCCESS_MS);
    fixture.detectChanges();
    expect(button().className).toContain('btn-primary');
  });

  it('error muestra btn-danger-solid con shake y vuelve solo a idle', () => {
    set({ error: true });
    expect(button().className).toContain('btn-danger-solid');
    expect(gsap.animateFormError).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(ASYNC_BTN_ERROR_MS);
    fixture.detectChanges();
    expect(button().className).toContain('btn-primary');
  });

  it('el éxito no se corta antes de tiempo aunque el padre baje success enseguida', () => {
    set({ success: true });
    set({ success: false });
    expect(button().className).toContain('btn-success-soft');
  });

  it('si el padre vuelve a cargar durante el éxito, gana loading', () => {
    set({ success: true });
    set({ success: false, loading: true });
    expect(button().getAttribute('aria-busy')).toBe('true');
    vi.advanceTimersByTime(ASYNC_BTN_SUCCESS_MS);
    fixture.detectChanges();
    expect(button().getAttribute('aria-busy')).toBe('true');
  });

  it('disabled deshabilita sin mostrar spinner', () => {
    set({ disabled: true });
    expect(button().disabled).toBe(true);
    expect(button().getAttribute('aria-busy')).toBe('false');
  });

  it('small agrega btn-sm en vez de utilities de tamaño', () => {
    set({ small: true });
    expect(button().className).toContain('btn-sm');
  });
});
