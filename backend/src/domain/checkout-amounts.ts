import { DomainError, domainError } from './domain-error';
import { err, ok, Result } from '../shared/result';

export interface CheckoutFees {
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
}

export interface CheckoutAmounts extends CheckoutFees {
  readonly productAmountInCents: number;
  readonly totalInCents: number;
  readonly currency: 'COP';
}

const isNonNegativeInteger = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;

/** All money is handled as integer cents to avoid floating point drift. */
export const calculateCheckoutAmounts = (
  unitPriceInCents: number,
  quantity: number,
  fees: CheckoutFees,
): Result<CheckoutAmounts, DomainError> => {
  const values = [unitPriceInCents, fees.baseFeeInCents, fees.deliveryFeeInCents];
  if (!values.every(isNonNegativeInteger) || !Number.isSafeInteger(quantity) || quantity < 1) {
    return err(domainError('INVALID_INPUT', 'Amounts must be non-negative integer cents and quantity at least 1'));
  }
  const productAmountInCents = unitPriceInCents * quantity;
  return ok({
    productAmountInCents,
    baseFeeInCents: fees.baseFeeInCents,
    deliveryFeeInCents: fees.deliveryFeeInCents,
    totalInCents: productAmountInCents + fees.baseFeeInCents + fees.deliveryFeeInCents,
    currency: 'COP',
  });
};
