import { aCheckoutInput, buildCheckout } from '../../../test/fixtures';
import { domainError } from '../../domain/domain-error';
import { Transaction } from '../../domain/transaction';
import { err } from '../../shared/result';

const pendingTransaction = async () => {
  const checkout = buildCheckout(undefined, { maxAttempts: 0, intervalMs: 0 });
  checkout.gateway.createStatus = 'PENDING';
  const created = await checkout.createTransaction.execute(aCheckoutInput());
  return { checkout, transaction: created.isOk() ? created.value.transaction : ({} as Transaction) };
};

describe('TransactionFinalizer', () => {
  it('should_return_the_winner_state_when_another_writer_finalized_first', async () => {
    const { checkout, transaction } = await pendingTransaction();
    await checkout.finalizer.apply(transaction, { status: 'APPROVED' });

    const stale = await checkout.finalizer.apply(transaction, { status: 'DECLINED' });

    expect(stale.isOk() && stale.value.status).toBe('APPROVED');
    expect((await checkout.productRepository.findById('prod-1'))?.stock).toBe(2);
  });

  it('should_reload_when_saving_pending_progress_loses_a_race', async () => {
    const { checkout, transaction } = await pendingTransaction();
    await checkout.finalizer.apply(transaction, { status: 'ERROR' });

    const result = await checkout.finalizer.apply(transaction, { status: 'PENDING', gatewayTransactionId: 'gw-x' });

    expect(result.isOk() && result.value.status).toBe('ERROR');
  });

  it('should_propagate_non_conflict_persistence_errors', async () => {
    const { checkout, transaction } = await pendingTransaction();
    jest
      .spyOn(checkout.transactionRepository, 'finalize')
      .mockResolvedValueOnce(err(domainError('INVALID_STATE', 'unexpected')));

    const result = await checkout.finalizer.apply(transaction, { status: 'APPROVED' });

    expect(result.isErr() && result.error.code).toBe('INVALID_STATE');
  });

  it('should_fail_when_the_transaction_disappears_during_a_conflict', async () => {
    const { checkout, transaction } = await pendingTransaction();
    jest
      .spyOn(checkout.transactionRepository, 'finalize')
      .mockResolvedValueOnce(err(domainError('CONFLICT', 'changed')));
    jest.spyOn(checkout.transactionRepository, 'findById').mockResolvedValueOnce(null);

    const result = await checkout.finalizer.apply(transaction, { status: 'APPROVED' });

    expect(result.isErr() && result.error.code).toBe('NOT_FOUND');
  });
});
