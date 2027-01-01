import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * AvatarComponent — la foto de una persona, o sus iniciales si no tiene.
 *
 * Es decorativo: el nombre va escrito al lado, o en el `aria-label` del botón que lo contiene.
 *
 * @example
 * <app-avatar [initials]="user.initials" [image]="user.avatarUrl" size="lg" />
 */
@Component({
  selector: 'app-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class.lg]': 'size() === "lg"',
    '[class.xl]': 'size() === "xl"',
  },
  template: `
    @if (image(); as src) {
      <img [src]="src" alt="" />
    } @else {
      {{ initials() }}
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 2rem;
      height: 2rem;
      border-radius: 50%;
      background: var(--color-primary-muted);
      color: var(--brand-strong);
      font-size: 1rem;
    }

    :host(.lg) {
      width: 3rem;
      height: 3rem;
      font-size: 1.5rem;
    }

    :host(.xl) {
      width: 4rem;
      height: 4rem;
      font-size: 2rem;
    }

    img {
      width: 100%;
      height: 100%;
      border-radius: inherit;
      object-fit: cover;
    }
  `,
})
export class AvatarComponent {
  readonly initials = input<string>('');
  readonly image = input<string | null | undefined>(null);
  /** `md` en una barra o una fila, `lg` en una cabecera, `xl` en la ficha de la persona. */
  readonly size = input<'md' | 'lg' | 'xl'>('md');
}
