/** Una opción de `app-select` o `app-segmented`. */
export interface SelectOption<T = string> {
  label: string;
  value: T;
  disabled?: boolean;
  /** Lo que la distingue de otra con el mismo nombre (ej: el RUT). El buscador también la mira. */
  hint?: string;
}
