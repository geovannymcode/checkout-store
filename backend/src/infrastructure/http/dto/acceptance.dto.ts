import { ApiProperty } from '@nestjs/swagger';
import { AcceptanceTokens, CardEncryptionKey } from '../../../application/ports/payment-gateway.port';

export class AcceptanceTokensResponse {
  @ApiProperty() acceptanceToken!: string;
  @ApiProperty({ description: 'PDF with the end user policy' }) acceptanceTermsUrl!: string;
  @ApiProperty() personalDataAuthToken!: string;
  @ApiProperty({ description: 'PDF with the personal data authorization' }) personalDataAuthTermsUrl!: string;

  static from(tokens: AcceptanceTokens): AcceptanceTokensResponse {
    return Object.assign(new AcceptanceTokensResponse(), tokens);
  }
}

export class CardEncryptionKeyResponse {
  @ApiProperty({ description: 'PEM public key (RSA-OAEP-256) to encrypt card data before tokenizing it' })
  publicKey!: string;

  static from(key: CardEncryptionKey): CardEncryptionKeyResponse {
    return Object.assign(new CardEncryptionKeyResponse(), key);
  }
}
