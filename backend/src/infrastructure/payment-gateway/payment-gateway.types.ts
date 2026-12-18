/** Subset of the gateway's JSON contracts used by this adapter (snake_case as documented). */
export interface GatewayMerchantResponse {
  data: {
    presigned_acceptance: { acceptance_token: string; permalink: string; type: string };
    presigned_personal_data_auth: { acceptance_token: string; permalink: string; type: string };
  };
}

export interface GatewayTokenizationKeyResponse {
  data: { publicKey: string };
}

export interface GatewayTransactionData {
  id: string;
  reference: string;
  status: string;
  status_message?: string | null;
  amount_in_cents: number;
  payment_method?: {
    type?: string;
    extra?: { brand?: string; last_four?: string };
  };
}

export interface GatewayTransactionResponse {
  data: GatewayTransactionData;
}

export interface GatewayErrorResponse {
  error?: { type?: string; reason?: string; messages?: Record<string, string[]> };
}

export interface GatewayEvent {
  event?: string;
  data?: { transaction?: GatewayTransactionData };
  signature?: { properties?: string[]; checksum?: string };
  timestamp?: number;
}
