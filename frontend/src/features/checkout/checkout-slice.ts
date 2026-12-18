import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { DeliveryForm } from '../../lib/checkout-form';
import { CheckoutQuote, Transaction, TransactionStatus } from '../../services/api-types';

export type CheckoutStep = 'PRODUCT' | 'DETAILS' | 'SUMMARY' | 'PROCESSING' | 'RESULT';

export interface CardSummary {
  brand: string;
  lastFour: string;
  installments: number;
}

/**
 * Persisted to localStorage so a refresh resumes the checkout. It never holds the card
 * number, CVC or card token: only brand and last four digits.
 */
export interface CheckoutState {
  step: CheckoutStep;
  productId: string | null;
  delivery: DeliveryForm | null;
  card: CardSummary | null;
  quote: CheckoutQuote | null;
  idempotencyKey: string | null;
  transaction: Transaction | null;
  busy: boolean;
  error: string | null;
  notice: string | null;
}

export const initialCheckoutState: CheckoutState = {
  step: 'PRODUCT',
  productId: null,
  delivery: null,
  card: null,
  quote: null,
  idempotencyKey: null,
  transaction: null,
  busy: false,
  error: null,
  notice: null,
};

export const FINAL_STATUSES: TransactionStatus[] = ['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'];
export const isFinal = (status: TransactionStatus): boolean => FINAL_STATUSES.includes(status);

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    checkoutStarted(state, action: PayloadAction<string>) {
      if (state.productId !== action.payload) {
        state.card = null;
        state.quote = null;
        state.idempotencyKey = null;
      }
      state.productId = action.payload;
      state.transaction = null;
      state.step = 'DETAILS';
      state.error = null;
    },
    detailsCancelled(state) {
      state.step = 'PRODUCT';
      state.error = null;
      state.notice = null;
    },
    busyChanged(state, action: PayloadAction<boolean>) {
      state.busy = action.payload;
    },
    errorRaised(state, action: PayloadAction<string>) {
      state.error = action.payload;
      state.busy = false;
    },
    detailsConfirmed(
      state,
      action: PayloadAction<{ delivery: DeliveryForm; card: CardSummary; quote: CheckoutQuote }>,
    ) {
      state.delivery = action.payload.delivery;
      state.card = action.payload.card;
      state.quote = action.payload.quote;
      state.step = 'SUMMARY';
      state.busy = false;
      state.error = null;
      state.notice = null;
    },
    summaryClosed(state) {
      state.step = 'DETAILS';
      state.error = null;
    },
    /** The card token lives only in memory; after a refresh the card must be typed again. */
    cardReentryRequired(state, action: PayloadAction<string>) {
      state.step = 'DETAILS';
      state.card = null;
      state.busy = false;
      state.notice = action.payload;
    },
    paymentStarted(state, action: PayloadAction<string>) {
      state.idempotencyKey = state.idempotencyKey ?? action.payload;
      state.step = 'PROCESSING';
      state.busy = true;
      state.error = null;
    },
    paymentFailed(state, action: PayloadAction<string>) {
      state.step = 'SUMMARY';
      state.busy = false;
      state.error = action.payload;
    },
    transactionUpdated(state, action: PayloadAction<Transaction>) {
      state.transaction = action.payload;
      if (isFinal(action.payload.status)) {
        state.step = 'RESULT';
        state.busy = false;
      }
    },
    pollingExhausted(state) {
      state.step = 'RESULT';
      state.busy = false;
    },
    checkoutFinished() {
      return initialCheckoutState;
    },
  },
});

export const {
  checkoutStarted,
  detailsCancelled,
  busyChanged,
  errorRaised,
  detailsConfirmed,
  summaryClosed,
  cardReentryRequired,
  paymentStarted,
  paymentFailed,
  transactionUpdated,
  pollingExhausted,
  checkoutFinished,
} = checkoutSlice.actions;

export const checkoutReducer = checkoutSlice.reducer;
