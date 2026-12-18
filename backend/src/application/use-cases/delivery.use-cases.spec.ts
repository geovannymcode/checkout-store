import { aCheckoutInput, buildCheckout } from '../../../test/fixtures';
import { GetDeliveryByTransactionUseCase, GetDeliveryUseCase } from './delivery.use-cases';

describe('Delivery use cases', () => {
  it('should_find_the_delivery_by_id_and_by_transaction', async () => {
    const checkout = buildCheckout();
    const created = await checkout.createTransaction.execute(aCheckoutInput());
    const transaction = created.isOk() ? created.value.transaction : ({} as never);

    const byId = await new GetDeliveryUseCase(checkout.deliveryRepository).execute(transaction.deliveryId ?? '');
    const byTransaction = await new GetDeliveryByTransactionUseCase(checkout.deliveryRepository).execute(
      transaction.id,
    );

    expect(byId.isOk() && byId.value.transactionId).toBe(transaction.id);
    expect(byTransaction.isOk() && byTransaction.value.id).toBe(transaction.deliveryId);
  });

  it('should_fail_with_not_found_when_there_is_no_delivery', async () => {
    const { deliveryRepository } = buildCheckout();
    const byId = await new GetDeliveryUseCase(deliveryRepository).execute('missing');
    const byTransaction = await new GetDeliveryByTransactionUseCase(deliveryRepository).execute('missing');

    expect(byId.isErr() && byId.error.code).toBe('NOT_FOUND');
    expect(byTransaction.isErr() && byTransaction.error.code).toBe('NOT_FOUND');
  });
});
