import { Injectable, inject, Type } from '@angular/core';
import { ConfirmModalService } from './confirm-modal.service';
import { LayoutDrawerService, type LayoutDrawerAction, type LayoutDrawerCloseGuard } from './layout-drawer.service';

/**
 * LayoutDrawerFacadeService — Interfaz pública para componentes UI.
 * Expone señales de solo lectura y métodos de acción hacia LayoutDrawerService.
 * Requisito de arquitectura: Componentes usan Facades, nunca Services directamente.
 */
@Injectable({
    providedIn: 'root'
})
export class LayoutDrawerFacadeService {
    private readonly layoutDrawer = inject(LayoutDrawerService);
    private readonly confirmModal = inject(ConfirmModalService);

    readonly isOpen = this.layoutDrawer.isOpen;
    readonly component = this.layoutDrawer.component;
    readonly title = this.layoutDrawer.title;
    readonly icon = this.layoutDrawer.icon;
    readonly actions = this.layoutDrawer.actions;
    readonly badge = this.layoutDrawer.badge;
    readonly canGoBack = this.layoutDrawer.canGoBack;

    /**
     * Abre un panel. Si ya había uno, queda debajo y se vuelve a él con «Volver»; si ese tenía
     * una pregunta de cierre, se hace antes.
     *
     * @param inputs Valores para los `input()` del componente, por nombre. Es lo
     *               que permite abrir el detalle de un registro concreto.
     * @param width  Ancho fijo en px (escritorio). Sin él, el 45 % del viewport.
     */
    open(
        component: Type<unknown>,
        title: string,
        icon?: string,
        actions?: LayoutDrawerAction[],
        inputs?: Record<string, unknown>,
        width?: number
    ): void {
        this.layoutDrawer.open(component, title, icon, actions, inputs, width);
    }

    /**
     * Pregunta antes de que el usuario saque el panel de la vista (X, backdrop, Escape,
     * «Volver», otro panel encima o ir a otra pantalla), ej. «¿descartar los cambios?».
     * `null` la quita. Se descarta sola al cambiar de panel.
     */
    setCloseGuard(guard: LayoutDrawerCloseGuard | null): void {
        this.layoutDrawer.setCloseGuard(guard);
    }

    /**
     * Para un formulario: si `hasChanges()`, pregunta antes de descartar lo escrito. Se llama en el
     * constructor del componente que se abre.
     *
     * ```ts
     * constructor() {
     *   this.drawer.guardUnsavedChanges(() => this.form.dirty);
     * }
     * ```
     */
    guardUnsavedChanges(
        hasChanges: () => boolean,
        message = 'Lo que escribiste todavía no se guardó.'
    ): void {
        this.setCloseGuard(
            () =>
                !hasChanges() ||
                this.confirmModal.confirm({
                    title: '¿Descartar los cambios?',
                    message,
                    severity: 'warn',
                    confirmLabel: 'Descartar',
                    cancelLabel: 'Seguir editando'
                })
        );
    }

    /** Cierre del usuario: respeta la pregunta registrada. */
    requestClose(): Promise<void> {
        return this.layoutDrawer.requestClose();
    }

    setActions(actions: LayoutDrawerAction[]): void {
        this.layoutDrawer.setActions(actions);
    }

    /** Texto corto en el header, ej. "Paso 2 de 6"; `null` lo quita. */
    setBadge(badge: string | null): void {
        this.layoutDrawer.setBadge(badge);
    }

    /** Vuelve al panel de abajo, sin preguntar: ej. el de encima guardó y termina. */
    back(): void {
        this.layoutDrawer.back();
    }

    /** Cierra sin preguntar. */
    close(): void {
        this.layoutDrawer.close();
    }
}
