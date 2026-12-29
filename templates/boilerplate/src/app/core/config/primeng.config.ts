import Aura from '@primeng/themes/aura';
import type { PrimeNGConfigType } from 'primeng/config';
import { PRIMENG_ES } from './primeng-es';

/**
 * El nombre del botón de cerrar. PrimeNG lo deja sin nombre salvo que cada pantalla lo escriba, y un
 * lector de pantalla dice solo «botón». Si una pantalla pasa el suyo, ese queda.
 */
const closeButton = {
  pcCloseButton: {
    root: ({ instance }: { instance?: { ariaLabel?: string } }) => ({
      'aria-label': instance?.ariaLabel || PRIMENG_ES.aria?.close,
    }),
  },
};

/** Configuración de PrimeNG. Los colores y medidas están en `styles/vendors/_primeng-overrides.scss`. */
export const PRIMENG_CONFIG = {
  theme: {
    preset: Aura,
    options: {
      // El atributo que pone ThemeService.
      darkModeSelector: "[data-mode='dark']",
      // `theme`, `base` y `utilities` son las capas de Tailwind v4. PrimeNG va después de `base`, o el
      // reset de Tailwind le borra rellenos y fondos, y antes de `utilities`, para que una clase le gane.
      cssLayer: { name: 'primeng', order: 'theme, base, primeng' },
    },
  },
  // Dentro de una tarjeta o un drawer con scroll, un panel que se dibuja en su lugar sale recortado.
  overlayAppendTo: 'body',
  pt: { dialog: closeButton, drawer: closeButton, confirmDialog: closeButton },
  translation: PRIMENG_ES,
} satisfies PrimeNGConfigType;
