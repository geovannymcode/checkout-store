import { aProduct, buildCheckout } from '../../../test/fixtures';
import { GetProductsUseCase } from './product.use-cases';

describe('Product use cases', () => {
  it('should_list_products', async () => {
    const { productRepository } = buildCheckout([aProduct(), aProduct({ id: 'prod-2' })]);
    const result = await new GetProductsUseCase(productRepository).execute();
    expect(result.isOk() && result.value.map((product) => product.id)).toEqual(['prod-1', 'prod-2']);
  });

  it('should_return_a_product_by_id', async () => {
    const { getProduct } = buildCheckout();
    const result = await getProduct.execute('prod-1');
    expect(result.isOk() && result.value.name).toBe('Wireless Headphones');
  });

  it('should_fail_with_not_found_for_unknown_products', async () => {
    const { getProduct } = buildCheckout();
    const result = await getProduct.execute('missing');
    expect(result.isErr() && result.error.code).toBe('NOT_FOUND');
  });

  it('should_quote_product_amount_plus_fees', async () => {
    const { getQuote } = buildCheckout();
    const result = await getQuote.execute('prod-1');
    expect(result.isOk() && result.value).toMatchObject({
      quantity: 1,
      amounts: { productAmountInCents: 25_000_000, totalInCents: 26_300_000 },
    });
  });

  it('should_not_quote_unknown_products', async () => {
    const { getQuote } = buildCheckout();
    const result = await getQuote.execute('missing');
    expect(result.isErr() && result.error.code).toBe('NOT_FOUND');
  });
});
