'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProductConfig } from '@/config/ProductConfigProvider';
import { calculateDeliveryPricing, getAvailableWilayas, type DeliveryType } from '@/config/shipping';
import { resolveKitContents } from '@/lib/kitContents';
import DeliveryTypeSelector from '@/components/DeliveryTypeSelector';
import OrderCommitmentCheckbox from '@/components/OrderCommitmentCheckbox';
import VariantSelector from '@/components/VariantSelector';
import ReviewScreenshots from '@/components/ReviewScreenshots';
import TurnstileWidget from '@/components/TurnstileWidget';
import {
  formatVariantSummary,
  getDefaultVariantSelection,
  normalizeProductVariants,
  validateSelectedVariant,
} from '@/lib/variants';
import {
  ArrowDownIcon,
  BanknoteIcon,
  CheckIcon,
  ChevronLeftIcon,
  FeatureIcon,
  KitItemIcon,
  LockIcon,
  MinusIcon,
  PackageIcon,
  PhoneCallIcon,
  PlusIcon,
  ShieldCheckIcon,
  StarIcon,
  TruckIcon,
} from '@/components/Icons';
import { useOrderSecurity } from '@/hooks/useOrderSecurity';
import styles from './CosmeticsTemplate.module.css';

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

export default function CosmeticsTemplate() {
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
  const unitSavings = hasDiscount ? oldPrice - price : 0;
  const maxQty = Number.isInteger(Number(productConfig.maxQty)) && Number(productConfig.maxQty) >= 1
    ? Number(productConfig.maxQty)
    : 10;

  const rawCurrency = (productConfig.currency || '').trim();
  const displayCurrency = !rawCurrency || rawCurrency === 'دج' ? 'د.ج' : rawCurrency;

  const selectedCity = availableWilayas.some((w) => w.name === formData.city) ? formData.city : '';
  const hasSelectedCity = Boolean(selectedCity);
  const hasSelectedDelivery = formData.deliveryType === 'home' || formData.deliveryType === 'desk';
  const selectedColor = variants.hasColors
    ? (variants.colors.some((c) => c.name === formData.color && c.available) ? formData.color : defaultVariant.color)
    : '';
  const selectedSize = variants.hasSizes
    ? (variants.sizes.some((s) => s.name === formData.size && s.available) ? formData.size : defaultVariant.size)
    : '';
  const shippingCoverage = availableWilayas.length > 0 ? `توصيل لـ ${availableWilayas.length} ولاية` : 'توصيل لجميع الولايات';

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
  const totalOld = formData.qty * oldPrice;
  const totalSavings = unitSavings * formData.qty;
  const isProductAlwaysFreeShipping = productConfig.shipping?.mode === 'free';

  const features = Array.isArray(productConfig.features)
    ? productConfig.features.filter((item) => item && (item.title?.trim() || item.description?.trim()))
    : [];
  const kitItems = resolveKitContents(productConfig);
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
      { threshold: 0.05 },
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
      {/* 1. Compact Top Trust Bar */}
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <span className={styles.brandName}>{storeName}</span>
          <div className={styles.topBarMeta}>
            <span className={styles.topBarItem}>
              <ShieldCheckIcon size={14} />
              <span>الدفع عند الاستلام</span>
            </span>
            <span className={styles.topBarDivider} aria-hidden="true" />
            <span className={styles.topBarItem}>{shippingCoverage}</span>
          </div>
        </div>
      </header>

      <div className={styles.container}>
        {/* 2. Hero & Media Gallery (Above the Fold on Mobile 390x844) */}
        <section className={styles.heroGrid} aria-label="عرض المنتج والتفاصيل الأساسية">
          <div className={styles.galleryColumn}>
            <div className={styles.mainImageFrame}>
              {currentImage.title && (
                <span className={styles.imageLabelPill}>{currentImage.title}</span>
              )}
              <Image
                key={currentImage.src}
                src={currentImage.src}
                alt={currentImage.title || productConfig.name}
                fill
                sizes="(max-width: 960px) 100vw, 480px"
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
                      sizes="64px"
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
              <span className={styles.availabilityPill}>
                <span className={styles.availabilityDot} aria-hidden="true" />
                متوفر حالياً
              </span>
              {productType && (
                <span className={styles.categoryEyebrow}>{productType}</span>
              )}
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
                <span className={styles.deliveryTag}>
                  {isProductAlwaysFreeShipping ? 'توصيل مجاني' : '+ التوصيل'}
                </span>
              </div>

              <div className={styles.priceMetaRow}>
                {hasDiscount && (
                  <span className={styles.savingsPill}>
                    وفّر {formatPrice(unitSavings)} {displayCurrency}
                  </span>
                )}
                <span className={styles.shippingLine}>
                  <TruckIcon size={15} />
                  <span>{guaranteeText || `${shippingCoverage} • الدفع عند الاستلام`}</span>
                </span>
              </div>
            </div>

            {kitItems.length > 0 && (
              <div className={styles.kitBlock} aria-label="محتوى الطقم">
                <div className={styles.kitHeader}>
                  <span className={styles.kitHeaderTitle}>
                    <PackageIcon size={16} />
                    <span>محتوى الطقم</span>
                  </span>
                  <span className={styles.kitCount}>{kitItems.length} منتجات</span>
                </div>
                <ul className={styles.kitList}>
                  {kitItems.map((item, idx) => (
                    <li key={`${item.name}-${idx}`} className={styles.kitItem}>
                      <span className={styles.kitItemNameWrap}>
                        <span className={styles.kitItemIcon} aria-hidden="true">
                          <KitItemIcon name={item.name} index={idx} size={15} />
                        </span>
                        <span className={styles.kitItemName}>{item.name}</span>
                      </span>
                      {item.volume && <span className={styles.kitItemVolume}>{item.volume}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {productConfig.description && (
              <p className={styles.productDescription}>{productConfig.description}</p>
            )}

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

            <div className={styles.heroActions}>
              <button
                type="button"
                onClick={scrollToOrderForm}
                className={styles.heroCtaBtn}
              >
                <span>اطلب الآن</span>
                <ArrowDownIcon size={18} />
              </button>
              <p className={styles.heroActionNote}>
                الدفع عند الاستلام • يتم تأكيد طلبك هاتفياً قبل الشحن
              </p>
            </div>
          </div>
        </section>

        {/* 3. Reassurance Strip */}
        <section className={styles.reassuranceStrip} aria-label="مزايا الطلب والتوصيل">
          <div className={styles.reassuranceItem}>
            <div className={styles.reassuranceIcon} aria-hidden="true">
              <BanknoteIcon size={20} />
            </div>
            <div>
              <h2 className={styles.reassuranceTitle}>الدفع عند الاستلام</h2>
              <p className={styles.reassuranceDesc}>ادفع نقداً فقط عند استلام طلبك</p>
            </div>
          </div>

          <div className={styles.reassuranceItem}>
            <div className={styles.reassuranceIcon} aria-hidden="true">
              <TruckIcon size={20} />
            </div>
            <div>
              <h2 className={styles.reassuranceTitle}>توصيل سريع</h2>
              <p className={styles.reassuranceDesc}>{shippingCoverage}</p>
            </div>
          </div>

          <div className={styles.reassuranceItem}>
            <div className={styles.reassuranceIcon} aria-hidden="true">
              <PhoneCallIcon size={20} />
            </div>
            <div>
              <h2 className={styles.reassuranceTitle}>تأكيد هاتفي</h2>
              <p className={styles.reassuranceDesc}>نتواصل معك لتأكيد العنوان قبل الإرسال</p>
            </div>
          </div>

          <div className={styles.reassuranceItem}>
            <div className={styles.reassuranceIcon} aria-hidden="true">
              <PackageIcon size={20} />
            </div>
            <div>
              <h2 className={styles.reassuranceTitle}>تغليف آمن ومحكم</h2>
              <p className={styles.reassuranceDesc}>حماية العبوات بعناية أثناء الشحن</p>
            </div>
          </div>
        </section>

        {/* 4. Product Benefits & Details */}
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
                    <FeatureIcon
                      title={feature.title}
                      description={feature.description}
                      index={index}
                      size={20}
                    />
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

        {/* 5. Steps Section */}
        {steps.length > 0 && (
          <section className={styles.stepsSection} aria-label="خطوات الطلب">
            <div className={styles.sectionHeader}>
              <span className={styles.sectionEyebrow}>خطوة بخطوة</span>
              <h2 className={styles.sectionTitle}>طريقة الطلب والاستلام</h2>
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

        {/* Authentic Customer Message Screenshots Gallery (only renders when real screenshots exist) */}
        <ReviewScreenshots embedded />

        {/* Optional Customer Testimonials (only rendered when real items exist in product data) */}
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
                      {Array.from({ length: 5 }, (_, starIdx) => (
                        <StarIcon key={starIdx} size={15} filled={starIdx < rating} />
                      ))}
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
                        {isOpen ? <MinusIcon size={15} /> : <PlusIcon size={15} />}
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
              <h2 className={styles.checkoutTitle}>اطلب {productConfig.name}</h2>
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
                      <MinusIcon size={16} />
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
                      <PlusIcon size={16} />
                    </button>
                  </div>
                  {errors.qty && <span id="order-quantity-error" className={styles.errorText}>{errors.qty}</span>}
                </div>

                <button
                  type="button"
                  onClick={() => setShowNotes((v) => !v)}
                  className={styles.notesToggleBtn}
                >
                  {showNotes ? 'إخفاء الملاحظات' : 'إضافة ملاحظة (اختياري)'}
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
                  <span>سعر المنتج (×{formData.qty})</span>
                  <strong>{formatPrice(subtotal)} {displayCurrency}</strong>
                </div>
                {hasDiscount && totalSavings > 0 && (
                  <div className={styles.summaryRow}>
                    <span>قيمة التوفير</span>
                    <span className={styles.summarySavings}>−{formatPrice(totalSavings)} {displayCurrency}</span>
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
                  <strong className={styles.summaryTotalValue}>
                    {formatPrice(total)} {displayCurrency}
                  </strong>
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
                        ? `تأكيد الطلب — ${formatPrice(total)} ${displayCurrency}`
                        : 'تأكيد الطلب الآن'}
                    </span>
                    <ChevronLeftIcon size={18} />
                  </>
                )}
                {status === 'loading' && (
                  <>
                    <span className={styles.spinner} aria-hidden="true" />
                    <span>جارٍ تسجيل طلبك...</span>
                  </>
                )}
                {status === 'success' && (
                  <>
                    <CheckIcon size={18} />
                    <span>تم تسجيل طلبك بنجاح! جارٍ التحويل...</span>
                  </>
                )}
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
                <LockIcon size={14} />
                <span>بياناتك تُستخدم حصرياً لتأكيد الطلب وترتيب التوصيل.</span>
              </p>
            </form>
          </div>
        </section>
      </div>

      {/* Minimal Legal Footer */}
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>© {currentYear} {storeName}. جميع الحقوق محفوظة.</span>
          <Link href="/privacy" className={styles.footerLink}>سياسة الخصوصية</Link>
        </div>
      </footer>

      {/* 7. Sticky Bottom Mobile CTA (Apples-to-apples product subtotal vs old price + live delivery fee) */}
      <div
        className={`${styles.stickyMobileBar} ${showStickyBar ? styles.stickyMobileBarVisible : ''}`}
        aria-hidden={!showStickyBar}
      >
        <div className={styles.stickyPriceGroup}>
          <div className={styles.stickyPriceValues}>
            <strong className={styles.stickyTotalPrice}>
              {formatPrice(subtotal)} {displayCurrency}
            </strong>
            {hasDiscount && (
              <span className={styles.stickyOldPrice}>
                {formatPrice(totalOld)} {displayCurrency}
              </span>
            )}
          </div>
          <span className={styles.stickyPriceLabel}>
            {formData.qty > 1 ? `×${formData.qty} • ` : ''}
            {pricing.isFreeShipping
              ? 'توصيل مجاني'
              : `+ التوصيل (${formatPrice(pricing.shippingFee)} ${displayCurrency})`}
          </span>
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
