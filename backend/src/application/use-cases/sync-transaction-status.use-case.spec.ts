import { aCheckoutInput, buildCheckout } from '../../../test/fixtures';
import { GetTransactionUseCase } from './sync-transaction-status.use-case';

describe('GetTransactionUseCase', () => {
  it('should_refresh_a_pending_transaction_from_the_gateway', async () => {
    const checkout = buildCheckout(undefined, { maxAttempts: 1, intervalMs: 0 });
    checkout.gateway.createStatus = 'PENDING';
    checkout.gateway.statusSequence = ['PENDING', 'DECLINED'];
    const created = await checkout.createTransaction.execute(aCheckoutInput());
    const id = created.isOk() ? created.value.transaction.id : '';
    expect(created.isOk() && created.value.transaction.status).toBe('PENDING');

    const refreshed = await new GetTransactionUseCase(checkout.transactionRepository, checkout.poller).execute(id);

    expect(refreshed.isOk() && refreshed.value.status).toBe('DECLINED');
    expect((await checkout.productRepository.findById('prod-1'))?.stock).toBe(3);
  });

  it('should_return_final_transactions_without_calling_the_gateway', async () => {
    const checkout = buildCheckout();
    const created = await checkout.createTransaction.execute(aCheckoutInput());
    const id = created.isOk() ? created.value.transaction.id : '';

    const result = await new GetTransactionUseCase(checkout.transactionRepository, checkout.poller).execute(id);

    expect(result.isOk() && result.value.status).toBe('APPROVED');
    expect(checkout.gateway.statusCallCount).toBe(0);
  });

  it('should_find_a_transaction_by_its_idempotency_key', async () => {
    const checkout = buildCheckout();
    await checkout.createTransaction.execute(aCheckoutInput({ idempotencyKey: 'key-1' }));
    const useCase = new GetTransactionUseCase(checkout.transactionRepository, checkout.poller);

    const found = await useCase.executeByIdempotencyKey('key-1');
    const missing = await useCase.executeByIdempotencyKey('key-2');

    expect(found.isOk() && found.value.status).toBe('APPROVED');
    expect(missing.isErr() && missing.error.code).toBe('NOT_FOUND');
  });

  it('should_fail_with_not_found_for_unknown_transactions', async () => {
    const checkout = buildCheckout();
    const result = await new GetTransactionUseCase(checkout.transactionRepository, checkout.poller).execute('nope');
    expect(result.isErr() && result.error.code).toBe('NOT_FOUND');
  });
});
