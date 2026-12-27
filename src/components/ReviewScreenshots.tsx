'use client';

import { useEffect, useState } from 'react';
import { useProductConfig } from '@/config/ProductConfigProvider';
import { SearchIcon } from '@/components/Icons';
import styles from './ReviewScreenshots.module.css';

export type ReviewScreenshotItem = {
  id: string;
  src: string;
  alt?: string;
  published?: boolean;
  consentConfirmed?: boolean;
  consentConfirmedAt?: string;
};

export default function ReviewScreenshots({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const productConfig = useProductConfig();
  const rawList = (productConfig as { reviewScreenshots?: ReviewScreenshotItem[] }).reviewScreenshots;
  const items = Array.isArray(rawList)
    ? rawList.filter((item) => item && typeof item.src === 'string' && item.src.trim() && item.published !== false)
    : [];

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIndex(null);
      if (e.key === 'ArrowRight' && items.length > 1) {
        setActiveIndex((i) => (i === null ? null : (i - 1 + items.length) % items.length));
      }
      if (e.key === 'ArrowLeft' && items.length > 1) {
        setActiveIndex((i) => (i === null ? null : (i + 1) % items.length));
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeIndex, items.length]);

  if (items.length === 0) return null;

  const activeItem = activeIndex !== null ? items[activeIndex] : null;

  const content = (
    <>
      <div className={styles.header}>
        <span className={styles.eyebrow}>رسائل حقيقية من عملائنا</span>
        <h2 className={styles.title}>لقطات من آراء العملاء</h2>
        <p className={styles.subtitle}>اضغط على أي لقطة لتكبيرها وقراءتها بوضوح</p>
      </div>

      <div className={styles.grid}>
        {items.map((item, idx) => (
          <button
            key={item.id || `${item.src}-${idx}`}
            type="button"
            className={styles.card}
            onClick={() => setActiveIndex(idx)}
            aria-label={item.alt ? `عرض لقطة: ${item.alt}` : `تكبير لقطة رأي عميل رقم ${idx + 1}`}
          >
            <div className={styles.thumbWrap}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.src}
                alt={item.alt || `لقطة رأي عميل لمنتج ${productConfig.name}`}
                loading="lazy"
                decoding="async"
                className={styles.thumb}
              />
              <span className={styles.zoomPill} aria-hidden="true">
                <SearchIcon size={13} />
                <span>تكبير</span>
              </span>
            </div>
            {item.alt && <span className={styles.caption}>{item.alt}</span>}
          </button>
        ))}
      </div>

      {activeItem && (
        <div
          className={styles.lightboxBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="معاينة لقطة رأي العميل"
          onClick={() => setActiveIndex(null)}
        >
          <div className={styles.lightboxBody} onClick={(e) => e.stopPropagation()}>
            <div className={styles.lightboxTop}>
              <span className={styles.lightboxCounter}>
                {(activeIndex ?? 0) + 1} / {items.length}
              </span>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setActiveIndex(null)}
                aria-label="إغلاق المعاينة"
              >
                إغلاق ✕
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeItem.src}
              alt={activeItem.alt || `لقطة رأي عميل لمنتج ${productConfig.name}`}
              className={styles.lightboxImg}
            />
            {activeItem.alt && <p className={styles.lightboxCaption}>{activeItem.alt}</p>}
            {items.length > 1 && (
              <div className={styles.lightboxNav}>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => setActiveIndex((i) => (i === null ? 0 : (i - 1 + items.length) % items.length))}
                >
                  السابق →
                </button>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => setActiveIndex((i) => (i === null ? 0 : (i + 1) % items.length))}
                >
                  ← التالي
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );

  if (embedded) {
    return (
      <section className={styles.embeddedSection} aria-label="لقطات آراء العملاء">
        {content}
      </section>
    );
  }

  return (
    <section className={`section ${styles.section}`} aria-label="لقطات آراء العملاء">
      <div className="container">{content}</div>
    </section>
  );
}
