/**
 * @jest-environment node
 */
import { compactDecrypt, exportSPKI, generateKeyPair } from 'jose';
import { tokenizeCard, normalizePem } from './card-tokenizer';
import { checkoutApi } from './checkout-api';
import { requestJson } from './http';

const jsonResponse = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

const card = { number: '4242 4242 4242 4242', holder: ' Ana Perez ', expiry: '12/29', cvc: '123', installments: 1 };

describe('requestJson', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
  });

  it('should_return_the_parsed_body_and_only_send_content_type_with_a_body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));

    await expect(requestJson('http://api.test/x')).resolves.toEqual({ ok: true });
    await requestJson('http://api.test/x', { method: 'POST', body: '{}' });

    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Accept: 'application/json' });
    expect(fetchMock.mock.calls[1][1].headers['Content-Type']).toBe('application/json');
  });

  it('should_turn_error_responses_into_api_errors', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(400, { message: ['a', 'b'], error: 'Bad Request' }))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'sold out', error: 'OUT_OF_STOCK' }))
      .mockResolvedValueOnce({ ok: false, status: 502, json: async () => Promise.reject(new Error('html')) });

    await expect(requestJson('u')).rejects.toMatchObject({ message: 'a. b', status: 400 });
    await expect(requestJson('u')).rejects.toMatchObject({ message: 'sold out', code: 'OUT_OF_STOCK' });
    await expect(requestJson('u')).rejects.toMatchObject({ message: 'Error 502', status: 502 });
  });

  it('should_report_network_failures', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(requestJson('u')).rejects.toMatchObject({ name: 'ApiError', status: 0, code: 'NETWORK_ERROR' });
  });
});

describe('checkoutApi', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(200, {}));
  });

  it('should_call_the_documented_endpoints', async () => {
    await checkoutApi.getProducts();
    await checkoutApi.getQuote('p/1');
    await checkoutApi.getAcceptanceTokens();
    await checkoutApi.createTransaction('key-1', {} as never);
    await checkoutApi.getTransaction('tx-1');
    await checkoutApi.findTransactionByIdempotencyKey('key 1');

    const calls = (global.fetch as jest.Mock).mock.calls;
    expect(calls.map(([url]) => url)).toEqual([
      'http://api.test/products',
      'http://api.test/products/p%2F1/quote',
      'http://api.test/payment-gateway/acceptance-tokens',
      'http://api.test/transactions',
      'http://api.test/transactions/tx-1',
      'http://api.test/transactions?idempotencyKey=key%201',
    ]);
    expect(calls[3][1]).toMatchObject({ method: 'POST', headers: { 'Idempotency-Key': 'key-1' } });
  });
});

describe('tokenizeCard', () => {
  it('should_normalize_single_line_pem_keys', () => {
    const pem = normalizePem('-----BEGIN PUBLIC KEY----- ' + 'A'.repeat(70) + ' -----END PUBLIC KEY-----');
    expect(pem.split('\n')).toEqual([
      '-----BEGIN PUBLIC KEY-----',
      'A'.repeat(64),
      'A'.repeat(6),
      '-----END PUBLIC KEY-----',
    ]);
  });

  it('should_encrypt_the_card_and_send_it_straight_to_the_gateway', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RSA-OAEP-256', { extractable: true });
    const pem = (await exportSPKI(publicKey)).replace(/\n/g, ' ');
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { publicKey: pem }))
      .mockResolvedValueOnce(jsonResponse(201, { data: { id: 'tok_test_1', brand: 'VISA', last_four: '4242' } }));
    global.fetch = fetchMock;

    const token = await tokenizeCard(card);

    expect(token).toEqual({ id: 'tok_test_1', brand: 'VISA', lastFour: '4242' });
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/payment-gateway/card-encryption-key');
    const [gatewayUrl, init] = fetchMock.mock.calls[1];
    expect(gatewayUrl).toBe('http://gateway.test/tokens/cards');
    expect(init.headers.Authorization).toBe('Bearer pub_test_key');
    expect(init.body).not.toContain('4242');
    const { plaintext, protectedHeader } = await compactDecrypt(JSON.parse(init.body).payload, privateKey);
    expect(protectedHeader).toEqual({ alg: 'RSA-OAEP-256', enc: 'A256GCM' });
    expect(JSON.parse(new TextDecoder().decode(plaintext))).toEqual({
      number: '4242424242424242',
      cvc: '123',
      exp_month: '12',
      exp_year: '29',
      card_holder: 'Ana Perez',
    });
  });

  it('should_explain_gateway_rejections_and_rethrow_other_errors', async () => {
    const { publicKey } = await generateKeyPair('RSA-OAEP-256', { extractable: true });
    const pem = await exportSPKI(publicKey);
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { publicKey: pem }))
      .mockResolvedValueOnce(jsonResponse(422, { error: { type: 'INPUT_VALIDATION_ERROR' } }))
      .mockResolvedValueOnce(jsonResponse(200, { publicKey: pem }))
      .mockResolvedValueOnce(jsonResponse(500, {}));

    await expect(tokenizeCard(card)).rejects.toMatchObject({ code: 'CARD_REJECTED' });
    await expect(tokenizeCard(card)).rejects.toMatchObject({ status: 500 });
  });

  it('should_reject_malformed_expiry_before_calling_anyone', async () => {
    global.fetch = jest.fn();
    await expect(tokenizeCard({ ...card, expiry: '1/2' })).rejects.toMatchObject({ code: 'INVALID_EXPIRY' });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
