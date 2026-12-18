import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ACCEPTANCE,
  aQuote,
  aTransaction,
  fakeDependencies,
  renderWithStore,
  VALID_DELIVERY,
  withCheckout,
} from '../../../test/test-utils';
import { TransactionStatus } from '../../services/api-types';
import { ResultScreen } from './ResultScreen';
import { SummaryBackdrop } from './SummaryBackdrop';

const summary = (overrides = {}) => ({
  ...withCheckout({
    step: 'SUMMARY',
    productId: aQuote().product.id,
    delivery: { ...VALID_DELIVERY, addressLine2: 'Apto 302' },
    card: { brand: 'MASTERCARD', lastFour: '4444', installments: 3 },
    quote: aQuote(),
    ...overrides,
  }),
  payment: { cardToken: 'tok_test_1', acceptance: ACCEPTANCE },
});

describe('SummaryBackdrop', () => {
  it('should_show_product_amount_fees_and_total', () => {
    renderWithStore(<SummaryBackdrop />, { preloadedState: summary() });

    expect(screen.getByRole('dialog', { name: 'Resumen de tu pago' })).toBeInTheDocument();
    expect(screen.getByText('Producto').nextSibling).toHaveTextContent('249.900');
    expect(screen.getByText('Tarifa base').nextSibling).toHaveTextContent('3.000');
    expect(screen.getByText('Envío').nextSibling).toHaveTextContent('10.000');
    expect(screen.getByText('Total').nextSibling).toHaveTextContent('262.900');
    expect(screen.getByText(/•••• 4444 · 3 cuotas/)).toBeInTheDocument();
    expect(screen.getByText(/Apto 302/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Mastercard' })).toBeInTheDocument();
  });

  it('should_pay_and_go_back_to_edit', async () => {
    const { store, dependencies } = renderWithStore(<SummaryBackdrop />, { preloadedState: summary() });

    await userEvent.click(screen.getByRole('button', { name: /Pagar/ }));
    expect(dependencies.api.createTransaction).toHaveBeenCalled();
    expect(store.getState().checkout.step).toBe('RESULT');
  });

  it('should_return_to_the_form', async () => {
    const { store } = renderWithStore(<SummaryBackdrop />, { preloadedState: summary() });
    await userEvent.click(screen.getByRole('button', { name: 'Volver a editar los datos' }));
    expect(store.getState().checkout.step).toBe('DETAILS');
  });

  it('should_show_a_blocking_loader_while_processing', () => {
    renderWithStore(<SummaryBackdrop />, { preloadedState: summary({ step: 'PROCESSING', busy: true }) });
    expect(screen.getByRole('status', { name: 'Procesando pago' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volver a editar los datos' })).toBeDisabled();
  });

  it('should_show_payment_errors_and_single_installment_copy', () => {
    renderWithStore(<SummaryBackdrop />, {
      preloadedState: summary({ error: 'Lo sentimos', card: { brand: 'VISA', lastFour: '4242', installments: 1 } }),
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Lo sentimos');
    expect(screen.getByText(/1 cuota$/)).toBeInTheDocument();
  });

  it('should_render_nothing_without_a_quote', () => {
    const { container } = renderWithStore(<SummaryBackdrop />, { preloadedState: withCheckout({ step: 'SUMMARY' }) });
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ResultScreen', () => {
  it.each<[TransactionStatus, string]>([
    ['APPROVED', '¡Pago aprobado!'],
    ['DECLINED', 'Pago rechazado'],
    ['VOIDED', 'Pago anulado'],
    ['ERROR', 'No pudimos procesar el pago'],
    ['PENDING', 'Pago en proceso'],
  ])('should_explain_%s', (status, title) => {
    renderWithStore(<ResultScreen />, {
      preloadedState: withCheckout({ step: 'RESULT', transaction: aTransaction({ status }) }),
    });
    expect(screen.getByRole('status')).toHaveTextContent(title);
    expect(screen.getByText('VISA •••• 4242')).toBeInTheDocument();
  });

  it('should_not_promise_an_email_for_approved_payments', () => {
    renderWithStore(<ResultScreen />, {
      preloadedState: withCheckout({ step: 'RESULT', transaction: aTransaction({ status: 'APPROVED' }) }),
    });
    expect(screen.getByText('Tu pedido está en preparación.')).toBeInTheDocument();
    expect(screen.queryByText(/correo/i)).not.toBeInTheDocument();
  });

  it('should_let_the_customer_check_a_pending_payment_again', async () => {
    const dependencies = fakeDependencies();
    const { store } = renderWithStore(<ResultScreen />, {
      dependencies,
      preloadedState: withCheckout({ step: 'RESULT', transaction: aTransaction({ status: 'PENDING', card: undefined }) }),
    });

    await userEvent.click(screen.getByRole('button', { name: 'Consultar de nuevo' }));

    expect(dependencies.api.getTransaction).toHaveBeenCalledWith('tx-1');
    expect(store.getState().checkout.transaction?.status).toBe('APPROVED');
  });

  it('should_return_to_the_store_with_fresh_stock', async () => {
    const { store, dependencies } = renderWithStore(<ResultScreen />, {
      preloadedState: withCheckout({ step: 'RESULT', transaction: aTransaction() }),
    });

    await userEvent.click(screen.getByRole('button', { name: 'Volver a la tienda' }));

    expect(store.getState().checkout.step).toBe('PRODUCT');
    expect(dependencies.api.getProducts).toHaveBeenCalled();
  });

  it('should_render_nothing_without_a_transaction', () => {
    const { container } = renderWithStore(<ResultScreen />, { preloadedState: withCheckout({ step: 'RESULT' }) });
    expect(container).toBeEmptyDOMElement();
  });
});
