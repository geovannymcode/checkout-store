import { createDeliveryFor } from '../../domain/delivery';
import { DomainError, notFound } from '../../domain/domain-error';
import { applyGatewayOutcome, GatewayOutcome, isFinalStatus, Transaction } from '../../domain/transaction';
import { fromNullable, ResultAsync } from '../../shared/result';
import { Clock, IdGenerator } from '../ports/system.ports';
import { TransactionRepository } from '../ports/transaction.repository';

/**
 * Applies a gateway outcome to a transaction. Final outcomes are persisted atomically with
 * the delivery assignment (approved) or the stock release (declined, voided, error).
 * Safe to call concurrently from polling and webhooks: the loser reloads the winner's state.
 */
export class TransactionFinalizer {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  apply(transaction: Transaction, outcome: GatewayOutcome): ResultAsync<Transaction, DomainError> {
    if (isFinalStatus(transaction.status)) {
      return ResultAsync.ok(transaction);
    }
    const now = this.clock.now();
    return ResultAsync.from(applyGatewayOutcome(transaction, outcome, now)).andThen((updated) =>
      isFinalStatus(updated.status) ? this.finalize(updated, now) : this.saveProgress(updated),
    );
  }

  private saveProgress(transaction: Transaction): ResultAsync<Transaction, DomainError> {
    return ResultAsync.from(this.transactions.savePendingProgress(transaction))
      .map(() => transaction)
      .orElse((error) => this.reloadOnConflict(transaction.id, error));
  }

  private finalize(transaction: Transaction, now: string): ResultAsync<Transaction, DomainError> {
    const delivery = transaction.status === 'APPROVED' ? createDeliveryFor(transaction, this.ids.generate(), now) : null;
    const finalTransaction: Transaction = delivery ? { ...transaction, deliveryId: delivery.id } : transaction;
    return ResultAsync.from(this.transactions.finalize(finalTransaction, delivery))
      .map(() => finalTransaction)
      .orElse((error) => this.reloadOnConflict(transaction.id, error));
  }

  private reloadOnConflict(transactionId: string, error: DomainError): ResultAsync<Transaction, DomainError> {
    if (error.code !== 'CONFLICT') {
      return ResultAsync.err(error);
    }
    return ResultAsync.fromPromise<Transaction | null, DomainError>(this.transactions.findById(transactionId)).andThen(
      (current) => fromNullable(current, notFound('Transaction', transactionId)),
    );
  }
}
