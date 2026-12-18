import { screen } from '@testing-library/react';
import { aQuote, aTransaction, renderWithStore, VALID_DELIVERY, withCheckout } from '../test/test-utils';
import { App } from './App';

describe('App', () => {
  it('should_render_the_screen_for_each_checkout_step', async () => {
    const { unmount } = renderWithStore(<App />);
    expect(await screen.findByRole('heading', { name: 'Audífonos inalámbricos Aurora' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();

    renderWithStore(<App />, {
      preloadedState: withCheckout({ step: 'SUMMARY', quote: aQuote(), delivery: VALID_DELIVERY }),
    });
    expect(screen.getByRole('dialog', { name: 'Resumen de tu pago' })).toBeInTheDocument();
  });

  it('should_restore_the_result_screen_after_a_refresh', () => {
    renderWithStore(<App />, { preloadedState: withCheckout({ step: 'RESULT', transaction: aTransaction() }) });
    expect(screen.getByRole('dialog', { name: 'Estado de tu pago' })).toBeInTheDocument();
  });

  it('should_restore_the_card_form', () => {
    renderWithStore(<App />, { preloadedState: withCheckout({ step: 'DETAILS', productId: 'p1' }) });
    expect(screen.getByRole('dialog', { name: 'Pagar con tarjeta' })).toBeInTheDocument();
  });
});
