import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { IconComponent } from '@shared/components/icon/icon.component';
import { GsapAnimationsService } from '@core/services/gsap-animations.service';
import { StableWidthDirective } from '@core/directives/stable-width.directive';

export type AsyncBtnState = 'idle' | 'loading' | 'success' | 'error';

/** Cuánto se muestra el estado de éxito / error antes de volver a idle. */
export const ASYNC_BTN_SUCCESS_MS = 1800;
export const ASYNC_BTN_ERROR_MS = 2000;

/**
 * AsyncBtnComponent — Botón de acción con estados loading / success / error.
 *
 *   idle → loading (spinner) → success (check + bounce) → idle (1.8 s)
 *   idle → loading (spinner) → error   (x + shake)      → idle (2 s)
 *
 * Los colores salen de la familia `.btn-*` (primary / success-soft / danger-solid),
 * con su contraste AA ya verificado; el ancho no salta entre estados gracias a
 * `appStableWidth`. El estado lo maneja el padre: este componente solo lo muestra.
 *
 * @example
 * <app-async-btn
 *   label="Guardar"
 *   icon="save"
 *   [loading]="isSaving()"
 *   [success]="saved()"
 *   [error]="saveFailed()"
 *   (click)="onSave()"
 * />
 */
@Component({
  selector: 'app-async-btn',
  standalone: true,
  imports: [IconComponent, StableWidthDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      #btn
      type="button"
      [class]="btnClass()"
      [disabled]="isDisabledOrLoading()"
      [attr.aria-busy]="activeState() === 'loading'"
      [attr.data-llm-action]="llmAction()"
      [appStableWidth]="activeState() !== 'idle'"
    >
      @switch (activeState()) {
        @case ('loading') {
          <app-icon name="loader-circle" [size]="14" class="animate-spin" [ariaHidden]="true" />
          <span>{{ loadingLabel() }}</span>
        }
        @case ('success') {
          <app-icon name="check" [size]="14" [ariaHidden]="true" />
          <span>{{ successLabel() }}</span>
        }
        @case ('error') {
          <app-icon name="x" [size]="14" [ariaHidden]="true" />
          <span>{{ errorLabel() }}</span>
        }
        @default {
          <span>{{ label() }}</span>
          @if (icon(); as iconName) {
            <app-icon [name]="iconName" [size]="14" [ariaHidden]="true" />
          }
        }
      }
    </button>
    <!-- El cambio de estado se anuncia: un spinner o un check no se leen solos. -->
    <span class="sr-only" aria-live="polite">{{ announcement() }}</span>
  `,
})
export class AsyncBtnComponent {
  readonly label = input.required<string>();
  /** Ícono Lucide (kebab-case) del estado idle. */
  readonly icon = input<string | null>(null);
  /** Muestra spinner y deshabilita mientras está en true. */
  readonly loading = input<boolean>(false);
  /** Al pasar a true: check + bounce, y vuelve solo a idle. */
  readonly success = input<boolean>(false);
  /** Al pasar a true: x + shake, y vuelve solo a idle. */
  readonly error = input<boolean>(false);
  /** Deshabilita por una condición de negocio (ej. formulario inválido). */
  readonly disabled = input<boolean>(false);
  readonly loadingLabel = input<string>('Procesando…');
  readonly successLabel = input<string>('Guardado');
  readonly errorLabel = input<string>('No se pudo guardar');
  /** Tamaño compacto (`btn-sm`). */
  readonly small = input<boolean>(false);
  /** Identificador semántico de la acción para agentes IA (data-llm-action). */
  readonly llmAction = input<string | null>(null);

  readonly isDisabledOrLoading = computed(() => this.disabled() || this.loading());

  protected readonly activeState = signal<AsyncBtnState>('idle');

  protected readonly btnClass = computed(() => {
    const variant =
      this.activeState() === 'success'
        ? 'btn-success-soft'
        : this.activeState() === 'error'
          ? 'btn-danger-solid'
          : 'btn-primary';
    return this.small() ? `${variant} btn-sm` : variant;
  });

  protected readonly announcement = computed(() => {
    switch (this.activeState()) {
      case 'loading':
        return this.loadingLabel();
      case 'success':
        return this.successLabel();
      case 'error':
        return this.errorLabel();
      default:
        return '';
    }
  });

  private readonly btnRef = viewChild<ElementRef<HTMLElement>>('btn');
  private readonly gsap = inject(GsapAnimationsService);
  private resetTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      if (this.loading()) {
        this.clearTimer();
        this.activeState.set('loading');
        return;
      }
      if (this.success()) {
        this.showTransient('success', ASYNC_BTN_SUCCESS_MS);
        return;
      }
      if (this.error()) {
        this.showTransient('error', ASYNC_BTN_ERROR_MS);
        return;
      }
      // Un éxito o error en pantalla termina su tiempo antes de volver a idle.
      if (!this.resetTimer) this.activeState.set('idle');
    });

    inject(DestroyRef).onDestroy(() => {
      this.clearTimer();
      const el = this.btnRef()?.nativeElement;
      if (el) this.gsap.killTweensOf(el);
    });
  }

  private showTransient(state: 'success' | 'error', ms: number): void {
    this.clearTimer();
    this.activeState.set(state);

    const el = this.btnRef()?.nativeElement;
    if (el) {
      if (state === 'success') this.gsap.animateSuccessFeedback(el);
      else this.gsap.animateFormError(el);
    }

    this.resetTimer = setTimeout(() => {
      this.resetTimer = undefined;
      this.activeState.set(this.loading() ? 'loading' : 'idle');
    }, ms);
  }

  private clearTimer(): void {
    clearTimeout(this.resetTimer);
    this.resetTimer = undefined;
  }
}
