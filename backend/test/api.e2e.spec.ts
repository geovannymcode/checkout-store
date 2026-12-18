import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CUSTOMER_REPOSITORY } from '../src/application/ports/customer.repository';
import { DELIVERY_REPOSITORY } from '../src/application/ports/delivery.repository';
import { PAYMENT_GATEWAY } from '../src/application/ports/payment-gateway.port';
import { PRODUCT_REPOSITORY } from '../src/application/ports/product.repository';
import { CLOCK, ID_GENERATOR, SLEEPER } from '../src/application/ports/system.ports';
import { TRANSACTION_REPOSITORY } from '../src/application/ports/transaction.repository';
import { configureApp } from '../src/configure-app';
import { domainError } from '../src/domain/domain-error';
import { APP_CONFIG, loadAppConfig } from '../src/infrastructure/config/app-config';
import { err, ok } from '../src/shared/result';
import { FakePaymentGateway } from './fakes/fake-payment-gateway';
import {
  InMemoryCustomerRepository,
  InMemoryDeliveryRepository,
  InMemoryProductRepository,
  InMemoryTransactionRepository,
} from './fakes/in-memory.repositories';
import { FixedClock, RecordingSleeper } from './fakes/system.fakes';
import { aProduct } from './fixtures';

const PRODUCT_ID = '6f1c2f9a-1b7e-4f0e-9a51-3f3c1d2b7a10';
const IDEMPOTENCY_KEY = '3b241101-e2bb-4255-8caf-4136c566a962';
let uuidCounter = 0;
const nextUuid = () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, '0')}`;

const checkoutBody = () => ({
  productId: PRODUCT_ID,
  customer: { email: 'ana@example.com', fullName: 'Ana Pérez', phoneNumber: '3001234567' },
  shippingAddress: {
    addressLine1: 'Calle 80 # 45-10',
    city: 'Barranquilla',
    region: 'Atlántico',
    country: 'CO',
    recipientName: 'Ana Pérez',
    phoneNumber: '3001234567',
  },
  payment: {
    cardToken: 'tok_test_123',
    installments: 1,
    acceptanceToken: 'acceptance-token',
    personalDataAuthToken: 'personal-data-token',
  },
});

describe('Checkout Store API (e2e with fake adapters)', () => {
  let app: INestApplication;
  let gateway: FakePaymentGateway;
  let products: InMemoryProductRepository;

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    gateway = new FakePaymentGateway();
    products = new InMemoryProductRepository([aProduct({ id: PRODUCT_ID, stock: 2 })]);
    const deliveries = new InMemoryDeliveryRepository();
    const config = loadAppConfig({
      CORS_ALLOWED_ORIGINS: 'https://shop.test',
      DYNAMODB_TABLE_PREFIX: 'test',
      BASE_FEE_IN_CENTS: '300000',
      DELIVERY_FEE_IN_CENTS: '1000000',
      PAYMENT_GATEWAY_BASE_URL: 'https://gateway.test',
      PAYMENT_GATEWAY_PUBLIC_KEY: 'pub',
      PAYMENT_GATEWAY_PRIVATE_KEY: 'prv',
      PAYMENT_GATEWAY_EVENTS_SECRET: 'events',
      PAYMENT_GATEWAY_INTEGRITY_SECRET: 'integrity',
      PAYMENT_POLL_INTERVAL_MS: '0',
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue(config)
      .overrideProvider(PRODUCT_REPOSITORY)
      .useValue(products)
      .overrideProvider(CUSTOMER_REPOSITORY)
      .useValue(new InMemoryCustomerRepository())
      .overrideProvider(DELIVERY_REPOSITORY)
      .useValue(deliveries)
      .overrideProvider(TRANSACTION_REPOSITORY)
      .useValue(new InMemoryTransactionRepository(products, deliveries))
      .overrideProvider(PAYMENT_GATEWAY)
      .useValue(gateway)
      .overrideProvider(CLOCK)
      .useValue(new FixedClock())
      .overrideProvider(ID_GENERATOR)
      .useValue({ generate: nextUuid })
      .overrideProvider(SLEEPER)
      .useValue(new RecordingSleeper())
      .compile();

    app = configureApp(moduleRef.createNestApplication({ logger: false }));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const http = () => request(app.getHttpServer());
  const postTransaction = (body: object = checkoutBody(), key = IDEMPOTENCY_KEY) =>
    http().post('/transactions').set('Idempotency-Key', key).send(body);

  describe('products', () => {
    it('should_list_products_with_stock', async () => {
      const response = await http().get('/products').expect(200);
      expect(response.body[0]).toMatchObject({ id: PRODUCT_ID, stock: 2, priceInCents: 25_000_000 });
    });

    it('should_get_a_product_and_its_quote', async () => {
      await http().get(`/products/${PRODUCT_ID}`).expect(200);
      const quote = await http().get(`/products/${PRODUCT_ID}/quote`).expect(200);
      expect(quote.body.amounts).toEqual({
        productAmountInCents: 25_000_000,
        baseFeeInCents: 300_000,
        deliveryFeeInCents: 1_000_000,
        totalInCents: 26_300_000,
        currency: 'COP',
      });
    });

    it('should_answer_404_for_unknown_products_and_400_for_malformed_ids', async () => {
      const missing = await http().get('/products/00000000-0000-4000-8000-999999999999').expect(404);
      expect(missing.body).toMatchObject({ error: 'NOT_FOUND' });
      await http().get('/products/not-a-uuid').expect(400);
    });
  });

  describe('transactions', () => {
    it('should_create_an_approved_transaction_with_201_and_assign_a_delivery', async () => {
      const response = await postTransaction().expect(201);

      expect(response.body).toMatchObject({
        status: 'APPROVED',
        amounts: { totalInCents: 26_300_000 },
        card: { brand: 'VISA', lastFour: '4242' },
      });
      expect(response.body).not.toHaveProperty('idempotencyKey');
      const transactionId = response.body.id;
      await http().get(`/transactions/${transactionId}`).expect(200);
      const delivery = await http().get(`/transactions/${transactionId}/delivery`).expect(200);
      await http().get(`/deliveries/${delivery.body.id}`).expect(200);
      expect((await http().get(`/products/${PRODUCT_ID}`)).body.stock).toBe(1);
    });

    it('should_replay_with_200_for_the_same_idempotency_key', async () => {
      const first = await postTransaction().expect(201);
      const second = await postTransaction().expect(200);
      expect(second.body.id).toBe(first.body.id);
      expect(gateway.paymentRequests).toHaveLength(1);
    });

    it('should_answer_409_when_out_of_stock', async () => {
      await postTransaction(checkoutBody(), nextUuid()).expect(201);
      await postTransaction(checkoutBody(), nextUuid()).expect(201);
      const response = await postTransaction(checkoutBody(), nextUuid()).expect(409);
      expect(response.body.error).toBe('OUT_OF_STOCK');
    });

    it('should_keep_a_declined_payment_without_delivery', async () => {
      gateway.createStatus = 'DECLINED';
      const response = await postTransaction().expect(201);
      expect(response.body.status).toBe('DECLINED');
      await http().get(`/transactions/${response.body.id}/delivery`).expect(404);
    });

    it('should_require_a_uuid_idempotency_key', async () => {
      await http().post('/transactions').send(checkoutBody()).expect(400);
      await postTransaction(checkoutBody(), 'not-a-uuid').expect(400);
    });

    it('should_reject_invalid_or_unexpected_fields', async () => {
      const invalid = {
        ...checkoutBody(),
        customer: { email: 'nope', fullName: 'A', phoneNumber: '123' },
        payment: { ...checkoutBody().payment, cardNumber: '4242424242424242', installments: 0 },
      };
      const response = await postTransaction(invalid).expect(400);
      const messages: string[] = response.body.message;
      expect(messages).toEqual(
        expect.arrayContaining([
          'customer.email must be an email',
          'customer.phoneNumber must be a 10 digit Colombian mobile number',
          'payment.property cardNumber should not exist',
          'payment.installments must not be less than 1',
        ]),
      );
    });

    it('should_look_up_a_transaction_by_idempotency_key', async () => {
      const created = await postTransaction().expect(201);
      const found = await http().get(`/transactions?idempotencyKey=${IDEMPOTENCY_KEY.toUpperCase()}`).expect(200);
      expect(found.body.id).toBe(created.body.id);
      await http().get('/transactions?idempotencyKey=00000000-0000-4000-8000-999999999999').expect(404);
      await http().get('/transactions?idempotencyKey=nope').expect(400);
    });

    it('should_answer_404_for_unknown_transactions', async () => {
      await http().get('/transactions/00000000-0000-4000-8000-999999999999').expect(404);
    });
  });

  describe('customers', () => {
    it('should_create_with_201_then_update_with_200', async () => {
      const body = { email: 'Luis@Example.com', fullName: 'Luis Gómez', phoneNumber: '3109876543' };
      const created = await http().post('/customers').send(body).expect(201);
      const updated = await http()
        .post('/customers')
        .send({ ...body, phoneNumber: '3200000000' })
        .expect(200);

      expect(created.body.email).toBe('luis@example.com');
      expect(updated.body.id).toBe(created.body.id);
      await http().get(`/customers/${created.body.id}`).expect(200);
      await http().get('/customers/00000000-0000-4000-8000-999999999999').expect(404);
    });
  });

  describe('payment gateway endpoints', () => {
    it('should_expose_acceptance_tokens_and_map_gateway_failures_to_502', async () => {
      const tokens = await http().get('/payment-gateway/acceptance-tokens').expect(200);
      expect(tokens.body.acceptanceTermsUrl).toBeDefined();

      gateway.acceptanceResult = err(domainError('PAYMENT_GATEWAY_ERROR', 'down'));
      await http().get('/payment-gateway/acceptance-tokens').expect(502);
    });

    it('should_expose_the_card_encryption_key', async () => {
      const response = await http().get('/payment-gateway/card-encryption-key').expect(200);
      expect(response.body).toEqual({ publicKey: 'PEM' });
    });

    it('should_acknowledge_valid_events_and_reject_invalid_signatures', async () => {
      gateway.eventResult = ok(null);
      await http().post('/webhooks/payment-events').send({ event: 'other' }).expect(200, { received: true });

      gateway.eventResult = err(domainError('INVALID_SIGNATURE', 'bad'));
      await http().post('/webhooks/payment-events').set('X-Event-Checksum', 'abc').send({}).expect(401);
    });
  });

  describe('cross-cutting concerns', () => {
    it('should_send_security_headers_and_restrict_cors', async () => {
      const response = await http().get('/products').set('Origin', 'https://shop.test').expect(200);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['strict-transport-security']).toBeDefined();
      expect(response.headers['access-control-allow-origin']).toBe('https://shop.test');
      expect(response.headers['x-powered-by']).toBeUndefined();

      const foreign = await http().get('/products').set('Origin', 'https://evil.test');
      expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('should_hide_unexpected_errors_behind_a_generic_500', async () => {
      jest.spyOn(products, 'findAll').mockRejectedValueOnce(new Error('dynamodb exploded'));
      const response = await http().get('/products').expect(500);
      expect(response.body).toEqual({ statusCode: 500, error: 'INTERNAL_ERROR', message: 'Unexpected error' });
    });

    it('should_publish_the_openapi_document', async () => {
      const response = await http().get('/docs/openapi.json').expect(200);
      expect(Object.keys(response.body.paths)).toEqual(
        expect.arrayContaining(['/products', '/transactions', '/customers', '/deliveries/{id}']),
      );
    });

    it('should_rate_limit_transaction_creation', async () => {
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 11; attempt++) {
        statuses.push((await postTransaction(checkoutBody(), IDEMPOTENCY_KEY)).status);
      }
      expect(statuses.at(-1)).toBe(429);
    });
  });
});
