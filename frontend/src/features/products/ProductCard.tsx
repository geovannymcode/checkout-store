import { Button } from '../../components/ui/Button';
import { formatCents } from '../../lib/money';
import { Product } from '../../services/api-types';
import styles from './ProductCard.module.css';

interface ProductCardProps {
  product: Product;
  priority?: boolean;
  onBuy: (productId: string) => void;
}

const stockLabel = (stock: number): string =>
  stock === 0 ? 'Agotado' : stock === 1 ? 'Última unidad' : `${stock} unidades disponibles`;

export const ProductCard = ({ product, priority = false, onBuy }: ProductCardProps) => {
  const soldOut = product.stock === 0;
  return (
    <article className={styles.card} aria-labelledby={`product-${product.id}`}>
      <div className={styles.media}>
        <img
          src={product.imageUrl}
          alt={product.name}
          width={640}
          height={480}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
        />
      </div>
      <div className={styles.content}>
        <h2 id={`product-${product.id}`} className={styles.name}>
          {product.name}
        </h2>
        <p className={styles.description}>{product.description}</p>
        <div className={styles.meta}>
          <span className={styles.price}>{formatCents(product.priceInCents)}</span>
          <span className={`${styles.stock} ${soldOut ? styles.soldOut : ''}`.trim()}>{stockLabel(product.stock)}</span>
        </div>
        <Button variant="primary" block disabled={soldOut} onClick={() => onBuy(product.id)}>
          Pagar con tarjeta
        </Button>
      </div>
    </article>
  );
};
