/** Una opción de `app-menu`. Al elegirla, el menú avisa con su `id`. */
export interface MenuOption {
  id: string;
  label: string;
  /** Ícono Lucide en kebab-case. Tiene que estar registrado en `app.config.ts`. */
  icon?: string;
  disabled?: boolean;
  /** Texto auxiliar bajo el label (ej: motivo por el que está deshabilitada). */
  hint?: string;
  /** En color de error: borra algo o saca a la persona de donde está. */
  danger?: boolean;
  /** Una línea arriba de la opción. */
  separator?: boolean;
  /** Es el título de las que siguen, hasta el próximo: no se elige. */
  header?: boolean;
}
