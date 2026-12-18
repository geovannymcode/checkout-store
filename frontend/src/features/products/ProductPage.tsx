import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { openCheckout } from '../checkout/checkout-thunks';
import { ProductCard } from './ProductCard';
import styles from './ProductPage.module.css';
import { fetchProducts } from './products-slice';

export const ProductPage = () => {
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.products);

  useEffect(() => {
    if (status === 'idle') {
      void dispatch(fetchProducts());
    }
  }, [dispatch, status]);

  return (
    <main className={styles.page}>
      <div className={styles.intro}>
        <h1 className={styles.title}>Tecnología para tu día a día</h1>
        <p className={styles.subtitle}>Paga con tarjeta en pocos pasos y recíbelo en casa.</p>
      </div>

      {status === 'failed' && (
        <div className={styles.state}>
          <Alert>{error}</Alert>
          <Button variant="ghost" onClick={() => void dispatch(fetchProducts())}>
            Reintentar
          </Button>
        </div>
      )}

      {(status === 'loading' || status === 'idle') && items.length === 0 && (
        <div className={styles.grid} aria-busy="true" aria-label="Cargando productos">
          <div className={styles.skeleton} />
          <div className={styles.skeleton} />
        </div>
      )}

      {items.length > 0 && (
        <section className={styles.grid} aria-label="Productos">
          {items.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={index === 0}
              onBuy={(productId) => void dispatch(openCheckout(productId))}
            />
          ))}
        </section>
      )}

      {status === 'succeeded' && items.length === 0 && (
        <div className={styles.state}>
          <p>No hay productos disponibles por ahora.</p>
        </div>
      )}
    </main>
  );
};
