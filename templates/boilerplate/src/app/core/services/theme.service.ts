import { Injectable, inject, signal, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
    type ColorMode,
    paintColorMode,
    readColorMode,
    storeColorMode,
} from '@core/utils/color-mode.utils';
import { GsapAnimationsService } from './gsap-animations.service';
import { ToastService } from './toast.service';

export type { ColorMode };

/**
 * ThemeService - Gestión de modo claro/oscuro
 *
 * Modos: 'light' (por defecto) | 'dark' | 'system'
 *
 * El modo oscuro se aplica con [data-mode='dark'] en el documentElement.
 * Solo existe un color de marca (Azul Rey) definido en los tokens.
 *
 * Uso:
 * ```typescript
 * readonly themeService = inject(ThemeService);
 * readonly darkMode = this.themeService.darkMode;
 *
 * this.themeService.cycleColorMode(event);
 * this.themeService.setColorMode('dark');
 * ```
 */
@Injectable({
    providedIn: 'root',
})
export class ThemeService {
    private platformId = inject(PLATFORM_ID);
    private gsap = inject(GsapAnimationsService);
    private toast = inject(ToastService);

    /** Si el modo oscuro está activo */
    readonly darkMode = signal<boolean>(false);

    /** true mientras dura la transición de tema — para deshabilitar el botón */
    readonly isThemeTransitioning = signal<boolean>(false);

    /** true cuando el modo sigue la preferencia del sistema */
    readonly syncWithSystem = signal<boolean>(false);

    private systemPreferenceListener: (() => void) | null = null;

    constructor() {
        this.initializeDarkMode();
        this.removeLegacyThemeAttribute();
    }

    /** Elimina data-theme legacy (rojo/azul) si existía en localStorage/DOM */
    private removeLegacyThemeAttribute(): void {
        if (!isPlatformBrowser(this.platformId)) return;
        document.documentElement.removeAttribute('data-theme');
        localStorage.removeItem('app-theme');
    }

    // ─── Modo Oscuro / Claro ─────────────────────────────────────────────────

    /** El arranque ya aplicó el modo guardado (app.config.ts); acá se pone al día el estado. */
    private initializeDarkMode(): void {
        if (!isPlatformBrowser(this.platformId)) return;

        const mode = readColorMode();
        this.syncWithSystem.set(mode === 'system');
        this.darkMode.set(paintColorMode(mode));
        if (mode === 'system') this.setupSystemPreferenceListener();
    }

    private setupSystemPreferenceListener(): void {
        if (!isPlatformBrowser(this.platformId)) return;
        this.removeSystemPreferenceListener();
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const handler = () => this.darkMode.set(paintColorMode('system'));
        mq.addEventListener('change', handler);
        this.systemPreferenceListener = () => mq.removeEventListener('change', handler);
    }

    private removeSystemPreferenceListener(): void {
        this.systemPreferenceListener?.();
        this.systemPreferenceListener = null;
    }

    /**
     * Cicla entre: light → dark → system → light. Un solo clic, sin menú.
     * @param clickEvent - Opcional: evento del clic para reveal circular desde el botón
     */
    cycleColorMode(clickEvent?: MouseEvent): void {
        if (!isPlatformBrowser(this.platformId)) return;
        if (this.isThemeTransitioning()) return;

        const next = this.getNextColorMode();
        const origin = clickEvent ? { x: clickEvent.clientX, y: clickEvent.clientY } : undefined;
        const newIsDark = next === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : next === 'dark';

        this.isThemeTransitioning.set(true);
        this.gsap
            .animateThemeChange(
                () => this.applyColorMode(next),
                origin
            )
            .finally(() => {
                this.isThemeTransitioning.set(false);
                this.showThemeToast(newIsDark, next === 'system');
            });
    }

    /** Siguiente modo en el ciclo: light → dark → system → light */
    private getNextColorMode(): ColorMode {
        if (this.syncWithSystem()) return 'light';
        return this.darkMode() ? 'system' : 'dark';
    }

    private applyColorMode(mode: ColorMode): void {
        this.removeSystemPreferenceListener();
        this.syncWithSystem.set(mode === 'system');
        this.darkMode.set(paintColorMode(mode));
        storeColorMode(mode);
        if (mode === 'system') this.setupSystemPreferenceListener();
    }

    /**
     * Establece el modo explícitamente (para API externa).
     * @param mode - 'light' | 'dark' | 'system'
     */
    setColorMode(mode: ColorMode): void {
        if (!isPlatformBrowser(this.platformId)) return;
        if (this.isThemeTransitioning()) return;
        if (mode === 'system' && this.syncWithSystem()) return;
        if (mode === 'light' && !this.darkMode() && !this.syncWithSystem()) return;
        if (mode === 'dark' && this.darkMode() && !this.syncWithSystem()) return;
        this.isThemeTransitioning.set(true);
        this.gsap
            .animateThemeChange(() => this.applyColorMode(mode))
            .finally(() => {
                this.isThemeTransitioning.set(false);
                this.showThemeToast(this.darkMode(), mode === 'system');
            });
    }

    private showThemeToast(isDark: boolean, isSystem = false): void {
        const msg = isSystem
            ? 'Siguiendo preferencia del sistema'
            : isDark
              ? 'Modo oscuro activado'
              : 'Modo claro activado';
        this.toast.info(msg);
    }
}
