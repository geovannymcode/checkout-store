import {
  ACCEPTANCE,
  aQuote,
  aTransaction,
  fakeDependencies,
  makeStore,
  VALID_DELIVERY,
  withCheckout,
} from '../../../test/test-utils';
import { ApiError } from '../../services/http';
import {
  CARD_REENTRY_NOTICE,
  finishCheckout,
  MAX_POLL_ATTEMPTS,
  openCheckout,
  pay,
  pollTransaction,
  resumeCheckout,
  submitDetails,
} from './checkout-thunks';

const summaryState = (cardToken: string | null = 'tok_test_1') => ({
  ...withCheckout({
    step: 'SUMMARY',
    productId: aQuote().product.id,
    delivery: VALID_DELIVERY,
    card: { brand: 'VISA', lastFour: '4242', installments: 1 },
    quote: aQuote(),
  }),
  payment: { cardToken, acceptance: ACCEPTANCE },
});

describe('checkout thunks', () => {
  describe('openCheckout', () => {
    it('should_show_an_error_when_acceptance_tokens_cannot_load', async () => {
      const dependencies = fakeDependencies({ getAcceptanceTokens: jest.fn().mockRejectedValue(new Error('caído')) });
      const store = makeStore({ dependencies });

      await store.dispatch(openCheckout('p1'));

      expect(store.getState().checkout).toMatchObject({ step: 'DETAILS', error: 'caído' });
    });

    it('should_reset_card_data_when_switching_products', async () => {
      const store = makeStore({ preloadedState: summaryState() });
      await store.dispatch(openCheckout('another-product'));
      expect(store.getState().checkout).toMatchObject({ productId: 'another-product', card: null, quote: null });
    });
  });

  describe('submitDetails', () => {
    it('should_do_nothing_without_a_selected_product', async () => {
      const dependencies = fakeDependencies();
      await makeStore({ dependencies }).dispatch(
        submitDetails({ card: { number: '', holder: '', expiry: '', cvc: '', installments: 1 }, delivery: VALID_DELIVERY }),
      );
      expect(dependencies.tokenizeCard).not.toHaveBeenCalled();
    });
  });

  describe('pay', () => {
    it('should_create_the_transaction_with_an_idempotency_key_and_show_the_result', async () => {
      const dependencies = fakeDependencies();
      const store = makeStore({ dependencies, preloadedState: summaryState() });

      await store.dispatch(pay());

      expect(dependencies.api.createTransaction).toHaveBeenCalledWith('3b241101-e2bb-4255-8caf-4136c566a962', {
        productId: aQuote().product.id,
        customer: { email: 'ana@example.com', fullName: 'Ana Pérez', phoneNumber: '3001234567' },
        shippingAddress: {
          addressLine1: 'Calle 80 # 45-10',
          addressLine2: undefined,
          city: 'Barranquilla',
          region: 'Atlántico',
          country: 'CO',
          postalCode: undefined,
          recipientName: 'Ana Pérez',
          phoneNumber: '3001234567',
        },
        payment: {
          cardToken: 'tok_test_1',
          installments: 1,
          acceptanceToken: 'acceptance-token',
          personalDataAuthToken: 'personal-data-token',
        },
      });
      expect(store.getState().checkout).toMatchObject({ step: 'RESULT', busy: false, transaction: { status: 'APPROVED' } });
      expect(store.getState().payment.cardToken).toBeNull();
    });

    it('should_fetch_fresh_acceptance_tokens_for_the_next_purchase', async () => {
      const dependencies = fakeDependencies();
      const store = makeStore({ dependencies, preloadedState: summaryState() });

      await store.dispatch(pay());
      expect(store.getState().payment.acceptance).toBeNull();

      await store.dispatch(finishCheckout());
      await store.dispatch(openCheckout(aQuote().product.id));

      expect(dependencies.api.getAcceptanceTokens).toHaveBeenCalledTimes(1);
      expect(store.getState().payment.acceptance).toEqual(ACCEPTANCE);
    });

    it('should_poll_pending_transactions_until_they_are_final', async () => {
      const dependencies = fakeDependencies({
        createTransaction: jest.fn().mockResolvedValue(aTransaction({ status: 'PENDING' })),
        getTransaction: jest
          .fn()
          .mockResolvedValueOnce(aTransaction({ status: 'PENDING' }))
          .mockRejectedValueOnce(new Error('timeout'))
          .mockResolvedValueOnce(aTransaction({ status: 'DECLINED' })),
      });
      const store = makeStore({ dependencies, preloadedState: summaryState() });

      await store.dispatch(pay());

      expect(dependencies.api.getTransaction).toHaveBeenCalledTimes(3);
      expect(store.getState().checkout).toMatchObject({ step: 'RESULT', transaction: { status: 'DECLINED' } });
    });

    it('should_ask_for_the_card_again_when_the_token_was_lost', async () => {
      const dependencies = fakeDependencies();
      const store = makeStore({ dependencies, preloadedState: summaryState(null) });

      await store.dispatch(pay());

      expect(store.getState().checkout).toMatchObject({ step: 'DETAILS', card: null, notice: CARD_REENTRY_NOTICE });
      expect(dependencies.api.createTransaction).not.toHaveBeenCalled();
    });

    it('should_keep_the_idempotency_key_and_explain_failures', async () => {
      const dependencies = fakeDependencies({
        createTransaction: jest.fn().mockRejectedValue(new ApiError('sold out', 409, 'OUT_OF_STOCK')),
      });
      const store = makeStore({ dependencies, preloadedState: summaryState() });

      await store.dispatch(pay());

      expect(store.getState().checkout).toMatchObject({
        step: 'SUMMARY',
        busy: false,
        error: 'Lo sentimos, el producto se agotó.',
        idempotencyKey: '3b241101-e2bb-4255-8caf-4136c566a962',
      });
    });

    it('should_show_generic_errors_from_the_api', async () => {
      const dependencies = fakeDependencies({ createTransaction: jest.fn().mockRejectedValue(new Error('caído')) });
      const store = makeStore({ dependencies, preloadedState: summaryState() });
      await store.dispatch(pay());
      expect(store.getState().checkout.error).toBe('caído');
    });

    it('should_ignore_clicks_while_a_payment_is_in_progress', async () => {
      const dependencies = fakeDependencies();
      const state = summaryState();
      const store = makeStore({ dependencies, preloadedState: { ...state, checkout: { ...state.checkout!, busy: true } } });

      await store.dispatch(pay());

      expect(dependencies.api.createTransaction).not.toHaveBeenCalled();
    });

    it('should_charge_once_on_double_click', async () => {
      const dependencies = fakeDependencies();
      const store = makeStore({ dependencies, preloadedState: summaryState() });

      await Promise.all([store.dispatch(pay()), store.dispatch(pay())]);

      expect(dependencies.api.createTransaction).toHaveBeenCalledTimes(1);
    });

    it('should_fail_safely_when_checkout_data_is_missing', async () => {
      const store = makeStore({
        preloadedState: { ...withCheckout({ step: 'SUMMARY' }), payment: { cardToken: 'tok', acceptance: null } },
      });
      await store.dispatch(pay());
      expect(store.getState().checkout.error).toBe('Faltan datos del pago');
    });

    it('should_load_acceptance_tokens_if_they_are_missing', async () => {
      const dependencies = fakeDependencies();
      const state = summaryState();
      const store = makeStore({ dependencies, preloadedState: { ...state, payment: { cardToken: 'tok', acceptance: null } } });

      await store.dispatch(pay());

      expect(dependencies.api.getAcceptanceTokens).toHaveBeenCalled();
      expect(store.getState().checkout.step).toBe('RESULT');
    });
  });

  describe('pollTransaction', () => {
    it('should_stop_after_the_maximum_attempts', async () => {
      const dependencies = fakeDependencies({
        getTransaction: jest.fn().mockResolvedValue(aTransaction({ status: 'PENDING' })),
      });
      const store = makeStore({ dependencies, preloadedState: withCheckout({ step: 'PROCESSING', busy: true }) });

      await store.dispatch(pollTransaction('tx-1'));

      expect(dependencies.api.getTransaction).toHaveBeenCalledTimes(MAX_POLL_ATTEMPTS);
      expect(dependencies.sleep).toHaveBeenCalledWith(3000);
      expect(store.getState().checkout).toMatchObject({ step: 'RESULT', busy: false });
    });
  });

  describe('resumeCheckout', () => {
    it('should_resume_polling_a_pending_transaction_after_a_refresh', async () => {
      const dependencies = fakeDependencies();
      const store = makeStore({
        dependencies,
        preloadedState: withCheckout({ step: 'RESULT', transaction: aTransaction({ status: 'PENDING' }) }),
      });

      await store.dispatch(resumeCheckout());

      expect(dependencies.api.getTransaction).toHaveBeenCalledWith('tx-1');
      expect(store.getState().checkout.transaction?.status).toBe('APPROVED');
    });

    it('should_recover_an_in_flight_payment_by_idempotency_key', async () => {
      const dependencies = fakeDependencies({
        findTransactionByIdempotencyKey: jest.fn().mockResolvedValue(aTransaction({ status: 'PENDING' })),
      });
      const store = makeStore({
        dependencies,
        preloadedState: withCheckout({ step: 'PROCESSING', idempotencyKey: 'key-1', busy: true }),
      });

      await store.dispatch(resumeCheckout());

      expect(dependencies.api.findTransactionByIdempotencyKey).toHaveBeenCalledWith('key-1');
      expect(store.getState().checkout).toMatchObject({ step: 'RESULT', transaction: { status: 'APPROVED' } });
    });

    it('should_show_a_final_recovered_transaction_without_polling', async () => {
      const dependencies = fakeDependencies();
      const store = makeStore({ dependencies, preloadedState: withCheckout({ step: 'PROCESSING', idempotencyKey: 'k' }) });

      await store.dispatch(resumeCheckout());

      expect(dependencies.api.getTransaction).not.toHaveBeenCalled();
      expect(store.getState().checkout.step).toBe('RESULT');
    });

    it('should_ask_for_the_card_again_when_nothing_was_created', async () => {
      const dependencies = fakeDependencies({
        findTransactionByIdempotencyKey: jest.fn().mockRejectedValue(new ApiError('not found', 404)),
      });
      const store = makeStore({ dependencies, preloadedState: withCheckout({ step: 'PROCESSING', idempotencyKey: 'k' }) });

      await store.dispatch(resumeCheckout());

      expect(store.getState().checkout).toMatchObject({ step: 'DETAILS', notice: CARD_REENTRY_NOTICE });
    });

    it('should_ask_for_the_card_again_without_an_idempotency_key', async () => {
      const store = makeStore({ preloadedState: withCheckout({ step: 'PROCESSING' }) });
      await store.dispatch(resumeCheckout());
      expect(store.getState().checkout.step).toBe('DETAILS');
    });

    it('should_clear_a_stale_busy_flag', async () => {
      const store = makeStore({ preloadedState: withCheckout({ step: 'SUMMARY', busy: true }) });
      await store.dispatch(resumeCheckout());
      expect(store.getState().checkout.busy).toBe(false);
    });

    it('should_do_nothing_on_a_clean_start', async () => {
      const dependencies = fakeDependencies();
      const store = makeStore({ dependencies });
      await store.dispatch(resumeCheckout());
      expect(store.getState().checkout.step).toBe('PRODUCT');
      expect(dependencies.api.getTransaction).not.toHaveBeenCalled();
    });
  });

  describe('finishCheckout', () => {
    it('should_reset_the_checkout_and_refresh_the_stock', async () => {
      const dependencies = fakeDependencies();
      const store = makeStore({ dependencies, preloadedState: withCheckout({ step: 'RESULT', transaction: aTransaction() }) });

      await store.dispatch(finishCheckout());

      expect(store.getState().checkout.step).toBe('PRODUCT');
      expect(store.getState().checkout.transaction).toBeNull();
      expect(dependencies.api.getProducts).toHaveBeenCalled();
    });
  });
});
