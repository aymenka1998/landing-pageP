// ============================================
// ⚙️ إعدادات المنتج - يقرأ من product.json
// ============================================
// هذا الملف يقرأ البيانات من product.json ويضيف الدوال التي لا يدعمها JSON

import productData from './product.json';

export type OrderData = {
  name: string;
  phone: string;
  city: string;
  address?: string;
  qty: number;
  notes: string;
  product: string;
  price: number;
  total: number;
  currency?: string;
  date: string;
};

const resolvedTemplateId = productData.template_id || 'storedz';
const resolvedThemeColor = productData.theme_color || (resolvedTemplateId === 'cosmetics' ? '#6E8F78' : '#0f766e');

const productConfig = {
  ...productData,
  slug: productData.slug || '',
  template_id: resolvedTemplateId,
  theme_color: resolvedThemeColor,
  sheet_tab: productData.sheet_tab || 'Orders',
  testimonials: productData.testimonials as Array<{ name: string; rating: number; text: string; city: string }>,

  // قالب رسالة الواتساب - يُستخدم عند التأكيد عبر واتساب
  whatsappMessage: (order: OrderData) =>
    `🛒 *طلب جديد*\n` +
    `━━━━━━━━━━━━\n` +
    `📦 المنتج: ${order.product}\n` +
    `💰 السعر: ${order.price} ${order.currency || productData.currency}\n` +
    `🔢 الكمية: ${order.qty}\n` +
    `💵 الإجمالي: ${order.total} ${order.currency || productData.currency}\n` +
    `━━━━━━━━━━━━\n` +
    `👤 الاسم: ${order.name}\n` +
    `📱 الجوال: ${order.phone}\n` +
    `🏙️ المدينة: ${order.city}\n` +
    (order.address ? `📍 العنوان: ${order.address}\n` : '') +
    (order.notes ? `📝 ملاحظات: ${order.notes}\n` : ''),
};

export default productConfig;
