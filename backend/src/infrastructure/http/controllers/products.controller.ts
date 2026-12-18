import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  GetCheckoutQuoteUseCase,
  GetProductsUseCase,
  GetProductUseCase,
} from '../../../application/use-cases/product.use-cases';
import { unwrapOrThrow } from '../domain-error.mapper';
import { ProductResponse, QuoteResponse } from '../dto/product.dto';

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly getProducts: GetProductsUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly getQuote: GetCheckoutQuoteUseCase,
  ) {}

  @Get()
  @ApiOkResponse({ type: [ProductResponse], description: 'Products with their available stock' })
  async list(): Promise<ProductResponse[]> {
    const products = await unwrapOrThrow(this.getProducts.execute());
    return products.map(ProductResponse.from);
  }

  @Get(':id')
  @ApiOkResponse({ type: ProductResponse })
  @ApiNotFoundResponse()
  async findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<ProductResponse> {
    return ProductResponse.from(await unwrapOrThrow(this.getProduct.execute(id)));
  }

  @Get(':id/quote')
  @ApiOkResponse({ type: QuoteResponse, description: 'Product amount plus base fee and delivery fee, in cents' })
  @ApiNotFoundResponse()
  async quote(@Param('id', new ParseUUIDPipe()) id: string): Promise<QuoteResponse> {
    return QuoteResponse.from(await unwrapOrThrow(this.getQuote.execute(id)));
  }
}
