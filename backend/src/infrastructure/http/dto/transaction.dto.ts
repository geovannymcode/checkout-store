import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  Equals,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  CreateTransactionInput,
  CreateTransactionOutput,
} from '../../../application/use-cases/create-transaction.use-case';
import type { Transaction, TransactionStatus } from '../../../domain/transaction';
import { COLOMBIAN_MOBILE, CustomerRequest } from './customer.dto';
import { Trim } from './transformers';
import { AmountsResponse } from './product.dto';

export class ShippingAddressRequest {
  @ApiProperty({ example: 'Calle 80 # 45-10' })
  @Trim()
  @IsString()
  @Length(5, 120)
  addressLine1!: string;

  @ApiPropertyOptional({ example: 'Apto 302' })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  addressLine2?: string;

  @ApiProperty({ example: 'Barranquilla' })
  @Trim()
  @IsString()
  @Length(2, 60)
  city!: string;

  @ApiProperty({ example: 'Atlántico' })
  @Trim()
  @IsString()
  @Length(2, 60)
  region!: string;

  @ApiProperty({ example: 'CO', enum: ['CO'] })
  @Equals('CO')
  country!: 'CO';

  @ApiPropertyOptional({ example: '080001' })
  @Trim()
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'postalCode must have 6 digits' })
  postalCode?: string;

  @ApiProperty({ example: 'Ana Pérez' })
  @Trim()
  @IsString()
  @Length(3, 80)
  recipientName!: string;

  @ApiProperty({ example: '3001234567' })
  @Trim()
  @Matches(COLOMBIAN_MOBILE, { message: 'phoneNumber must be a 10 digit Colombian mobile number' })
  phoneNumber!: string;
}

export class CardPaymentRequest {
  @ApiProperty({ description: 'Card token created by the client directly with the payment gateway' })
  @IsString()
  @Length(5, 100)
  @Matches(/^tok_[A-Za-z0-9_-]+$/, { message: 'cardToken must be a gateway card token' })
  cardToken!: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 36 })
  @IsInt()
  @Min(1)
  @Max(36)
  installments!: number;

  @ApiProperty({ description: 'Accepted end user policy token' })
  @IsString()
  @Length(10, 2048)
  acceptanceToken!: string;

  @ApiProperty({ description: 'Accepted personal data authorization token' })
  @IsString()
  @Length(10, 2048)
  personalDataAuthToken!: string;
}

export class CreateTransactionRequest {
  @ApiProperty({ example: '6f1c2f9a-1b7e-4f0e-9a51-3f3c1d2b7a10' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ type: CustomerRequest })
  @ValidateNested()
  @Type(() => CustomerRequest)
  customer!: CustomerRequest;

  @ApiProperty({ type: ShippingAddressRequest })
  @ValidateNested()
  @Type(() => ShippingAddressRequest)
  shippingAddress!: ShippingAddressRequest;

  @ApiProperty({ type: CardPaymentRequest })
  @ValidateNested()
  @Type(() => CardPaymentRequest)
  payment!: CardPaymentRequest;

  /** Maps the validated request to a plain command; DTO instances never reach the core. */
  toInput(idempotencyKey: string): CreateTransactionInput {
    const { customer, shippingAddress: address, payment } = this;
    return {
      idempotencyKey,
      productId: this.productId,
      customer: { email: customer.email, fullName: customer.fullName, phoneNumber: customer.phoneNumber },
      shippingAddress: {
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        city: address.city,
        region: address.region,
        country: address.country,
        postalCode: address.postalCode,
        recipientName: address.recipientName,
        phoneNumber: address.phoneNumber,
      },
      payment: {
        cardToken: payment.cardToken,
        installments: payment.installments,
        acceptanceToken: payment.acceptanceToken,
        personalDataAuthToken: payment.personalDataAuthToken,
      },
    };
  }
}

export class TransactionLookupQuery {
  @ApiProperty({ description: 'Idempotency-Key used when the transaction was created' })
  @IsUUID()
  idempotencyKey!: string;
}

export class CardSummaryResponse {
  @ApiProperty({ example: 'VISA' }) brand!: string;
  @ApiProperty({ example: '4242' }) lastFour!: string;
}

export class TransactionResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'Reference sent to the payment gateway' }) reference!: string;
  @ApiProperty({ enum: ['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] }) status!: TransactionStatus;
  @ApiPropertyOptional() statusMessage?: string;
  @ApiProperty() productId!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty() customerId!: string;
  @ApiProperty({ type: AmountsResponse }) amounts!: AmountsResponse;
  @ApiPropertyOptional({ type: CardSummaryResponse }) card?: CardSummaryResponse;
  @ApiPropertyOptional() gatewayTransactionId?: string;
  @ApiPropertyOptional() deliveryId?: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;

  static from(transaction: Transaction): TransactionResponse {
    return Object.assign(new TransactionResponse(), {
      id: transaction.id,
      reference: transaction.reference,
      status: transaction.status,
      statusMessage: transaction.statusMessage,
      productId: transaction.productId,
      quantity: transaction.quantity,
      customerId: transaction.customerId,
      amounts: transaction.amounts,
      card: transaction.card,
      gatewayTransactionId: transaction.gatewayTransactionId,
      deliveryId: transaction.deliveryId,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
    });
  }

  static fromOutput(output: CreateTransactionOutput): TransactionResponse {
    return TransactionResponse.from(output.transaction);
  }
}
