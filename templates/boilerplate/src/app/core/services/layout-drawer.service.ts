import { Injectable, signal, computed, Type } from '@angular/core';

export interface LayoutDrawerAction {
    label: string;
    icon: string;
    callback: () => void;
    llmAction?: string;
}

/**
 * Responde si el panel se puede cerrar, ej. tras confirmar que se descartan datos
 * sin guardar. Puede ser async: el típico caso es esperar un `ConfirmModalService`.
 */
export type LayoutDrawerCloseGuard = () => boolean | Promise<boolean>;

export interface LayoutDrawerState {
    isOpen: boolean;
    /** Distinto en cada `open()`: dos registros con el mismo componente son dos paneles. */
    panelId: number;
    component: Type<any> | null;
    title: string;
    icon?: string;
    actions?: LayoutDrawerAction[];
    /** Texto corto en el header, ej. "Paso 2 de 6". */
    badge?: string | null;
    /**
     * Inputs del componente renderizado, por nombre de `input()`.
     *
     * Sin esto el drawer solo sirve para pantallas sin datos: no había forma de
     * decirle a un detalle CUÁL registro mostrar.
     */
    inputs?: Record<string, unknown>;
    /**
     * Ancho fijo en px para este panel (solo escritorio). Sin él, el 45 % del
     * viewport con un piso de 400 px (`layout-drawer-size.utils.ts`).
     */
    width?: number;
}

/**
 * LayoutDrawerService — orquesta el drawer arquitectónico del AppShell.
 *
 * El panel convive con el `<main>` y desplaza el layout en desktop. Permite
 * renderizar componentes dinámicos y evita el parpadeo al cerrar: no limpia el
 * componente al instante, espera a que `LayoutDrawerComponent` termine la
 * animación de salida y recién ahí llama a `clear()`.
 *
 * Navegación interna: `open()` apila el estado anterior, así un drawer puede
 * abrir otro y `back()` vuelve al de antes sin cerrar el panel. Sin esto, entrar
 * a un detalle desde una lista obliga a cerrar y volver a abrir.
 *
 * Pregunta de cierre: un formulario con cambios sin guardar registra un guard con
 * `setCloseGuard()`. Se hace siempre que el **usuario** lo saca de la vista: la X, el
 * backdrop, Escape, «Volver», otro panel que se abre encima o ir a otra pantalla
 * (`drawerChangesGuard`). Cuando lo decide el propio componente (guardó y termina) usa
 * `close()` o `back()`, que no preguntan.
 */
@Injectable({
    providedIn: 'root'
})
export class LayoutDrawerService {
    private _state = signal<LayoutDrawerState>({
        isOpen: false,
        panelId: 0,
        component: null,
        title: '',
        icon: undefined,
        actions: [],
        badge: null,
        inputs: undefined,
        width: undefined
    });
    private lastPanelId = 0;

    /** Pregunta que el componente visible quiere hacer antes de un cierre del usuario. */
    private closeGuard: LayoutDrawerCloseGuard | null = null;
    /** True mientras una pregunta de cierre espera respuesta: evita preguntar dos veces. */
    private closeGuardPending = false;

    /** Pila de estados anteriores dentro de la misma sesión de drawer. */
    private _history = signal<LayoutDrawerState[]>([]);

    // ── Selectores ───────────────────────────────────────────────────────────
    readonly state = this._state.asReadonly();
    readonly isOpen = computed(() => this._state().isOpen);
    readonly panelId = computed(() => this._state().panelId);
    readonly component = computed(() => this._state().component);
    readonly title = computed(() => this._state().title);
    readonly icon = computed(() => this._state().icon);
    readonly actions = computed(() => this._state().actions ?? []);
    readonly badge = computed(() => this._state().badge ?? null);
    readonly inputs = computed(() => this._state().inputs);
    readonly canGoBack = computed(() => this._history().length > 0);
    readonly width = computed(() => this._state().width);

    /**
     * Abre el drawer con un componente dinámico.
     *
     * Si ya estaba abierto, apila el estado actual: se está navegando hacia
     * adentro y `back()` tiene que poder volver. Si estaba cerrado, la pila
     * arranca vacía — abrir de cero no hereda el historial de la sesión previa.
     *
     * Si el panel que se va a tapar registró una pregunta, se hace antes: sale de la
     * vista y lo escrito en él se pierde.
     */
    open(
        component: Type<any>,
        title: string,
        icon?: string,
        actions?: LayoutDrawerAction[],
        inputs?: Record<string, unknown>,
        width?: number
    ): void {
        const show = () => {
            const current = this._state();
            const stacked = current.isOpen && current.component !== null;
            this.closeGuard = null; // el que entra registra la suya al crearse
            this._history.update((h) => (stacked ? [...h, current] : []));
            this._state.set({
                isOpen: true,
                panelId: ++this.lastPanelId,
                component,
                title,
                icon,
                actions: actions ?? [],
                badge: null,
                inputs,
                width: width ?? (stacked ? current.width : undefined)
            });
        };
        if (!this.closeGuard || !this.isOpen()) show();
        else void this.mayLeave().then((ok) => ok && show());
    }

    /** Registra la pregunta previa al cierre del componente visible; `null` la quita. */
    setCloseGuard(guard: LayoutDrawerCloseGuard | null): void {
        this.closeGuard = guard;
    }

    /**
     * Cierre pedido por el usuario. Si el componente visible registró una pregunta,
     * cierra solo si responde que sí.
     */
    async requestClose(): Promise<void> {
        if (!this.closeGuard || (await this.mayLeave())) this.close();
    }

    /** «Volver» pedido por el usuario: pregunta igual que `requestClose()`. */
    async requestBack(): Promise<void> {
        if (!this.closeGuard || (await this.mayLeave())) this.back();
    }

    /**
     * ¿Se puede sacar de la vista lo que hay abierto? Hace la pregunta registrada, si la
     * hay. Si lanza, el panel queda como está y el error sube: tragárselo descartaría un
     * formulario con datos sin guardar.
     */
    async mayLeave(): Promise<boolean> {
        if (this.closeGuardPending) return false;
        this.closeGuardPending = true;
        try {
            return (await this.closeGuard?.()) ?? true;
        } finally {
            this.closeGuardPending = false;
        }
    }

    /** Vuelve al estado anterior de la pila, sin preguntar. Sin historial no hace nada. */
    back(): void {
        const historia = this._history();
        const anterior = historia[historia.length - 1];
        if (!anterior) return;
        this.closeGuard = null;
        this._history.update((h) => h.slice(0, -1));
        this._state.set({ ...anterior, isOpen: true });
    }

    /** Actualiza las acciones del header con el drawer ya abierto. */
    setActions(actions: LayoutDrawerAction[]): void {
        this._state.update(s => ({ ...s, actions }));
    }

    /** Actualiza el badge del header, ej. el paso de un asistente. */
    setBadge(badge: string | null): void {
        this._state.update(s => ({ ...s, badge }));
    }

    /**
     * Arranca el cierre. NO limpia el componente: eso lo hace `clear()` cuando
     * la animación de salida terminó, para que no desaparezca de golpe.
     */
    close(): void {
        this._state.update(s => ({ ...s, isOpen: false }));
    }

    /** Destruye la vista renderizada. Se llama DESPUÉS de la animación de salida. */
    clear(): void {
        this.closeGuard = null;
        this._history.set([]);
        this._state.update(s => ({
            ...s,
            component: null,
            title: '',
            icon: undefined,
            actions: [],
            badge: null,
            inputs: undefined,
            width: undefined
        }));
    }
}
