import { Delivery } from '../../domain/delivery';
import { DomainError, notFound } from '../../domain/domain-error';
import { fromNullable, ResultAsync } from '../../shared/result';
import { DeliveryRepository } from '../ports/delivery.repository';

export class GetDeliveryUseCase {
  constructor(private readonly deliveries: DeliveryRepository) {}

  execute(deliveryId: string): ResultAsync<Delivery, DomainError> {
    return ResultAsync.fromPromise<Delivery | null, DomainError>(this.deliveries.findById(deliveryId)).andThen(
      (delivery) => fromNullable(delivery, notFound('Delivery', deliveryId)),
    );
  }
}

export class GetDeliveryByTransactionUseCase {
  constructor(private readonly deliveries: DeliveryRepository) {}

  execute(transactionId: string): ResultAsync<Delivery, DomainError> {
    return ResultAsync.fromPromise<Delivery | null, DomainError>(
      this.deliveries.findByTransactionId(transactionId),
    ).andThen((delivery) => fromNullable(delivery, notFound('Delivery for transaction', transactionId)));
  }
}
