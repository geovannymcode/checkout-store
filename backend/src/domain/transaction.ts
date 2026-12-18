import { CheckoutAmounts } from './checkout-amounts';
import { DomainError, domainError } from './domain-error';
import { ShippingAddress } from './shipping-address';
import { err, ok, Result } from '../shared/result';

export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

export const FINAL_STATUSES: readonly TransactionStatus[] = ['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'];

export interface CardSummary {
  readonly brand: string;
  readonly lastFour: string;
}

export interface Transaction {
  readonly id: string;
  /** Unique reference shared with the payment gateway; equals the transaction id. */
  readonly reference: string;
  readonly idempotencyKey: string;
  readonly productId: string;
  readonly quantity: number;
  readonly customerId: string;
  readonly customerEmail: string;
  readonly amounts: CheckoutAmounts;
  readonly shippingAddress: ShippingAddress;
  readonly status: TransactionStatus;
  readonly statusMessage?: string;
  readonly gatewayTransactionId?: string;
  readonly card?: CardSummary;
  readonly deliveryId?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface NewTransactionProps {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly productId: string;
  readonly quantity: number;
  readonly customerId: string;
  readonly customerEmail: string;
  readonly amounts: CheckoutAmounts;
  readonly shippingAddress: ShippingAddress;
  readonly now: string;
}

export interface GatewayOutcome {
  readonly status: TransactionStatus;
  readonly gatewayTransactionId?: string;
  readonly statusMessage?: string;
  readonly card?: CardSummary;
}

export const isFinalStatus = (status: TransactionStatus): boolean => FINAL_STATUSES.includes(status);

export const createPendingTransaction = (props: NewTransactionProps): Transaction => ({
  id: props.id,
  reference: props.id,
  idempotencyKey: props.idempotencyKey,
  productId: props.productId,
  quantity: props.quantity,
  customerId: props.customerId,
  customerEmail: props.customerEmail,
  amounts: props.amounts,
  shippingAddress: props.shippingAddress,
  status: 'PENDING',
  createdAt: props.now,
  updatedAt: props.now,
});

/** Applies a gateway outcome; only PENDING transactions can change. */
export const applyGatewayOutcome = (
  transaction: Transaction,
  outcome: GatewayOutcome,
  now: string,
): Result<Transaction, DomainError> => {
  if (isFinalStatus(transaction.status)) {
    return err(domainError('INVALID_STATE', `Transaction ${transaction.id} is already ${transaction.status}`));
  }
  return ok({
    ...transaction,
    status: outcome.status,
    statusMessage: outcome.statusMessage ?? transaction.statusMessage,
    gatewayTransactionId: outcome.gatewayTransactionId ?? transaction.gatewayTransactionId,
    card: outcome.card ?? transaction.card,
    updatedAt: now,
  });
};
