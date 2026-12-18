import { DynamoDBDocumentClient, GetCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ProductRepository } from '../../../application/ports/product.repository';
import { Product } from '../../../domain/product';

export class DynamoDbProductRepository implements ProductRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  /** The catalog is a handful of seeded items, so a scan is acceptable here. */
  async findAll(): Promise<Product[]> {
    const output = await this.client.send(new ScanCommand({ TableName: this.tableName }));
    return ((output.Items ?? []) as Product[]).sort((left, right) => left.name.localeCompare(right.name));
  }

  async findById(id: string): Promise<Product | null> {
    const output = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: { id }, ConsistentRead: true }),
    );
    return (output.Item as Product | undefined) ?? null;
  }
}
