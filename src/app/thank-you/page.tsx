import type { CSSProperties } from 'react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import styles from './ThankYou.module.css';
import { getProductBySlug, getProductConfig } from '@/config/getProduct';
import { calculateDeliveryPricing } from '@/config/shipping';
import { ProductConfigProvider } from '@/config/ProductConfigProvider';
import TrackingPixels from '@/components/TrackingPixels';
import ThankYouLeadTracker from '@/components/ThankYouLeadTracker';
import { verifyConversionCookieValue } from '@/lib/antiFraud';
import { loadServerSecurityState } from '@/lib/securityStore';
import { resolveAccessibleBrandColor } from '@/lib/themeColor';
import { normalizeProductVariants } from '@/lib/variants';

export const dynamic = 'force-dynamic';

type ThankYouSearchParams = {
  slug?: string;
  qty?: string;
  city?: string;
  deliveryType?: string;
  color?: string;
  size?: string;
};

function formatPrice(value: number) {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('en-US');
}

export default async function ThankYou({
  searchParams,
}: {
  searchParams: Promise<ThankYouSearchParams>;
}) {
  const params = await searchParams;
  const slug = typeof params.slug === 'string' ? params.slug.trim() : '';
  const productConfig = (slug ? await getProductBySlug(slug) : null) || await getProductConfig();
  const parsedQty = Number(params.qty);
  const qty = Number.isInteger(parsedQty) && parsedQty >= 1 && parsedQty <= productConfig.maxQty ? parsedQty : 1;
  const city = typeof params.city === 'string' ? params.city.trim() : '';
  const deliveryTypeParam = typeof params.deliveryType === 'string' ? params.deliveryType.trim().toLowerCase() : 'home';
  const variants = normalizeProductVariants(productConfig.variants);
  const rawColor = typeof params.color === 'string' ? params.color.trim() : '';
  const rawSize = typeof params.size === 'string' ? params.size.trim() : '';
  const selectedColor = variants.hasColors && variants.colors.some((c) => c.name === rawColor) ? rawColor : '';
  const selectedSize = variants.hasSizes && variants.sizes.some((s) => s.name === rawSize) ? rawSize : '';
  const subtotal = productConfig.price * qty;
  const pricing = city
    ? calculateDeliveryPricing({
        shippingSettings: productConfig.shippingSettings,
        productShipping: productConfig.shipping,
        city,
        deliveryType: deliveryTypeParam,
        subtotal,
      })
    : null;
  const total = pricing ? subtotal + pricing.shippingFee : subtotal;

  const rawCurrency = (productConfig.currency || '').trim();
  const displayCurrency = !rawCurrency || rawCurrency === 'دج' ? 'د.ج' : rawCurrency;

  const upsell = productConfig.thankYou?.upsell;
  const currentYear = new Date().getFullYear();
  const waNumber = String(productConfig.whatsappNumber || '').replace(/[^\d]/g, '');
  const supportWaUrl = waNumber ? `https://wa.me/${waNumber}` : '';
  const upsellWaUrl = waNumber && upsell?.whatsappText
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(upsell.whatsappText)}`
    : supportWaUrl;
  const returnHref = slug ? `/${encodeURIComponent(slug)}` : '/';
  const brandColor = productConfig.template_id === 'cosmetics'
    ? resolveAccessibleBrandColor(productConfig.theme_color, '#0f766e')
    : (productConfig.theme_color || '#0f766e');
  const wrapperStyle = { '--brand-color': brandColor } as CSSProperties;

  // Verify server-issued HttpOnly conversion cookie before firing Meta/TikTok Pixel Lead event.
  // Quarantined orders NEVER receive this cookie, so pixels never fire for blocked orders.
  let verifiedConversion: { valid: boolean; orderId?: string; product?: string; value?: number } = { valid: false };
  try {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get('sdz_conv')?.value || '';
    if (rawCookie) {
      const { secrets } = await loadServerSecurityState();
      verifiedConversion = verifyConversionCookieValue({
        value: rawCookie,
        secret: secrets.hmacSecret,
      });
    }
  } catch {
    verifiedConversion = { valid: false };
  }

  const { whatsappMessage: _whatsappMessage, ...initialConfig } = productConfig;

  return (
    <div className={styles.thankYouWrapper} style={wrapperStyle}>
      {verifiedConversion.valid && (
        <ProductConfigProvider initialConfig={initialConfig}>
          <TrackingPixels fireViewContent={false} />
          <ThankYouLeadTracker
            product={verifiedConversion.product || productConfig.name}
            orderId={verifiedConversion.orderId || ''}
            value={verifiedConversion.value || total}
          />
        </ProductConfigProvider>
      )}
      <div className={styles.container}>
        <div className={styles.card}>
          <div className={styles.statusBadge}>
            <span className={styles.statusDot} aria-hidden="true" />
            <span>تم تسجيل الطلب بنجاح • الدفع عند الاستلام</span>
          </div>

          <div className={styles.iconWrapper}>
            <div className={styles.iconCircle}>
              <svg className={styles.checkSvg} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>

          <h1 className={styles.title}>تم استلام طلبك بنجاح!</h1>
          <p className={styles.subtitle}>{productConfig.thankYou?.message}</p>

          <div className={styles.summaryBox}>
            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>المنتج</span>
              <span className={styles.summaryValue}>{productConfig.name}</span>
            </div>
            {selectedColor && (
              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>{variants.colorLabel}</span>
                <span className={styles.summaryValue}>{selectedColor}</span>
              </div>
            )}
            {selectedSize && (
              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>{variants.sizeLabel}</span>
                <span className={styles.summaryValue}>{selectedSize}</span>
              </div>
            )}
            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>الكمية</span>
              <span className={styles.summaryValue}>{qty}</span>
            </div>
            {pricing && (
              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>
                  التوصيل ({pricing.deliveryType === 'desk' ? 'للمكتب' : 'للمنزل'}{city ? ` — ${city}` : ''})
                </span>
                <span className={styles.summaryValue}>
                  {pricing.isFreeShipping ? 'مجاني' : `${formatPrice(pricing.shippingFee)} ${displayCurrency}`}
                </span>
              </div>
            )}
            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>طريقة الدفع</span>
              <span className={styles.codBadge}>نقداً عند الاستلام</span>
            </div>
            <div className={styles.summaryDivider} />
            <div className={styles.summaryRowTotal}>
              <span className={styles.summaryTotalLabel}>الإجمالي المستحق</span>
              <span className={styles.summaryTotal}>{formatPrice(total)} {displayCurrency}</span>
            </div>
          </div>

          {upsell?.enabled && (
            <div className={styles.upsellBox}>
              <div className={styles.upsellBadge}>عرض حصري لطلبك</div>
              <h3 className={styles.upsellTitle}>{upsell.title}</h3>
              <p className={styles.upsellDesc}>{upsell.description}</p>
              <div className={styles.upsellAction}>
                <div className={styles.upsellPrice}>
                  {Number(upsell.oldPrice) > Number(upsell.price) && (
                    <span className={styles.oldPrice}>{formatPrice(Number(upsell.oldPrice))} {displayCurrency}</span>
                  )}
                  <span className={styles.newPrice}>{formatPrice(Number(upsell.price))} {displayCurrency}</span>
                </div>
                {upsellWaUrl && (
                  <a href={upsellWaUrl} target="_blank" rel="noopener noreferrer" className={styles.upsellBtn}>
                    إضافة العرض لطلبي
                  </a>
                )}
              </div>
            </div>
          )}

          <div className={styles.actionButtons}>
            {supportWaUrl && (
              <a href={supportWaUrl} target="_blank" rel="noopener noreferrer" className={styles.supportBtn}>
                <svg className={styles.waIcon} fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                </svg>
                تواصل مع الدعم عبر واتساب
              </a>
            )}
            <Link href={returnHref} className={styles.homeBtn}>
              العودة لصفحة المنتج
            </Link>
          </div>

          <p className={styles.copyright}>
            © {currentYear} {productConfig.footer?.brand || 'جميع الحقوق محفوظة'}.
          </p>
        </div>
      </div>
    </div>
  );
}
