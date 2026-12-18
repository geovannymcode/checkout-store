import { DomainError } from '../../domain/domain-error';
import { ResultAsync } from '../../shared/result';
import { AcceptanceTokens, PaymentGatewayPort } from '../ports/payment-gateway.port';

export class GetAcceptanceTokensUseCase {
  constructor(private readonly gateway: PaymentGatewayPort) {}

  execute(): ResultAsync<AcceptanceTokens, DomainError> {
    return ResultAsync.from(this.gateway.getAcceptanceTokens());
  }
}
