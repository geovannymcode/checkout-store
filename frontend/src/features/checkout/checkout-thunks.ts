import { createAsyncThunk } from '@reduxjs/toolkit';
import type { Dependencies } from '../../app/dependencies';
import type { AppDispatch, RootState } from '../../app/store';
import { CardForm, DeliveryForm } from '../../lib/checkout-form';
import { errorMessage } from '../../lib/error-message';
import { ApiError } from '../../services/http';
import { fetchProducts } from '../products/products-slice';
import {
  busyChanged,
  cardReentryRequired,
  checkoutFinished,
  checkoutStarted,
  detailsConfirmed,
  errorRaised,
  isFinal,
  paymentFailed,
  paymentStarted,
  pollingExhausted,
  transactionUpdated,
} from './checkout-slice';
import { acceptanceLoaded, cardTokenized, paymentTokensConsumed } from './payment-slice';

type ThunkConfig = { state: RootState; dispatch: AppDispatch; extra: Dependencies };

export const POLL_INTERVAL_MS = 3000;
export const MAX_POLL_ATTEMPTS = 10;
export const CARD_REENTRY_NOTICE = 'Por seguridad no guardamos tu tarjeta. Vuelve a ingresar sus datos para pagar.';

const ensureAcceptance = async (dispatch: AppDispatch, getState: () => RootState, extra: Dependencies) => {
  const current = getState().payment.acceptance;
  if (current) {
    return current;
  }
  const acceptance = await extra.api.getAcceptanceTokens();
  dispatch(acceptanceLoaded(acceptance));
  return acceptance;
};

export const openCheckout = createAsyncThunk<void, string, ThunkConfig>(
  'checkout/open',
  async (productId, { dispatch, getState, extra }) => {
    dispatch(checkoutStarted(productId));
    try {
      await ensureAcceptance(dispatch, getState, extra);
    } catch (error) {
      dispatch(errorRaised(errorMessage(error)));
    }
  },
);

export interface DetailsInput {
  card: CardForm;
  delivery: DeliveryForm;
}

/** Tokenizes the card with the gateway and prepares the payment summary. */
export const submitDetails = createAsyncThunk<void, DetailsInput, ThunkConfig>(
  'checkout/submitDetails',
  async ({ card, delivery }, { dispatch, getState, extra }) => {
    const productId = getState().checkout.productId;
    if (!productId) {
      return;
    }
    dispatch(busyChanged(true));
    try {
      await ensureAcceptance(dispatch, getState, extra);
      const [token, quote] = await Promise.all([extra.tokenizeCard(card), extra.api.getQuote(productId)]);
      dispatch(cardTokenized(token.id));
      dispatch(
        detailsConfirmed({
          delivery,
          card: { brand: token.brand, lastFour: token.lastFour, installments: card.installments },
          quote,
        }),
      );
    } catch (error) {
      dispatch(errorRaised(errorMessage(error)));
    }
  },
);

export const pollTransaction = createAsyncThunk<void, string, ThunkConfig>(
  'checkout/poll',
  async (transactionId, { dispatch, extra }) => {
    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
      await extra.sleep(POLL_INTERVAL_MS);
      try {
        const transaction = await extra.api.getTransaction(transactionId);
        dispatch(transactionUpdated(transaction));
        if (isFinal(transaction.status)) {
          return;
        }
      } catch {
        // Transient errors: keep polling until attempts run out.
      }
    }
    dispatch(pollingExhausted());
  },
);

/**
 * Creates the transaction with a persisted idempotency key, so a double click or a retry after
 * a lost response never charges twice.
 */
export const pay = createAsyncThunk<void, void, ThunkConfig>(
  'checkout/pay',
  async (_, { dispatch, getState, extra }) => {
    const { checkout, payment } = getState();
    if (checkout.busy) {
      return;
    }
    if (!payment.cardToken) {
      dispatch(cardReentryRequired(CARD_REENTRY_NOTICE));
      return;
    }
    if (!checkout.productId || !checkout.delivery || !checkout.card) {
      dispatch(errorRaised('Faltan datos del pago'));
      return;
    }
    dispatch(paymentStarted(extra.generateId()));
    const { delivery, card, productId } = checkout;
    try {
      const acceptance = await ensureAcceptance(dispatch, getState, extra);
      const idempotencyKey = getState().checkout.idempotencyKey as string;
      const transaction = await extra.api.createTransaction(idempotencyKey, {
        productId,
        customer: { email: delivery.email.trim(), fullName: delivery.fullName.trim(), phoneNumber: delivery.phoneNumber },
        shippingAddress: {
          addressLine1: delivery.addressLine1.trim(),
          addressLine2: delivery.addressLine2.trim() || undefined,
          city: delivery.city.trim(),
          region: delivery.region,
          country: 'CO',
          postalCode: delivery.postalCode.trim() || undefined,
          recipientName: delivery.fullName.trim(),
          phoneNumber: delivery.phoneNumber,
        },
        payment: {
          cardToken: payment.cardToken,
          installments: card.installments,
          acceptanceToken: acceptance.acceptanceToken,
          personalDataAuthToken: acceptance.personalDataAuthToken,
        },
      });
      dispatch(paymentTokensConsumed());
      dispatch(transactionUpdated(transaction));
      if (!isFinal(transaction.status)) {
        await dispatch(pollTransaction(transaction.id));
      }
    } catch (error) {
      const outOfStock = error instanceof ApiError && error.code === 'OUT_OF_STOCK';
      dispatch(paymentFailed(outOfStock ? 'Lo sentimos, el producto se agotó.' : errorMessage(error)));
    }
  },
);

/**
 * Called on load: resumes a checkout interrupted by a refresh. If the page was reloaded while the
 * payment request was in flight, the transaction is recovered through its idempotency key.
 */
export const resumeCheckout = createAsyncThunk<void, void, ThunkConfig>(
  'checkout/resume',
  async (_, { dispatch, getState, extra }) => {
    const { step, transaction, idempotencyKey } = getState().checkout;
    if (transaction && !isFinal(transaction.status) && (step === 'PROCESSING' || step === 'RESULT')) {
      dispatch(busyChanged(true));
      await dispatch(pollTransaction(transaction.id));
      return;
    }
    if (step === 'PROCESSING' && !transaction) {
      const recovered = idempotencyKey
        ? await extra.api.findTransactionByIdempotencyKey(idempotencyKey).catch(() => null)
        : null;
      if (!recovered) {
        dispatch(cardReentryRequired(CARD_REENTRY_NOTICE));
        return;
      }
      dispatch(transactionUpdated(recovered));
      if (!isFinal(recovered.status)) {
        await dispatch(pollTransaction(recovered.id));
      }
      return;
    }
    if (getState().checkout.busy) {
      dispatch(busyChanged(false));
    }
  },
);

export const finishCheckout = createAsyncThunk<void, void, ThunkConfig>(
  'checkout/finish',
  async (_, { dispatch }) => {
    dispatch(checkoutFinished());
    await dispatch(fetchProducts());
  },
);
