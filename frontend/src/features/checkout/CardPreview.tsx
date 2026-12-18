import { CardBrandLogo } from '../../components/brand/CardBrandLogo';
import { detectCardBrand, maskCardNumber } from '../../lib/card';
import styles from './CardPreview.module.css';

export const CardPreview = ({ number, holder, expiry }: { number: string; holder: string; expiry: string }) => {
  const brand = detectCardBrand(number);
  return (
    <div className={styles.card} aria-hidden="true">
      <div className={styles.top}>
        <span className={styles.chip} />
        {brand !== 'UNKNOWN' && (
          <span className={styles.brand}>
            <CardBrandLogo brand={brand} height={18} />
          </span>
        )}
      </div>
      <span className={styles.number}>{maskCardNumber(number)}</span>
      <div className={styles.bottom}>
        <span className={styles.holder}>
          <span className={styles.caption}>Titular</span>
          {holder.trim() || 'Nombre del titular'}
        </span>
        <span>
          <span className={styles.caption}>Vence</span>
          {expiry || 'MM/AA'}
        </span>
      </div>
    </div>
  );
};
