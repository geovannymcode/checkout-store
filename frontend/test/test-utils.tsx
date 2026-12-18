import { render, RenderOptions } from '@testing-library/react';
import { ReactElement } from 'react';
import { Provider } from 'react-redux';
import type { Dependencies } from '../src/app/dependencies';
import { createAppStore, RootState } from '../src/app/store';
import { initialCheckoutState } from '../src/features/checkout/checkout-slice';
import { AcceptanceTokens, CheckoutQuote, Product, Transaction } from '../src/services/api-types';

export const aProduct = (overrides: Partial<Product> = {}): Product => ({
  id: '6f1c2f9a-1b7e-4f0e-9a51-3f3c1d2b7a10',
  name: 'Audífonos inalámbricos Aurora',
  description: 'Cancelación activa de ruido',
  priceInCents: 24_990_000,
  currency: 'COP',
  stock: 8,
  imageUrl: '/images/products/aurora-headphones.svg',
  ...overrides,
});

export const aQuote = (): CheckoutQuote => ({
  product: aProduct(),
  quantity: 1,
  amounts: {
    productAmountInCents: 24_990_000,
    baseFeeInCents: 300_000,
    deliveryFeeInCents: 1_000_000,
    totalInCents: 26_290_000,
    currency: 'COP',
  },
});

export const ACCEPTANCE: AcceptanceTokens = {
  acceptanceToken: 'acceptance-token',
  acceptanceTermsUrl: 'https://terms.test/terms.pdf',
  personalDataAuthToken: 'personal-data-token',
  personalDataAuthTermsUrl: 'https://terms.test/data.pdf',
};

export const aTransaction = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: 'tx-1',
  reference: 'tx-1',
  status: 'APPROVED',
  productId: aProduct().id,
  quantity: 1,
  amounts: aQuote().amounts,
  card: { brand: 'VISA', lastFour: '4242' },
  deliveryId: 'del-1',
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z',
  ...overrides,
});

export const VALID_DELIVERY = {
  fullName: 'Ana Pérez',
  email: 'ana@example.com',
  phoneNumber: '3001234567',
  addressLine1: 'Calle 80 # 45-10',
  addressLine2: '',
  city: 'Barranquilla',
  region: 'Atlántico',
  postalCode: '',
};

export const fakeDependencies = (overrides: Partial<Dependencies['api']> = {}): Dependencies => ({
  api: {
    getProducts: jest.fn().mockResolvedValue([aProduct()]),
    getQuote: jest.fn().mockResolvedValue(aQuote()),
    getAcceptanceTokens: jest.fn().mockResolvedValue(ACCEPTANCE),
    createTransaction: jest.fn().mockResolvedValue(aTransaction()),
    getTransaction: jest.fn().mockResolvedValue(aTransaction()),
    findTransactionByIdempotencyKey: jest.fn().mockResolvedValue(aTransaction()),
    ...overrides,
  },
  tokenizeCard: jest.fn().mockResolvedValue({ id: 'tok_test_1', brand: 'VISA', lastFour: '4242' }),
  sleep: jest.fn().mockResolvedValue(undefined),
  generateId: jest.fn().mockReturnValue('3b241101-e2bb-4255-8caf-4136c566a962'),
});

export interface StoreOptions {
  dependencies?: Dependencies;
  preloadedState?: Partial<RootState>;
}

export const makeStore = ({ dependencies = fakeDependencies(), preloadedState }: StoreOptions = {}) =>
  createAppStore(dependencies, preloadedState);

export const withCheckout = (checkout: Partial<RootState['checkout']>): Partial<RootState> => ({
  checkout: { ...initialCheckoutState, ...checkout },
});

export const renderWithStore = (
  ui: ReactElement,
  options: StoreOptions & Omit<RenderOptions, 'queries'> = {},
) => {
  const dependencies = options.dependencies ?? fakeDependencies();
  const store = makeStore({ dependencies, preloadedState: options.preloadedState });
  return { store, dependencies, ...render(<Provider store={store}>{ui}</Provider>, options) };
};
