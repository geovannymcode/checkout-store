import {
  CreateTableCommand,
  CreateTableCommandInput,
  DynamoDBClient,
  ListTablesCommand,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import {
  CUSTOMER_EMAIL_INDEX,
  DELIVERY_TRANSACTION_INDEX,
  tableNames,
} from '../src/infrastructure/persistence/dynamodb/dynamodb.tables';
import { SEED_PRODUCTS } from './seed-data';

/**
 * Creates the tables on DynamoDB Local (on AWS, Terraform owns them) and seeds the products.
 * Seeding only inserts missing products, so it never resets stock.
 */
const run = async (): Promise<void> => {
  const region = process.env.AWS_REGION ?? 'us-east-1';
  const endpoint = process.env.DYNAMODB_ENDPOINT || undefined;
  const prefix = process.env.DYNAMODB_TABLE_PREFIX;
  if (!prefix) {
    throw new Error('DYNAMODB_TABLE_PREFIX is required');
  }
  const tables = tableNames(prefix);
  const client = new DynamoDBClient({ region, endpoint });

  if (endpoint) {
    const { TableNames: existing = [] } = await client.send(new ListTablesCommand({}));
    for (const definition of tableDefinitions(tables)) {
      if (!existing.includes(definition.TableName!)) {
        await client.send(new CreateTableCommand(definition));
        await waitUntilTableExists({ client, maxWaitTime: 30 }, { TableName: definition.TableName });
        process.stdout.write(`created ${definition.TableName}\n`);
      }
    }
  }

  const documents = DynamoDBDocumentClient.from(client);
  for (const product of SEED_PRODUCTS) {
    try {
      await documents.send(
        new PutCommand({ TableName: tables.products, Item: product, ConditionExpression: 'attribute_not_exists(id)' }),
      );
      process.stdout.write(`seeded ${product.name}\n`);
    } catch (error) {
      if (!(error instanceof Error && error.name === 'ConditionalCheckFailedException')) {
        throw error;
      }
    }
  }
};

const byHashKey = (TableName: string, key: string): CreateTableCommandInput => ({
  TableName,
  BillingMode: 'PAY_PER_REQUEST',
  AttributeDefinitions: [{ AttributeName: key, AttributeType: 'S' }],
  KeySchema: [{ AttributeName: key, KeyType: 'HASH' }],
});

const withIndex = (definition: CreateTableCommandInput, indexName: string, key: string): CreateTableCommandInput => ({
  ...definition,
  AttributeDefinitions: [...(definition.AttributeDefinitions ?? []), { AttributeName: key, AttributeType: 'S' }],
  GlobalSecondaryIndexes: [
    { IndexName: indexName, KeySchema: [{ AttributeName: key, KeyType: 'HASH' }], Projection: { ProjectionType: 'ALL' } },
  ],
});

const tableDefinitions = (tables: ReturnType<typeof tableNames>): CreateTableCommandInput[] => [
  byHashKey(tables.products, 'id'),
  withIndex(byHashKey(tables.customers, 'id'), CUSTOMER_EMAIL_INDEX, 'email'),
  byHashKey(tables.transactions, 'id'),
  withIndex(byHashKey(tables.deliveries, 'id'), DELIVERY_TRANSACTION_INDEX, 'transactionId'),
  byHashKey(tables.idempotencyKeys, 'idempotencyKey'),
];

run().catch((error: unknown) => {
  process.stderr.write(`setup failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
