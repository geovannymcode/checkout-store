import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { aProduct, fakeDependencies, renderWithStore } from '../../../test/test-utils';
import { ProductPage } from './ProductPage';

describe('ProductPage', () => {
  it('should_list_products_with_price_and_stock', async () => {
    const dependencies = fakeDependencies({
      getProducts: jest.fn().mockResolvedValue([aProduct(), aProduct({ id: 'p2', name: 'Parlante', stock: 1 })]),
    });
    renderWithStore(<ProductPage />, { dependencies });

    expect(screen.getByLabelText('Cargando productos')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Audífonos inalámbricos Aurora' })).toBeInTheDocument();
    expect(screen.getByText('8 unidades disponibles')).toBeInTheDocument();
    expect(screen.getByText('Última unidad')).toBeInTheDocument();
    expect(screen.getAllByText(/249\.900/)).toHaveLength(2);
    const images = screen.getAllByRole('img');
    expect(images[0]).toHaveAttribute('loading', 'eager');
    expect(images[1]).toHaveAttribute('loading', 'lazy');
  });

  it('should_disable_buying_sold_out_products', async () => {
    const dependencies = fakeDependencies({ getProducts: jest.fn().mockResolvedValue([aProduct({ stock: 0 })]) });
    renderWithStore(<ProductPage />, { dependencies });

    expect(await screen.findByText('Agotado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pagar con tarjeta' })).toBeDisabled();
  });

  it('should_open_the_checkout_when_buying', async () => {
    const { store, dependencies } = renderWithStore(<ProductPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Pagar con tarjeta' }));

    expect(store.getState().checkout).toMatchObject({ step: 'DETAILS', productId: aProduct().id });
    await waitFor(() => expect(store.getState().payment.acceptance).not.toBeNull());
    expect(dependencies.api.getAcceptanceTokens).toHaveBeenCalledTimes(1);
  });

  it('should_show_errors_and_retry', async () => {
    const getProducts = jest.fn().mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValue([aProduct()]);
    renderWithStore(<ProductPage />, { dependencies: fakeDependencies({ getProducts }) });

    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Audífonos inalámbricos Aurora' })).toBeInTheDocument();
  });

  it('should_tell_when_there_are_no_products', async () => {
    renderWithStore(<ProductPage />, { dependencies: fakeDependencies({ getProducts: jest.fn().mockResolvedValue([]) }) });
    expect(await screen.findByText('No hay productos disponibles por ahora.')).toBeInTheDocument();
  });

  it('should_use_a_default_message_for_non_error_failures', async () => {
    renderWithStore(<ProductPage />, {
      dependencies: fakeDependencies({ getProducts: jest.fn().mockRejectedValue('boom') }),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo salió mal. Inténtalo de nuevo.');
  });
});
