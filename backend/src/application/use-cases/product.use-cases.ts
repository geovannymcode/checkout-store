import { calculateCheckoutAmounts, CheckoutAmounts, CheckoutFees } from '../../domain/checkout-amounts';
import { DomainError, notFound } from '../../domain/domain-error';
import { Product } from '../../domain/product';
import { fromNullable, ResultAsync } from '../../shared/result';
import { ProductRepository } from '../ports/product.repository';

/** The store sells one unit per checkout. */
export const CHECKOUT_QUANTITY = 1;

export interface CheckoutQuote {
  readonly product: Product;
  readonly quantity: number;
  readonly amounts: CheckoutAmounts;
}

export class GetProductsUseCase {
  constructor(private readonly products: ProductRepository) {}

  execute(): ResultAsync<Product[], never> {
    return ResultAsync.fromPromise(this.products.findAll());
  }
}

export class GetProductUseCase {
  constructor(private readonly products: ProductRepository) {}

  execute(productId: string): ResultAsync<Product, DomainError> {
    return ResultAsync.fromPromise<Product | null, DomainError>(this.products.findById(productId)).andThen(
      (product) => fromNullable(product, notFound('Product', productId)),
    );
  }
}

export class GetCheckoutQuoteUseCase {
  constructor(
    private readonly getProduct: GetProductUseCase,
    private readonly fees: CheckoutFees,
  ) {}

  execute(productId: string): ResultAsync<CheckoutQuote, DomainError> {
    return this.getProduct
      .execute(productId)
      .andThen((product) =>
        calculateCheckoutAmounts(product.priceInCents, CHECKOUT_QUANTITY, this.fees).map((amounts) => ({
          product,
          quantity: CHECKOUT_QUANTITY,
          amounts,
        })),
      );
  }
}
