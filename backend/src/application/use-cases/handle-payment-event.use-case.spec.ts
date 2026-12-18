import { aCheckoutInput, buildCheckout } from '../../../test/fixtures';
import { domainError } from '../../domain/domain-error';
import { err, ok } from '../../shared/result';
import { HandlePaymentEventUseCase } from './handle-payment-event.use-case';

const setup = async () => {
  const checkout = buildCheckout(undefined, { maxAttempts: 0, intervalMs: 0 });
  checkout.gateway.createStatus = 'PENDING';
  const created = await checkout.createTransaction.execute(aCheckoutInput());
  const transaction = created.isOk() ? created.value.transaction : ({} as never);
  const useCase = new HandlePaymentEventUseCase(checkout.gateway, checkout.transactionRepository, checkout.finalizer);
  const snapshot = {
    gatewayTransactionId: 'gw-1',
    reference: transaction.id,
    status: 'APPROVED' as const,
    amountInCents: transaction.amounts.totalInCents,
  };
  return { checkout, transaction, useCase, snapshot };
};

describe('HandlePaymentEventUseCase', () => {
  it('should_finalize_a_pending_transaction_from_a_signed_event', async () => {
    const { checkout, transaction, useCase, snapshot } = await setup();
    checkout.gateway.eventResult = ok(snapshot);

    const result = await useCase.execute({ body: {} });

    expect(result.isOk() && result.value).toMatchObject({ handled: true, transaction: { status: 'APPROVED' } });
    expect(await checkout.deliveryRepository.findByTransactionId(transaction.id)).not.toBeNull();
  });

  it('should_be_idempotent_for_repeated_events', async () => {
    const { checkout, useCase, snapshot } = await setup();
    checkout.gateway.eventResult = ok(snapshot);

    await useCase.execute({ body: {} });
    const repeated = await useCase.execute({ body: {} });

    expect(repeated.isOk() && repeated.value.handled).toBe(true);
    expect(checkout.deliveryRepository.items.size).toBe(1);
  });

  it('should_reject_events_with_an_invalid_signature', async () => {
    const { checkout, useCase } = await setup();
    checkout.gateway.eventResult = err(domainError('INVALID_SIGNATURE', 'bad checksum'));

    const result = await useCase.execute({ body: {}, checksumHeader: 'x' });

    expect(result.isErr() && result.error.code).toBe('INVALID_SIGNATURE');
  });

  it('should_reject_events_whose_amount_does_not_match', async () => {
    const { checkout, transaction, useCase, snapshot } = await setup();
    checkout.gateway.eventResult = ok({ ...snapshot, amountInCents: 1 });

    const result = await useCase.execute({ body: {} });

    expect(result.isErr() && result.error.code).toBe('INVALID_INPUT');
    expect((await checkout.transactionRepository.findById(transaction.id))?.status).toBe('PENDING');
  });

  it('should_acknowledge_but_ignore_unknown_references_and_other_events', async () => {
    const { checkout, useCase, snapshot } = await setup();

    checkout.gateway.eventResult = ok({ ...snapshot, reference: 'unknown' });
    const unknown = await useCase.execute({ body: {} });
    checkout.gateway.eventResult = ok(null);
    const otherEvent = await useCase.execute({ body: {} });

    expect(unknown.isOk() && unknown.value).toEqual({ handled: false, reason: 'Unknown reference unknown' });
    expect(otherEvent.isOk() && otherEvent.value.handled).toBe(false);
  });
});
