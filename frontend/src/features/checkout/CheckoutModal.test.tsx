import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ACCEPTANCE,
  aProduct,
  fakeDependencies,
  renderWithStore,
  VALID_DELIVERY,
  withCheckout,
} from '../../../test/test-utils';
import { CheckoutModal } from './CheckoutModal';

const openState = () => ({
  ...withCheckout({ step: 'DETAILS', productId: aProduct().id }),
  payment: { cardToken: null, acceptance: ACCEPTANCE },
});

const fillValidForm = async () => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
  await user.type(screen.getByLabelText('Nombre del titular'), 'Ana Perez');
  await user.type(screen.getByLabelText('Vencimiento'), '1229');
  await user.type(screen.getByLabelText('CVC'), '123');
  await user.selectOptions(screen.getByLabelText('Cuotas'), '3');
  await user.type(screen.getByLabelText('Nombre completo'), VALID_DELIVERY.fullName);
  await user.type(screen.getByLabelText('Correo electrónico'), VALID_DELIVERY.email);
  await user.type(screen.getByLabelText('Celular'), VALID_DELIVERY.phoneNumber);
  await user.type(screen.getByLabelText('Dirección'), VALID_DELIVERY.addressLine1);
  await user.type(screen.getByLabelText('Ciudad'), VALID_DELIVERY.city);
  await user.selectOptions(screen.getByLabelText('Departamento'), VALID_DELIVERY.region);
  await user.click(screen.getByLabelText(/términos y condiciones/));
  await user.click(screen.getByLabelText(/tratamiento de mis datos/));
  return user;
};

describe('CheckoutModal', () => {
  it('should_format_the_card_and_show_the_detected_brand_logo', async () => {
    renderWithStore(<CheckoutModal />, { preloadedState: openState() });
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Número de tarjeta'), '5555555555554444');
    await user.type(screen.getByLabelText('Vencimiento'), '1229');

    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('5555 5555 5555 4444');
    expect(screen.getByLabelText('Vencimiento')).toHaveValue('12/29');
    expect(screen.getByRole('img', { name: 'Mastercard' })).toBeInTheDocument();
    expect(screen.getByLabelText('CVC')).toHaveAttribute('type', 'password');
  });

  it('should_show_validation_errors_and_not_submit_an_invalid_form', async () => {
    const { dependencies } = renderWithStore(<CheckoutModal />, { preloadedState: openState() });

    await userEvent.click(screen.getByRole('button', { name: 'Continuar al resumen' }));

    expect(screen.getByText('Número de tarjeta inválido')).toBeInTheDocument();
    expect(screen.getByText('Correo electrónico inválido')).toBeInTheDocument();
    expect(screen.getByText('Debes aceptar los términos')).toBeInTheDocument();
    expect(dependencies.tokenizeCard).not.toHaveBeenCalled();
  });

  it('should_tokenize_and_move_to_the_summary_without_storing_card_data', async () => {
    const { store, dependencies } = renderWithStore(<CheckoutModal />, { preloadedState: openState() });

    const user = await fillValidForm();
    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));

    await waitFor(() => expect(store.getState().checkout.step).toBe('SUMMARY'));
    expect(dependencies.tokenizeCard).toHaveBeenCalledWith(
      expect.objectContaining({ number: '4242 4242 4242 4242', cvc: '123', installments: 3 }),
    );
    const { checkout, payment } = store.getState();
    expect(checkout.card).toEqual({ brand: 'VISA', lastFour: '4242', installments: 3 });
    expect(checkout.delivery).toMatchObject({ email: 'ana@example.com', region: 'Atlántico' });
    expect(JSON.stringify(checkout)).not.toMatch(/4242 ?4242 ?4242|"123"|tok_test_1/);
    expect(payment.cardToken).toBe('tok_test_1');
  });

  it('should_show_gateway_errors', async () => {
    const dependencies = fakeDependencies();
    (dependencies.tokenizeCard as jest.Mock).mockRejectedValue(new Error('La pasarela rechazó la tarjeta'));
    renderWithStore(<CheckoutModal />, { preloadedState: openState(), dependencies });

    const user = await fillValidForm();
    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('La pasarela rechazó la tarjeta');
  });

  it('should_prefill_saved_delivery_and_show_notices', () => {
    renderWithStore(<CheckoutModal />, {
      preloadedState: {
        ...openState(),
        checkout: { ...openState().checkout!, delivery: VALID_DELIVERY, notice: 'Vuelve a ingresar tu tarjeta' },
      },
    });

    expect(screen.getByLabelText('Correo electrónico')).toHaveValue('ana@example.com');
    expect(screen.getByRole('status')).toHaveTextContent('Vuelve a ingresar tu tarjeta');
  });

  it('should_close_with_the_close_button_and_escape', async () => {
    const { store } = renderWithStore(<CheckoutModal />, { preloadedState: openState() });

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(store.getState().checkout.step).toBe('PRODUCT');
  });

  it('should_close_on_escape_and_lock_page_scroll_while_open', async () => {
    const { store, unmount } = renderWithStore(<CheckoutModal />, { preloadedState: openState() });
    expect(document.body).toHaveClass('scroll-locked');

    await userEvent.keyboard('{Escape}');
    expect(store.getState().checkout.step).toBe('PRODUCT');
    unmount();
    expect(document.body).not.toHaveClass('scroll-locked');
  });

  it('should_link_the_acceptance_documents', () => {
    renderWithStore(<CheckoutModal />, { preloadedState: openState() });
    expect(screen.getByRole('link', { name: 'términos y condiciones' })).toHaveAttribute(
      'href',
      ACCEPTANCE.acceptanceTermsUrl,
    );
  });
});
