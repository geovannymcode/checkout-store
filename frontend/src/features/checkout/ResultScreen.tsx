import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Backdrop } from '../../components/ui/Backdrop';
import { Button } from '../../components/ui/Button';
import { formatCents } from '../../lib/money';
import { TransactionStatus } from '../../services/api-types';
import { finishCheckout, pollTransaction } from './checkout-thunks';
import styles from './ResultScreen.module.css';

interface StatusCopy {
  title: string;
  message: string;
  tone: 'approved' | 'failed' | 'pending';
  icon: string;
}

const COPY: Record<TransactionStatus, StatusCopy> = {
  APPROVED: {
    title: '¡Pago aprobado!',
    message: 'Tu pedido está en preparación. Te enviaremos los detalles de la entrega por correo.',
    tone: 'approved',
    icon: '✓',
  },
  DECLINED: {
    title: 'Pago rechazado',
    message: 'Tu banco no aprobó el pago. No se hizo ningún cobro; puedes intentarlo con otra tarjeta.',
    tone: 'failed',
    icon: '✕',
  },
  VOIDED: {
    title: 'Pago anulado',
    message: 'La transacción fue anulada y no se hizo ningún cobro.',
    tone: 'failed',
    icon: '✕',
  },
  ERROR: {
    title: 'No pudimos procesar el pago',
    message: 'Hubo un problema con la pasarela de pagos. No se hizo ningún cobro; inténtalo de nuevo.',
    tone: 'failed',
    icon: '!',
  },
  PENDING: {
    title: 'Pago en proceso',
    message: 'La pasarela aún no confirma tu pago. Puedes consultar de nuevo en unos segundos.',
    tone: 'pending',
    icon: '…',
  },
};

export const ResultScreen = () => {
  const dispatch = useAppDispatch();
  const { transaction, busy } = useAppSelector((state) => state.checkout);

  if (!transaction) {
    return null;
  }
  const copy = COPY[transaction.status];

  return (
    <Backdrop title="Estado de tu pago" subtitle={`Referencia ${transaction.reference}`}>
      <div className={styles.content}>
        <span className={`${styles.icon} ${styles[copy.tone]}`} aria-hidden="true">
          {copy.icon}
        </span>
        <h3 className={styles.title} role="status">
          {copy.title}
        </h3>
        <p className={styles.message}>{copy.message}</p>

        <dl className={styles.receipt}>
          <div className={styles.row}>
            <dt>Total</dt>
            <dd>{formatCents(transaction.amounts.totalInCents)}</dd>
          </div>
          {transaction.card && (
            <div className={styles.row}>
              <dt>Tarjeta</dt>
              <dd>
                {transaction.card.brand} •••• {transaction.card.lastFour}
              </dd>
            </div>
          )}
          <div className={styles.row}>
            <dt>Transacción</dt>
            <dd>{transaction.id}</dd>
          </div>
        </dl>

        <div className={styles.actions}>
          {transaction.status === 'PENDING' && (
            <Button variant="ghost" block loading={busy} onClick={() => void dispatch(pollTransaction(transaction.id))}>
              Consultar de nuevo
            </Button>
          )}
          <Button variant="primary" block disabled={busy} onClick={() => void dispatch(finishCheckout())}>
            Volver a la tienda
          </Button>
        </div>
      </div>
    </Backdrop>
  );
};
