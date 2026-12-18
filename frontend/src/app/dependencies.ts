import { checkoutApi } from '../services/checkout-api';
import { tokenizeCard } from '../services/card-tokenizer';

/** Side effects reach thunks through `extra`, so tests can swap them. */
export interface Dependencies {
  api: typeof checkoutApi;
  tokenizeCard: typeof tokenizeCard;
  sleep: (milliseconds: number) => Promise<void>;
  generateId: () => string;
}

export const browserDependencies: Dependencies = {
  api: checkoutApi,
  tokenizeCard,
  sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  generateId: () => crypto.randomUUID(),
};
