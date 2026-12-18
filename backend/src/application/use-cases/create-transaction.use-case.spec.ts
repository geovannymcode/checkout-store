import { aCheckoutInput, aProduct, buildCheckout } from '../../../test/fixtures';
import { domainError } from '../../domain/domain-error';

describe('CreateTransactionUseCase', () => {
  it('should_charge_the_total_and_assign_a_delivery_when_approved', async () => {
    const checkout = buildCheckout();
    const result = await checkout.createTransaction.execute(aCheckoutInput());

    expect(result.isOk()).toBe(true);
    const { transaction, replayed } = result.isOk() ? result.value : ({} as never);
    expect(replayed).toBe(false);
    expect(transaction).toMatchObject({
      status: 'APPROVED',
      customerEmail: 'ana@example.com',
      card: { brand: 'VISA', lastFour: '4242' },
    });
    expect(transaction.deliveryId).toBeDefined();
    expect(checkout.gateway.paymentRequests[0]).toMatchObject({
      reference: transaction.id,
      amountInCents: 26_300_000,
      currency: 'COP',
      cardToken: 'tok_test_123',
    });
    expect((await checkout.productRepository.findById('prod-1'))?.stock).toBe(2);
    expect(await checkout.deliveryRepository.findByTransactionId(transaction.id)).toMatchObject({
      status: 'PREPARING',
      productId: 'prod-1',
    });
  });

  it.each(['DECLINED', 'ERROR', 'VOIDED'] as const)(
    'should_release_stock_and_skip_delivery_when_%s',
    async (status) => {
      const checkout = buildCheckout();
      checkout.gateway.createStatus = status;

      const result = await checkout.createTransaction.execute(aCheckoutInput());

      expect(result.isOk() && result.value.transaction.status).toBe(status);
      expect((await checkout.productRepository.findById('prod-1'))?.stock).toBe(3);
      expect(checkout.deliveryRepository.items.size).toBe(0);
    },
  );

  it('should_poll_until_a_pending_payment_becomes_final', async () => {
    const checkout = buildCheckout();
    checkout.gateway.createStatus = 'PENDING';
    checkout.gateway.statusSequence = ['PENDING', domainError('PAYMENT_GATEWAY_ERROR', 'timeout'), 'APPROVED'];

    const result = await checkout.createTransaction.execute(aCheckoutInput());

    expect(result.isOk() && result.value.transaction.status).toBe('APPROVED');
    expect(checkout.gateway.statusCallCount).toBe(3);
    expect(checkout.sleeper.calls).toEqual([10, 10, 10]);
  });

  it('should_leave_the_transaction_pending_when_polling_attempts_run_out', async () => {
    const checkout = buildCheckout();
    checkout.gateway.createStatus = 'PENDING';
    checkout.gateway.statusSequence = ['PENDING'];

    const result = await checkout.createTransaction.execute(aCheckoutInput());

    expect(result.isOk() && result.value.transaction).toMatchObject({
      status: 'PENDING',
      gatewayTransactionId: expect.stringMatching(/^gw-/),
    });
    expect((await checkout.productRepository.findById('prod-1'))?.stock).toBe(2);
  });

  it('should_close_the_transaction_as_error_when_the_gateway_rejects_the_charge', async () => {
    const checkout = buildCheckout();
    checkout.gateway.createFailure = domainError('PAYMENT_GATEWAY_ERROR', 'Invalid card token');

    const result = await checkout.createTransaction.execute(aCheckoutInput());

    expect(result.isOk() && result.value.transaction).toMatchObject({
      status: 'ERROR',
      statusMessage: 'Invalid card token',
    });
    expect((await checkout.productRepository.findById('prod-1'))?.stock).toBe(3);
  });

  it('should_return_the_same_transaction_for_a_repeated_idempotency_key', async () => {
    const checkout = buildCheckout();
    const first = await checkout.createTransaction.execute(aCheckoutInput());
    const second = await checkout.createTransaction.execute(aCheckoutInput());

    expect(second.isOk() && second.value.replayed).toBe(true);
    expect(second.isOk() && first.isOk() && second.value.transaction.id).toBe(
      first.isOk() ? first.value.transaction.id : '',
    );
    expect(checkout.gateway.paymentRequests).toHaveLength(1);
  });

  it('should_charge_once_for_concurrent_double_clicks', async () => {
    const checkout = buildCheckout();
    const [first, second] = await Promise.all([
      checkout.createTransaction.execute(aCheckoutInput()),
      checkout.createTransaction.execute(aCheckoutInput()),
    ]);

    const replays = [first, second].map((result) => result.isOk() && result.value.replayed);
    expect(replays.sort()).toEqual([false, true]);
    expect(checkout.gateway.paymentRequests).toHaveLength(1);
  });

  it('should_reject_when_the_product_is_out_of_stock', async () => {
    const checkout = buildCheckout([aProduct({ stock: 0 })]);
    const result = await checkout.createTransaction.execute(aCheckoutInput());

    expect(result.isErr() && result.error.code).toBe('OUT_OF_STOCK');
    expect(checkout.gateway.paymentRequests).toHaveLength(0);
  });

  it('should_not_oversell_the_last_unit_under_concurrency', async () => {
    const checkout = buildCheckout([aProduct({ stock: 1 })]);
    const results = await Promise.all([
      checkout.createTransaction.execute(aCheckoutInput({ idempotencyKey: 'a' })),
      checkout.createTransaction.execute(aCheckoutInput({ idempotencyKey: 'b' })),
    ]);

    const codes = results.map((result) => (result.isErr() ? result.error.code : result.value.transaction.status));
    expect(codes.sort()).toEqual(['APPROVED', 'OUT_OF_STOCK']);
    expect((await checkout.productRepository.findById('prod-1'))?.stock).toBe(0);
  });

  it('should_reject_unknown_products', async () => {
    const checkout = buildCheckout();
    const result = await checkout.createTransaction.execute(aCheckoutInput({ productId: 'missing' }));
    expect(result.isErr() && result.error.code).toBe('NOT_FOUND');
  });
});
