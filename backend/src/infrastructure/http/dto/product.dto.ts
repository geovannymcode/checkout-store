import { ApiProperty } from '@nestjs/swagger';
import { CheckoutQuote } from '../../../application/use-cases/product.use-cases';
import { Product } from '../../../domain/product';

export class ProductResponse {
  @ApiProperty({ example: '6f1c2f9a-1b7e-4f0e-9a51-3f3c1d2b7a10' }) id!: string;
  @ApiProperty({ example: 'Audífonos inalámbricos Aurora' }) name!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ example: 24990000, description: 'Unit price in cents' }) priceInCents!: number;
  @ApiProperty({ example: 'COP' }) currency!: string;
  @ApiProperty({ example: 8 }) stock!: number;
  @ApiProperty({ example: '/images/products/aurora-headphones.svg' }) imageUrl!: string;

  static from(product: Product): ProductResponse {
    return Object.assign(new ProductResponse(), product);
  }
}

export class AmountsResponse {
  @ApiProperty({ example: 24990000 }) productAmountInCents!: number;
  @ApiProperty({ example: 300000 }) baseFeeInCents!: number;
  @ApiProperty({ example: 1000000 }) deliveryFeeInCents!: number;
  @ApiProperty({ example: 26290000 }) totalInCents!: number;
  @ApiProperty({ example: 'COP' }) currency!: string;
}

export class QuoteResponse {
  @ApiProperty({ type: ProductResponse }) product!: ProductResponse;
  @ApiProperty({ example: 1 }) quantity!: number;
  @ApiProperty({ type: AmountsResponse }) amounts!: AmountsResponse;

  static from(quote: CheckoutQuote): QuoteResponse {
    return Object.assign(new QuoteResponse(), {
      product: ProductResponse.from(quote.product),
      quantity: quote.quantity,
      amounts: quote.amounts,
    });
  }
}
