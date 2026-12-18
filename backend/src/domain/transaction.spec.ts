import { aShippingAddress } from '../../test/fixtures';
import { createDeliveryFor } from './delivery';
import { isInStock } from './product';
import { normalizeEmail } from './customer';
import { applyGatewayOutcome, createPendingTransaction, isFinalStatus, Transaction } from './transaction';

const pending = (): Transaction =>
  createPendingTransaction({
    id: 'tx-1',
    idempotencyKey: 'idem-1',
    productId: 'prod-1',
    quantity: 1,
    customerId: 'cus-1',
    customerEmail: 'ana@example.com',
    amounts: {
      productAmountInCents: 100,
      baseFeeInCents: 10,
      deliveryFeeInCents: 20,
      totalInCents: 130,
      currency: 'COP',
    },
    shippingAddress: aShippingAddress(),
    now: '2026-01-01T00:00:00.000Z',
  });

describe('Transaction', () => {
  it('should_start_pending_with_reference_equal_to_id', () => {
    const transaction = pending();
    expect(transaction.status).toBe('PENDING');
    expect(transaction.reference).toBe('tx-1');
  });

  it('should_apply_a_final_gateway_outcome_to_a_pending_transaction', () => {
    const result = applyGatewayOutcome(
      pending(),
      { status: 'APPROVED', gatewayTransactionId: 'gw-1', card: { brand: 'VISA', lastFour: '4242' } },
      '2026-01-01T00:01:00.000Z',
    );

    expect(result.isOk() && result.value).toMatchObject({
      status: 'APPROVED',
      gatewayTransactionId: 'gw-1',
      card: { brand: 'VISA', lastFour: '4242' },
      updatedAt: '2026-01-01T00:01:00.000Z',
    });
  });

  it('should_keep_previous_details_when_the_outcome_omits_them', () => {
    const withGateway = { ...pending(), gatewayTransactionId: 'gw-1', statusMessage: 'waiting' };
    const result = applyGatewayOutcome(withGateway, { status: 'DECLINED' }, 'now');
    expect(result.isOk() && result.value).toMatchObject({ gatewayTransactionId: 'gw-1', statusMessage: 'waiting' });
  });

  it('should_reject_changes_once_the_transaction_is_final', () => {
    const approved: Transaction = { ...pending(), status: 'APPROVED' };
    const result = applyGatewayOutcome(approved, { status: 'DECLINED' }, 'now');
    expect(result.isErr() && result.error.code).toBe('INVALID_STATE');
  });

  it.each([
    ['PENDING', false],
    ['APPROVED', true],
    ['DECLINED', true],
    ['VOIDED', true],
    ['ERROR', true],
  ] as const)('should_flag_%s_as_final_%s', (status, expected) => {
    expect(isFinalStatus(status)).toBe(expected);
  });
});

describe('Delivery', () => {
  it('should_assign_the_product_to_the_customer_shipping_address', () => {
    const delivery = createDeliveryFor(pending(), 'del-1', 'now');
    expect(delivery).toEqual({
      id: 'del-1',
      transactionId: 'tx-1',
      customerId: 'cus-1',
      productId: 'prod-1',
      quantity: 1,
      shippingAddress: aShippingAddress(),
      status: 'PREPARING',
      createdAt: 'now',
    });
  });
});

describe('Product and customer rules', () => {
  it('should_check_stock_availability', () => {
    const product = { stock: 1 } as Parameters<typeof isInStock>[0];
    expect(isInStock(product, 1)).toBe(true);
    expect(isInStock(product, 2)).toBe(false);
  });

  it('should_normalize_emails', () => {
    expect(normalizeEmail('  Ana@Example.COM ')).toBe('ana@example.com');
  });
});
