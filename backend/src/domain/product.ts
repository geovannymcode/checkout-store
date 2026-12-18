export interface Product {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly priceInCents: number;
  readonly currency: 'COP';
  readonly stock: number;
  readonly imageUrl: string;
}

export const isInStock = (product: Product, quantity: number): boolean => product.stock >= quantity;
