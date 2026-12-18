import { DomainError, domainError } from '../../domain/domain-error';
import { Transaction } from '../../domain/transaction';
import { err, ok, ResultAsync } from '../../shared/result';
import { PaymentEventPayload, PaymentGatewayPort, PaymentSnapshot } from '../ports/payment-gateway.port';
import { TransactionRepository } from '../ports/transaction.repository';
import { TransactionFinalizer } from './transaction-finalizer';

export type PaymentEventOutcome =
  | { readonly handled: true; readonly transaction: Transaction }
  | { readonly handled: false; readonly reason: string };

/**
 * Applies signed gateway events. Unknown references and non-transaction events are acknowledged
 * (so the gateway stops retrying) but ignored.
 */
export class HandlePaymentEventUseCase {
  constructor(
    private readonly gateway: PaymentGatewayPort,
    private readonly transactions: TransactionRepository,
    private readonly finalizer: TransactionFinalizer,
  ) {}

  execute(payload: PaymentEventPayload): ResultAsync<PaymentEventOutcome, DomainError> {
    return ResultAsync.from(this.gateway.verifyEvent(payload)).andThen((snapshot) =>
      snapshot ? this.applyToTransaction(snapshot) : ResultAsync.ok(ignored('Event type is not handled')),
    );
  }

  private applyToTransaction(snapshot: PaymentSnapshot): ResultAsync<PaymentEventOutcome, DomainError> {
    return ResultAsync.fromPromise<Transaction | null, DomainError>(
      this.transactions.findById(snapshot.reference),
    ).andThen((transaction) => {
      if (!transaction) {
        return ResultAsync.ok(ignored(`Unknown reference ${snapshot.reference}`));
      }
      return ResultAsync.from(ensureSameAmount(transaction, snapshot))
        .andThen(() => this.finalizer.apply(transaction, snapshot))
        .map((updated): PaymentEventOutcome => ({ handled: true, transaction: updated }));
    });
  }
}

const ignored = (reason: string): PaymentEventOutcome => ({ handled: false, reason });

const ensureSameAmount = (transaction: Transaction, snapshot: PaymentSnapshot) =>
  snapshot.amountInCents === transaction.amounts.totalInCents
    ? ok(transaction)
    : err(domainError('INVALID_INPUT', `Event amount does not match transaction ${transaction.id}`));
