import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { DeliveryRepository } from '../../../application/ports/delivery.repository';
import { Delivery } from '../../../domain/delivery';
import { DELIVERY_TRANSACTION_INDEX } from './dynamodb.tables';

export class DynamoDbDeliveryRepository implements DeliveryRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async findById(id: string): Promise<Delivery | null> {
    const output = await this.client.send(new GetCommand({ TableName: this.tableName, Key: { id } }));
    return (output.Item as Delivery | undefined) ?? null;
  }

  async findByTransactionId(transactionId: string): Promise<Delivery | null> {
    const output = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: DELIVERY_TRANSACTION_INDEX,
        KeyConditionExpression: 'transactionId = :transactionId',
        ExpressionAttributeValues: { ':transactionId': transactionId },
        Limit: 1,
      }),
    );
    return (output.Items?.[0] as Delivery | undefined) ?? null;
  }
}
