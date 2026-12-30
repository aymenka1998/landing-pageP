'use client';

import type { NormalizedProductVariants } from '@/lib/variants';
import styles from './VariantSelector.module.css';

export default function VariantSelector({
  variants,
  selectedColor,
  selectedSize,
  onColorChange,
  onSizeChange,
  colorError,
  sizeError,
  variant = 'light',
}: {
  variants: NormalizedProductVariants;
  selectedColor: string;
  selectedSize: string;
  onColorChange: (colorName: string, imageIndex: number | null) => void;
  onSizeChange: (sizeName: string) => void;
  colorError?: string;
  sizeError?: string;
  variant?: 'light' | 'auto';
}) {
  if (!variants.hasAny) return null;

  return (
    <div className={`${styles.wrap} ${variant === 'auto' ? styles.autoTheme : ''}`}>
      {variants.hasColors && (
        <div className={styles.group} role="radiogroup" aria-label={variants.colorLabel}>
          <div className={styles.header}>
            <span className={styles.label}>{variants.colorLabel} *</span>
            {selectedColor && <span className={styles.selectedValue}>{selectedColor}</span>}
          </div>
          <div className={styles.optionsGrid}>
            {variants.colors.map((color) => {
              const isSelected = selectedColor === color.name;
              const isDisabled = !color.available;
              return (
                <button
                  key={color.name}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-disabled={isDisabled}
                  disabled={isDisabled}
                  onClick={() => {
                    if (!isDisabled) onColorChange(color.name, color.imageIndex);
                  }}
                  className={`${styles.colorBtn} ${isSelected ? styles.active : ''} ${isDisabled ? styles.soldOut : ''}`}
                >
                  <span
                    className={styles.colorSwatch}
                    style={{ backgroundColor: color.hex }}
                    aria-hidden="true"
                  />
                  <span className={styles.optionText}>{color.name}</span>
                  {isDisabled && <span className={styles.soldOutTag}>نفد</span>}
                </button>
              );
            })}
          </div>
          {colorError && <span className={styles.errorText}>{colorError}</span>}
        </div>
      )}

      {variants.hasSizes && (
        <div className={styles.group} role="radiogroup" aria-label={variants.sizeLabel}>
          <div className={styles.header}>
            <span className={styles.label}>{variants.sizeLabel} *</span>
            {selectedSize && <span className={styles.selectedValue}>{selectedSize}</span>}
          </div>
          <div className={styles.sizesGrid}>
            {variants.sizes.map((size) => {
              const isSelected = selectedSize === size.name;
              const isDisabled = !size.available;
              return (
                <button
                  key={size.name}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-disabled={isDisabled}
                  disabled={isDisabled}
                  onClick={() => {
                    if (!isDisabled) onSizeChange(size.name);
                  }}
                  className={`${styles.sizeBtn} ${isSelected ? styles.active : ''} ${isDisabled ? styles.soldOut : ''}`}
                >
                  <span className={styles.optionText}>{size.name}</span>
                  {isDisabled && <span className={styles.soldOutTag}>نفد</span>}
                </button>
              );
            })}
          </div>
          {sizeError && <span className={styles.errorText}>{sizeError}</span>}
        </div>
      )}
    </div>
  );
}
