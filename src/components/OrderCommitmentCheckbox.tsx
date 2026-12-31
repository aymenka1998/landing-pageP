'use client';

import styles from './OrderCommitmentCheckbox.module.css';

export default function OrderCommitmentCheckbox({
  checked,
  onChange,
  error = '',
  id = 'order-commitment',
  variant = 'light',
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  error?: string;
  id?: string;
  variant?: 'light' | 'auto';
}) {
  return (
    <div className={`${styles.wrap} ${variant === 'auto' ? styles.autoTheme : ''}`}>
      <label
        htmlFor={id}
        className={`${styles.box} ${checked ? styles.boxChecked : ''} ${error ? styles.boxError : ''}`}
      >
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={styles.checkbox}
        />
        <span className={styles.textWrap}>
          <span className={styles.title}>أتعهد بتأكيد الطلب *</span>
          <span className={styles.sub}>
            أؤكد أن معلوماتي صحيحة وأتعهد بالرد على مكالمة التأكيد واستلام الطلب عند التوصيل.
          </span>
        </span>
      </label>
      {error && (
        <span id={`${id}-error`} className={styles.errorText}>
          {error}
        </span>
      )}
    </div>
  );
}
