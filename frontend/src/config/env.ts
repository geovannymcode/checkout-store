export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL as string,
  paymentGatewayBaseUrl: import.meta.env.VITE_PAYMENT_GATEWAY_BASE_URL as string,
  paymentGatewayPublicKey: import.meta.env.VITE_PAYMENT_GATEWAY_PUBLIC_KEY as string,
};
