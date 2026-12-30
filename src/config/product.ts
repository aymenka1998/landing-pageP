// ============================================
// ⚙️ إعدادات المنتج - يقرأ من product.json + shipping.json
// ============================================
// هذا الملف يقرأ البيانات من product.json ويضيف إعدادات التوصيل والدوال

import productData from './product.json';
import {
  DEFAULT_SHIPPING_SETTINGS,
  type DeliveryType,
  type ProductShippingOverride,
  type StoreShippingSettings,
} from './shipping';
import type { ProductVariantsConfig } from '@/lib/variants';

export type OrderData = {
  name: string;
  phone: string;
  city: string;
  address?: string;
  deliveryType?: DeliveryType;
  shippingFee?: number;
  subtotal?: number;
  qty: number;
  notes: string;
  product: string;
  color?: string;
  size?: string;
  variant?: string;
  price: number;
  total: number;
  currency?: string;
  date: string;
};

const resolvedTemplateId = productData.template_id || 'storedz';
const resolvedThemeColor = productData.theme_color || '#0f766e';

const productConfig = {
  ...productData,
  slug: productData.slug || '',
  template_id: resolvedTemplateId,
  theme_color: resolvedThemeColor,
  sheet_tab: productData.sheet_tab || 'Orders',
  shipping: (productData as { shipping?: ProductShippingOverride }).shipping || {
    mode: 'store',
    customHomePrice: 700,
    customDeskPrice: 450,
  },
  shippingSettings: DEFAULT_SHIPPING_SETTINGS as StoreShippingSettings,
  testimonials: productData.testimonials as Array<{ name: string; rating: number; text: string; city: string }>,
  reviewScreenshots: ((productData as { reviewScreenshots?: Array<{ id: string; src: string; alt?: string; published?: boolean; consentConfirmed?: boolean; consentConfirmedAt?: string }> }).reviewScreenshots || []),
  kitContents: ((productData as { kitContents?: Array<{ name: string; volume?: string }> }).kitContents || []),
  variants: ((productData as { variants?: ProductVariantsConfig }).variants || {
    colorsEnabled: false,
    colorLabel: 'اللون',
    colors: [],
    sizesEnabled: false,
    sizeLabel: 'المقاس',
    sizes: [],
  }) as ProductVariantsConfig,

  // قالب رسالة الواتساب - يُستخدم عند التأكيد عبر واتساب
  whatsappMessage: (order: OrderData) => {
    const currency = order.currency || productData.currency;
    const deliveryLabel = order.deliveryType === 'desk' ? 'التوصيل للمكتب (Stop Desk)' : 'التوصيل للمنزل';
    const shippingText = order.shippingFee === 0
      ? 'مجاني'
      : order.shippingFee !== undefined
        ? `${order.shippingFee} ${currency}`
        : '';
    return (
      `🛒 *طلب جديد*\n` +
      `━━━━━━━━━━━━\n` +
      `📦 المنتج: ${order.product}\n` +
      (order.color ? `🎨 اللون: ${order.color}\n` : '') +
      (order.size ? `📏 المقاس: ${order.size}\n` : '') +
      (!order.color && !order.size && order.variant ? `✨ الخيار: ${order.variant}\n` : '') +
      `💰 السعر: ${order.price} ${currency}\n` +
      `🔢 الكمية: ${order.qty}\n` +
      (order.deliveryType ? `🚚 نوع التوصيل: ${deliveryLabel}\n` : '') +
      (shippingText ? `📦 سعر التوصيل: ${shippingText}\n` : '') +
      `💵 الإجمالي: ${order.total} ${currency}\n` +
      `━━━━━━━━━━━━\n` +
      `👤 الاسم: ${order.name}\n` +
      `📱 الجوال: ${order.phone}\n` +
      `🏙️ الولاية: ${order.city}\n` +
      (order.address ? `📍 العنوان / البلدية: ${order.address}\n` : '') +
      (order.notes ? `📝 ملاحظات: ${order.notes}\n` : '')
    );
  },
};

export default productConfig;
