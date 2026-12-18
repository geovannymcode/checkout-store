import { CreateTransactionInput, CreateTransactionUseCase } from '../src/application/use-cases/create-transaction.use-case';
import { UpsertCustomerUseCase } from '../src/application/use-cases/customer.use-cases';
import { GetCheckoutQuoteUseCase, GetProductUseCase } from '../src/application/use-cases/product.use-cases';
import { TransactionFinalizer } from '../src/application/use-cases/transaction-finalizer';
import { TransactionStatusPoller } from '../src/application/use-cases/transaction-status-poller';
import { CheckoutFees } from '../src/domain/checkout-amounts';
import { Product } from '../src/domain/product';
import { ShippingAddress } from '../src/domain/shipping-address';
import { FakePaymentGateway } from './fakes/fake-payment-gateway';
import {
  InMemoryCustomerRepository,
  InMemoryDeliveryRepository,
  InMemoryProductRepository,
  InMemoryTransactionRepository,
} from './fakes/in-memory.repositories';
import { FixedClock, RecordingSleeper, SequentialIdGenerator } from './fakes/system.fakes';

export const FEES: CheckoutFees = { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 };

export const aProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'prod-1',
  name: 'Wireless Headphones',
  description: 'Noise cancelling over-ear headphones',
  priceInCents: 25_000_000,
  currency: 'COP',
  stock: 3,
  imageUrl: 'https://cdn.test/headphones.webp',
  ...overrides,
});

export const aShippingAddress = (overrides: Partial<ShippingAddress> = {}): ShippingAddress => ({
  addressLine1: 'Calle 80 # 45-10',
  city: 'Barranquilla',
  region: 'Atlantico',
  country: 'CO',
  recipientName: 'Ana Perez',
  phoneNumber: '3001234567',
  ...overrides,
});

export const aCheckoutInput = (overrides: Partial<CreateTransactionInput> = {}): CreateTransactionInput => ({
  idempotencyKey: 'idem-1',
  productId: 'prod-1',
  customer: { email: 'Ana@Example.com ', fullName: 'Ana Perez', phoneNumber: '3001234567' },
  shippingAddress: aShippingAddress(),
  payment: {
    cardToken: 'tok_test_123',
    installments: 1,
    acceptanceToken: 'acceptance-token',
    personalDataAuthToken: 'personal-data-token',
  },
  ...overrides,
});

/** Wires the checkout use cases against in-memory adapters and a fake gateway. */
export const buildCheckout = (products: Product[] = [aProduct()], polling = { maxAttempts: 3, intervalMs: 10 }) => {
  const clock = new FixedClock();
  const ids = new SequentialIdGenerator();
  const sleeper = new RecordingSleeper();
  const gateway = new FakePaymentGateway();
  const productRepository = new InMemoryProductRepository(products);
  const customerRepository = new InMemoryCustomerRepository();
  const deliveryRepository = new InMemoryDeliveryRepository();
  const transactionRepository = new InMemoryTransactionRepository(productRepository, deliveryRepository);
  const finalizer = new TransactionFinalizer(transactionRepository, ids, clock);
  const poller = new TransactionStatusPoller(gateway, finalizer, sleeper, polling);
  const getProduct = new GetProductUseCase(productRepository);
  const getQuote = new GetCheckoutQuoteUseCase(getProduct, FEES);
  const upsertCustomer = new UpsertCustomerUseCase(customerRepository, ids, clock);
  const createTransaction = new CreateTransactionUseCase(
    productRepository,
    transactionRepository,
    gateway,
    getQuote,
    upsertCustomer,
    finalizer,
    poller,
    ids,
    clock,
  );
  return {
    clock,
    ids,
    sleeper,
    gateway,
    productRepository,
    customerRepository,
    deliveryRepository,
    transactionRepository,
    finalizer,
    poller,
    getProduct,
    getQuote,
    upsertCustomer,
    createTransaction,
  };
};
