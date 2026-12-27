'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProductConfig } from '@/config/ProductConfigProvider';
import { calculateDeliveryPricing, getAvailableWilayas, type DeliveryType } from '@/config/shipping';
import DeliveryTypeSelector from '@/components/DeliveryTypeSelector';
import ReviewScreenshots from '@/components/ReviewScreenshots';
import TurnstileWidget from '@/components/TurnstileWidget';
import { useOrderSecurity } from '@/hooks/useOrderSecurity';
import styles from './CosmeticsTemplate.module.css';

type OrderFormData = {
  name: string;
  phone: string;
  city: string;
  address: string;
  deliveryType: DeliveryType;
  qty: number;
  notes: string;
};

function formatPrice(value: number) {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('en-US');
}

export default function CosmeticsTemplate() {
  const router = useRouter();
  const productConfig = useProductConfig();

  const images = productConfig.images?.length
    ? productConfig.images
    : [{ src: '/images/product-hero.jpg', title: productConfig.name, desc: productConfig.tagline }];

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [showStickyBar, setShowStickyBar] = useState(true);
  const [showNotes, setShowNotes] = useState(false);

  const formCardRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const availableWilayas = getAvailableWilayas(productConfig.shippingSettings, productConfig.cities);
  const defaultCity = availableWilayas[0]?.name || '';
  const defaultDeliveryType: DeliveryType = productConfig.shippingSettings?.homeDeliveryEnabled === false ? 'desk' : 'home';

  const [formData, setFormData] = useState<OrderFormData>({
    name: '',
    phone: '',
    city: defaultCity,
    address: '',
    deliveryType: defaultDeliveryType,
    qty: 1,
    notes: '',
  });
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [fallbackWaUrl, setFallbackWaUrl] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string; qty?: string }>({});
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
  const unitSavings = hasDiscount ? oldPrice - price : 0;
  const maxQty = Number.isInteger(Number(productConfig.maxQty)) && Number(productConfig.maxQty) >= 1
    ? Number(productConfig.maxQty)
    : 10;

  const rawCurrency = (productConfig.currency || '').trim();
  const displayCurrency = !rawCurrency || rawCurrency === 'دج' ? 'د.ج' : rawCurrency;

  const selectedCity = availableWilayas.some((w) => w.name === formData.city) ? formData.city : defaultCity;
  const shippingCoverage = availableWilayas.length > 0 ? `توصيل لـ ${availableWilayas.length} ولاية` : 'توصيل لجميع الولايات';

  const subtotal = formData.qty * price;
  const pricing = calculateDeliveryPricing({
    shippingSettings: productConfig.shippingSettings,
    productShipping: productConfig.shipping,
    city: selectedCity,
    deliveryType: formData.deliveryType,
    subtotal,
  });
  const total = subtotal + pricing.shippingFee;
  const totalOld = formData.qty * oldPrice;
  const totalSavings = unitSavings * formData.qty;

  const features = Array.isArray(productConfig.features)
    ? productConfig.features.filter((item) => item && (item.title?.trim() || item.description?.trim()))
    : [];
  const steps = Array.isArray(productConfig.steps)
    ? productConfig.steps.filter((item) => item && (item.title?.trim() || item.description?.trim()))
    : [];
  const testimonials = Array.isArray(productConfig.testimonials)
    ? productConfig.testimonials.filter((item) => item && item.text?.trim())
    : [];
  const faq = Array.isArray(productConfig.faq)
    ? productConfig.faq.filter((item) => item && (item.question?.trim() || item.answer?.trim()))
    : [];

  const storeName = productConfig.footer?.brand?.trim() || productConfig.name;
  const productType = typeof productConfig.type === 'string' ? productConfig.type.trim() : '';
  const productBadge = typeof productConfig.badge === 'string' ? productConfig.badge.trim() : '';
  const guaranteeText = typeof productConfig.guaranteeText === 'string' ? productConfig.guaranteeText.trim() : '';
  const currentYear = new Date().getFullYear();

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
    if (!Number.isInteger(Number(formData.qty)) || Number(formData.qty) < 1 || Number(formData.qty) > maxQty) {
      newErrors.qty = `الكمية يجب أن تكون بين 1 و ${maxQty}`;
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
      {/* 1. Compact Top Trust Bar (Warm Alabaster, Single-Line Editorial) */}
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <span className={styles.brandName}>{storeName}</span>
          <div className={styles.topBarMeta}>
            <span className={styles.topBarItem}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span>الدفع عند الاستلام</span>
            </span>
            <span className={styles.topBarDivider} aria-hidden="true" />
            <span className={styles.topBarItem}>{shippingCoverage}</span>
          </div>
        </div>
      </header>

      <div className={styles.container}>
        {/* 2. Hero & Media Gallery (Above the Fold) */}
        <section className={styles.heroGrid} aria-label="عرض المنتج والتفاصيل الأساسية">
          <div className={styles.galleryColumn}>
            <div className={styles.mainImageFrame}>
              <span className={styles.authenticBadge}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                أصلي 100%
              </span>
              {currentImage.title && (
                <span className={styles.imageLabelPill}>{currentImage.title}</span>
              )}
              <Image
                key={currentImage.src}
                src={currentImage.src}
                alt={currentImage.title || productConfig.name}
                fill
                sizes="(max-width: 960px) 100vw, 520px"
                priority
                className={styles.mainImage}
              />
            </div>

            {images.length > 1 && (
              <div className={styles.thumbnailsStrip} role="tablist" aria-label="معرض صور المنتج">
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
                      sizes="72px"
                      className={styles.thumbImg}
                    />
                  </button>
                ))}
              </div>
            )}

            {currentImage.desc && (
              <p className={styles.imageCaption}>{currentImage.desc}</p>
            )}
          </div>

          <div className={styles.heroContent}>
            <div className={styles.metaPillsRow}>
              {productType && (
                <span className={styles.categoryEyebrow}>{productType}</span>
              )}
              <span className={styles.availabilityPill}>
                <span className={styles.availabilityDot} aria-hidden="true" />
                متوفر حالياً في المخزون
              </span>
              {productBadge && (
                <span className={styles.subtleNotePill}>{productBadge}</span>
              )}
            </div>

            <h1 className={styles.productTitle}>{productConfig.name}</h1>

            {productConfig.tagline && (
              <p className={styles.productSubtitle}>{productConfig.tagline}</p>
            )}

            <div className={styles.priceBlock}>
              <div className={styles.priceLine}>
                <span className={styles.currentPrice}>
                  {formatPrice(price)} <small>{displayCurrency}</small>
                </span>
                {hasDiscount && (
                  <span className={styles.comparePrice}>
                    {formatPrice(oldPrice)} {displayCurrency}
                  </span>
                )}
                {hasDiscount && (
                  <span className={styles.mutedDiscountPill}>
                    وفر {formatPrice(unitSavings)} {displayCurrency}
                  </span>
                )}
              </div>

              <div className={styles.shippingLine}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="1" y="3" width="15" height="13" rx="1.5" />
                  <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                  <circle cx="5.5" cy="18.5" r="2.2" />
                  <circle cx="18.5" cy="18.5" r="2.2" />
                </svg>
                <span>{guaranteeText || `${shippingCoverage} • الدفع عند الاستلام`}</span>
              </div>
            </div>

            {productConfig.description && (
              <p className={styles.productDescription}>{productConfig.description}</p>
            )}

            <div className={styles.heroActions}>
              <button
                type="button"
                onClick={scrollToOrderForm}
                className={styles.heroCtaBtn}
              >
                <span>اطلب الآن — {formatPrice(total)} {displayCurrency}</span>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 5v14" />
                  <path d="m19 12-7 7-7-7" />
                </svg>
              </button>
              <p className={styles.heroActionNote}>
                بدون دفع مسبق • يتم تأكيد طلبك هاتفياً قبل الشحن
              </p>
            </div>
          </div>
        </section>

        {/* 3. Authenticity & Reassurance Strip */}
        <section className={styles.reassuranceStrip} aria-label="ضمانات الجودة والتوصيل">
          <div className={styles.reassuranceItem}>
            <div className={styles.reassuranceIcon} aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div>
              <h2 className={styles.reassuranceTitle}>منتج أصلي 100%</h2>
              <p className={styles.reassuranceDesc}>جودة موثوقة ومطابقة للوصف</p>
            </div>
          </div>

          <div className={styles.reassuranceItem}>
            <div className={styles.reassuranceIcon} aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="6" width="20" height="12" rx="2" />
                <circle cx="12" cy="12" r="2.2" />
                <path d="M6 12h.01M18 12h.01" />
              </svg>
            </div>
            <div>
              <h2 className={styles.reassuranceTitle}>الدفع عند الاستلام</h2>
              <p className={styles.reassuranceDesc}>ادفع نقداً فقط عند استلام طلبك</p>
            </div>
          </div>

          <div className={styles.reassuranceItem}>
            <div className={styles.reassuranceIcon} aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
            </div>
            <div>
              <h2 className={styles.reassuranceTitle}>تغليف آمن ومحكم</h2>
              <p className={styles.reassuranceDesc}>حماية كاملة للعبوة أثناء الشحن</p>
            </div>
          </div>

          <div className={styles.reassuranceItem}>
            <div className={styles.reassuranceIcon} aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="1" y="3" width="15" height="13" rx="1.5" />
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                <circle cx="5.5" cy="18.5" r="2.2" />
                <circle cx="18.5" cy="18.5" r="2.2" />
              </svg>
            </div>
            <div>
              <h2 className={styles.reassuranceTitle}>توصيل سريع</h2>
              <p className={styles.reassuranceDesc}>{shippingCoverage}</p>
            </div>
          </div>
        </section>

        {/* 4. Optional Feature / Ingredient / Benefit Blocks */}
        {features.length > 0 && (
          <section className={styles.editorialSection} aria-label="أبرز الفوائد والمزايا">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>الفوائد والمزايا</span>
              <h2 className={styles.sectionTitle}>ما الذي يميّز {productConfig.name}؟</h2>
              {productConfig.tagline && (
                <p className={styles.sectionSubtitle}>{productConfig.tagline}</p>
              )}
            </div>

            <div className={styles.featuresGrid}>
              {features.map((feature, index) => (
                <article key={index} className={styles.featureCard}>
                  <div className={styles.featureIconBadge} aria-hidden="true">
                    {feature.icon?.trim() || '✦'}
                  </div>
                  <div className={styles.featureBody}>
                    {feature.title && <h3 className={styles.featureTitle}>{feature.title}</h3>}
                    {feature.description && <p className={styles.featureDesc}>{feature.description}</p>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* 5. Optional Steps Section (How to Use / Routine / Order Steps from Product Data) */}
        {steps.length > 0 && (
          <section className={styles.stepsSection} aria-label="الخطوات والإرشادات">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>خطوة بخطوة</span>
              <h2 className={styles.sectionTitle}>طريقة الاستفادة والطلب</h2>
            </div>

            <ol className={styles.stepsGrid}>
              {steps.map((step, index) => (
                <li key={index} className={styles.stepCard}>
                  <span className={styles.stepNumber}>
                    {step.number?.trim() || String(index + 1).padStart(2, '0')}
                  </span>
                  <div className={styles.stepContent}>
                    {step.title && <h3 className={styles.stepTitle}>{step.title}</h3>}
                    {step.description && <p className={styles.stepDesc}>{step.description}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Authentic Customer Message Screenshots Gallery (Does not alter star ratings) */}
        <ReviewScreenshots embedded />

        {/* Optional Verified Customer Testimonials (Only rendered when real items exist) */}
        {testimonials.length > 0 && (
          <section className={styles.editorialSection} aria-label="آراء العملاء">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>تجارب العملاء</span>
              <h2 className={styles.sectionTitle}>آراء من جرّبوا المنتج</h2>
            </div>

            <div className={styles.testimonialsGrid}>
              {testimonials.map((item, idx) => {
                const rating = Math.min(5, Math.max(1, Number(item.rating) || 5));
                return (
                  <article key={idx} className={styles.testimonialCard}>
                    <div className={styles.testimonialStars} aria-label={`تقييم ${rating} من 5`}>
                      {'★'.repeat(rating)}{'☆'.repeat(5 - rating)}
                    </div>
                    <p className={styles.testimonialText}>{item.text}</p>
                    <div className={styles.testimonialMeta}>
                      <strong>{item.name}</strong>
                      {item.city && <span>{item.city}</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Optional FAQ Accordion */}
        {faq.length > 0 && (
          <section className={styles.editorialSection} aria-label="الأسئلة الشائعة">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>توضيحات مهمة</span>
              <h2 className={styles.sectionTitle}>الأسئلة الشائعة</h2>
            </div>

            <div className={styles.faqList}>
              {faq.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={idx} className={`${styles.faqItem} ${isOpen ? styles.faqItemOpen : ''}`}>
                    <button
                      type="button"
                      className={styles.faqTrigger}
                      aria-expanded={isOpen}
                      aria-controls={`cosmetics-faq-${idx}`}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    >
                      <span>{item.question}</span>
                      <span className={styles.faqIcon} aria-hidden="true">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                    <div id={`cosmetics-faq-${idx}`} className={styles.faqPanel} hidden={!isOpen}>
                      <p className={styles.faqAnswer}>{item.answer}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 6. Order Form / COD Checkout */}
        <section id="order-form" ref={formCardRef} className={styles.checkoutSection} aria-label="نموذج الطلب السريع">
          <div className={styles.checkoutCard}>
            <div className={styles.checkoutHeader}>
              <span className={styles.checkoutEyebrow}>الدفع عند الاستلام</span>
              <h2 className={styles.checkoutTitle}>اطلب {productConfig.name} الآن</h2>
              <p className={styles.checkoutSubtitle}>
                املأ بياناتك أدناه وسنتواصل معك هاتفياً لتأكيد الطلب قبل الإرسال
              </p>
            </div>

            <form className={styles.formBody} onSubmit={handleSubmit} noValidate>
              {/* Honeypot */}
              <div aria-hidden="true" className={styles.honeypot}>
                <label htmlFor="cosmetics-order-website">Leave this field empty</label>
                <input id="cosmetics-order-website" type="text" name="website" tabIndex={-1} autoComplete="off" />
              </div>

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
                    placeholder="أدخل اسمك الكامل"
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
                    value={selectedCity}
                    onChange={handleChange}
                    className={styles.select}
                  >
                    {availableWilayas.map((wilaya) => (
                      <option key={wilaya.code} value={wilaya.name}>
                        {String(wilaya.code).padStart(2, '0')} — {wilaya.name}
                      </option>
                    ))}
                  </select>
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
                deliveryType={pricing.deliveryType}
                onChange={(next) => setFormData((current) => ({ ...current, deliveryType: next }))}
                homeFee={pricing.homeFee}
                deskFee={pricing.deskFee}
                homeEnabled={productConfig.shippingSettings?.homeDeliveryEnabled !== false}
                deskEnabled={productConfig.shippingSettings?.stopDeskEnabled !== false}
                currency={displayCurrency}
              />

              {/* Clean Quantity Stepper + Optional Notes Toggle */}
              <div className={styles.qtyNotesRow}>
                <div className={styles.qtyGroup}>
                  <span className={styles.label}>الكمية</span>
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
                <div className={styles.notesField}>
                  <label htmlFor="order-notes" className={styles.label}>ملاحظات إضافية</label>
                  <textarea
                    id="order-notes"
                    name="notes"
                    rows={2}
                    value={formData.notes}
                    onChange={handleChange}
                    placeholder="وقت الاتصال المناسب أو أي تفاصيل للتوصيل..."
                    className={styles.textarea}
                  />
                </div>
              )}

              {/* Live Order Summary */}
              <div className={styles.summaryBox} aria-live="polite">
                <div className={styles.summaryRow}>
                  <span>سعر الوحدة × {formData.qty}</span>
                  <span>{formatPrice(price)} × {formData.qty} {displayCurrency}</span>
                </div>
                {hasDiscount && totalSavings > 0 && (
                  <div className={styles.summaryRow}>
                    <span>قيمة التوفير</span>
                    <span className={styles.summarySavings}>−{formatPrice(totalSavings)} {displayCurrency}</span>
                  </div>
                )}
                <div className={styles.summaryRow}>
                  <span>سعر التوصيل ({pricing.deliveryType === 'desk' ? 'للمكتب' : 'للمنزل'})</span>
                  <span>
                    {pricing.isFreeShipping ? 'مجاني' : `${formatPrice(pricing.shippingFee)} ${displayCurrency}`}
                  </span>
                </div>
                <div className={styles.summaryRow}>
                  <span>طريقة الدفع</span>
                  <span className={styles.summaryCodTag}>الدفع عند الاستلام</span>
                </div>
                <div className={styles.summaryDivider} />
                <div className={styles.summaryTotalRow}>
                  <span>المجموع الإجمالي</span>
                  <strong className={styles.summaryTotalValue}>
                    {formatPrice(total)} {displayCurrency}
                  </strong>
                </div>
              </div>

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
                    <span>تأكيد الطلب — {formatPrice(total)} {displayCurrency}</span>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </>
                )}
                {status === 'loading' && (
                  <>
                    <span className={styles.spinner} aria-hidden="true" />
                    <span>جارٍ تسجيل طلبك...</span>
                  </>
                )}
                {status === 'success' && <span>✓ تم تسجيل طلبك بنجاح! جارٍ التحويل...</span>}
                {status === 'error' && <span>إعادة المحاولة لتأكيد الطلب</span>}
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
                  إكمال الطلب عبر واتساب
                </a>
              )}

              <p className={styles.privacyNote}>
                بياناتك تُستخدم حصرياً لتأكيد الطلب وترتيب التوصيل.
              </p>
            </form>
          </div>
        </section>
      </div>

      {/* Minimal Calm Editorial Footer */}
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>© {currentYear} {storeName}. جميع الحقوق محفوظة.</span>
          <Link href="/privacy" className={styles.footerLink}>سياسة الخصوصية</Link>
        </div>
      </footer>

      {/* 7. Sticky Bottom Mobile CTA (Frosted White: Live Total on Right, CTA on Left in RTL) */}
      <div
        className={`${styles.stickyMobileBar} ${showStickyBar ? styles.stickyMobileBarVisible : ''}`}
        aria-hidden={!showStickyBar}
      >
        <div className={styles.stickyPriceGroup}>
          <span className={styles.stickyPriceLabel}>
            {formData.qty > 1 ? `الإجمالي (${formData.qty} قطع)` : 'السعر الإجمالي'}
          </span>
          <div className={styles.stickyPriceValues}>
            <strong className={styles.stickyTotalPrice}>
              {formatPrice(total)} {displayCurrency}
            </strong>
            {hasDiscount && (
              <span className={styles.stickyOldPrice}>
                {formatPrice(totalOld)} {displayCurrency}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={scrollToOrderForm}
          tabIndex={showStickyBar ? 0 : -1}
          className={styles.stickyCtaBtn}
        >
          اطلب الآن
        </button>
      </div>
    </div>
  );
}
