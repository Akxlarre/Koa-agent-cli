import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from "@angular/core";
import { RouterOutlet } from "@angular/router";

import { PageScrollDirective } from "@core/directives/page-scroll.directive";
import { LayoutService } from "@core/services/layout.service";
import { SidebarComponent } from "./sidebar.component";
import { LayoutDrawerComponent } from "./layout-drawer.component";
import { TopbarComponent } from "./topbar.component";

/**
 * AppShellComponent — el marco de las rutas protegidas.
 *
 * El menú y la barra son una sola superficie, sin líneas entre ellos. El contenido y el panel lateral
 * son dos hojas apoyadas encima, con las esquinas de arriba redondeadas.
 *
 * El documento no scrollea en ningún ancho: scrollea la hoja del contenido. Por eso la barra queda
 * siempre a la vista, también en el celular.
 *
 * El margen de la página lo pone este componente. Una pantalla no agrega el suyo: así todas empiezan
 * a la misma altura y en la misma línea. Una pantalla que llena el alto usa `100cqh`: lo que queda
 * libre en la hoja, sin contar la barra ni los márgenes.
 *
 * Las pantallas entran con la transición de `_view-transitions.scss`.
 *
 * Uso en app.routes.ts:
 * ```ts
 * { path: 'app', loadComponent: () => import('./layout/app-shell.component')
 *     .then(m => m.AppShellComponent), children: [...] }
 * ```
 */
@Component({
  selector: "app-shell",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, PageScrollDirective, SidebarComponent, TopbarComponent, LayoutDrawerComponent],
  template: `
    @if (layout.sidebarOpen()) {
      <div
        class="fixed inset-0 z-[49] cursor-pointer bg-[var(--overlay-backdrop)] lg:hidden"
        role="presentation"
        aria-hidden="true"
        data-llm-action="close-mobile-sidebar"
        (click)="layout.closeSidebar()"
      ></div>
    }

    <div
      class="shell grid h-dvh grid-cols-1 overflow-hidden bg-surface lg:grid-cols-[auto_minmax(0,1fr)]"
    >
      <app-sidebar />

      <div class="flex min-h-0 min-w-0 flex-col">
        <app-topbar />

        <!-- El panel lateral es HERMANO del contenido y lo empuja. Cerrado es display: none, así
             que no deja hueco. -->
        <div class="flex min-h-0 flex-1 gap-2 lg:pr-2">
          <!--
            container-type/name: LOAD-BEARING. Todo el bento grid responde a
            @container layoutmain, no a @media. Si se quitan estas dos
            propiedades, ninguna container query matchea y el grid colapsa a
            su layout base (1 columna) en cualquier ancho de pantalla.
            Sin padding acá: angostaría el contenedor que miden esas queries.
          -->
          <main
            #mainEl
            class="flex min-w-0 flex-1 flex-col overflow-hidden rounded-t-2xl border-t border-border-subtle bg-canvas lg:border-x"
            style="container-type: inline-size; container-name: layoutmain;"
            role="main"
          >
            <!-- La transición entre pantallas va en lo que scrollea: en <main>, lo que está fuera de
                 la vista se vería pasar por encima de la barra. -->
            <div
              appPageScroll
              tabindex="-1"
              class="shell-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-4 outline-none lg:py-6"
              style="view-transition-name: main-content"
            >
              <router-outlet />
            </div>
          </main>

          <app-layout-drawer />
        </div>
      </div>
    </div>
  `,
  styles: `
    /* LOAD-BEARING: hace que 100cqh sea el alto libre de la hoja (.bento-grid--fill-screen). */
    .shell-scroll {
      container-type: size;
    }

    /* Con y sin barra de scroll, el contenido queda en el mismo lugar y centrado. */
    @media (min-width: 1024px) {
      .shell-scroll {
        scrollbar-gutter: stable both-edges;
      }
    }

    /* En pantalla completa (F11, app instalada) no queda nada del navegador arriba. */
    @media (display-mode: fullscreen) {
      .shell {
        padding-top: var(--space-3);
      }
    }
  `,
  host: { style: "display: contents;" },
})
export class AppShellComponent {
  protected readonly layout = inject(LayoutService);

  private readonly mainEl = viewChild.required<ElementRef<HTMLElement>>("mainEl");

  constructor() {
    const destroyRef = inject(DestroyRef);

    // Tier por CONTENEDOR: el ancho real de <main> alimenta LayoutService.tier para la densidad
    // adaptativa (patrón App-like). Se registra una sola vez, acá — nunca en páginas individuales.
    afterNextRender(() => {
      destroyRef.onDestroy(this.layout.observeMain(this.mainEl().nativeElement));
    });
  }
}
