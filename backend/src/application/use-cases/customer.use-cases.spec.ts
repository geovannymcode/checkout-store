import { buildCheckout } from '../../../test/fixtures';
import { GetCustomerUseCase } from './customer.use-cases';

const details = { email: ' Ana@Example.com', fullName: ' Ana Perez ', phoneNumber: '3001234567' };

describe('Customer use cases', () => {
  it('should_create_a_customer_with_normalized_email', async () => {
    const { upsertCustomer } = buildCheckout();
    const result = await upsertCustomer.execute(details);

    expect(result.isOk() && result.value).toMatchObject({
      created: true,
      customer: { email: 'ana@example.com', fullName: 'Ana Perez' },
    });
  });

  it('should_update_an_existing_customer_found_by_email', async () => {
    const { upsertCustomer, clock } = buildCheckout();
    const first = await upsertCustomer.execute(details);
    clock.set('2026-02-01T00:00:00.000Z');
    const second = await upsertCustomer.execute({ ...details, phoneNumber: '3119876543' });

    expect(first.isOk() && second.isOk()).toBe(true);
    if (first.isOk() && second.isOk()) {
      expect(second.value.created).toBe(false);
      expect(second.value.customer.id).toBe(first.value.customer.id);
      expect(second.value.customer.phoneNumber).toBe('3119876543');
      expect(second.value.customer.updatedAt).toBe('2026-02-01T00:00:00.000Z');
    }
  });

  it('should_get_a_customer_by_id_or_fail_with_not_found', async () => {
    const { upsertCustomer, customerRepository } = buildCheckout();
    const created = await upsertCustomer.execute(details);
    const getCustomer = new GetCustomerUseCase(customerRepository);

    const id = created.isOk() ? created.value.customer.id : '';
    expect((await getCustomer.execute(id)).isOk()).toBe(true);
    const missing = await getCustomer.execute('missing');
    expect(missing.isErr() && missing.error.code).toBe('NOT_FOUND');
  });
});
