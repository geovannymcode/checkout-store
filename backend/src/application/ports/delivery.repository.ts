import { Delivery } from '../../domain/delivery';

export const DELIVERY_REPOSITORY = Symbol('DeliveryRepository');

export interface DeliveryRepository {
  findById(id: string): Promise<Delivery | null>;
  findByTransactionId(transactionId: string): Promise<Delivery | null>;
}
