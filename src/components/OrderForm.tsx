'use client';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useProductConfig } from '@/config/ProductConfigProvider';
import { calculateDeliveryPricing, getAvailableWilayas, type DeliveryType } from '@/config/shipping';
import DeliveryTypeSelector from './DeliveryTypeSelector';
import OrderCommitmentCheckbox from './OrderCommitmentCheckbox';
import VariantSelector from './VariantSelector';
import TurnstileWidget from './TurnstileWidget';
import { useOrderSecurity } from '@/hooks/useOrderSecurity';
import {
  formatVariantSummary,
  getDefaultVariantSelection,
  normalizeProductVariants,
  validateSelectedVariant,
} from '@/lib/variants';
import styles from './OrderForm.module.css';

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

export default function OrderForm() {
  const router = useRouter();
  const productConfig = useProductConfig();
  const variants = normalizeProductVariants(productConfig.variants);
  const defaultVariant = getDefaultVariantSelection(variants);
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

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'qty') setFormData((current) => ({ ...current, qty: Number(value) }));
    if (name === 'name') setFormData((current) => ({ ...current, name: value }));
    if (name === 'phone') setFormData((current) => ({ ...current, phone: value }));
    if (name === 'city') setFormData((current) => ({ ...current, city: value }));
    if (name === 'address') setFormData((current) => ({ ...current, address: value }));
    if (name === 'notes') setFormData((current) => ({ ...current, notes: value }));
    if (errors[name as keyof typeof errors]) {
      setErrors({ ...errors, [name]: '' });
    }
  };

  const validate = () => {
    const newErrors: typeof errors = {};
    if (!formData.name.trim()) newErrors.name = 'الاسم مطلوب';
    const phone = formData.phone
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[\s().-]/g, '');
    if (!/^(?:0?[567]\d{8}|(?:\+|00)?2130?[567]\d{8})$/.test(phone)) newErrors.phone = 'أدخل رقم هاتف جزائري صالحاً';
    if (!hasSelectedCity) newErrors.city = 'يرجى اختيار الولاية أولاً';
    if (!hasSelectedDelivery) newErrors.deliveryType = 'يرجى اختيار طريقة التوصيل (للمنزل أو للمكتب)';
    if (!formData.commitment) newErrors.commitment = 'يرجى الضغط على «أتعهد بتأكيد الطلب» لإتمام الطلب';
    if (!Number.isInteger(Number(formData.qty)) || Number(formData.qty) < 1 || Number(formData.qty) > productConfig.maxQty) {
      newErrors.qty = `الكمية من 1 إلى ${productConfig.maxQty}`;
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

    const computedSubtotal = formData.qty * productConfig.price;
    const computedPricing = calculateDeliveryPricing({
      shippingSettings: productConfig.shippingSettings,
      productShipping: productConfig.shipping,
      city: selectedCity,
      deliveryType: formData.deliveryType,
      subtotal: computedSubtotal,
    });
    const total = computedSubtotal + computedPricing.shippingFee;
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
      price: productConfig.price,
      total,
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
      if (autoWhatsapp) {
        if (whatsappTab) whatsappTab.location.href = waUrl;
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

  const subtotal = formData.qty * (productConfig.price || 0);
  const pricing = calculateDeliveryPricing({
    shippingSettings: productConfig.shippingSettings,
    productShipping: productConfig.shipping,
    city: selectedCity,
    deliveryType: hasSelectedDelivery ? formData.deliveryType : 'home',
    subtotal,
  });
  const effectiveShippingFee = hasSelectedCity && hasSelectedDelivery ? pricing.shippingFee : 0;
  const total = subtotal + effectiveShippingFee;
  const hasDiscount = Number(productConfig.oldPrice) > Number(productConfig.price);

  return (
    <section id="order-form" className={`section ${styles.orderSection}`}>
      <div className="container">
        <div className={styles.formWrapper}>
          <h2 className="section-title">اطلب الآن</h2>
          <p className="section-subtitle">املأ البيانات لتأكيد طلبك والدفع عند الاستلام</p>

          <div className={styles.content}>
            <form className={styles.form} onSubmit={handleSubmit}>
              <div aria-hidden="true" style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
                <label htmlFor="order-website">Leave this field empty</label>
                <input id="order-website" type="text" name="website" tabIndex={-1} autoComplete="off" />
              </div>
              <VariantSelector
                variants={variants}
                selectedColor={selectedColor}
                selectedSize={selectedSize}
                onColorChange={(colorName) => {
                  setFormData((current) => ({ ...current, color: colorName }));
                  if (errors.color) setErrors((current) => ({ ...current, color: '' }));
                }}
                onSizeChange={(sizeName) => {
                  setFormData((current) => ({ ...current, size: sizeName }));
                  if (errors.size) setErrors((current) => ({ ...current, size: '' }));
                }}
                colorError={errors.color}
                sizeError={errors.size}
                variant="auto"
              />
              <div className={styles.inputGroup}>
                <label htmlFor="order-name">الاسم الكامل *</label>
                <input id="order-name" type="text" name="name" aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'order-name-error' : undefined} required value={formData.name} onChange={handleChange} placeholder="أدخل اسمك الكامل" />
                {errors.name && <span id="order-name-error" className={styles.error}>{errors.name}</span>}
              </div>
              <div className={styles.inputGroup}>
                <label htmlFor="order-phone">رقم الهاتف *</label>
                <input id="order-phone" type="tel" name="phone" aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'order-phone-error' : undefined} placeholder="05XX XX XX XX" required value={formData.phone} onChange={handleChange} dir="ltr" style={{ textAlign: 'right' }} />
                {errors.phone && <span id="order-phone-error" className={styles.error}>{errors.phone}</span>}
              </div>
              <div className={styles.inputGroup}>
                <label htmlFor="order-city">الولاية *</label>
                <select id="order-city" name="city" required aria-invalid={Boolean(errors.city)} aria-describedby={errors.city ? 'order-city-error' : undefined} value={selectedCity} onChange={handleChange}>
                  <option value="" disabled>
                    — اختر ولايتك أولاً —
                  </option>
                  {availableWilayas.map((wilaya) => (
                    <option key={wilaya.code} value={wilaya.name}>
                      {String(wilaya.code).padStart(2, '0')} — {wilaya.name}
                    </option>
                  ))}
                </select>
                {errors.city && <span id="order-city-error" className={styles.error}>{errors.city}</span>}
              </div>
              <div className={styles.inputGroup}>
                <label htmlFor="order-address">العنوان / البلدية (اختياري)</label>
                <input id="order-address" type="text" name="address" maxLength={300} value={formData.address} onChange={handleChange} placeholder="البلدية أو عنوان التوصيل" />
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
                currency={productConfig.currency}
                citySelected={hasSelectedCity}
                error={errors.deliveryType}
                variant="auto"
              />
              <div className={styles.row}>
                <div className={styles.inputGroup}>
                  <label htmlFor="order-quantity">الكمية</label>
                  <input id="order-quantity" type="number" name="qty" aria-invalid={Boolean(errors.qty)} aria-describedby={errors.qty ? 'order-quantity-error' : undefined} min="1" max={productConfig.maxQty} value={formData.qty} onChange={handleChange} />
                  {errors.qty && <span id="order-quantity-error" className={styles.error}>{errors.qty}</span>}
                </div>
              </div>
              <div className={styles.inputGroup}>
                <label htmlFor="order-notes">ملاحظات إضافية</label>
                <textarea id="order-notes" name="notes" rows={3} value={formData.notes} onChange={handleChange} placeholder="اكتب أي ملاحظات إضافية (اختياري)"></textarea>
              </div>

              <OrderCommitmentCheckbox
                checked={formData.commitment}
                onChange={(next) => {
                  setFormData((current) => ({ ...current, commitment: next }));
                  if (errors.commitment) setErrors((current) => ({ ...current, commitment: '' }));
                }}
                error={errors.commitment}
                variant="auto"
              />

              <TurnstileWidget
                enabled={turnstileEnabled}
                siteKey={turnstileSiteKey}
                onToken={setTurnstileToken}
              />

              <button type="submit" className={styles.submitBtn} disabled={status === 'loading' || status === 'success'}>
                {status === 'idle' && 'تأكيد الطلب الآن'}
                {status === 'loading' && <span className={styles.spinner}></span>}
                {status === 'success' && <span className={styles.checkmark}>✓ تم تسجيل الطلب بنجاح</span>}
                {status === 'error' && 'إعادة المحاولة'}
              </button>
              {saveMessage && <p role="status" aria-live="polite">{saveMessage}</p>}
              {fallbackWaUrl && (
                <a href={fallbackWaUrl} target="_blank" rel="noopener noreferrer" className={styles.submitBtn} style={{ textAlign: 'center', textDecoration: 'none' }}>
                  إكمال الطلب عبر واتساب
                </a>
              )}
            </form>

            <div className={styles.summary}>
              <h3>ملخص الطلب</h3>
              <div className={styles.summaryItem}>
                <span>المنتج</span>
                <span>{productConfig.name}</span>
              </div>
              {selectedColor && (
                <div className={styles.summaryItem}>
                  <span>{variants.colorLabel}</span>
                  <span>{selectedColor}</span>
                </div>
              )}
              {selectedSize && (
                <div className={styles.summaryItem}>
                  <span>{variants.sizeLabel}</span>
                  <span>{selectedSize}</span>
                </div>
              )}
              <div className={styles.summaryItem}>
                <span>السعر</span>
                <span>{productConfig.price} {productConfig.currency}</span>
              </div>
              <div className={styles.summaryItem}>
                <span>الكمية</span>
                <span>{formData.qty}</span>
              </div>
              {hasDiscount && (
                <div className={styles.summaryItem}>
                  <span>الخصم</span>
                  <span className={styles.discount}>-{(productConfig.oldPrice - productConfig.price) * formData.qty} {productConfig.currency}</span>
                </div>
              )}
              <div className={styles.summaryItem}>
                <span>
                  {hasSelectedCity && hasSelectedDelivery
                    ? `التوصيل (${pricing.deliveryType === 'desk' ? 'للمكتب' : 'للمنزل'})`
                    : 'التوصيل'}
                </span>
                <span>
                  {!hasSelectedCity || !hasSelectedDelivery
                    ? 'يُحسب بعد اختيار الولاية والتوصيل'
                    : pricing.isFreeShipping
                      ? 'مجاني'
                      : `${pricing.shippingFee} ${productConfig.currency}`}
                </span>
              </div>
              <div className={styles.summaryTotal}>
                <span>{hasSelectedCity && hasSelectedDelivery ? 'الإجمالي' : 'مجموع المنتج'}</span>
                <span>{total} {productConfig.currency}</span>
              </div>
              <div className={styles.guarantee}>
                <span>🛡️</span>
                <p>{productConfig.guaranteeText}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
