import { ApiProperty } from '@nestjs/swagger';
import { AcceptanceTokens } from '../../../application/ports/payment-gateway.port';

export class AcceptanceTokensResponse {
  @ApiProperty() acceptanceToken!: string;
  @ApiProperty({ description: 'PDF with the end user policy' }) acceptanceTermsUrl!: string;
  @ApiProperty() personalDataAuthToken!: string;
  @ApiProperty({ description: 'PDF with the personal data authorization' }) personalDataAuthTermsUrl!: string;

  static from(tokens: AcceptanceTokens): AcceptanceTokensResponse {
    return Object.assign(new AcceptanceTokensResponse(), tokens);
  }
}
