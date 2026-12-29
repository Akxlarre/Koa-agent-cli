import { fitsEqualColumns, pickSubnavTier } from './subnav-tier.utils';

describe('subnav-tier', () => {
  it('elige la presentación más completa que entra', () => {
    expect(pickSubnavTier(() => true)).toBe('full');
    expect(pickSubnavTier((tier) => tier !== 'full')).toBe('short');
    expect(pickSubnavTier((tier) => tier === 'icon')).toBe('icon');
  });

  it('si ninguna entra, un desplegable', () => {
    expect(pickSubnavTier(() => false)).toBe('select');
  });

  it('en columnas iguales manda la más ancha, no la suma', () => {
    expect(fitsEqualColumns([50, 60, 60], 180)).toBe(true);
    expect(fitsEqualColumns([20, 120, 20], 180)).toBe(false);
    expect(fitsEqualColumns([], 0)).toBe(true);
  });
});
