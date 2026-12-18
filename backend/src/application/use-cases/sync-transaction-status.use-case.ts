import { DomainError, notFound } from '../../domain/domain-error';
import { Transaction } from '../../domain/transaction';
import { fromNullable, ResultAsync } from '../../shared/result';
import { TransactionRepository } from '../ports/transaction.repository';
import { TransactionStatusPoller } from './transaction-status-poller';

/** Returns a transaction, refreshing its status from the gateway while it is still PENDING. */
export class GetTransactionUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly poller: TransactionStatusPoller,
  ) {}

  execute(transactionId: string): ResultAsync<Transaction, DomainError> {
    return ResultAsync.fromPromise<Transaction | null, DomainError>(this.transactions.findById(transactionId))
      .andThen((transaction) => fromNullable(transaction, notFound('Transaction', transactionId)))
      .andThen((transaction) => this.poller.poll(transaction));
  }

  /** Lets a client that lost the create response (e.g. a page refresh) find its checkout attempt. */
  executeByIdempotencyKey(idempotencyKey: string): ResultAsync<Transaction, DomainError> {
    return ResultAsync.fromPromise<Transaction | null, DomainError>(
      this.transactions.findByIdempotencyKey(idempotencyKey),
    )
      .andThen((transaction) => fromNullable(transaction, notFound('Transaction for idempotency key', idempotencyKey)))
      .andThen((transaction) => this.poller.poll(transaction));
  }
}
