import { InputHTMLAttributes, ReactNode, useId } from 'react';
import styles from './Field.module.css';

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  error?: string;
}

export const Checkbox = ({ label, error, ...input }: CheckboxProps) => {
  const id = useId();
  return (
    <div className={styles.field}>
      <div className={styles.checkbox}>
        <input id={id} type="checkbox" aria-invalid={Boolean(error)} {...input} />
        <label htmlFor={id}>{label}</label>
      </div>
      {error && <span className={styles.error}>{error}</span>}
    </div>
  );
};
