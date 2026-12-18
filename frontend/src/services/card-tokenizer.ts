import { CompactEncrypt, importSPKI } from 'jose';
import { env } from '../config/env';
import { CardForm } from '../lib/checkout-form';
import { onlyDigits, parseExpiry } from '../lib/card';
import { ApiError, requestJson } from './http';

export interface CardToken {
  id: string;
  brand: string;
  lastFour: string;
}

interface CardEncryptionKeyResponse {
  publicKey: string;
}

interface CardTokenResponse {
  data: { id: string; brand: string; last_four: string };
}

const PEM_HEADER = '-----BEGIN PUBLIC KEY-----';
const PEM_FOOTER = '-----END PUBLIC KEY-----';

/** The gateway returns the PEM on one line; WebCrypto needs 64 character lines. */
export const normalizePem = (pem: string): string => {
  const body = pem.replace(PEM_HEADER, '').replace(PEM_FOOTER, '').replace(/\s+/g, '');
  return `${PEM_HEADER}\n${body.match(/.{1,64}/g)?.join('\n') ?? ''}\n${PEM_FOOTER}`;
};

const authorization = () => ({ Authorization: `Bearer ${env.paymentGatewayPublicKey}` });

/**
 * Tokenizes the card directly with the payment gateway using its public key. The card is encrypted
 * (JWE RSA-OAEP-256 + A256GCM) in the browser and sent straight to the gateway, so the number
 * and CVC never reach our backend.
 */
export const tokenizeCard = async (card: CardForm): Promise<CardToken> => {
  const expiry = parseExpiry(card.expiry);
  if (!expiry) {
    throw new ApiError('Fecha de vencimiento inválida', 400, 'INVALID_EXPIRY');
  }
  // The gateway does not allow reading its key cross-origin, so our API relays it (it is public).
  const keyResponse = await requestJson<CardEncryptionKeyResponse>(`${env.apiBaseUrl}/payment-gateway/card-encryption-key`);
  const publicKey = await importSPKI(normalizePem(keyResponse.publicKey), 'RSA-OAEP-256');
  const plaintext = new TextEncoder().encode(
    JSON.stringify({
      number: onlyDigits(card.number),
      cvc: card.cvc,
      exp_month: expiry.month,
      exp_year: expiry.year,
      card_holder: card.holder.trim(),
    }),
  );
  const payload = await new CompactEncrypt(plaintext)
    .setProtectedHeader({ alg: 'RSA-OAEP-256', enc: 'A256GCM' })
    .encrypt(publicKey);

  try {
    const response = await requestJson<CardTokenResponse>(`${env.paymentGatewayBaseUrl}/tokens/cards`, {
      method: 'POST',
      headers: authorization(),
      body: JSON.stringify({ payload }),
    });
    return { id: response.data.id, brand: response.data.brand, lastFour: response.data.last_four };
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) {
      throw new ApiError('La pasarela rechazó los datos de la tarjeta. Revísalos e inténtalo de nuevo.', 422, 'CARD_REJECTED');
    }
    throw error;
  }
};
