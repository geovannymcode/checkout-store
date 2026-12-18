import { ReactNode, useId } from 'react';
import styles from './Backdrop.module.css';
import { useScrollLock } from './use-scroll-lock';

interface BackdropProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backDisabled?: boolean;
  children: ReactNode;
}

export const Backdrop = ({ title, subtitle, onBack, backDisabled = false, children }: BackdropProps) => {
  const titleId = useId();
  useScrollLock(true);
  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className={styles.backLayer}>
        {onBack && (
          <button
            type="button"
            className={styles.backButton}
            onClick={onBack}
            disabled={backDisabled}
            aria-label="Volver a editar los datos"
          >
            ←
          </button>
        )}
        <div>
          <h2 id={titleId} className={styles.backTitle}>
            {title}
          </h2>
          {subtitle && <p className={styles.backSubtitle}>{subtitle}</p>}
        </div>
      </div>
      <section className={styles.frontLayer}>{children}</section>
    </div>
  );
};
