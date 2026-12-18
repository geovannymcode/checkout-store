import { Logger } from '@nestjs/common';
import { HttpPaymentGatewayAdapter } from './http-payment-gateway.adapter';
import { eventChecksum, integritySignature } from './payment-gateway.signatures';

const config = {
  baseUrl: 'https://gateway.test/v1',
  publicKey: 'pub_test_key',
  privateKey: 'prv_test_key',
  eventsSecret: 'test_events_secret',
  integritySecret: 'test_integrity_secret',
  timeoutMs: 1000,
};

const jsonResponse = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

const transactionData = {
  id: 'gw-1',
  reference: 'tx-1',
  status: 'APPROVED',
  status_message: null,
  amount_in_cents: 26_300_000,
  payment_method: { type: 'CARD', extra: { brand: 'VISA', last_four: '4242' } },
};

const paymentRequest = {
  reference: 'tx-1',
  amountInCents: 26_300_000,
  currency: 'COP' as const,
  customerEmail: 'ana@example.com',
  customerFullName: 'Ana Perez',
  customerPhoneNumber: '3001234567',
  cardToken: 'tok_test_1',
  installments: 1,
  acceptanceToken: 'acc',
  personalDataAuthToken: 'pda',
};

describe('HttpPaymentGatewayAdapter', () => {
  let fetchMock: jest.Mock;
  let adapter: HttpPaymentGatewayAdapter;

  beforeEach(() => {
    fetchMock = jest.fn();
    adapter = new HttpPaymentGatewayAdapter(config, fetchMock as unknown as typeof fetch);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('should_fetch_acceptance_tokens_with_the_public_key', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        data: {
          presigned_acceptance: { acceptance_token: 'acc', permalink: 'https://t/terms.pdf', type: 'END_USER_POLICY' },
          presigned_personal_data_auth: {
            acceptance_token: 'pda',
            permalink: 'https://t/data.pdf',
            type: 'PERSONAL_DATA_AUTH',
          },
        },
      }),
    );

    const result = await adapter.getAcceptanceTokens();

    expect(result.isOk() && result.value).toEqual({
      acceptanceToken: 'acc',
      acceptanceTermsUrl: 'https://t/terms.pdf',
      personalDataAuthToken: 'pda',
      personalDataAuthTermsUrl: 'https://t/data.pdf',
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://gateway.test/v1/merchants/info');
    expect(init.headers['x-merchant-public-key']).toBe('pub_test_key');
  });

  it('should_fetch_the_card_encryption_key_with_the_public_key', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { publicKey: 'PEM-KEY' } }));

    const result = await adapter.getCardEncryptionKey();

    expect(result.isOk() && result.value).toEqual({ publicKey: 'PEM-KEY' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://gateway.test/v1/tokens/keys/tokenization');
    expect(init.headers.Authorization).toBe('Bearer pub_test_key');
  });

  it('should_create_a_signed_card_transaction_with_the_private_key', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { data: { ...transactionData, status: 'PENDING' } }));

    const result = await adapter.createCardPayment(paymentRequest);

    expect(result.isOk() && result.value).toEqual({
      gatewayTransactionId: 'gw-1',
      reference: 'tx-1',
      status: 'PENDING',
      amountInCents: 26_300_000,
      statusMessage: undefined,
      card: { brand: 'VISA', lastFour: '4242' },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://gateway.test/v1/transactions');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer prv_test_key');
    expect(JSON.parse(init.body)).toEqual({
      acceptance_token: 'acc',
      accept_personal_auth: 'pda',
      amount_in_cents: 26_300_000,
      currency: 'COP',
      signature: integritySignature('tx-1', 26_300_000, 'COP', 'test_integrity_secret'),
      customer_email: 'ana@example.com',
      reference: 'tx-1',
      payment_method: { type: 'CARD', token: 'tok_test_1', installments: 1 },
      customer_data: { full_name: 'Ana Perez', phone_number: '3001234567' },
    });
  });

  it('should_get_a_transaction_and_map_unknown_statuses_to_error', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { data: { ...transactionData, status: 'SOMETHING_NEW', payment_method: undefined } }),
    );

    const result = await adapter.getPayment('gw/1');

    expect(fetchMock.mock.calls[0][0]).toBe('https://gateway.test/v1/transactions/gw%2F1');
    expect(result.isOk() && result.value).toMatchObject({ status: 'ERROR', card: undefined });
  });

  it('should_turn_gateway_rejections_into_domain_errors_without_leaking_input', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, { error: { type: 'INPUT_VALIDATION_ERROR', messages: { reference: ['taken'] } } }),
    );

    const result = await adapter.createCardPayment(paymentRequest);

    expect(result.isErr() && result.error).toEqual({
      code: 'PAYMENT_GATEWAY_ERROR',
      message: 'Payment gateway rejected the request (422 INPUT_VALIDATION_ERROR: invalid fields: reference)',
    });
  });

  it('should_describe_errors_with_reason_or_unknown_payloads', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { error: { type: 'AUTH', reason: 'bad key' } }))
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => Promise.reject(new Error('html')) });

    const first = await adapter.getPayment('gw-1');
    const second = await adapter.getPayment('gw-1');

    expect(first.isErr() && first.error.message).toBe('Payment gateway rejected the request (401 AUTH: bad key)');
    expect(second.isErr() && second.error.message).toBe('Payment gateway rejected the request (500 UNKNOWN_ERROR)');
  });

  it('should_report_network_failures_as_gateway_unavailable', async () => {
    fetchMock.mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError')).mockRejectedValueOnce('boom');

    const timeout = await adapter.getPayment('gw-1');
    const unknown = await adapter.getPayment('gw-1');

    expect(timeout.isErr() && timeout.error.message).toBe('Payment gateway is unavailable');
    expect(unknown.isErr() && unknown.error.code).toBe('PAYMENT_GATEWAY_ERROR');
  });

  describe('verifyEvent', () => {
    const signedEvent = (overrides: Record<string, unknown> = {}) => {
      const timestamp = 1_700_000_000;
      const properties = ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'];
      const checksum = eventChecksum(['gw-1', 'APPROVED', '26300000'], timestamp, config.eventsSecret);
      return {
        event: 'transaction.updated',
        data: { transaction: transactionData },
        signature: { properties, checksum },
        timestamp,
        ...overrides,
      };
    };

    it('should_accept_a_correctly_signed_transaction_event', () => {
      const result = adapter.verifyEvent({ body: signedEvent() });
      expect(result.isOk() && result.value).toMatchObject({ reference: 'tx-1', status: 'APPROVED' });
    });

    it('should_prefer_the_checksum_header_when_present', () => {
      const result = adapter.verifyEvent({ body: signedEvent(), checksumHeader: 'deadbeef' });
      expect(result.isErr() && result.error.code).toBe('INVALID_SIGNATURE');
    });

    it('should_reject_tampered_events', () => {
      const tampered = signedEvent();
      tampered.data.transaction = { ...transactionData, amount_in_cents: 1 };
      const result = adapter.verifyEvent({ body: tampered });
      expect(result.isErr() && result.error.message).toBe('Event checksum does not match');
    });

    it('should_reject_unsigned_events', () => {
      expect(adapter.verifyEvent({ body: { event: 'transaction.updated' } }).isErr()).toBe(true);
      expect(adapter.verifyEvent({ body: undefined }).isErr()).toBe(true);
    });

    it('should_ignore_signed_events_of_other_types', () => {
      const timestamp = 1;
      const event = {
        event: 'nequi_token.updated',
        data: {},
        signature: { properties: ['nequi_token.id'], checksum: eventChecksum([''], timestamp, config.eventsSecret) },
        timestamp,
      };
      const result = adapter.verifyEvent({ body: event });
      expect(result.isOk() && result.value).toBeNull();
    });
  });
});
