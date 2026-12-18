import { DomainError } from '../../domain/domain-error';
import { ResultAsync } from '../../shared/result';
import { CardEncryptionKey, PaymentGatewayPort } from '../ports/payment-gateway.port';

/** Relays the gateway's public encryption key; card data itself never reaches this backend. */
export class GetCardEncryptionKeyUseCase {
  constructor(private readonly gateway: PaymentGatewayPort) {}

  execute(): ResultAsync<CardEncryptionKey, DomainError> {
    return ResultAsync.from(this.gateway.getCardEncryptionKey());
  }
}
