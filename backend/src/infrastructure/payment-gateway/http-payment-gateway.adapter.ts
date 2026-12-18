import { Logger } from '@nestjs/common';
import {
  AcceptanceTokens,
  CardEncryptionKey,
  CardPaymentRequest,
  PaymentEventPayload,
  PaymentGatewayPort,
  PaymentSnapshot,
} from '../../application/ports/payment-gateway.port';
import { DomainError, domainError } from '../../domain/domain-error';
import { TransactionStatus } from '../../domain/transaction';
import { err, ok, Result } from '../../shared/result';
import { checksumsMatch, eventChecksum, integritySignature, readPath } from './payment-gateway.signatures';
import {
  GatewayErrorResponse,
  GatewayEvent,
  GatewayMerchantResponse,
  GatewayTokenizationKeyResponse,
  GatewayTransactionData,
  GatewayTransactionResponse,
} from './payment-gateway.types';

export interface PaymentGatewayConfig {
  readonly baseUrl: string;
  readonly publicKey: string;
  readonly privateKey: string;
  readonly eventsSecret: string;
  readonly integritySecret: string;
  readonly timeoutMs: number;
}

const KNOWN_STATUSES: readonly TransactionStatus[] = ['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'];
const TRANSACTION_UPDATED_EVENT = 'transaction.updated';

type FetchFn = typeof fetch;

/** Adapter for the payment gateway REST API. Keys and card tokens are never logged. */
export class HttpPaymentGatewayAdapter implements PaymentGatewayPort {
  private readonly logger = new Logger(HttpPaymentGatewayAdapter.name);

  constructor(
    private readonly config: PaymentGatewayConfig,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  async getAcceptanceTokens(): Promise<Result<AcceptanceTokens, DomainError>> {
    const response = await this.request<GatewayMerchantResponse>('GET', '/merchants/info', {
      'x-merchant-public-key': this.config.publicKey,
    });
    return response.map(({ data }) => ({
      acceptanceToken: data.presigned_acceptance.acceptance_token,
      acceptanceTermsUrl: data.presigned_acceptance.permalink,
      personalDataAuthToken: data.presigned_personal_data_auth.acceptance_token,
      personalDataAuthTermsUrl: data.presigned_personal_data_auth.permalink,
    }));
  }

  async getCardEncryptionKey(): Promise<Result<CardEncryptionKey, DomainError>> {
    const response = await this.request<GatewayTokenizationKeyResponse>('GET', '/tokens/keys/tokenization', {
      Authorization: `Bearer ${this.config.publicKey}`,
    });
    return response.map(({ data }) => ({ publicKey: data.publicKey }));
  }

  async createCardPayment(request: CardPaymentRequest): Promise<Result<PaymentSnapshot, DomainError>> {
    const body = {
      acceptance_token: request.acceptanceToken,
      accept_personal_auth: request.personalDataAuthToken,
      amount_in_cents: request.amountInCents,
      currency: request.currency,
      signature: integritySignature(
        request.reference,
        request.amountInCents,
        request.currency,
        this.config.integritySecret,
      ),
      customer_email: request.customerEmail,
      reference: request.reference,
      payment_method: { type: 'CARD', token: request.cardToken, installments: request.installments },
      customer_data: { full_name: request.customerFullName, phone_number: request.customerPhoneNumber },
    };
    const response = await this.request<GatewayTransactionResponse>('POST', '/transactions', this.privateAuth(), body);
    return response.map(({ data }) => toSnapshot(data));
  }

  async getPayment(gatewayTransactionId: string): Promise<Result<PaymentSnapshot, DomainError>> {
    const response = await this.request<GatewayTransactionResponse>(
      'GET',
      `/transactions/${encodeURIComponent(gatewayTransactionId)}`,
      this.privateAuth(),
    );
    return response.map(({ data }) => toSnapshot(data));
  }

  verifyEvent({ body, checksumHeader }: PaymentEventPayload): Result<PaymentSnapshot | null, DomainError> {
    const event = (body ?? {}) as GatewayEvent;
    const properties = event.signature?.properties;
    const received = checksumHeader ?? event.signature?.checksum;
    if (!Array.isArray(properties) || !received || event.timestamp === undefined) {
      return err(domainError('INVALID_SIGNATURE', 'Event signature is missing'));
    }
    const values = properties.map((property) => String(readPath(event.data, property) ?? ''));
    const expected = eventChecksum(values, event.timestamp, this.config.eventsSecret);
    if (!checksumsMatch(expected, received)) {
      return err(domainError('INVALID_SIGNATURE', 'Event checksum does not match'));
    }
    const transaction = event.data?.transaction;
    if (event.event !== TRANSACTION_UPDATED_EVENT || !transaction) {
      return ok(null);
    }
    return ok(toSnapshot(transaction));
  }

  private privateAuth(): Record<string, string> {
    return { Authorization: `Bearer ${this.config.privateKey}` };
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    headers: Record<string, string>,
    body?: unknown,
  ): Promise<Result<T, DomainError>> {
    try {
      const response = await this.fetchFn(`${this.config.baseUrl}${path}`, {
        method,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = describeGatewayError(response.status, payload as GatewayErrorResponse);
        this.logger.warn(`${method} ${redactPath(path)} failed: ${message}`);
        return err(domainError('PAYMENT_GATEWAY_ERROR', message));
      }
      return ok(payload as T);
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'UnknownError';
      this.logger.error(`${method} ${redactPath(path)} could not reach the payment gateway: ${reason}`);
      return err(domainError('PAYMENT_GATEWAY_ERROR', 'Payment gateway is unavailable'));
    }
  }
}

const toStatus = (status: string): TransactionStatus =>
  KNOWN_STATUSES.includes(status as TransactionStatus) ? (status as TransactionStatus) : 'ERROR';

const toSnapshot = (data: GatewayTransactionData): PaymentSnapshot => {
  const extra = data.payment_method?.extra;
  return {
    gatewayTransactionId: data.id,
    reference: data.reference,
    status: toStatus(data.status),
    amountInCents: data.amount_in_cents,
    statusMessage: data.status_message ?? undefined,
    card: extra?.brand && extra.last_four ? { brand: extra.brand, lastFour: extra.last_four } : undefined,
  };
};

const describeGatewayError = (httpStatus: number, payload: GatewayErrorResponse): string => {
  const type = payload.error?.type ?? 'UNKNOWN_ERROR';
  const fields = Object.keys(payload.error?.messages ?? {});
  const detail = payload.error?.reason ?? (fields.length > 0 ? `invalid fields: ${fields.join(', ')}` : undefined);
  return `Payment gateway rejected the request (${httpStatus} ${type}${detail ? `: ${detail}` : ''})`;
};

const redactPath = (path: string): string => path.replace(/\/transactions\/[^/]+/, '/transactions/:id');
