import { formatCents } from './money';

describe('formatCents', () => {
  it('should_format_integer_cents_as_colombian_pesos', () => {
    expect(formatCents(24_990_000).replace(/\s/g, ' ')).toBe('$ 249.900');
    expect(formatCents(0).replace(/\s/g, ' ')).toBe('$ 0');
  });
});
