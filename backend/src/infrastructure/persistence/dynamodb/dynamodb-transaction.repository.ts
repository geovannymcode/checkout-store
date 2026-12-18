import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
  TransactWriteCommandInput,
} from '@aws-sdk/lib-dynamodb';
import { TransactionRepository } from '../../../application/ports/transaction.repository';
import { Delivery } from '../../../domain/delivery';
import { DomainError, domainError } from '../../../domain/domain-error';
import { Transaction } from '../../../domain/transaction';
import { err, ok, Result } from '../../../shared/result';
import { TableNames } from './dynamodb.tables';

type TransactItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

const CONDITION_FAILED = 'ConditionalCheckFailed';
const NO_LONGER_PENDING = domainError('CONFLICT', 'Transaction is no longer pending');

/**
 * Stock, idempotency and status changes are written with DynamoDB transactions and condition
 * expressions, so concurrent checkouts can never oversell or double charge.
 */
export class DynamoDbTransactionRepository implements TransactionRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tables: TableNames,
  ) {}

  async findById(id: string): Promise<Transaction | null> {
    const output = await this.client.send(
      new GetCommand({ TableName: this.tables.transactions, Key: { id }, ConsistentRead: true }),
    );
    return (output.Item as Transaction | undefined) ?? null;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<Transaction | null> {
    const output = await this.client.send(
      new GetCommand({ TableName: this.tables.idempotencyKeys, Key: { idempotencyKey }, ConsistentRead: true }),
    );
    const transactionId = output.Item?.transactionId as string | undefined;
    return transactionId ? this.findById(transactionId) : null;
  }

  async createPendingReservingStock(transaction: Transaction): Promise<Result<void, DomainError>> {
    const items: TransactItem[] = [
      {
        Update: {
          TableName: this.tables.products,
          Key: { id: transaction.productId },
          UpdateExpression: 'SET stock = stock - :quantity',
          ConditionExpression: 'attribute_exists(id) AND stock >= :quantity',
          ExpressionAttributeValues: { ':quantity': transaction.quantity },
        },
      },
      {
        Put: {
          TableName: this.tables.idempotencyKeys,
          Item: {
            idempotencyKey: transaction.idempotencyKey,
            transactionId: transaction.id,
            createdAt: transaction.createdAt,
          },
          ConditionExpression: 'attribute_not_exists(idempotencyKey)',
        },
      },
      {
        Put: {
          TableName: this.tables.transactions,
          Item: transaction,
          ConditionExpression: 'attribute_not_exists(id)',
        },
      },
    ];
    return this.transactWrite(items, (failedIndex) =>
      failedIndex === 0
        ? domainError('OUT_OF_STOCK', `Product ${transaction.productId} is out of stock`)
        : domainError('CONFLICT', 'Idempotency key was already used'),
    );
  }

  async savePendingProgress(transaction: Transaction): Promise<Result<void, DomainError>> {
    try {
      await this.client.send(new PutCommand(this.putIfPending(transaction)));
      return ok(undefined);
    } catch (error) {
      if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
        return err(NO_LONGER_PENDING);
      }
      throw error;
    }
  }

  async finalize(transaction: Transaction, delivery: Delivery | null): Promise<Result<void, DomainError>> {
    const sideEffect: TransactItem = delivery
      ? {
          Put: {
            TableName: this.tables.deliveries,
            Item: delivery,
            ConditionExpression: 'attribute_not_exists(id)',
          },
        }
      : {
          Update: {
            TableName: this.tables.products,
            Key: { id: transaction.productId },
            UpdateExpression: 'SET stock = stock + :quantity',
            ConditionExpression: 'attribute_exists(id)',
            ExpressionAttributeValues: { ':quantity': transaction.quantity },
          },
        };
    return this.transactWrite([{ Put: this.putIfPending(transaction) }, sideEffect], () => NO_LONGER_PENDING);
  }

  private putIfPending(transaction: Transaction) {
    return {
      TableName: this.tables.transactions,
      Item: transaction,
      ConditionExpression: '#status = :pending',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':pending': 'PENDING' },
    };
  }

  private async transactWrite(
    items: TransactItem[],
    errorForFailedCondition: (failedIndex: number) => DomainError,
  ): Promise<Result<void, DomainError>> {
    try {
      await this.client.send(new TransactWriteCommand({ TransactItems: items }));
      return ok(undefined);
    } catch (error) {
      const failedIndex = conditionFailureIndex(error);
      if (failedIndex === null) {
        throw error;
      }
      return err(errorForFailedCondition(failedIndex));
    }
  }
}

const conditionFailureIndex = (error: unknown): number | null => {
  if (!(error instanceof TransactionCanceledException)) {
    return null;
  }
  const index = (error.CancellationReasons ?? []).findIndex((reason) => reason.Code === CONDITION_FAILED);
  return index >= 0 ? index : null;
};
