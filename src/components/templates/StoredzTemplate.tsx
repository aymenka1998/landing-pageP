'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProductConfig } from '@/config/ProductConfigProvider';
import { calculateDeliveryPricing, getAvailableWilayas, type DeliveryType } from '@/config/shipping';
import DeliveryTypeSelector from '@/components/DeliveryTypeSelector';
import OrderCommitmentCheckbox from '@/components/OrderCommitmentCheckbox';
import VariantSelector from '@/components/VariantSelector';
import ReviewScreenshots from '@/components/ReviewScreenshots';
import TurnstileWidget from '@/components/TurnstileWidget';
import { useOrderSecurity } from '@/hooks/useOrderSecurity';
import {
  formatVariantSummary,
  getDefaultVariantSelection,
  normalizeProductVariants,
  validateSelectedVariant,
} from '@/lib/variants';
import styles from './StoredzTemplate.module.css';

type OrderFormData = {
  name: string;
  phone: string;
  city: string;
  address: string;
  deliveryType: DeliveryType | '';
  commitment: boolean;
  color: string;
  size: string;
  qty: number;
  notes: string;
};

function formatPrice(value: number) {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('en-US');
}

export default function StoredzTemplate() {
  const router = useRouter();
  const productConfig = useProductConfig();

  const images = productConfig.images?.length
    ? productConfig.images
    : [{ src: '/images/product-hero.jpg', title: productConfig.name, desc: productConfig.tagline }];

  const variants = normalizeProductVariants(productConfig.variants);
  const defaultVariant = getDefaultVariantSelection(variants);
  const initialImageIdx = defaultVariant.colorImageIndex !== null && defaultVariant.colorImageIndex < images.length
    ? defaultVariant.colorImageIndex
    : 0;

  const [selectedImageIndex, setSelectedImageIndex] = useState(initialImageIdx);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [showStickyBar, setShowStickyBar] = useState(true);
  const [showNotes, setShowNotes] = useState(false);

  const formCardRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const availableWilayas = getAvailableWilayas(productConfig.shippingSettings, productConfig.cities);
  const [formData, setFormData] = useState<OrderFormData>({
    name: '',
    phone: '',
    city: '',
    address: '',
    deliveryType: '',
    commitment: false,
    color: defaultVariant.color,
    size: defaultVariant.size,
    qty: 1,
    notes: '',
  });
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [fallbackWaUrl, setFallbackWaUrl] = useState('');
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    city?: string;
    deliveryType?: string;
    commitment?: string;
    qty?: string;
    color?: string;
    size?: string;
  }>({});
  const {
    formToken,
    turnstileEnabled,
    turnstileSiteKey,
    turnstileToken,
    setTurnstileToken,
  } = useOrderSecurity(productConfig.slug);

  const safeImageIndex = selectedImageIndex < images.length ? selectedImageIndex : 0;
  const currentImage = images[safeImageIndex] || images[0];

  const price = Number(productConfig.price) || 0;
  const oldPrice = Number(productConfig.oldPrice) || 0;
  const hasDiscount = oldPrice > price && price > 0;
  const discountPercent = hasDiscount ? Math.round((1 - price / oldPrice) * 100) : 0;
  const unitSavings = hasDiscount ? oldPrice - price : 0;
  const maxQty = Number.isInteger(Number(productConfig.maxQty)) && Number(productConfig.maxQty) >= 1
    ? Number(productConfig.maxQty)
    : 10;

  const rawCurrency = (productConfig.currency || '').trim();
  const displayCurrency = !rawCurrency || rawCurrency === 'دج' ? 'د.ج' : rawCurrency;

  const selectedCity = availableWilayas.some((w) => w.name === formData.city)
    ? formData.city
    : '';
  const hasSelectedCity = Boolean(selectedCity);
  const hasSelectedDelivery = formData.deliveryType === 'home' || formData.deliveryType === 'desk';
  const selectedColor = variants.hasColors
    ? (variants.colors.some((c) => c.name === formData.color && c.available) ? formData.color : defaultVariant.color)
    : '';
  const selectedSize = variants.hasSizes
    ? (variants.sizes.some((s) => s.name === formData.size && s.available) ? formData.size : defaultVariant.size)
    : '';

  const subtotal = formData.qty * price;
  const pricing = calculateDeliveryPricing({
    shippingSettings: productConfig.shippingSettings,
    productShipping: productConfig.shipping,
    city: selectedCity,
    deliveryType: hasSelectedDelivery ? formData.deliveryType : 'home',
    subtotal,
  });
  const effectiveShippingFee = hasSelectedCity && hasSelectedDelivery ? pricing.shippingFee : 0;
  const total = subtotal + effectiveShippingFee;
  const totalSavings = unitSavings * formData.qty;
  const wilayasCount = availableWilayas.length || 69;

  const testimonials = Array.isArray(productConfig.testimonials) ? productConfig.testimonials : [];
  const features = Array.isArray(productConfig.features) ? productConfig.features : [];
  const faq = Array.isArray(productConfig.faq) ? productConfig.faq : [];
  const storeName = productConfig.footer?.brand?.trim() || productConfig.name;
  const currentYear = new Date().getFullYear();

  const avgRating = testimonials.length
    ? (testimonials.reduce((acc, item) => acc + (Number(item.rating) || 5), 0) / testimonials.length).toFixed(1)
    : '4.9';

  useEffect(() => {
    const target = formCardRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setShowStickyBar(!entry.isIntersecting);
      },
      { threshold: 0.15 },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const scrollToOrderForm = () => {
    const target = formCardRef.current || document.getElementById('order-form');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches) {
        setTimeout(() => {
          nameInputRef.current?.focus({ preventScroll: true });
        }, 450);
      }
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'qty') setFormData((current) => ({ ...current, qty: Number(value) }));
    if (name === 'name') setFormData((current) => ({ ...current, name: value }));
    if (name === 'phone') setFormData((current) => ({ ...current, phone: value }));
    if (name === 'city') setFormData((current) => ({ ...current, city: value }));
    if (name === 'address') setFormData((current) => ({ ...current, address: value }));
    if (name === 'notes') setFormData((current) => ({ ...current, notes: value }));
    if (errors[name as keyof typeof errors]) {
      setErrors((current) => ({ ...current, [name]: '' }));
    }
  };

  const updateQty = (delta: number) => {
    setFormData((current) => {
      const next = Math.min(maxQty, Math.max(1, (Number(current.qty) || 1) + delta));
      return { ...current, qty: next };
    });
    if (errors.qty) setErrors((current) => ({ ...current, qty: '' }));
  };

  const validate = () => {
    const newErrors: typeof errors = {};
    if (!formData.name.trim()) newErrors.name = 'الاسم الكامل مطلوب';
    const phone = formData.phone
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[\s().-]/g, '');
    if (!/^(?:0?[567]\d{8}|(?:\+|00)?2130?[567]\d{8})$/.test(phone)) {
      newErrors.phone = 'أدخل رقم هاتف جزائري صالحاً (يبدأ بـ 05 أو 06 أو 07)';
    }
    if (!hasSelectedCity) {
      newErrors.city = 'يرجى اختيار الولاية أولاً';
    }
    if (!hasSelectedDelivery) {
      newErrors.deliveryType = 'يرجى اختيار طريقة التوصيل (للمنزل أو للمكتب)';
    }
    if (!formData.commitment) {
      newErrors.commitment = 'يرجى الضغط على «أتعهد بتأكيد الطلب» لإتمام طلبك';
    }
    if (!Number.isInteger(Number(formData.qty)) || Number(formData.qty) < 1 || Number(formData.qty) > maxQty) {
      newErrors.qty = `الكمية يجب أن تكون بين 1 و ${maxQty}`;
    }
    const variantCheck = validateSelectedVariant(productConfig.variants, selectedColor, selectedSize);
    if (!variantCheck.valid) {
      if (variants.hasColors && !selectedColor) newErrors.color = `اختر ${variants.colorLabel}`;
      if (variants.hasSizes && !selectedSize) newErrors.size = `اختر ${variants.sizeLabel}`;
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;

    setStatus('loading');
    setSaveMessage('');
    setFallbackWaUrl('');

    const computedSubtotal = formData.qty * price;
    const computedPricing = calculateDeliveryPricing({
      shippingSettings: productConfig.shippingSettings,
      productShipping: productConfig.shipping,
      city: selectedCity,
      deliveryType: formData.deliveryType,
      subtotal: computedSubtotal,
    });
    const computedTotal = computedSubtotal + computedPricing.shippingFee;
    const orderData = {
      name: formData.name,
      phone: formData.phone,
      city: selectedCity,
      address: formData.address,
      deliveryType: computedPricing.deliveryType,
      shippingFee: computedPricing.shippingFee,
      subtotal: computedSubtotal,
      qty: Number(formData.qty),
      notes: formData.notes,
      website: String(new FormData(e.currentTarget).get('website') || ''),
      formToken,
      turnstileToken,
      product: productConfig.name,
      color: selectedColor,
      size: selectedSize,
      variant: formatVariantSummary(selectedColor, selectedSize),
      price,
      total: computedTotal,
      currency: productConfig.currency,
      date: new Date().toLocaleString('ar-DZ'),
      slug: productConfig.slug,
    };

    const waNumber = String(productConfig.whatsappNumber || '').replace(/[^\d]/g, '');
    const message = productConfig.whatsappMessage(orderData);
    const waUrl = waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}` : '';
    const autoWhatsapp = Boolean(productConfig.thankYou?.autoWhatsapp && waUrl);
    const whatsappTab = autoWhatsapp ? window.open('about:blank', '_blank') : null;

    try {
      const response = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderData),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || result?.success !== true) {
        if (whatsappTab) whatsappTab.close();
        setStatus('error');
        setSaveMessage(result?.message || 'تعذر تسجيل الطلب. أعد المحاولة أو أكمله عبر واتساب.');
        if (waUrl) setFallbackWaUrl(waUrl);
        return;
      }

      setStatus('success');
      if (autoWhatsapp && whatsappTab) {
        whatsappTab.location.href = waUrl;
      }

      const params = new URLSearchParams({
        qty: String(orderData.qty),
        total: String(result.total ?? orderData.total),
        city: selectedCity,
        deliveryType: computedPricing.deliveryType,
      });
      if (selectedColor) params.set('color', selectedColor);
      if (selectedSize) params.set('size', selectedSize);
      if (productConfig.slug) params.set('slug', productConfig.slug);
      router.push(`/thank-you?${params.toString()}`);
    } catch {
      if (whatsappTab) whatsappTab.close();
      setStatus('error');
      setSaveMessage('تعذر الاتصال بخدمة تسجيل الطلب. يمكنك إكماله عبر واتساب.');
      if (waUrl) setFallbackWaUrl(waUrl);
    }
  };

  return (
    <div className={styles.wrapper}>
      {/* Top Slim Non-Clickable Trust Bar */}
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <div className={styles.brandName}>{storeName}</div>
          <div className={styles.trustPill}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span>توصيل سريع لـ {wilayasCount} ولاية • الدفع عند الاستلام</span>
          </div>
        </div>
      </header>

      <div className={styles.container}>
        {/* Hero Grid: Gallery + Offer & Above-the-Fold Order Form */}
        <section className={styles.heroGrid} aria-label="تفاصيل المنتج والطلب السريع">
          {/* Lightweight Sticky Gallery */}
          <div className={styles.galleryColumn}>
            <div className={styles.mainImageCard}>
              {hasDiscount && (
                <span className={styles.discountBadge}>تخفيض -{discountPercent}%</span>
              )}
              {currentImage.title && (
                <span className={styles.imageAngleTag}>{currentImage.title}</span>
              )}
              <Image
                key={currentImage.src}
                src={currentImage.src}
                alt={currentImage.title || productConfig.name}
                fill
                sizes="(max-width: 900px) 100vw, 520px"
                priority
                className={styles.mainImage}
              />
            </div>

            {currentImage.desc && (
              <p className={styles.imageCaption}>{currentImage.desc}</p>
            )}

            {images.length > 1 && (
              <div className={styles.thumbnailsRow} role="tablist" aria-label="صور المنتج">
                {images.map((img, idx) => (
                  <button
                    key={`${img.src}-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={safeImageIndex === idx}
                    aria-label={`عرض ${img.title || `صورة ${idx + 1}`}`}
                    onClick={() => setSelectedImageIndex(idx)}
                    className={`${styles.thumbBtn} ${safeImageIndex === idx ? styles.thumbBtnActive : ''}`}
                  >
                    <Image
                      src={img.src}
                      alt={img.title || productConfig.name}
                      fill
                      sizes="68px"
                      className={styles.thumbImg}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Offer + Direct COD Form Column */}
          <div className={styles.offerColumn}>
            <div className={styles.badgesRow}>
              <span className={styles.stockBadge}>
                <span className={styles.stockDot} aria-hidden="true" />
                متوفر حالياً في المخزون
              </span>
              {productConfig.badge && (
                <span className={styles.promoBadge}>{productConfig.badge}</span>
              )}
            </div>

            <h1 className={styles.productTitle}>{productConfig.name}</h1>

            {productConfig.tagline && (
              <p className={styles.tagline}>{productConfig.tagline}</p>
            )}

            <div className={styles.ratingRow}>
              <span className={styles.stars} aria-label={`تقييم ${avgRating} من 5`}>
                ★★★★★
              </span>
              <span className={styles.ratingScore}>{avgRating}</span>
              <span className={styles.ratingMeta}>
                {testimonials.length > 0
                  ? `(${testimonials.length} تقييم موثق)`
                  : '• منتج عالي الجودة ومطلوب بكثرة'}
              </span>
            </div>

            <div className={styles.priceBox}>
              <div className={styles.priceMainRow}>
                <span className={styles.currentPrice}>
                  {formatPrice(price)} <small>{displayCurrency}</small>
                </span>
                {hasDiscount && (
                  <span className={styles.oldPrice}>
                    {formatPrice(oldPrice)} {displayCurrency}
                  </span>
                )}
              </div>
              <div className={styles.priceBadgesRow}>
                {hasDiscount && (
                  <span className={styles.savePill}>
                    وفّر {formatPrice(unitSavings)} {displayCurrency}
                  </span>
                )}
                <span className={styles.deliveryPill}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="1" y="3" width="15" height="13" />
                    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                    <circle cx="5.5" cy="18.5" r="2.5" />
                    <circle cx="18.5" cy="18.5" r="2.5" />
                  </svg>
                  {productConfig.guaranteeText || 'توصيل سريع • الدفع عند الاستلام'}
                </span>
              </div>
            </div>

            {productConfig.description && (
              <p className={styles.shortDescription}>{productConfig.description}</p>
            )}

            {/* Inline Direct COD Order Form Card */}
            <div id="order-form" ref={formCardRef} className={styles.formCard}>
              <div className={styles.formHeader}>
                <div className={styles.formHeaderIcon} aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                    <line x1="12" y1="22.08" x2="12" y2="12" />
                  </svg>
                </div>
                <div>
                  <h2 className={styles.formHeaderTitle}>اطلب الآن — الدفع عند الاستلام</h2>
                  <p className={styles.formHeaderSub}>أدخل معلوماتك وسنتصل بك لتأكيد الطلب والشحن</p>
                </div>
              </div>

              <form className={styles.formBody} onSubmit={handleSubmit} noValidate>
                {/* Honeypot */}
                <div aria-hidden="true" className={styles.honeypot}>
                  <label htmlFor="order-website">Leave this field empty</label>
                  <input id="order-website" type="text" name="website" tabIndex={-1} autoComplete="off" />
                </div>

                <VariantSelector
                  variants={variants}
                  selectedColor={selectedColor}
                  selectedSize={selectedSize}
                  onColorChange={(colorName, imageIndex) => {
                    setFormData((current) => ({ ...current, color: colorName }));
                    if (imageIndex !== null && imageIndex >= 0 && imageIndex < images.length) {
                      setSelectedImageIndex(imageIndex);
                    }
                    if (errors.color) setErrors((current) => ({ ...current, color: '' }));
                  }}
                  onSizeChange={(sizeName) => {
                    setFormData((current) => ({ ...current, size: sizeName }));
                    if (errors.size) setErrors((current) => ({ ...current, size: '' }));
                  }}
                  colorError={errors.color}
                  sizeError={errors.size}
                />

                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label htmlFor="order-name" className={styles.label}>الاسم الكامل *</label>
                    <input
                      ref={nameInputRef}
                      id="order-name"
                      type="text"
                      name="name"
                      required
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="مثال: محمد بن علي"
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? 'order-name-error' : undefined}
                      className={`${styles.input} ${errors.name ? styles.inputError : ''}`}
                    />
                    {errors.name && <span id="order-name-error" className={styles.errorText}>{errors.name}</span>}
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="order-phone" className={styles.label}>رقم الهاتف *</label>
                    <input
                      id="order-phone"
                      type="tel"
                      name="phone"
                      required
                      value={formData.phone}
                      onChange={handleChange}
                      placeholder="05 / 06 / 07 XX XX XX XX"
                      dir="ltr"
                      aria-invalid={Boolean(errors.phone)}
                      aria-describedby={errors.phone ? 'order-phone-error' : undefined}
                      className={`${styles.input} ${styles.phoneInput} ${errors.phone ? styles.inputError : ''}`}
                    />
                    {errors.phone && <span id="order-phone-error" className={styles.errorText}>{errors.phone}</span>}
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="order-city" className={styles.label}>الولاية *</label>
                    <select
                      id="order-city"
                      name="city"
                      required
                      value={selectedCity}
                      onChange={handleChange}
                      aria-invalid={Boolean(errors.city)}
                      aria-describedby={errors.city ? 'order-city-error' : undefined}
                      className={`${styles.select} ${errors.city ? styles.inputError : ''}`}
                    >
                      <option value="" disabled>
                        — اختر ولايتك أولاً —
                      </option>
                      {availableWilayas.map((wilaya) => (
                        <option key={wilaya.code} value={wilaya.name}>
                          {String(wilaya.code).padStart(2, '0')} — {wilaya.name}
                        </option>
                      ))}
                    </select>
                    {errors.city && <span id="order-city-error" className={styles.errorText}>{errors.city}</span>}
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="order-address" className={styles.label}>البلدية / العنوان</label>
                    <input
                      id="order-address"
                      type="text"
                      name="address"
                      maxLength={300}
                      value={formData.address}
                      onChange={handleChange}
                      placeholder="البلدية أو الحي (اختياري)"
                      className={styles.input}
                    />
                  </div>
                </div>

                <DeliveryTypeSelector
                  deliveryType={hasSelectedDelivery ? pricing.deliveryType : ''}
                  onChange={(next) => {
                    setFormData((current) => ({ ...current, deliveryType: next }));
                    if (errors.deliveryType) setErrors((current) => ({ ...current, deliveryType: '' }));
                  }}
                  homeFee={pricing.homeFee}
                  deskFee={pricing.deskFee}
                  homeEnabled={productConfig.shippingSettings?.homeDeliveryEnabled !== false}
                  deskEnabled={productConfig.shippingSettings?.stopDeskEnabled !== false}
                  currency={displayCurrency}
                  citySelected={hasSelectedCity}
                  error={errors.deliveryType}
                />

                {/* Quantity Stepper + Optional Notes Toggle */}
                <div className={styles.qtyRow}>
                  <div className={styles.qtyControlGroup}>
                    <span className={styles.label}>الكمية المطلوبة</span>
                    <div className={styles.stepper}>
                      <button
                        type="button"
                        onClick={() => updateQty(-1)}
                        disabled={formData.qty <= 1}
                        aria-label="إنقاص الكمية"
                        className={styles.stepperBtn}
                      >
                        −
                      </button>
                      <input
                        id="order-quantity"
                        type="number"
                        name="qty"
                        min={1}
                        max={maxQty}
                        value={formData.qty}
                        onChange={handleChange}
                        aria-label="الكمية"
                        className={styles.stepperInput}
                      />
                      <button
                        type="button"
                        onClick={() => updateQty(1)}
                        disabled={formData.qty >= maxQty}
                        aria-label="زيادة الكمية"
                        className={styles.stepperBtn}
                      >
                        +
                      </button>
                    </div>
                    {errors.qty && <span id="order-quantity-error" className={styles.errorText}>{errors.qty}</span>}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowNotes((v) => !v)}
                    className={styles.notesToggleBtn}
                  >
                    {showNotes ? 'إخفاء الملاحظات −' : '+ إضافة ملاحظة (اختياري)'}
                  </button>
                </div>

                {showNotes && (
                  <div className={styles.notesWrap}>
                    <label htmlFor="order-notes" className={styles.label}>ملاحظات إضافية</label>
                    <textarea
                      id="order-notes"
                      name="notes"
                      rows={2}
                      value={formData.notes}
                      onChange={handleChange}
                      placeholder="اللون المفضل، وقت التوصيل المناسب، أو أي تفاصيل أخرى..."
                      className={styles.textarea}
                    />
                  </div>
                )}

                {/* Live Order Summary Box */}
                <div className={styles.summaryBox} aria-live="polite">
                  {selectedColor && (
                    <div className={styles.summaryRow}>
                      <span>{variants.colorLabel}</span>
                      <strong>{selectedColor}</strong>
                    </div>
                  )}
                  {selectedSize && (
                    <div className={styles.summaryRow}>
                      <span>{variants.sizeLabel}</span>
                      <strong>{selectedSize}</strong>
                    </div>
                  )}
                  <div className={styles.summaryRow}>
                    <span>سعر الوحدة × {formData.qty}</span>
                    <strong>{formatPrice(price)} × {formData.qty} {displayCurrency}</strong>
                  </div>
                  {hasDiscount && totalSavings > 0 && (
                    <div className={styles.summaryRow}>
                      <span>قيمة التخفيض</span>
                      <strong className={styles.summaryDiscount}>−{formatPrice(totalSavings)} {displayCurrency}</strong>
                    </div>
                  )}
                  <div className={styles.summaryRow}>
                    <span>
                      {hasSelectedCity && hasSelectedDelivery
                        ? `سعر التوصيل (${pricing.deliveryType === 'desk' ? 'للمكتب' : 'للمنزل'})`
                        : 'سعر التوصيل'}
                    </span>
                    <strong>
                      {!hasSelectedCity || !hasSelectedDelivery
                        ? 'يُحسب بعد اختيار الولاية والتوصيل'
                        : pricing.isFreeShipping
                          ? 'مجاني'
                          : `${formatPrice(pricing.shippingFee)} ${displayCurrency}`}
                    </strong>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>طريقة الدفع</span>
                    <span className={styles.summaryCodTag}>الدفع عند الاستلام</span>
                  </div>
                  <div className={styles.summaryDivider} />
                  <div className={styles.summaryTotalRow}>
                    <span>{hasSelectedCity && hasSelectedDelivery ? 'المجموع الإجمالي' : 'مجموع المنتج'}</span>
                    <span className={styles.summaryTotalValue}>
                      {formatPrice(total)} {displayCurrency}
                    </span>
                  </div>
                </div>

                <OrderCommitmentCheckbox
                  checked={formData.commitment}
                  onChange={(next) => {
                    setFormData((current) => ({ ...current, commitment: next }));
                    if (errors.commitment) setErrors((current) => ({ ...current, commitment: '' }));
                  }}
                  error={errors.commitment}
                />

                <TurnstileWidget
                  enabled={turnstileEnabled}
                  siteKey={turnstileSiteKey}
                  onToken={setTurnstileToken}
                />

                <button
                  type="submit"
                  className={styles.submitBtn}
                  disabled={status === 'loading' || status === 'success'}
                >
                  {status === 'idle' && (
                    <>
                      <span>
                        {hasSelectedCity && hasSelectedDelivery
                          ? `تأكيد الطلب الآن — ${formatPrice(total)} ${displayCurrency}`
                          : 'تأكيد الطلب الآن'}
                      </span>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m15 18-6-6 6-6" />
                      </svg>
                    </>
                  )}
                  {status === 'loading' && (
                    <>
                      <span className={styles.spinner} aria-hidden="true" />
                      <span>جارٍ تأكيد طلبك...</span>
                    </>
                  )}
                  {status === 'success' && <span>✓ تم تسجيل طلبك بنجاح! جارٍ التحويل...</span>}
                  {status === 'error' && <span>إعادة محاولة تأكيد الطلب</span>}
                </button>

                {saveMessage && (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`${styles.feedbackMsg} ${status === 'error' ? styles.feedbackError : styles.feedbackSuccess}`}
                  >
                    {saveMessage}
                  </p>
                )}

                {fallbackWaUrl && (
                  <a
                    href={fallbackWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.whatsappFallbackBtn}
                  >
                    إكمال الطلب مباشرة عبر واتساب
                  </a>
                )}

                <p className={styles.formPrivacyNote}>
                  🔒 بياناتك محمية وتُستخدم فقط لتأكيد الطلب والتوصيل.
                </p>
              </form>
            </div>
          </div>
        </section>

        {/* Trust Bar (3 Horizontal Cards) */}
        <section className={styles.trustGrid} aria-label="مميزات الثقة والتوصيل">
          <div className={styles.trustCard}>
            <div className={styles.trustIconBox} aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="6" width="20" height="12" rx="2" />
                <circle cx="12" cy="12" r="2" />
                <path d="M6 12h.01M18 12h.01" />
              </svg>
            </div>
            <div>
              <h3 className={styles.trustTitle}>الدفع عند الاستلام</h3>
              <p className={styles.trustDesc}>لا تدفع شيئاً مسبقاً، ادفع نقداً عند استلام طلبك</p>
            </div>
          </div>

          <div className={styles.trustCard}>
            <div className={styles.trustIconBox} aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="1" y="3" width="15" height="13" />
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                <circle cx="5.5" cy="18.5" r="2.5" />
                <circle cx="18.5" cy="18.5" r="2.5" />
              </svg>
            </div>
            <div>
              <h3 className={styles.trustTitle}>توصيل سريع لجميع الولايات</h3>
              <p className={styles.trustDesc}>شحن موثوق لـ {wilayasCount} ولاية إلى باب المنزل أو مكتب التوصيل</p>
            </div>
          </div>

          <div className={styles.trustCard}>
            <div className={styles.trustIconBox} aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
            </div>
            <div>
              <h3 className={styles.trustTitle}>تأكيد هاتفي سريع</h3>
              <p className={styles.trustDesc}>يتصل بك فريقنا لتأكيد طلبك والإجابة عن استفساراتك</p>
            </div>
          </div>
        </section>

        {/* Product Features & Details Section */}
        {features.length > 0 && (
          <section className={styles.contentCard} aria-label="مميزات المنتج">
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>لماذا تختار {productConfig.name}؟</h2>
              <p className={styles.sectionSubtitle}>أهم المميزات والتفاصيل التي تجعله خيارك الأمثل</p>
            </div>
            <div className={styles.featuresGrid}>
              {features.map((feature, index) => (
                <div key={index} className={styles.featureItem}>
                  <div className={styles.featureIcon}>{feature.icon || '✓'}</div>
                  <div>
                    <h3 className={styles.featureTitle}>{feature.title}</h3>
                    <p className={styles.featureDesc}>{feature.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Authentic Customer Message Screenshots Gallery (Does not alter star ratings) */}
        <ReviewScreenshots embedded />

        {/* Testimonials Section */}
        {testimonials.length > 0 && (
          <section className={styles.contentCard} aria-label="آراء العملاء">
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>آراء عملائنا</h2>
              <p className={styles.sectionSubtitle}>تجارب حقيقية لعملاء طلبوا المنتج واستلموه</p>
            </div>
            <div className={styles.testimonialsGrid}>
              {testimonials.map((item, idx) => {
                const rating = Math.min(5, Math.max(1, Number(item.rating) || 5));
                return (
                  <article key={idx} className={styles.testimonialItem}>
                    <div className={styles.testimonialStars} aria-label={`تقييم ${rating} من 5`}>
                      {'★'.repeat(rating)}{'☆'.repeat(5 - rating)}
                    </div>
                    <p className={styles.testimonialText}>{item.text}</p>
                    <div className={styles.testimonialAuthor}>
                      <strong>{item.name}</strong>
                      {item.city && <span>{item.city}</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* FAQ Section */}
        {faq.length > 0 && (
          <section className={styles.contentCard} aria-label="الأسئلة الشائعة">
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>الأسئلة الشائعة</h2>
              <p className={styles.sectionSubtitle}>إجابات واضحة على أكثر الأسئلة التي يطرحها عملاؤنا</p>
            </div>
            <div className={styles.faqList}>
              {faq.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={idx} className={`${styles.faqItem} ${isOpen ? styles.faqItemOpen : ''}`}>
                    <button
                      type="button"
                      className={styles.faqQuestion}
                      aria-expanded={isOpen}
                      aria-controls={`storedz-faq-${idx}`}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    >
                      <span>{item.question}</span>
                      <span className={styles.faqToggleIcon} aria-hidden="true">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                    <div id={`storedz-faq-${idx}`} className={styles.faqAnswerWrap} hidden={!isOpen}>
                      <p className={styles.faqAnswer}>{item.answer}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Bottom CTA Strip */}
        <section className={styles.ctaBanner}>
          <div>
            <h2 className={styles.ctaTitle}>جاهز لطلب {productConfig.name}؟</h2>
            <p className={styles.ctaSubtitle}>
              الكمية محدودة — اطلب الآن بسعر {formatPrice(price)} {displayCurrency} وادفع عند الاستلام
            </p>
          </div>
          <button type="button" onClick={scrollToOrderForm} className={styles.ctaButton}>
            اطلب الآن ↑
          </button>
        </section>
      </div>

      {/* Minimal Distraction-Free Legal Footer */}
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>© {currentYear} {storeName}. جميع الحقوق محفوظة.</span>
          <Link href="/privacy" className={styles.footerLink}>سياسة الخصوصية</Link>
        </div>
      </footer>

      {/* Sticky Mobile Order Bar (auto-hidden when order form is visible) */}
      <div className={`${styles.stickyMobileBar} ${showStickyBar ? styles.stickyMobileBarVisible : ''}`} aria-hidden={!showStickyBar}>
        <div className={styles.stickyPriceWrap}>
          <span className={styles.stickyCurrentPrice}>
            {formatPrice(price)} {displayCurrency}
          </span>
          {hasDiscount && (
            <span className={styles.stickyOldPrice}>
              {formatPrice(oldPrice)} {displayCurrency}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={scrollToOrderForm}
          tabIndex={showStickyBar ? 0 : -1}
          className={styles.stickyOrderBtn}
        >
          اطلب الآن
        </button>
      </div>
    </div>
  );
}
