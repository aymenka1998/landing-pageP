import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getProductBySlug, getProductConfig } from '@/config/getProduct';
import { calculateDeliveryPricing, getAvailableWilayas } from '@/config/shipping';
import { validateSelectedVariant } from '@/lib/variants';
import {
  createConversionCookieValue,
  evaluateOrderRisk,
  normalizePhone,
  type OrderRiskEvaluation,
} from '@/lib/antiFraud';
import {
  checkServerBlacklist,
  countServerSignals,
  loadServerSecurityState,
  recordServerSignal,
  saveQuarantinedOrder,
} from '@/lib/securityStore';

export const maxDuration = 30;

const NORMALIZED_PHONE_PATTERN = /^0[567]\d{8}$/;
const MAX_BODY_BYTES = 16 * 1024;
const CONVERSION_COOKIE_NAME = 'sdz_conv';

function errorResponse(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

function extractClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp;
  const xff = request.headers.get('x-forwarded-for');
  if (xff) return xff;
  return request.headers.get('x-real-ip') || '';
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
  const slug = typeof input.slug === 'string' ? input.slug : '';
  const productConfig = slug ? await getProductBySlug(slug) : await getProductConfig();
  if (!productConfig) return errorResponse('المنتج غير موجود.', 404);

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const phone = normalizePhone(typeof input.phone === 'string' ? input.phone : '');
  const city = typeof input.city === 'string' ? input.city.trim() : '';
  const address = typeof input.address === 'string' ? input.address.trim() : '';
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
  const deliveryTypeRaw = typeof input.deliveryType === 'string' ? input.deliveryType.trim().toLowerCase() : undefined;
  if (deliveryTypeRaw !== undefined && deliveryTypeRaw !== 'home' && deliveryTypeRaw !== 'desk') {
    return errorResponse('يرجى اختيار طريقة التوصيل (للمنزل أو للمكتب).', 400);
  }
  const deliveryTypeInput = deliveryTypeRaw || 'home';
  const honeypotValue = typeof input.website === 'string' ? input.website : '';
  const formToken = typeof input.formToken === 'string' ? input.formToken : '';
  const turnstileToken = typeof input.turnstileToken === 'string' ? input.turnstileToken : '';
  const quantity = Number(input.qty);

  const availableWilayas = getAvailableWilayas(productConfig.shippingSettings, productConfig.cities);
  const allowedCityNames = new Set([
    ...availableWilayas.map((w) => w.name),
    ...(Array.isArray(productConfig.cities) ? productConfig.cities : []),
  ]);

  if (!name || name.length > 120 || !NORMALIZED_PHONE_PATTERN.test(phone) ||
      !allowedCityNames.has(city) || address.length > 300 ||
      !Number.isInteger(quantity) || quantity < 1 || quantity > productConfig.maxQty ||
      notes.length > 1000) {
    return errorResponse('تحقق من الاسم ورقم الهاتف والولاية والعنوان والكمية والملاحظات.', 400);
  }

  const variantCheck = validateSelectedVariant(productConfig.variants, input.color, input.size);
  if (!variantCheck.valid) {
    return errorResponse(variantCheck.error || 'يرجى اختيار اللون أو المقاس المتوفر للمنتج.', 400);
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

  // Anti-Fraud Evaluation (Monitor Mode by default, Fail-Open on any error).
  const clientIp = extractClientIp(request);
  let hmacSecretForCookie = '';
  let risk: OrderRiskEvaluation = {
    action: 'allow',
    mode: 'monitor',
    riskScore: 0,
    riskLevel: 'safe',
    riskLabel: 'آمن',
    reasons: [],
    blockReason: '',
    needsReview: false,
    checkFailed: false,
    ipHash: '',
    tokenRefreshSuggested: false,
  };

  try {
    const { settings, secrets } = await loadServerSecurityState();
    hmacSecretForCookie = secrets.hmacSecret;
    risk = await evaluateOrderRisk({
      order: { customerName: name, phone },
      clientIp,
      formToken,
      honeypotValue,
      turnstileToken,
      settings,
      secrets,
      blacklistChecker: checkServerBlacklist,
      signalCounter: countServerSignals,
    });
  } catch {
    // Fail-Open: never lose a real order if the security check itself fails.
    risk = {
      ...risk,
      action: 'allow',
      riskLevel: 'review',
      riskLabel: 'يحتاج تدقيق',
      needsReview: true,
      checkFailed: true,
      reasons: ['⚠️ تعذر تشغيل فحص الحماية — تم قبول الطلب للتدقيق اليدوي'],
    };
  }

  const order = {
    date: new Date().toLocaleString('ar-DZ'),
    name,
    phone,
    city,
    address,
    product: productConfig.name,
    color: variantCheck.color,
    size: variantCheck.size,
    variant: variantCheck.variant,
    price: productConfig.price,
    qty: quantity,
    subtotal,
    deliveryType: pricing.deliveryType,
    shippingFee: pricing.shippingFee,
    total,
    notes,
    status: 'جديد',
    riskScore: risk.riskScore,
    riskLabel: risk.riskLabel,
    riskReasons: risk.reasons.join(' | '),
  };

  // Shadow-Block (Quarantine):
  // - Save to blocked_orders for admin review/restore.
  // - Do NOT send to Google Sheets.
  // - Do NOT set the HttpOnly conversion cookie (so Meta/TikTok Pixel never fires on /thank-you).
  // - Return the EXACT same HTTP 200 JSON shape as an accepted order (no `persisted: false` leak!).
  if (risk.action === 'quarantine') {
    await saveQuarantinedOrder({
      slug: productConfig.slug || '',
      sheet_tab: productConfig.sheet_tab || 'Orders',
      customer_name: name,
      phone,
      city,
      address,
      product: variantCheck.variant ? `${productConfig.name} (${variantCheck.variant})` : productConfig.name,
      quantity,
      delivery_type: pricing.deliveryType,
      shipping_fee: pricing.shippingFee,
      total,
      block_reason: risk.blockReason || 'محظور للمراجعة',
      risk_score: risk.riskScore,
      risk_reasons: risk.reasons,
      ip_hash: risk.ipHash,
      order_payload: order,
    });

    const shadowOrderId = crypto.randomUUID();
    return NextResponse.json(
      {
        success: true,
        orderId: shadowOrderId,
        color: variantCheck.color,
        size: variantCheck.size,
        variant: variantCheck.variant,
        subtotal,
        shippingFee: pricing.shippingFee,
        deliveryType: pricing.deliveryType,
        total,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // Record velocity signal asynchronously (non-blocking, Fail-Open)
  void recordServerSignal({ phone, ipHash: risk.ipHash }).catch(() => {});

  const webhookUrl = process.env.GOOGLE_SHEET_WEBHOOK;
  if (!webhookUrl) {
    return NextResponse.json(
      {
        success: true,
        orderId: crypto.randomUUID(),
        color: variantCheck.color,
        size: variantCheck.size,
        variant: variantCheck.variant,
        subtotal,
        shippingFee: pricing.shippingFee,
        deliveryType: pricing.deliveryType,
        total,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
  const accessToken = process.env.GOOGLE_SHEET_ACCESS_TOKEN;
  if (!accessToken) return errorResponse('إعداد حفظ الطلبات غير مكتمل على الخادم.', 503);

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...order, sheetTab: productConfig.sheet_tab, token: accessToken }),
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    });

    if (!response.ok) {
      return errorResponse('تعذر حفظ الطلب. أعد المحاولة أو أكمل الطلب عبر واتساب.', 502);
    }

    const result: unknown = await response.json().catch(() => null);
    if (!result || typeof result !== 'object' || (result as { success?: unknown }).success !== true) {
      if (result && typeof result === 'object' && (result as { duplicate?: unknown }).duplicate === true) {
        return errorResponse('تم استلام هذا الطلب مسبقاً بنجاح، سنتواصل معك قريباً للتأكيد.', 409);
      }
      return errorResponse('لم يؤكد جدول الطلبات حفظ الطلب. أعد المحاولة أو أكمل عبر واتساب.', 502);
    }

    const orderId = typeof (result as { orderId?: unknown }).orderId === 'string'
      ? (result as { orderId: string }).orderId
      : crypto.randomUUID();

    const jsonResponse = NextResponse.json(
      {
        success: true,
        orderId,
        color: variantCheck.color,
        size: variantCheck.size,
        variant: variantCheck.variant,
        subtotal,
        shippingFee: pricing.shippingFee,
        deliveryType: pricing.deliveryType,
        total,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );

    // Issue short-lived HttpOnly conversion receipt cookie ONLY for accepted & persisted orders.
    // SameSite=Lax + Path=/ ensures compatibility inside TikTok/Facebook/Instagram in-app WebViews.
    if (hmacSecretForCookie) {
      const cookieVal = createConversionCookieValue({
        secret: hmacSecretForCookie,
        orderId,
        product: productConfig.name,
        value: total,
      });
      if (cookieVal) {
        jsonResponse.cookies.set(CONVERSION_COOKIE_NAME, cookieVal, {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/',
          maxAge: 300,
        });
      }
    }

    return jsonResponse;
  } catch {
    return errorResponse('تعذر الاتصال بخدمة حفظ الطلبات. أعد المحاولة أو أكمل عبر واتساب.', 502);
  }
}
