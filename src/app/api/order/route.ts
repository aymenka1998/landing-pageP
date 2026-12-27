import { NextResponse } from 'next/server';
import { getProductBySlug, getProductConfig } from '@/config/getProduct';
import { calculateDeliveryPricing, getAvailableWilayas } from '@/config/shipping';

const PHONE_PATTERN = /^(?:0[567]\d{8}|\+?213[567]\d{8})$/;
const MAX_BODY_BYTES = 16 * 1024;

function errorResponse(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return errorResponse('حجم بيانات الطلب أكبر من المسموح.', 413);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse('بيانات الطلب غير صالحة.', 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return errorResponse('بيانات الطلب غير صالحة.', 400);
  }

  const input = body as Record<string, unknown>;

  // Quietly discard bot submissions caught by the form honeypot.
  if (typeof input.website === 'string' && input.website.trim()) {
    return NextResponse.json({ success: true, persisted: false });
  }
  const slug = typeof input.slug === 'string' ? input.slug : '';
  const productConfig = slug ? await getProductBySlug(slug) : await getProductConfig();
  if (!productConfig) return errorResponse('المنتج غير موجود.', 404);

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const phone = typeof input.phone === 'string' ? input.phone.replace(/[\s()-]/g, '') : '';
  const city = typeof input.city === 'string' ? input.city.trim() : '';
  const address = typeof input.address === 'string' ? input.address.trim() : '';
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
  const deliveryTypeInput = typeof input.deliveryType === 'string' ? input.deliveryType.trim().toLowerCase() : 'home';
  const quantity = Number(input.qty);

  const availableWilayas = getAvailableWilayas(productConfig.shippingSettings, productConfig.cities);
  const allowedCityNames = new Set([
    ...availableWilayas.map((w) => w.name),
    ...(Array.isArray(productConfig.cities) ? productConfig.cities : []),
  ]);

  if (!name || name.length > 120 || !PHONE_PATTERN.test(phone) ||
      !allowedCityNames.has(city) || address.length > 300 ||
      !Number.isInteger(quantity) || quantity < 1 || quantity > productConfig.maxQty ||
      notes.length > 1000) {
    return errorResponse('تحقق من الاسم ورقم الهاتف والولاية والعنوان والكمية والملاحظات.', 400);
  }

  // Never trust product, price, shippingFee, total, date, or status sent by the browser.
  const subtotal = productConfig.price * quantity;
  const pricing = calculateDeliveryPricing({
    shippingSettings: productConfig.shippingSettings,
    productShipping: productConfig.shipping,
    city,
    deliveryType: deliveryTypeInput,
    subtotal,
  });
  const total = subtotal + pricing.shippingFee;

  const order = {
    date: new Date().toLocaleString('ar-DZ'),
    name,
    phone,
    city,
    address,
    product: productConfig.name,
    price: productConfig.price,
    qty: quantity,
    subtotal,
    deliveryType: pricing.deliveryType,
    shippingFee: pricing.shippingFee,
    total,
    notes,
    status: 'جديد',
  };

  const webhookUrl = process.env.GOOGLE_SHEET_WEBHOOK;
  if (!webhookUrl) {
    // WhatsApp remains available, but be explicit that nothing was persisted.
    return NextResponse.json({
      success: true,
      persisted: false,
      subtotal,
      shippingFee: pricing.shippingFee,
      deliveryType: pricing.deliveryType,
      total,
    });
  }
  const accessToken = process.env.GOOGLE_SHEET_ACCESS_TOKEN;
  if (!accessToken) return errorResponse('إعداد حفظ الطلبات غير مكتمل على الخادم.', 503);

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...order, sheetTab: productConfig.sheet_tab, token: accessToken }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });

    if (!response.ok) {
      return errorResponse('تعذر حفظ الطلب. أعد المحاولة أو أكمل الطلب عبر واتساب.', 502);
    }

    // Apps Script can return HTTP 200 when its own handler failed.
    const result: unknown = await response.json().catch(() => null);
    if (!result || typeof result !== 'object' || (result as { success?: unknown }).success !== true) {
      return errorResponse('لم يؤكد جدول الطلبات حفظ الطلب. أعد المحاولة أو أكمل عبر واتساب.', 502);
    }

    const orderId = typeof (result as { orderId?: unknown }).orderId === 'string'
      ? (result as { orderId: string }).orderId
      : undefined;

    return NextResponse.json({
      success: true,
      persisted: true,
      subtotal,
      shippingFee: pricing.shippingFee,
      deliveryType: pricing.deliveryType,
      total,
      ...(orderId ? { orderId } : {}),
    });
  } catch {
    return errorResponse('تعذر الاتصال بخدمة حفظ الطلبات. أعد المحاولة أو أكمل عبر واتساب.', 502);
  }
}
