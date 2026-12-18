import { FakePaymentGateway } from '../../../test/fakes/fake-payment-gateway';
import { GetCardEncryptionKeyUseCase } from './get-card-encryption-key.use-case';

describe('GetCardEncryptionKeyUseCase', () => {
  it('should_relay_the_gateway_public_key', async () => {
    const result = await new GetCardEncryptionKeyUseCase(new FakePaymentGateway()).execute();
    expect(result.isOk() && result.value).toEqual({ publicKey: 'PEM' });
  });
});
