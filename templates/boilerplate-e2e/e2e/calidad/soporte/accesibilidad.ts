import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/**
 * Lo que axe encuentra de WCAG 2.1 A y AA con impacto serio o crítico, una línea por regla.
 * Axe no ve todo: que el foco vuelva a donde estaba o que un texto se entienda lo mira una persona.
 */
export async function problemasDeAccesibilidad(
  page: Page,
  pendientes: Record<string, string> = {},
  sinMirar: string[] = [],
): Promise<string[]> {
  const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  for (const selector of sinMirar) axe.exclude(selector);
  const { violations } = await axe.analyze();
  return violations
    .filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id in pendientes))
    .map((v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' · ')}`);
}
