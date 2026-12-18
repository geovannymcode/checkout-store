import { ShippingAddress } from './shipping-address';
import { Transaction } from './transaction';

export type DeliveryStatus = 'PREPARING';

export interface Delivery {
  readonly id: string;
  readonly transactionId: string;
  readonly customerId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly shippingAddress: ShippingAddress;
  readonly status: DeliveryStatus;
  readonly createdAt: string;
}

/** A delivery is assigned only for an approved payment. */
export const createDeliveryFor = (transaction: Transaction, id: string, now: string): Delivery => ({
  id,
  transactionId: transaction.id,
  customerId: transaction.customerId,
  productId: transaction.productId,
  quantity: transaction.quantity,
  shippingAddress: transaction.shippingAddress,
  status: 'PREPARING',
  createdAt: now,
});
