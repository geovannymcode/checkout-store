import { DomainError } from '../../domain/domain-error';
import { CardSummary, TransactionStatus } from '../../domain/transaction';
import { Result } from '../../shared/result';

export const PAYMENT_GATEWAY = Symbol('PaymentGatewayPort');

export interface AcceptanceTokens {
  readonly acceptanceToken: string;
  readonly acceptanceTermsUrl: string;
  readonly personalDataAuthToken: string;
  readonly personalDataAuthTermsUrl: string;
}

export interface CardPaymentRequest {
  readonly reference: string;
  readonly amountInCents: number;
  readonly currency: 'COP';
  readonly customerEmail: string;
  readonly customerFullName: string;
  readonly customerPhoneNumber: string;
  readonly cardToken: string;
  readonly installments: number;
  readonly acceptanceToken: string;
  readonly personalDataAuthToken: string;
}

export interface PaymentSnapshot {
  readonly gatewayTransactionId: string;
  readonly reference: string;
  readonly status: TransactionStatus;
  readonly amountInCents: number;
  readonly statusMessage?: string;
  readonly card?: CardSummary;
}

export interface PaymentEventPayload {
  readonly body: unknown;
  readonly checksumHeader?: string;
}

export interface CardEncryptionKey {
  /** PEM public key the browser uses to encrypt card data before tokenizing it. */
  readonly publicKey: string;
}

export interface PaymentGatewayPort {
  getAcceptanceTokens(): Promise<Result<AcceptanceTokens, DomainError>>;
  getCardEncryptionKey(): Promise<Result<CardEncryptionKey, DomainError>>;
  createCardPayment(request: CardPaymentRequest): Promise<Result<PaymentSnapshot, DomainError>>;
  getPayment(gatewayTransactionId: string): Promise<Result<PaymentSnapshot, DomainError>>;
  /**
   * Validates the event checksum. Returns null for well-signed events that are not
   * transaction updates, and INVALID_SIGNATURE when the checksum does not match.
   */
  verifyEvent(payload: PaymentEventPayload): Result<PaymentSnapshot | null, DomainError>;
}
