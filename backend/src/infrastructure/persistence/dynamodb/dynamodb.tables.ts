import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export const CUSTOMER_EMAIL_INDEX = 'email-index';
export const DELIVERY_TRANSACTION_INDEX = 'transactionId-index';

export interface TableNames {
  readonly products: string;
  readonly customers: string;
  readonly transactions: string;
  readonly deliveries: string;
  readonly idempotencyKeys: string;
}

export const tableNames = (prefix: string): TableNames => ({
  products: `${prefix}-products`,
  customers: `${prefix}-customers`,
  transactions: `${prefix}-transactions`,
  deliveries: `${prefix}-deliveries`,
  idempotencyKeys: `${prefix}-idempotency-keys`,
});

export const createDocumentClient = (region: string, endpoint?: string): DynamoDBDocumentClient =>
  DynamoDBDocumentClient.from(new DynamoDBClient({ region, endpoint }), {
    marshallOptions: { removeUndefinedValues: true },
  });
