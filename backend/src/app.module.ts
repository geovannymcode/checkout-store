import { Module, Provider } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { CUSTOMER_REPOSITORY, CustomerRepository } from './application/ports/customer.repository';
import { DELIVERY_REPOSITORY, DeliveryRepository } from './application/ports/delivery.repository';
import { PAYMENT_GATEWAY, PaymentGatewayPort } from './application/ports/payment-gateway.port';
import { PRODUCT_REPOSITORY, ProductRepository } from './application/ports/product.repository';
import { CLOCK, Clock, ID_GENERATOR, IdGenerator, SLEEPER, Sleeper } from './application/ports/system.ports';
import { TRANSACTION_REPOSITORY, TransactionRepository } from './application/ports/transaction.repository';
import { CreateTransactionUseCase } from './application/use-cases/create-transaction.use-case';
import { GetCustomerUseCase, UpsertCustomerUseCase } from './application/use-cases/customer.use-cases';
import { GetDeliveryByTransactionUseCase, GetDeliveryUseCase } from './application/use-cases/delivery.use-cases';
import { GetAcceptanceTokensUseCase } from './application/use-cases/get-acceptance-tokens.use-case';
import { GetCardEncryptionKeyUseCase } from './application/use-cases/get-card-encryption-key.use-case';
import { HandlePaymentEventUseCase } from './application/use-cases/handle-payment-event.use-case';
import {
  GetCheckoutQuoteUseCase,
  GetProductsUseCase,
  GetProductUseCase,
} from './application/use-cases/product.use-cases';
import { GetTransactionUseCase } from './application/use-cases/sync-transaction-status.use-case';
import { TransactionFinalizer } from './application/use-cases/transaction-finalizer';
import { TransactionStatusPoller } from './application/use-cases/transaction-status-poller';
import { APP_CONFIG, AppConfig, loadAppConfig } from './infrastructure/config/app-config';
import { CustomersController } from './infrastructure/http/controllers/customers.controller';
import { DeliveriesController } from './infrastructure/http/controllers/deliveries.controller';
import { PaymentGatewayController } from './infrastructure/http/controllers/payment-gateway.controller';
import { ProductsController } from './infrastructure/http/controllers/products.controller';
import { TransactionsController } from './infrastructure/http/controllers/transactions.controller';
import { HttpPaymentGatewayAdapter } from './infrastructure/payment-gateway/http-payment-gateway.adapter';
import { DynamoDbCustomerRepository } from './infrastructure/persistence/dynamodb/dynamodb-customer.repository';
import { DynamoDbDeliveryRepository } from './infrastructure/persistence/dynamodb/dynamodb-delivery.repository';
import { DynamoDbProductRepository } from './infrastructure/persistence/dynamodb/dynamodb-product.repository';
import { DynamoDbTransactionRepository } from './infrastructure/persistence/dynamodb/dynamodb-transaction.repository';
import { createDocumentClient, tableNames } from './infrastructure/persistence/dynamodb/dynamodb.tables';
import { SystemClock, TimerSleeper, UuidGenerator } from './infrastructure/system/system.adapters';

const READ_POLLER = Symbol('ReadPoller');
const CREATE_POLLER = Symbol('CreatePoller');

const infrastructureProviders: Provider[] = [
  { provide: APP_CONFIG, useFactory: () => loadAppConfig(process.env) },
  {
    provide: DynamoDBDocumentClient,
    inject: [APP_CONFIG],
    useFactory: (config: AppConfig) => createDocumentClient(config.awsRegion, config.dynamoDbEndpoint),
  },
  { provide: CLOCK, useClass: SystemClock },
  { provide: ID_GENERATOR, useClass: UuidGenerator },
  { provide: SLEEPER, useClass: TimerSleeper },
  {
    provide: PRODUCT_REPOSITORY,
    inject: [DynamoDBDocumentClient, APP_CONFIG],
    useFactory: (client: DynamoDBDocumentClient, config: AppConfig) =>
      new DynamoDbProductRepository(client, tableNames(config.tablePrefix).products),
  },
  {
    provide: CUSTOMER_REPOSITORY,
    inject: [DynamoDBDocumentClient, APP_CONFIG],
    useFactory: (client: DynamoDBDocumentClient, config: AppConfig) =>
      new DynamoDbCustomerRepository(client, tableNames(config.tablePrefix).customers),
  },
  {
    provide: DELIVERY_REPOSITORY,
    inject: [DynamoDBDocumentClient, APP_CONFIG],
    useFactory: (client: DynamoDBDocumentClient, config: AppConfig) =>
      new DynamoDbDeliveryRepository(client, tableNames(config.tablePrefix).deliveries),
  },
  {
    provide: TRANSACTION_REPOSITORY,
    inject: [DynamoDBDocumentClient, APP_CONFIG],
    useFactory: (client: DynamoDBDocumentClient, config: AppConfig) =>
      new DynamoDbTransactionRepository(client, tableNames(config.tablePrefix)),
  },
  {
    provide: PAYMENT_GATEWAY,
    inject: [APP_CONFIG],
    useFactory: (config: AppConfig) => new HttpPaymentGatewayAdapter(config.paymentGateway),
  },
];

/** Use cases stay framework-free: they are wired here with plain factories. */
const applicationProviders: Provider[] = [
  {
    provide: GetProductsUseCase,
    inject: [PRODUCT_REPOSITORY],
    useFactory: (products: ProductRepository) => new GetProductsUseCase(products),
  },
  {
    provide: GetProductUseCase,
    inject: [PRODUCT_REPOSITORY],
    useFactory: (products: ProductRepository) => new GetProductUseCase(products),
  },
  {
    provide: GetCheckoutQuoteUseCase,
    inject: [GetProductUseCase, APP_CONFIG],
    useFactory: (getProduct: GetProductUseCase, config: AppConfig) => new GetCheckoutQuoteUseCase(getProduct, config.fees),
  },
  {
    provide: UpsertCustomerUseCase,
    inject: [CUSTOMER_REPOSITORY, ID_GENERATOR, CLOCK],
    useFactory: (customers: CustomerRepository, ids: IdGenerator, clock: Clock) =>
      new UpsertCustomerUseCase(customers, ids, clock),
  },
  {
    provide: GetCustomerUseCase,
    inject: [CUSTOMER_REPOSITORY],
    useFactory: (customers: CustomerRepository) => new GetCustomerUseCase(customers),
  },
  {
    provide: GetDeliveryUseCase,
    inject: [DELIVERY_REPOSITORY],
    useFactory: (deliveries: DeliveryRepository) => new GetDeliveryUseCase(deliveries),
  },
  {
    provide: GetDeliveryByTransactionUseCase,
    inject: [DELIVERY_REPOSITORY],
    useFactory: (deliveries: DeliveryRepository) => new GetDeliveryByTransactionUseCase(deliveries),
  },
  {
    provide: GetAcceptanceTokensUseCase,
    inject: [PAYMENT_GATEWAY],
    useFactory: (gateway: PaymentGatewayPort) => new GetAcceptanceTokensUseCase(gateway),
  },
  {
    provide: GetCardEncryptionKeyUseCase,
    inject: [PAYMENT_GATEWAY],
    useFactory: (gateway: PaymentGatewayPort) => new GetCardEncryptionKeyUseCase(gateway),
  },
  {
    provide: TransactionFinalizer,
    inject: [TRANSACTION_REPOSITORY, ID_GENERATOR, CLOCK],
    useFactory: (transactions: TransactionRepository, ids: IdGenerator, clock: Clock) =>
      new TransactionFinalizer(transactions, ids, clock),
  },
  {
    provide: CREATE_POLLER,
    inject: [PAYMENT_GATEWAY, TransactionFinalizer, SLEEPER, APP_CONFIG],
    useFactory: (gateway: PaymentGatewayPort, finalizer: TransactionFinalizer, sleeper: Sleeper, config: AppConfig) =>
      new TransactionStatusPoller(gateway, finalizer, sleeper, config.polling.onCreate),
  },
  {
    provide: READ_POLLER,
    inject: [PAYMENT_GATEWAY, TransactionFinalizer, SLEEPER, APP_CONFIG],
    useFactory: (gateway: PaymentGatewayPort, finalizer: TransactionFinalizer, sleeper: Sleeper, config: AppConfig) =>
      new TransactionStatusPoller(gateway, finalizer, sleeper, config.polling.onRead),
  },
  {
    provide: CreateTransactionUseCase,
    inject: [
      PRODUCT_REPOSITORY,
      TRANSACTION_REPOSITORY,
      PAYMENT_GATEWAY,
      GetCheckoutQuoteUseCase,
      UpsertCustomerUseCase,
      TransactionFinalizer,
      CREATE_POLLER,
      ID_GENERATOR,
      CLOCK,
    ],
    useFactory: (
      products: ProductRepository,
      transactions: TransactionRepository,
      gateway: PaymentGatewayPort,
      getQuote: GetCheckoutQuoteUseCase,
      upsertCustomer: UpsertCustomerUseCase,
      finalizer: TransactionFinalizer,
      poller: TransactionStatusPoller,
      ids: IdGenerator,
      clock: Clock,
    ) =>
      new CreateTransactionUseCase(
        products,
        transactions,
        gateway,
        getQuote,
        upsertCustomer,
        finalizer,
        poller,
        ids,
        clock,
      ),
  },
  {
    provide: GetTransactionUseCase,
    inject: [TRANSACTION_REPOSITORY, READ_POLLER],
    useFactory: (transactions: TransactionRepository, poller: TransactionStatusPoller) =>
      new GetTransactionUseCase(transactions, poller),
  },
  {
    provide: HandlePaymentEventUseCase,
    inject: [PAYMENT_GATEWAY, TRANSACTION_REPOSITORY, TransactionFinalizer],
    useFactory: (gateway: PaymentGatewayPort, transactions: TransactionRepository, finalizer: TransactionFinalizer) =>
      new HandlePaymentEventUseCase(gateway, transactions, finalizer),
  },
];

@Module({
  imports: [ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }])],
  controllers: [
    ProductsController,
    CustomersController,
    TransactionsController,
    DeliveriesController,
    PaymentGatewayController,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }, ...infrastructureProviders, ...applicationProviders],
})
export class AppModule {}
