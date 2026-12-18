import { ACCEPTANCE_TOKENS, FakePaymentGateway } from '../../../test/fakes/fake-payment-gateway';
import { domainError } from '../../domain/domain-error';
import { err } from '../../shared/result';
import { GetAcceptanceTokensUseCase } from './get-acceptance-tokens.use-case';

describe('GetAcceptanceTokensUseCase', () => {
  it('should_return_the_merchant_acceptance_tokens', async () => {
    const result = await new GetAcceptanceTokensUseCase(new FakePaymentGateway()).execute();
    expect(result.isOk() && result.value).toEqual(ACCEPTANCE_TOKENS);
  });

  it('should_propagate_gateway_failures', async () => {
    const gateway = new FakePaymentGateway();
    gateway.acceptanceResult = err(domainError('PAYMENT_GATEWAY_ERROR', 'unavailable'));
    const result = await new GetAcceptanceTokensUseCase(gateway).execute();
    expect(result.isErr() && result.error.code).toBe('PAYMENT_GATEWAY_ERROR');
  });
});
