import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterRenderEffect,
  inject,
  viewChild,
} from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GuardsCheckEnd, Router } from '@angular/router';
import { IconComponent } from '@shared/components/icon/icon.component';
import { BadgeComponent } from '@shared/components/badge/badge.component';
import { PressFeedbackDirective } from '@core/directives/press-feedback.directive';
import { CardHoverDirective } from '@core/directives/card-hover.directive';
import { GsapAnimationsService } from '@core/services/gsap-animations.service';
import { LayoutDrawerService } from '@core/services/layout-drawer.service';

const withoutQuery = (url: string) => url.split(/[?#]/)[0];

/**
 * LayoutDrawerComponent — panel lateral dinámico del shell.
 *
 * - **Desktop (≥768px):** hermano flex de `<main>` que EMPUJA el contenido en vez
 *   de taparlo. Por eso el bento se compacta (`.force-compact`) mientras está
 *   abierto: el contenido sigue siendo usable con menos ancho.
 * - **Mobile (<768px):** fixed a pantalla completa con backdrop, animado en X.
 *
 * El modo depende del ancho de la ventana, y se vuelve a elegir si cambia con el panel
 * abierto (`GsapAnimationsService.placeLayoutDrawer`).
 *
 * Se cierra al ir a otra pantalla. El foco entra al panel y al cerrar vuelve a quien lo abrió.
 *
 * Va en `AppShellComponent` como hermano de `<main>`. Solo habla con
 * `LayoutDrawerService`; los componentes de feature usan `LayoutDrawerFacadeService`.
 */
@Component({
  selector: 'app-layout-drawer',
  standalone: true,
  imports: [NgComponentOutlet, IconComponent, BadgeComponent, PressFeedbackDirective, CardHoverDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // Desktop: hermano flex de ancho 0 que GSAP expande (layout-shift).
    // Mobile: la animación lo pasa a fixed con estilos inline.
    class: 'shrink-0 overflow-visible relative z-30',
    style: 'width: 0px; display: none; box-sizing: border-box;',
    '[class.is-open]': 'isOpen()', // corre los avisos: ver _primeng-overrides.scss
    '(window:resize)': 'place()',
    '(document:keydown.escape)': 'onEscape($event)',
  },
  template: `
    <!-- Backdrop: solo mobile, lo muestra y oculta GSAP -->
    <div
      #backdrop
      data-drawer-backdrop
      class="absolute inset-0 z-0 bg-black/50"
      style="opacity: 0; display: none;"
      (click)="close()"
      aria-hidden="true"
    ></div>

    <div
      #panel
      data-drawer-panel
      class="relative z-10 flex h-full w-full flex-col overflow-hidden rounded-tl-2xl border-border-subtle bg-canvas outline-none lg:rounded-tr-2xl lg:border-x lg:border-t"
      style="min-height: 0; will-change: transform;"
      role="dialog"
      tabindex="-1"
      [attr.aria-label]="title()"
    >
      <!-- Header -->
      <header
        class="z-20 mx-4 mt-4 mb-2 flex shrink-0 flex-row! items-center justify-between gap-4 px-4! py-3! bento-card"
        appCardHover
      >
        <div class="flex min-w-0 flex-1 items-center">
          @if (canGoBack()) {
            <button
              type="button"
              appPressFeedback
              (click)="back()"
              class="tap-area mr-3 flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-none bg-transparent px-2.5 py-1.5 text-sm font-medium text-text-secondary transition-colors hover:bg-subtle hover:text-text-primary"
              aria-label="Volver"
              data-llm-action="drawer-back"
            >
              <app-icon name="arrow-left" [size]="16" [ariaHidden]="true" />
              <span class="hidden md:inline">Volver</span>
            </button>
            <div class="mr-3 h-5 w-px shrink-0" style="background-color: var(--border-subtle);"></div>
          }

          @if (icon(); as nombreIcono) {
            <div
              class="mr-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style="background: var(--color-primary-tint); color: var(--color-primary);"
            >
              <app-icon [name]="nombreIcono" [size]="18" [ariaHidden]="true" />
            </div>
          }

          <h2 class="m-0 truncate text-base font-semibold text-text-primary">{{ title() }}</h2>

          @if (badge(); as textoBadge) {
            <app-badge variant="brand" class="ml-3 shrink-0">{{ textoBadge }}</app-badge>
          }
        </div>

        <div class="flex shrink-0 items-center">
          @if (actions().length > 0) {
            <div class="mr-3 flex items-center gap-1">
              @for (accion of actions(); track accion.label) {
                <button
                  type="button"
                  appPressFeedback
                  (click)="accion.callback()"
                  class="tap-area flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border-none bg-transparent px-3 py-1.5 text-sm font-medium text-text-muted transition-colors hover:bg-subtle hover:text-text-primary"
                  [attr.aria-label]="accion.label"
                  [attr.data-llm-action]="accion.llmAction"
                >
                  <app-icon [name]="accion.icon" [size]="16" [ariaHidden]="true" />
                  <span class="hidden sm:inline">{{ accion.label }}</span>
                </button>
              }
            </div>
            <div class="mr-3 h-5 w-px shrink-0" style="background-color: var(--border-subtle);"></div>
          }

          <button
            type="button"
            appPressFeedback
            (click)="close()"
            class="tap-area flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-text-muted transition-colors hover:bg-subtle hover:text-text-primary"
            aria-label="Cerrar panel"
          >
            <app-icon name="x" [size]="20" [ariaHidden]="true" />
          </button>
        </div>
      </header>

      <!-- Cada open() es un panel nuevo, aunque repita el componente: lo escrito para un registro no
           pasa al siguiente. -->
      @for (id of [panelId()]; track id) {
        <div class="mr-1 mb-2 flex flex-1 flex-col overflow-y-auto py-2 pr-3 pl-4 lg:mr-2 lg:pr-2">
          <ng-container *ngComponentOutlet="component(); inputs: inputs()" />
        </div>
      }
    </div>
  `,
})
export class LayoutDrawerComponent implements OnDestroy {
  private readonly drawer = inject(LayoutDrawerService);
  private readonly gsap = inject(GsapAnimationsService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly backdrop = viewChild.required<ElementRef<HTMLElement>>('backdrop');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  protected readonly isOpen = this.drawer.isOpen;
  protected readonly panelId = this.drawer.panelId;
  protected readonly component = this.drawer.component;
  protected readonly title = this.drawer.title;
  protected readonly icon = this.drawer.icon;
  protected readonly actions = this.drawer.actions;
  protected readonly badge = this.drawer.badge;
  protected readonly inputs = this.drawer.inputs;
  protected readonly canGoBack = this.drawer.canGoBack;

  /** Lo que ya se mostró: `isOpen` cambia antes que la pantalla. */
  private visible = false;
  /** El control que abrió el panel. */
  private opener: HTMLElement | null = null;

  constructor() {
    // Después de pintar: antes, GSAP mediría un panel vacío.
    afterRenderEffect(() => {
      this.panelId(); // otro panel encima, o «Volver», cambian el ancho y se llevan el foco
      if (this.isOpen()) this.show();
      else if (this.visible) this.hide();
    });

    // Con la navegación aprobada, no al empezar: si una guarda la cancela, el panel sigue ahí. Y el
    // que abra la página nueva al cargar es posterior: no se cierra.
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (!(event instanceof GuardsCheckEnd) || !event.shouldActivate) return;
      if (withoutQuery(event.urlAfterRedirects) !== withoutQuery(this.router.url)) this.drawer.close();
    });
  }

  ngOnDestroy(): void {
    // El servicio vive más que el layout: al volver a entrar, el panel aparecería abierto.
    this.drawer.close();
    this.drawer.clear();
    document.body.classList.remove('layout-drawer-open');
    for (const el of [this.host, this.backdrop().nativeElement, this.panel().nativeElement]) {
      this.gsap.killTweensOf(el);
    }
  }

  private show(): void {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && !this.host.contains(active)) {
      this.opener = active;
    }
    if (this.visible) this.place();
    else this.gsap.animateLayoutDrawerEnter(this.host, this.backdrop().nativeElement, this.drawer.width());
    this.visible = true;
    // Al panel y no a un campo: eso abriría el teclado del celular.
    const panel = this.panel().nativeElement;
    if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
  }

  private hide(): void {
    this.visible = false;
    this.gsap.animateLayoutDrawerLeave(this.host, this.backdrop().nativeElement, () => {
      this.drawer.clear();
      const active = document.activeElement;
      const focusIsFree = !active || active === document.body || this.host.contains(active);
      if (focusIsFree) this.opener?.focus({ preventScroll: true });
      this.opener = null;
    });
  }

  protected place(): void {
    if (!this.visible) return;
    this.gsap.placeLayoutDrawer(this.host, this.backdrop().nativeElement, this.drawer.width());
  }

  // La X, el backdrop, Escape y «Volver» los pide el usuario: si lo que hay abierto registró una
  // pregunta («¿descartar cambios?»), se hace antes.
  protected back(): void {
    void this.drawer.requestBack();
  }

  protected close(): void {
    void this.drawer.requestClose();
  }

  /** Escape es de lo que esté más arriba: una lista desplegada lo marca, y un modal tapa el panel. */
  protected onEscape(event: Event): void {
    if (!this.isOpen() || event.defaultPrevented) return;
    if (!document.querySelector('[aria-modal="true"]')) this.close();
  }
}
