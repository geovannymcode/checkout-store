import { CustomerRepository } from '../../src/application/ports/customer.repository';
import { DeliveryRepository } from '../../src/application/ports/delivery.repository';
import { ProductRepository } from '../../src/application/ports/product.repository';
import { TransactionRepository } from '../../src/application/ports/transaction.repository';
import { Customer } from '../../src/domain/customer';
import { Delivery } from '../../src/domain/delivery';
import { DomainError, domainError } from '../../src/domain/domain-error';
import { Product } from '../../src/domain/product';
import { Transaction } from '../../src/domain/transaction';
import { err, ok, Result } from '../../src/shared/result';

export class InMemoryProductRepository implements ProductRepository {
  readonly items = new Map<string, Product>();

  constructor(products: Product[] = []) {
    products.forEach((product) => this.items.set(product.id, product));
  }

  async findAll(): Promise<Product[]> {
    return [...this.items.values()];
  }

  async findById(id: string): Promise<Product | null> {
    return this.items.get(id) ?? null;
  }

  adjustStock(id: string, delta: number): boolean {
    const product = this.items.get(id);
    if (!product || product.stock + delta < 0) {
      return false;
    }
    this.items.set(id, { ...product, stock: product.stock + delta });
    return true;
  }
}

export class InMemoryCustomerRepository implements CustomerRepository {
  readonly items = new Map<string, Customer>();

  async findById(id: string): Promise<Customer | null> {
    return this.items.get(id) ?? null;
  }

  async findByEmail(email: string): Promise<Customer | null> {
    return [...this.items.values()].find((customer) => customer.email === email) ?? null;
  }

  async save(customer: Customer): Promise<void> {
    this.items.set(customer.id, customer);
  }
}

export class InMemoryDeliveryRepository implements DeliveryRepository {
  readonly items = new Map<string, Delivery>();

  async findById(id: string): Promise<Delivery | null> {
    return this.items.get(id) ?? null;
  }

  async findByTransactionId(transactionId: string): Promise<Delivery | null> {
    return [...this.items.values()].find((delivery) => delivery.transactionId === transactionId) ?? null;
  }
}

/** Mirrors the atomic guarantees of the DynamoDB adapter. */
export class InMemoryTransactionRepository implements TransactionRepository {
  readonly items = new Map<string, Transaction>();

  constructor(
    private readonly products: InMemoryProductRepository,
    private readonly deliveries: InMemoryDeliveryRepository,
  ) {}

  async findById(id: string): Promise<Transaction | null> {
    return this.items.get(id) ?? null;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<Transaction | null> {
    return this.byIdempotencyKey(idempotencyKey);
  }

  /** Check and write happen without yielding, like a single DynamoDB TransactWriteItems call. */
  async createPendingReservingStock(transaction: Transaction): Promise<Result<void, DomainError>> {
    if (this.byIdempotencyKey(transaction.idempotencyKey)) {
      return err(domainError('CONFLICT', 'Idempotency key already used'));
    }
    if (!this.products.adjustStock(transaction.productId, -transaction.quantity)) {
      return err(domainError('OUT_OF_STOCK', 'Not enough stock'));
    }
    this.items.set(transaction.id, transaction);
    return ok(undefined);
  }

  private byIdempotencyKey(idempotencyKey: string): Transaction | null {
    return [...this.items.values()].find((transaction) => transaction.idempotencyKey === idempotencyKey) ?? null;
  }

  async savePendingProgress(transaction: Transaction): Promise<Result<void, DomainError>> {
    if (this.items.get(transaction.id)?.status !== 'PENDING') {
      return err(domainError('CONFLICT', 'Transaction is no longer pending'));
    }
    this.items.set(transaction.id, transaction);
    return ok(undefined);
  }

  async finalize(transaction: Transaction, delivery: Delivery | null): Promise<Result<void, DomainError>> {
    if (this.items.get(transaction.id)?.status !== 'PENDING') {
      return err(domainError('CONFLICT', 'Transaction is no longer pending'));
    }
    this.items.set(transaction.id, transaction);
    if (delivery) {
      this.deliveries.items.set(delivery.id, delivery);
    } else {
      this.products.adjustStock(transaction.productId, transaction.quantity);
    }
    return ok(undefined);
  }
}
