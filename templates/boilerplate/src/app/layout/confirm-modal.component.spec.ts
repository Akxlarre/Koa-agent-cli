import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertCircle, AlertTriangle, Info, LucideAngularModule } from 'lucide-angular';
import { vi } from 'vitest';
import { ConfirmModalService } from '@core/services/confirm-modal.service';
import { ConfirmModalComponent } from './confirm-modal.component';

describe('ConfirmModalComponent', () => {
  let fixture: ComponentFixture<ConfirmModalComponent>;
  let modal: ConfirmModalService;

  const question = { title: '¿Eliminar?', message: 'No se puede deshacer.', severity: 'danger' as const };
  const dialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
  const button = (action: 'accept' | 'cancel') =>
    document.querySelector<HTMLButtonElement>(`[data-llm-action="confirm-modal-${action}"]`)!;
  /** El foco entra en un `setTimeout` y un `requestAnimationFrame`. */
  const settle = async () => {
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 40));
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ConfirmModalComponent, LucideAngularModule.pick({ AlertCircle, AlertTriangle, Info })],
    });
    modal = TestBed.inject(ConfirmModalService);
    fixture = TestBed.createComponent(ConfirmModalComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  it('muestra la pregunta con el foco en Cancelar, y al aceptar responde true', async () => {
    expect(dialog()).toBeNull();
    const answer = modal.confirm({ ...question, confirmLabel: 'Eliminar' });
    await settle();

    expect(dialog()!.textContent).toContain('No se puede deshacer.');
    expect(document.activeElement).toBe(button('cancel'));
    expect(button('accept').textContent!.trim()).toBe('Eliminar');
    expect(button('accept').className).toContain('btn-danger-solid');

    button('accept').click();
    fixture.detectChanges();
    expect(await answer).toBe(true);
    expect(dialog()).toBeNull();
  });

  it('Escape responde false y no llega a lo que haya debajo', async () => {
    const underneath = vi.fn();
    document.addEventListener('keydown', underneath);
    const answer = modal.confirm(question);
    await settle();

    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await answer).toBe(false);
    expect(underneath).not.toHaveBeenCalled();
    document.removeEventListener('keydown', underneath);
  });

  it('una segunda pregunta es otro diálogo: el foco vuelve a Cancelar', async () => {
    void modal.confirm(question).then(() => void modal.confirm({ ...question, title: '¿Seguro?' }));
    await settle();
    const first = button('accept');
    first.focus();
    first.click();
    await settle();

    expect(dialog()!.textContent).toContain('¿Seguro?');
    expect(first.isConnected).toBe(false);
    expect(document.activeElement).toBe(button('cancel'));
  });

  it('con motivo, no deja confirmar hasta que lo escriban', async () => {
    const answer = modal.confirmWithReason({ ...question, reason: { label: 'Motivo', minLength: 5 } });
    await settle();
    const reason = document.querySelector<HTMLTextAreaElement>('#confirm-modal-reason')!;
    expect(document.activeElement).toBe(reason);
    expect(button('accept').disabled).toBe(true);

    reason.value = 'Se cargó dos veces ';
    reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button('accept').click();
    expect(await answer).toBe('Se cargó dos veces');
  });
});
