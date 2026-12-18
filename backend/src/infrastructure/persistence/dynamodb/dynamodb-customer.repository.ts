import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { CustomerRepository } from '../../../application/ports/customer.repository';
import { Customer } from '../../../domain/customer';
import { CUSTOMER_EMAIL_INDEX } from './dynamodb.tables';

export class DynamoDbCustomerRepository implements CustomerRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async findById(id: string): Promise<Customer | null> {
    const output = await this.client.send(new GetCommand({ TableName: this.tableName, Key: { id } }));
    return (output.Item as Customer | undefined) ?? null;
  }

  async findByEmail(email: string): Promise<Customer | null> {
    const output = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: CUSTOMER_EMAIL_INDEX,
        KeyConditionExpression: 'email = :email',
        ExpressionAttributeValues: { ':email': email },
        Limit: 1,
      }),
    );
    return (output.Items?.[0] as Customer | undefined) ?? null;
  }

  async save(customer: Customer): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.tableName, Item: customer }));
  }
}
