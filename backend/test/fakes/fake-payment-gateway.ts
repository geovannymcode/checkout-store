import {
  AcceptanceTokens,
  CardEncryptionKey,
  CardPaymentRequest,
  PaymentEventPayload,
  PaymentGatewayPort,
  PaymentSnapshot,
} from '../../src/application/ports/payment-gateway.port';
import { DomainError } from '../../src/domain/domain-error';
import { TransactionStatus } from '../../src/domain/transaction';
import { err, ok, Result } from '../../src/shared/result';

export const ACCEPTANCE_TOKENS: AcceptanceTokens = {
  acceptanceToken: 'acceptance-token',
  acceptanceTermsUrl: 'https://example.test/terms.pdf',
  personalDataAuthToken: 'personal-data-token',
  personalDataAuthTermsUrl: 'https://example.test/personal-data.pdf',
};

/** Scriptable fake of the payment gateway port. */
export class FakePaymentGateway implements PaymentGatewayPort {
  readonly paymentRequests: CardPaymentRequest[] = [];
  acceptanceResult: Result<AcceptanceTokens, DomainError> = ok(ACCEPTANCE_TOKENS);
  encryptionKeyResult: Result<CardEncryptionKey, DomainError> = ok({ publicKey: 'PEM' });
  createStatus: TransactionStatus = 'APPROVED';
  createFailure: DomainError | null = null;
  /** Statuses returned by successive getPayment calls; the last one repeats. */
  statusSequence: Array<TransactionStatus | DomainError> = ['APPROVED'];
  eventResult: Result<PaymentSnapshot | null, DomainError> = ok(null);
  private statusCalls = 0;

  async getAcceptanceTokens(): Promise<Result<AcceptanceTokens, DomainError>> {
    return this.acceptanceResult;
  }

  async getCardEncryptionKey(): Promise<Result<CardEncryptionKey, DomainError>> {
    return this.encryptionKeyResult;
  }

  async createCardPayment(request: CardPaymentRequest): Promise<Result<PaymentSnapshot, DomainError>> {
    this.paymentRequests.push(request);
    if (this.createFailure) {
      return err(this.createFailure);
    }
    return ok(this.snapshot(request.reference, request.amountInCents, this.createStatus));
  }

  async getPayment(gatewayTransactionId: string): Promise<Result<PaymentSnapshot, DomainError>> {
    const step = this.statusSequence[Math.min(this.statusCalls, this.statusSequence.length - 1)];
    this.statusCalls += 1;
    if (typeof step !== 'string') {
      return err(step);
    }
    const reference = gatewayTransactionId.replace('gw-', '');
    return ok(this.snapshot(reference, this.paymentRequests.at(-1)?.amountInCents ?? 0, step));
  }

  verifyEvent(_payload: PaymentEventPayload): Result<PaymentSnapshot | null, DomainError> {
    return this.eventResult;
  }

  get statusCallCount(): number {
    return this.statusCalls;
  }

  private snapshot(reference: string, amountInCents: number, status: TransactionStatus): PaymentSnapshot {
    return {
      gatewayTransactionId: `gw-${reference}`,
      reference,
      status,
      amountInCents,
      statusMessage: status === 'APPROVED' ? undefined : `Gateway status ${status}`,
      card: { brand: 'VISA', lastFour: '4242' },
    };
  }
}
