import { env } from '../config/env';
import { requestJson } from './http';
import { AcceptanceTokens, CheckoutQuote, CreateTransactionRequest, Product, Transaction } from './api-types';

const url = (path: string): string => `${env.apiBaseUrl}${path}`;

export const checkoutApi = {
  getProducts: (): Promise<Product[]> => requestJson(url('/products')),

  getQuote: (productId: string): Promise<CheckoutQuote> =>
    requestJson(url(`/products/${encodeURIComponent(productId)}/quote`)),

  getAcceptanceTokens: (): Promise<AcceptanceTokens> => requestJson(url('/payment-gateway/acceptance-tokens')),

  createTransaction: (idempotencyKey: string, body: CreateTransactionRequest): Promise<Transaction> =>
    requestJson(url('/transactions'), {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    }),

  getTransaction: (transactionId: string): Promise<Transaction> =>
    requestJson(url(`/transactions/${encodeURIComponent(transactionId)}`)),

  findTransactionByIdempotencyKey: (idempotencyKey: string): Promise<Transaction> =>
    requestJson(url(`/transactions?idempotencyKey=${encodeURIComponent(idempotencyKey)}`)),
};
