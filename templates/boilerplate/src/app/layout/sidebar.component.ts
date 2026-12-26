import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  viewChild,
} from "@angular/core";
import { RouterLink, RouterLinkActive } from "@angular/router";

import { LayoutService } from "@core/services/layout.service";
import { MenuConfigService, type NavItem } from "@core/services/menu-config.service";
import { IconComponent } from "@shared/components/icon/icon.component";

/**
 * SidebarComponent — navegación lateral principal.
 *
 * Las opciones salen de `MenuConfigService`: edita ese servicio para añadir pantallas.
 *
 * - Escritorio (≥1024px): columna fija a la izquierda.
 * - Más angosto: panel que se abre desde la barra. Se cierra al elegir una pantalla, con Escape, al
 *   tocar afuera o al salir con el teclado. Cerrado no recibe el foco.
 */
@Component({
  selector: "app-sidebar",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  host: {
    "[class.is-open]": "layout.sidebarOpen()",
    "(document:keydown.escape)": "layout.closeSidebar()",
    "(focusout)": "onFocusOut($event)",
  },
  template: `
    <nav
      #nav
      tabindex="-1"
      class="flex h-full w-60 flex-col bg-surface outline-none max-lg:rounded-tr-2xl max-lg:border-r max-lg:border-border-subtle max-lg:shadow-lg"
      aria-label="Navegación principal"
    >
      <!-- La marca ocupa la altura de la barra y se alinea con los íconos del menú. -->
      <div class="flex h-14 shrink-0 items-center px-7">
        <!-- TODO: Replace appName with your project name -->
        <span class="truncate font-display text-lg font-bold text-brand">{{ appName }}</span>
      </div>

      <div class="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
        @for (section of sections(); track section.name) {
          <div>
            @if (section.name) {
              <p class="micro-label m-0 mb-1 px-4" aria-hidden="true">{{ section.name }}</p>
            }
            <ul class="m-0 flex list-none flex-col gap-1 p-0" role="list" [attr.aria-label]="section.name || null">
              @for (item of section.items; track item.routerLink) {
                <li>
                  <a
                    [routerLink]="item.routerLink"
                    routerLinkActive="!bg-brand-muted !text-brand"
                    ariaCurrentWhenActive="page"
                    class="flex items-center gap-3 rounded-md px-4 py-2.5 text-sm font-medium text-text-secondary no-underline [transition:var(--transition-color)] hover:bg-brand-muted hover:text-brand"
                    [attr.data-llm-nav]="item.routerLink"
                    (click)="layout.closeSidebar()"
                  >
                    <app-icon [name]="item.icon" [size]="16" [ariaHidden]="true" />
                    <span class="truncate">{{ item.label }}</span>
                  </a>
                </li>
              }
            </ul>
          </div>
        }
      </div>
    </nav>
  `,
  styles: `
    :host {
      position: fixed;
      inset-block: 0;
      inset-inline-start: 0;
      z-index: 50;
      translate: -100%;
      /* Fuera de la pantalla no alcanza: con Tab se entraría igual a un menú que no se ve. */
      visibility: hidden;
      transition:
        translate var(--duration-normal) var(--ease-standard),
        visibility 0s var(--duration-normal);
    }

    :host(.is-open) {
      translate: 0;
      visibility: visible;
      transition: translate var(--duration-normal) var(--ease-standard);
    }

    @media (min-width: 1024px) {
      :host,
      :host(.is-open) {
        position: static;
        translate: none;
        visibility: visible;
        transition: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      :host,
      :host(.is-open) {
        transition: none;
      }
    }
  `,
})
export class SidebarComponent {
  /** TODO: Replace with your app name or read from environment */
  protected readonly appName = "Mi App";

  protected readonly layout = inject(LayoutService);
  private readonly menuConfig = inject(MenuConfigService);

  private readonly nav = viewChild.required<ElementRef<HTMLElement>>("nav");
  /** El control que abrió el menú: recupera el foco al cerrarlo. */
  private opener: Element | null = null;

  /** El menú es una lista plana; las opciones con la misma `section` van juntas, bajo su título. */
  protected readonly sections = computed(() => {
    const sections = new Map<string, NavItem[]>();
    for (const item of this.menuConfig.menuItems()) {
      const name = item.section ?? "";
      sections.set(name, [...(sections.get(name) ?? []), item]);
    }
    return [...sections].map(([name, items]) => ({ name, items }));
  });

  constructor() {
    afterRenderEffect(() => {
      const nav = this.nav().nativeElement;
      if (this.layout.sidebarOpen()) {
        this.opener = document.activeElement;
        nav.focus({ preventScroll: true });
      } else if (this.opener) {
        const focusIsFree = nav.contains(document.activeElement) || document.activeElement === document.body;
        if (focusIsFree && this.opener instanceof HTMLElement) this.opener.focus({ preventScroll: true });
        this.opener = null;
      }
    });
  }

  /** Sin `relatedTarget` el foco no fue a otro control: es un clic afuera, u otra ventana. */
  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !this.nav().nativeElement.contains(next)) this.layout.closeSidebar();
  }
}
