import { CustomerDetails } from '../../domain/customer';
import { DomainError, domainError, notFound } from '../../domain/domain-error';
import { isInStock, Product } from '../../domain/product';
import { ShippingAddress } from '../../domain/shipping-address';
import { createPendingTransaction, isFinalStatus, Transaction } from '../../domain/transaction';
import { err, fromNullable, ok, ResultAsync } from '../../shared/result';
import { PaymentGatewayPort } from '../ports/payment-gateway.port';
import { ProductRepository } from '../ports/product.repository';
import { Clock, IdGenerator } from '../ports/system.ports';
import { TransactionRepository } from '../ports/transaction.repository';
import { UpsertCustomerUseCase } from './customer.use-cases';
import { CHECKOUT_QUANTITY, GetCheckoutQuoteUseCase } from './product.use-cases';
import { TransactionFinalizer } from './transaction-finalizer';
import { TransactionStatusPoller } from './transaction-status-poller';

export interface CardPaymentInput {
  /** Single-use card token created by the client directly against the gateway. */
  readonly cardToken: string;
  readonly installments: number;
  readonly acceptanceToken: string;
  readonly personalDataAuthToken: string;
}

export interface CreateTransactionInput {
  readonly idempotencyKey: string;
  readonly productId: string;
  readonly customer: CustomerDetails;
  readonly shippingAddress: ShippingAddress;
  readonly payment: CardPaymentInput;
}

export interface CreateTransactionOutput {
  readonly transaction: Transaction;
  /** True when the idempotency key was already used and the stored transaction is returned. */
  readonly replayed: boolean;
}

/**
 * Checkout railway: replay check -> stock check -> quote -> customer -> PENDING transaction with
 * stock reserved -> charge through the gateway -> bounded wait for the final status.
 */
export class CreateTransactionUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly transactions: TransactionRepository,
    private readonly gateway: PaymentGatewayPort,
    private readonly getQuote: GetCheckoutQuoteUseCase,
    private readonly upsertCustomer: UpsertCustomerUseCase,
    private readonly finalizer: TransactionFinalizer,
    private readonly poller: TransactionStatusPoller,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  execute(input: CreateTransactionInput): ResultAsync<CreateTransactionOutput, DomainError> {
    return ResultAsync.fromPromise<Transaction | null, DomainError>(
      this.transactions.findByIdempotencyKey(input.idempotencyKey),
    ).andThen((existing) =>
      existing ? ResultAsync.ok({ transaction: existing, replayed: true }) : this.checkout(input),
    );
  }

  private checkout(input: CreateTransactionInput): ResultAsync<CreateTransactionOutput, DomainError> {
    return this.ensureInStock(input.productId)
      .andThen(() => this.getQuote.execute(input.productId))
      .andThen((quote) =>
        this.upsertCustomer.execute(input.customer).map(({ customer }) =>
          createPendingTransaction({
            id: this.ids.generate(),
            idempotencyKey: input.idempotencyKey,
            productId: quote.product.id,
            quantity: quote.quantity,
            customerId: customer.id,
            customerEmail: customer.email,
            amounts: quote.amounts,
            shippingAddress: input.shippingAddress,
            now: this.clock.now(),
          }),
        ),
      )
      .andThen((pending) =>
        this.reserve(pending)
          .andThen((reserved) => this.charge(reserved, input).map((transaction) => ({ transaction, replayed: false })))
          .orElse((error) => this.replayOnIdempotencyConflict(input.idempotencyKey, error)),
      );
  }

  private ensureInStock(productId: string): ResultAsync<Product, DomainError> {
    return ResultAsync.fromPromise<Product | null, DomainError>(this.products.findById(productId))
      .andThen((product) => fromNullable(product, notFound('Product', productId)))
      .andThen((product) =>
        isInStock(product, CHECKOUT_QUANTITY)
          ? ok(product)
          : err(domainError('OUT_OF_STOCK', `Product ${productId} is out of stock`)),
      );
  }

  private reserve(transaction: Transaction): ResultAsync<Transaction, DomainError> {
    return ResultAsync.from(this.transactions.createPendingReservingStock(transaction)).map(() => transaction);
  }

  /** Gateway rejections close the transaction as ERROR (releasing stock) instead of failing the request. */
  private charge(transaction: Transaction, input: CreateTransactionInput): ResultAsync<Transaction, DomainError> {
    return ResultAsync.from(
      this.gateway.createCardPayment({
        reference: transaction.reference,
        amountInCents: transaction.amounts.totalInCents,
        currency: transaction.amounts.currency,
        customerEmail: transaction.customerEmail,
        customerFullName: input.customer.fullName,
        customerPhoneNumber: input.customer.phoneNumber,
        cardToken: input.payment.cardToken,
        installments: input.payment.installments,
        acceptanceToken: input.payment.acceptanceToken,
        personalDataAuthToken: input.payment.personalDataAuthToken,
      }),
    ).fold(
      (snapshot) =>
        this.finalizer
          .apply(transaction, snapshot)
          .andThen((updated) => (isFinalStatus(updated.status) ? ResultAsync.ok(updated) : this.poller.poll(updated))),
      (gatewayError) =>
        this.finalizer.apply(transaction, { status: 'ERROR', statusMessage: gatewayError.message }),
    );
  }

  private replayOnIdempotencyConflict(
    idempotencyKey: string,
    error: DomainError,
  ): ResultAsync<CreateTransactionOutput, DomainError> {
    if (error.code !== 'CONFLICT') {
      return ResultAsync.err(error);
    }
    return ResultAsync.fromPromise<Transaction | null, DomainError>(
      this.transactions.findByIdempotencyKey(idempotencyKey),
    ).andThen((existing) =>
      existing ? ok({ transaction: existing, replayed: true }) : err<DomainError, CreateTransactionOutput>(error),
    );
  }
}
