import { describe, expect, it } from 'vitest';
import { formatUsdPrice, formatUsdValue } from '~/util/usdFormat';

describe('USD format', () => {
  it.each([
    [48391.68342141, '$48,391.68'],
    [1.0034033, '$1.00'],
    [0.99999998, '$1.00'],
    [0.4791665, '$0.4792'],
    [0.04702154, '$0.04702'],
    [0.00026256, '$0.0002626']
  ])('shows the price %d with enough digits', (price, expected) => {
    expect(formatUsdPrice(price, 'en')).toBe(expected);
  });

  it('shows an approximate value', () => {
    expect(formatUsdValue(1234.567, 'en')).toBe('≈ $1,234.57');
    expect(formatUsdValue(0.001, 'en')).toBe('< $0.01');
    expect(formatUsdValue(12.5, 'pl')).toMatch(/^≈ 12,50\s\$$/);
  });
});
