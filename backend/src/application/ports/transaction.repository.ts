import { Delivery } from '../../domain/delivery';
import { DomainError } from '../../domain/domain-error';
import { Transaction } from '../../domain/transaction';
import { Result } from '../../shared/result';

export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');

/**
 * Business conflicts come back as Result errors; infrastructure failures are thrown
 * and handled at the edge as 5xx.
 */
export interface TransactionRepository {
  findById(id: string): Promise<Transaction | null>;
  findByIdempotencyKey(idempotencyKey: string): Promise<Transaction | null>;
  /**
   * Atomically stores the PENDING transaction, claims its idempotency key and reserves stock.
   * Fails with OUT_OF_STOCK or CONFLICT (idempotency key already used).
   */
  createPendingReservingStock(transaction: Transaction): Promise<Result<void, DomainError>>;
  /** Persists progress (e.g. gateway id) while the transaction is still PENDING. */
  savePendingProgress(transaction: Transaction): Promise<Result<void, DomainError>>;
  /**
   * Atomically moves a PENDING transaction to its final status. With a delivery (approved payment)
   * it stores the delivery; without one it releases the reserved stock.
   * Fails with CONFLICT when the transaction is no longer PENDING.
   */
  finalize(transaction: Transaction, delivery: Delivery | null): Promise<Result<void, DomainError>>;
}
