import { calculateCheckoutAmounts } from './checkout-amounts';

const fees = { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 };

describe('calculateCheckoutAmounts', () => {
  it('should_add_product_amount_base_fee_and_delivery_fee_in_cents', () => {
    const result = calculateCheckoutAmounts(25_000_000, 1, fees);

    expect(result.isOk() && result.value).toEqual({
      productAmountInCents: 25_000_000,
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_000_000,
      totalInCents: 26_300_000,
      currency: 'COP',
    });
  });

  it('should_multiply_unit_price_by_quantity', () => {
    const result = calculateCheckoutAmounts(1_000, 3, fees);
    expect(result.isOk() && result.value.productAmountInCents).toBe(3_000);
  });

  it.each([
    ['fractional price', 10.5, 1, fees],
    ['negative price', -1, 1, fees],
    ['zero quantity', 1_000, 0, fees],
    ['fractional fee', 1_000, 1, { ...fees, baseFeeInCents: 0.1 }],
  ])('should_reject_%s', (_label, price, quantity, checkoutFees) => {
    const result = calculateCheckoutAmounts(price, quantity, checkoutFees);
    expect(result.isErr() && result.error.code).toBe('INVALID_INPUT');
  });
});
