import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { aProduct, aShippingAddress } from '../../../../test/fixtures';
import { Delivery } from '../../../domain/delivery';
import { createPendingTransaction, Transaction } from '../../../domain/transaction';
import { DynamoDbCustomerRepository } from './dynamodb-customer.repository';
import { DynamoDbDeliveryRepository } from './dynamodb-delivery.repository';
import { DynamoDbProductRepository } from './dynamodb-product.repository';
import { DynamoDbTransactionRepository } from './dynamodb-transaction.repository';
import { createDocumentClient, tableNames } from './dynamodb.tables';

const tables = tableNames('test');

const mockClient = () => {
  const send = jest.fn();
  return { client: { send } as unknown as DynamoDBDocumentClient, send };
};

const canceled = (codes: string[]) =>
  new TransactionCanceledException({
    message: 'Transaction cancelled',
    $metadata: {},
    CancellationReasons: codes.map((Code) => ({ Code })),
  });

const conditionalFailure = () => Object.assign(new Error('failed'), { name: 'ConditionalCheckFailedException' });

const transaction: Transaction = createPendingTransaction({
  id: 'tx-1',
  idempotencyKey: 'idem-1',
  productId: 'prod-1',
  quantity: 1,
  customerId: 'cus-1',
  customerEmail: 'ana@example.com',
  amounts: { productAmountInCents: 1, baseFeeInCents: 0, deliveryFeeInCents: 0, totalInCents: 1, currency: 'COP' },
  shippingAddress: aShippingAddress(),
  now: '2026-01-01T00:00:00.000Z',
});

describe('dynamodb tables', () => {
  it('should_prefix_table_names_and_build_a_document_client', () => {
    expect(tables).toEqual({
      products: 'test-products',
      customers: 'test-customers',
      transactions: 'test-transactions',
      deliveries: 'test-deliveries',
      idempotencyKeys: 'test-idempotency-keys',
    });
    expect(createDocumentClient('us-east-2', 'http://localhost:8000')).toBeInstanceOf(DynamoDBDocumentClient);
  });
});

describe('DynamoDbProductRepository', () => {
  it('should_return_products_sorted_by_name', async () => {
    const { client, send } = mockClient();
    send.mockResolvedValue({ Items: [aProduct({ name: 'Zeta' }), aProduct({ name: 'Alfa' })] });

    const products = await new DynamoDbProductRepository(client, tables.products).findAll();

    expect(products.map((product) => product.name)).toEqual(['Alfa', 'Zeta']);
    expect(send.mock.calls[0][0]).toBeInstanceOf(ScanCommand);
  });

  it('should_handle_empty_tables_and_missing_items', async () => {
    const { client, send } = mockClient();
    send.mockResolvedValue({});
    const repository = new DynamoDbProductRepository(client, tables.products);

    expect(await repository.findAll()).toEqual([]);
    expect(await repository.findById('missing')).toBeNull();
  });

  it('should_read_a_product_with_strong_consistency', async () => {
    const { client, send } = mockClient();
    send.mockResolvedValue({ Item: aProduct() });

    await new DynamoDbProductRepository(client, tables.products).findById('prod-1');

    const command = send.mock.calls[0][0] as GetCommand;
    expect(command.input).toEqual({ TableName: 'test-products', Key: { id: 'prod-1' }, ConsistentRead: true });
  });
});

describe('DynamoDbCustomerRepository', () => {
  const customer = {
    id: 'cus-1',
    email: 'ana@example.com',
    fullName: 'Ana',
    phoneNumber: '3001234567',
    createdAt: 'now',
    updatedAt: 'now',
  };

  it('should_find_customers_by_id_and_by_email_index', async () => {
    const { client, send } = mockClient();
    send.mockResolvedValueOnce({ Item: customer }).mockResolvedValueOnce({ Items: [customer] });
    const repository = new DynamoDbCustomerRepository(client, tables.customers);

    expect(await repository.findById('cus-1')).toEqual(customer);
    expect(await repository.findByEmail('ana@example.com')).toEqual(customer);
    expect((send.mock.calls[1][0] as QueryCommand).input).toMatchObject({
      IndexName: 'email-index',
      ExpressionAttributeValues: { ':email': 'ana@example.com' },
    });
  });

  it('should_return_null_when_customers_are_missing', async () => {
    const { client, send } = mockClient();
    send.mockResolvedValue({});
    const repository = new DynamoDbCustomerRepository(client, tables.customers);

    expect(await repository.findById('x')).toBeNull();
    expect(await repository.findByEmail('x@example.com')).toBeNull();
  });

  it('should_save_customers', async () => {
    const { client, send } = mockClient();
    send.mockResolvedValue({});
    await new DynamoDbCustomerRepository(client, tables.customers).save(customer);
    expect((send.mock.calls[0][0] as PutCommand).input).toEqual({ TableName: 'test-customers', Item: customer });
  });
});

describe('DynamoDbDeliveryRepository', () => {
  it('should_find_deliveries_by_id_and_transaction', async () => {
    const { client, send } = mockClient();
    const delivery = { id: 'del-1', transactionId: 'tx-1' };
    send.mockResolvedValueOnce({ Item: delivery }).mockResolvedValueOnce({ Items: [delivery] }).mockResolvedValue({});
    const repository = new DynamoDbDeliveryRepository(client, tables.deliveries);

    expect(await repository.findById('del-1')).toEqual(delivery);
    expect(await repository.findByTransactionId('tx-1')).toEqual(delivery);
    expect((send.mock.calls[1][0] as QueryCommand).input.IndexName).toBe('transactionId-index');
    expect(await repository.findById('missing')).toBeNull();
    expect(await repository.findByTransactionId('missing')).toBeNull();
  });
});

describe('DynamoDbTransactionRepository', () => {
  const setup = () => {
    const { client, send } = mockClient();
    return { send, repository: new DynamoDbTransactionRepository(client, tables) };
  };

  it('should_resolve_transactions_through_the_idempotency_table', async () => {
    const { send, repository } = setup();
    send.mockResolvedValueOnce({ Item: { idempotencyKey: 'idem-1', transactionId: 'tx-1' } });
    send.mockResolvedValueOnce({ Item: transaction });

    expect(await repository.findByIdempotencyKey('idem-1')).toEqual(transaction);
    send.mockResolvedValueOnce({});
    expect(await repository.findByIdempotencyKey('unused')).toBeNull();
    send.mockResolvedValueOnce({});
    expect(await repository.findById('missing')).toBeNull();
  });

  it('should_reserve_stock_claim_the_key_and_store_the_transaction_atomically', async () => {
    const { send, repository } = setup();
    send.mockResolvedValue({});

    const result = await repository.createPendingReservingStock(transaction);

    expect(result.isOk()).toBe(true);
    const command = send.mock.calls[0][0] as TransactWriteCommand;
    const items = command.input.TransactItems ?? [];
    expect(items[0].Update).toMatchObject({
      TableName: 'test-products',
      ConditionExpression: 'attribute_exists(id) AND stock >= :quantity',
    });
    expect(items[1].Put).toMatchObject({
      TableName: 'test-idempotency-keys',
      ConditionExpression: 'attribute_not_exists(idempotencyKey)',
    });
    expect(items[2].Put).toMatchObject({ TableName: 'test-transactions', Item: transaction });
  });

  it.each([
    [['ConditionalCheckFailed', 'None', 'None'], 'OUT_OF_STOCK'],
    [['None', 'ConditionalCheckFailed', 'None'], 'CONFLICT'],
  ])('should_map_cancellation_%j_to_%s', async (codes, expected) => {
    const { send, repository } = setup();
    send.mockRejectedValue(canceled(codes));

    const result = await repository.createPendingReservingStock(transaction);

    expect(result.isErr() && result.error.code).toBe(expected);
  });

  it('should_rethrow_infrastructure_failures', async () => {
    const { send, repository } = setup();
    send.mockRejectedValueOnce(new Error('network down')).mockRejectedValueOnce(canceled(['ThrottlingError']));

    await expect(repository.createPendingReservingStock(transaction)).rejects.toThrow('network down');
    await expect(repository.createPendingReservingStock(transaction)).rejects.toBeInstanceOf(
      TransactionCanceledException,
    );
  });

  it('should_save_progress_only_while_pending', async () => {
    const { send, repository } = setup();
    send.mockResolvedValueOnce({}).mockRejectedValueOnce(conditionalFailure()).mockRejectedValueOnce(new Error('boom'));

    expect((await repository.savePendingProgress(transaction)).isOk()).toBe(true);
    expect((send.mock.calls[0][0] as PutCommand).input.ConditionExpression).toBe('#status = :pending');
    const conflict = await repository.savePendingProgress(transaction);
    expect(conflict.isErr() && conflict.error.code).toBe('CONFLICT');
    await expect(repository.savePendingProgress(transaction)).rejects.toThrow('boom');
  });

  it('should_store_the_delivery_when_finalizing_an_approved_transaction', async () => {
    const { send, repository } = setup();
    send.mockResolvedValue({});
    const delivery = { id: 'del-1' } as Delivery;

    await repository.finalize({ ...transaction, status: 'APPROVED' }, delivery);

    const items = (send.mock.calls[0][0] as TransactWriteCommand).input.TransactItems ?? [];
    expect(items[0].Put?.ConditionExpression).toBe('#status = :pending');
    expect(items[1].Put).toMatchObject({ TableName: 'test-deliveries', Item: delivery });
  });

  it('should_release_stock_when_finalizing_a_failed_transaction', async () => {
    const { send, repository } = setup();
    send.mockResolvedValueOnce({}).mockRejectedValueOnce(canceled(['ConditionalCheckFailed', 'None']));

    await repository.finalize({ ...transaction, status: 'DECLINED' }, null);
    const items = (send.mock.calls[0][0] as TransactWriteCommand).input.TransactItems ?? [];
    expect(items[1].Update).toMatchObject({ TableName: 'test-products', UpdateExpression: 'SET stock = stock + :quantity' });

    const conflict = await repository.finalize({ ...transaction, status: 'DECLINED' }, null);
    expect(conflict.isErr() && conflict.error.code).toBe('CONFLICT');
  });
});
