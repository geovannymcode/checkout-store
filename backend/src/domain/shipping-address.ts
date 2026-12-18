export interface ShippingAddress {
  readonly addressLine1: string;
  readonly addressLine2?: string;
  readonly city: string;
  readonly region: string;
  readonly country: 'CO';
  readonly postalCode?: string;
  readonly recipientName: string;
  readonly phoneNumber: string;
}
