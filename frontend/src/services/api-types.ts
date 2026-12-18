export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

export interface Product {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  currency: 'COP';
  stock: number;
  imageUrl: string;
}

export interface CheckoutAmounts {
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: 'COP';
}

export interface CheckoutQuote {
  product: Product;
  quantity: number;
  amounts: CheckoutAmounts;
}

export interface AcceptanceTokens {
  acceptanceToken: string;
  acceptanceTermsUrl: string;
  personalDataAuthToken: string;
  personalDataAuthTermsUrl: string;
}

export interface Transaction {
  id: string;
  reference: string;
  status: TransactionStatus;
  statusMessage?: string;
  productId: string;
  quantity: number;
  amounts: CheckoutAmounts;
  card?: { brand: string; lastFour: string };
  deliveryId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTransactionRequest {
  productId: string;
  customer: { email: string; fullName: string; phoneNumber: string };
  shippingAddress: {
    addressLine1: string;
    addressLine2?: string;
    city: string;
    region: string;
    country: 'CO';
    postalCode?: string;
    recipientName: string;
    phoneNumber: string;
  };
  payment: {
    cardToken: string;
    installments: number;
    acceptanceToken: string;
    personalDataAuthToken: string;
  };
}
