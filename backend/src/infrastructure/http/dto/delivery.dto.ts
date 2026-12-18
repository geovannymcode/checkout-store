import { ApiProperty } from '@nestjs/swagger';
import { Delivery } from '../../../domain/delivery';
import { ShippingAddressRequest } from './transaction.dto';

export class DeliveryResponse {
  @ApiProperty() id!: string;
  @ApiProperty() transactionId!: string;
  @ApiProperty() customerId!: string;
  @ApiProperty() productId!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty({ type: ShippingAddressRequest }) shippingAddress!: ShippingAddressRequest;
  @ApiProperty({ enum: ['PREPARING'] }) status!: string;
  @ApiProperty() createdAt!: string;

  static from(delivery: Delivery): DeliveryResponse {
    return Object.assign(new DeliveryResponse(), delivery);
  }
}
