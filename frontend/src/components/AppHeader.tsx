import styles from './AppHeader.module.css';

export const AppHeader = () => (
  <header className={styles.header}>
    <div className={styles.inner}>
      <span className={styles.logo} aria-hidden="true">
        <svg viewBox="0 0 32 32" width="22" height="22">
          <path d="M9 12h14l-1.5 10h-11z" fill="none" stroke="#c6f56b" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 12a4 4 0 0 1 8 0" fill="none" stroke="#c6f56b" strokeWidth="2" />
        </svg>
      </span>
      <span className={styles.name}>Checkout Store</span>
    </div>
  </header>
);
