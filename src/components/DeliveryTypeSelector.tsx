'use client';

import type { DeliveryType } from '@/config/shipping';
import { BuildingIcon, HomeIcon } from '@/components/Icons';
import styles from './DeliveryTypeSelector.module.css';

function formatPrice(value: number) {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('en-US');
}

export default function DeliveryTypeSelector({
  deliveryType,
  onChange,
  homeFee,
  deskFee,
  homeEnabled,
  deskEnabled,
  currency,
  citySelected = true,
  error = '',
  variant = 'light',
}: {
  deliveryType: DeliveryType | '';
  onChange: (next: DeliveryType) => void;
  homeFee: number;
  deskFee: number;
  homeEnabled: boolean;
  deskEnabled: boolean;
  currency: string;
  citySelected?: boolean;
  error?: string;
  variant?: 'light' | 'auto';
}) {
  if (!homeEnabled && !deskEnabled) return null;

  return (
    <div
      className={`${styles.wrap} ${variant === 'auto' ? styles.autoTheme : ''}`}
      role="radiogroup"
      aria-label="طريقة التوصيل"
    >
      <div className={styles.title}>اختر طريقة التوصيل *</div>

      {!citySelected ? (
        <div className={`${styles.lockedHint} ${error ? styles.lockedHintError : ''}`}>
          <span>📍</span>
          <span>اختر ولايتك أولاً لتظهر لك أسعار التوصيل للمنزل وللمكتب (Stop Desk)</span>
        </div>
      ) : (
        <div className={styles.grid}>
          {homeEnabled && (
            <button
              type="button"
              role="radio"
              aria-checked={deliveryType === 'home'}
              onClick={() => onChange('home')}
              className={`${styles.option} ${deliveryType === 'home' ? styles.optionActive : ''}`}
            >
              <div className={styles.optionTop}>
                <span className={styles.radioDot} aria-hidden="true" />
                <HomeIcon size={17} className={styles.optionIcon} />
                <span className={styles.optionLabel}>التوصيل للمنزل</span>
              </div>
              <div className={styles.optionSub}>إلى باب المنزل (Domicile)</div>
              <div className={styles.optionPrice}>
                {homeFee === 0 ? 'مجاني' : `${formatPrice(homeFee)} ${currency}`}
              </div>
            </button>
          )}

          {deskEnabled && (
            <button
              type="button"
              role="radio"
              aria-checked={deliveryType === 'desk'}
              onClick={() => onChange('desk')}
              className={`${styles.option} ${deliveryType === 'desk' ? styles.optionActive : ''}`}
            >
              <div className={styles.optionTop}>
                <span className={styles.radioDot} aria-hidden="true" />
                <BuildingIcon size={17} className={styles.optionIcon} />
                <span className={styles.optionLabel}>التوصيل للمكتب</span>
              </div>
              <div className={styles.optionSub}>استلام من مكتب التوصيل (Stop Desk)</div>
              <div className={styles.optionPrice}>
                {deskFee === 0 ? 'مجاني' : `${formatPrice(deskFee)} ${currency}`}
              </div>
            </button>
          )}
        </div>
      )}

      {error && <span className={styles.errorText}>{error}</span>}
    </div>
  );
}
