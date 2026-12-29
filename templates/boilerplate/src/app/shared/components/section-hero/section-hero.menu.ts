import type { MenuItem } from 'primeng/api';
import type { SectionHeroMenuItem } from '@core/models/section-hero.model';

/** Un ítem del menú, con lo que el template necesita además de lo que usa PrimeNG. */
export interface HeroMenuEntry extends MenuItem {
  /** Lo que se ve. `label` lleva además el motivo: es lo que anuncia un lector de pantalla. */
  text: string;
  hint?: string;
  actionId: string;
}

/**
 * La lista plana de una acción, en el formato de `p-menu`.
 *
 * Con encabezados, `p-menu` espera grupos con sus ítems adentro; un ítem suelto al lado de un grupo lo
 * dibuja como título y no se puede elegir. Por eso lo que va antes del primer encabezado queda en un
 * grupo sin título (`separator` + `visible: false`).
 */
export function heroMenuModel(
  items: SectionHeroMenuItem[],
  select: (id: string) => void,
): MenuItem[] {
  const grouped = items.some((item) => item.header);
  const model: MenuItem[] = [];

  for (const item of items) {
    if (item.header) {
      model.push({ label: item.label, items: [] });
      continue;
    }
    const entry: HeroMenuEntry = {
      label: item.hint ? `${item.label}. ${item.hint}` : item.label,
      text: item.label,
      hint: item.hint,
      icon: item.icon,
      disabled: item.disabled,
      // Explícito: dentro del grupo sin título, PrimeNG esconde lo que no lo diga.
      visible: true,
      actionId: item.id,
      command: () => select(item.id),
    };
    if (!grouped) {
      model.push(entry);
      continue;
    }
    if (!model.length) model.push({ separator: true, visible: false, items: [] });
    model.at(-1)!.items!.push(entry);
  }

  return model;
}
