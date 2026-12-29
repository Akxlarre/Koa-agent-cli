import { Directive, inject } from "@angular/core";
import { SearchPanelService } from "@core/services/search-panel.service";

/**
 * Atajo global Ctrl+K / Cmd+K para abrir el panel de búsqueda. Va en el shell.
 *
 * El panel lo hace el proyecto y se muestra con `SearchPanelService.isOpen()`: sin él, el atajo no
 * muestra nada y le quita al navegador el suyo.
 */
@Directive({
  selector: "[appSearchShortcut]",
  standalone: true,
  host: { "(document:keydown)": "onKeyDown($event)" },
})
export class SearchShortcutDirective {
  private readonly searchPanel = inject(SearchPanelService);

  onKeyDown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      this.searchPanel.open();
    }
  }
}
