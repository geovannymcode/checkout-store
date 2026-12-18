import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { CardBrandLogo } from '../../components/brand/CardBrandLogo';
import { Alert } from '../../components/ui/Alert';
import { Backdrop } from '../../components/ui/Backdrop';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { formatCents } from '../../lib/money';
import { summaryClosed } from './checkout-slice';
import { pay } from './checkout-thunks';
import styles from './SummaryBackdrop.module.css';

export const SummaryBackdrop = () => {
  const dispatch = useAppDispatch();
  const { step, quote, card, delivery, busy, error } = useAppSelector((state) => state.checkout);
  const processing = step === 'PROCESSING';

  if (!quote || !delivery) {
    return null;
  }
  const { product, amounts } = quote;

  return (
    <Backdrop
      title={processing ? 'Procesando tu pago' : 'Resumen de tu pago'}
      subtitle={processing ? 'No cierres ni recargues esta página' : 'Revisa antes de pagar'}
      onBack={() => dispatch(summaryClosed())}
      backDisabled={processing}
    >
      {processing ? (
        <div className={styles.processing}>
          <Spinner size={44} label="Procesando pago" />
          <p>Estamos confirmando tu pago con la pasarela…</p>
        </div>
      ) : (
        <div className={styles.content}>
          <div className={styles.product}>
            <img className={styles.thumb} src={product.imageUrl} alt="" width={64} height={64} decoding="async" />
            <div>
              <p className={styles.productName}>{product.name}</p>
              <p className={styles.muted}>Cantidad: {quote.quantity}</p>
            </div>
          </div>

          <dl className={styles.lines}>
            <div className={styles.line}>
              <dt>Producto</dt>
              <dd>{formatCents(amounts.productAmountInCents)}</dd>
            </div>
            <div className={styles.line}>
              <dt>Tarifa base</dt>
              <dd>{formatCents(amounts.baseFeeInCents)}</dd>
            </div>
            <div className={styles.line}>
              <dt>Envío</dt>
              <dd>{formatCents(amounts.deliveryFeeInCents)}</dd>
            </div>
            <div className={`${styles.line} ${styles.total}`}>
              <dt>Total</dt>
              <dd>{formatCents(amounts.totalInCents)}</dd>
            </div>
          </dl>

          <div className={styles.details}>
            {card && (
              <p className={styles.detail}>
                <CardBrandLogo brand={card.brand} />
                <span>
                  •••• {card.lastFour} · {card.installments === 1 ? '1 cuota' : `${card.installments} cuotas`}
                </span>
              </p>
            )}
            <p className={styles.detail}>
              <span className={styles.muted}>
                Entrega a {delivery.fullName}: {delivery.addressLine1}
                {delivery.addressLine2 ? `, ${delivery.addressLine2}` : ''}, {delivery.city}, {delivery.region}
              </span>
            </p>
          </div>

          {error && <Alert>{error}</Alert>}

          <div className={styles.actions}>
            <Button variant="accent" block loading={busy} onClick={() => void dispatch(pay())}>
              Pagar {formatCents(amounts.totalInCents)}
            </Button>
          </div>
        </div>
      )}
    </Backdrop>
  );
};
