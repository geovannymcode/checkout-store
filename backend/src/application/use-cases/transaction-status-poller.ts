import { DomainError } from '../../domain/domain-error';
import { isFinalStatus, Transaction } from '../../domain/transaction';
import { ResultAsync } from '../../shared/result';
import { PaymentGatewayPort } from '../ports/payment-gateway.port';
import { PollingPolicy, Sleeper } from '../ports/system.ports';
import { TransactionFinalizer } from './transaction-finalizer';

/**
 * Asks the gateway for the final status of a PENDING transaction, a bounded number of times.
 * When attempts run out the transaction stays PENDING and can be refreshed later.
 */
export class TransactionStatusPoller {
  constructor(
    private readonly gateway: PaymentGatewayPort,
    private readonly finalizer: TransactionFinalizer,
    private readonly sleeper: Sleeper,
    private readonly policy: PollingPolicy,
  ) {}

  poll(transaction: Transaction): ResultAsync<Transaction, DomainError> {
    return ResultAsync.fromPromise<Transaction, DomainError>(this.pollUntilFinal(transaction));
  }

  private async pollUntilFinal(transaction: Transaction): Promise<Transaction> {
    let current = transaction;
    for (let attempt = 0; attempt < this.policy.maxAttempts; attempt++) {
      if (isFinalStatus(current.status) || !current.gatewayTransactionId) {
        return current;
      }
      await this.sleeper.sleep(this.policy.intervalMs);
      const snapshot = await this.gateway.getPayment(current.gatewayTransactionId);
      if (snapshot.isErr() || snapshot.value.status === 'PENDING') {
        continue;
      }
      const applied = await this.finalizer.apply(current, snapshot.value);
      if (applied.isOk()) {
        current = applied.value;
      }
    }
    return current;
  }
}
