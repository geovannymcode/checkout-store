import styles from './Spinner.module.css';

export const Spinner = ({ size = 24, label }: { size?: number; label?: string }) => (
  <span
    className={styles.spinner}
    style={{ width: size, height: size }}
    role={label ? 'status' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  />
);
