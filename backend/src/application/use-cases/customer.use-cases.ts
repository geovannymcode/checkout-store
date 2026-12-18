import { Customer, CustomerDetails, normalizeEmail } from '../../domain/customer';
import { DomainError, notFound } from '../../domain/domain-error';
import { fromNullable, ResultAsync } from '../../shared/result';
import { CustomerRepository } from '../ports/customer.repository';
import { Clock, IdGenerator } from '../ports/system.ports';

export interface UpsertCustomerResult {
  readonly customer: Customer;
  readonly created: boolean;
}

/** Customers are identified by email: a returning buyer keeps the same id. */
export class UpsertCustomerUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  execute(details: CustomerDetails): ResultAsync<UpsertCustomerResult, never> {
    const email = normalizeEmail(details.email);
    return ResultAsync.fromPromise(this.customers.findByEmail(email)).map(async (existing) => {
      const now = this.clock.now();
      const customer: Customer = existing
        ? { ...existing, fullName: details.fullName.trim(), phoneNumber: details.phoneNumber, updatedAt: now }
        : {
            id: this.ids.generate(),
            email,
            fullName: details.fullName.trim(),
            phoneNumber: details.phoneNumber,
            createdAt: now,
            updatedAt: now,
          };
      await this.customers.save(customer);
      return { customer, created: existing === null };
    });
  }
}

export class GetCustomerUseCase {
  constructor(private readonly customers: CustomerRepository) {}

  execute(customerId: string): ResultAsync<Customer, DomainError> {
    return ResultAsync.fromPromise<Customer | null, DomainError>(this.customers.findById(customerId)).andThen(
      (customer) => fromNullable(customer, notFound('Customer', customerId)),
    );
  }
}
