import defaultShippingData from './shipping.json';

export type DeliveryType = 'home' | 'desk';

export type WilayaRate = {
  code: number;
  name: string;
  nameFr: string;
  parentCode: number | null;
  home: number;
  desk: number;
  active: boolean;
};

export type StoreShippingSettings = {
  version: number;
  originWilayaCode: number;
  carrier: string;
  carrierLabel: string;
  ecotrackBaseUrl: string;
  homeDeliveryEnabled: boolean;
  stopDeskEnabled: boolean;
  defaultHomePrice: number;
  defaultDeskPrice: number;
  freeShippingThreshold: number;
  lastSyncedAt: string | null;
  wilayas: WilayaRate[];
};

export type ProductShippingOverride = {
  mode?: 'store' | 'free' | 'custom';
  customHomePrice?: number;
  customDeskPrice?: number;
};

export const DEFAULT_SHIPPING_SETTINGS = defaultShippingData as StoreShippingSettings;

function normalizeName(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^\d{1,2}\s*[-–—:.]\s*/, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/['’`\-_]/g, ' ')
    .replace(/\s+/g, ' ');
}

export function normalizeStoreShipping(raw: unknown): StoreShippingSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return DEFAULT_SHIPPING_SETTINGS;
  }
  const obj = raw as Partial<StoreShippingSettings>;
  const byCode = new Map<number, Partial<WilayaRate>>();
  if (Array.isArray(obj.wilayas)) {
    for (const row of obj.wilayas) {
      if (row && typeof row === 'object' && Number.isInteger(Number(row.code))) {
        byCode.set(Number(row.code), row);
      }
    }
  }

  const wilayas: WilayaRate[] = DEFAULT_SHIPPING_SETTINGS.wilayas.map((base) => {
    const custom = byCode.get(base.code);
    if (!custom) return base;
    const home = Number(custom.home);
    const desk = Number(custom.desk);
    return {
      ...base,
      home: Number.isFinite(home) && home >= 0 ? Math.round(home) : base.home,
      desk: Number.isFinite(desk) && desk >= 0 ? Math.round(desk) : base.desk,
      active: custom.active === undefined ? true : Boolean(custom.active),
    };
  });

  let homeDeliveryEnabled = obj.homeDeliveryEnabled === undefined ? true : Boolean(obj.homeDeliveryEnabled);
  let stopDeskEnabled = obj.stopDeskEnabled === undefined ? true : Boolean(obj.stopDeskEnabled);
  if (!homeDeliveryEnabled && !stopDeskEnabled) {
    homeDeliveryEnabled = true;
  }

  const freeThreshold = Number(obj.freeShippingThreshold ?? 0);

  return {
    ...DEFAULT_SHIPPING_SETTINGS,
    ...obj,
    homeDeliveryEnabled,
    stopDeskEnabled,
    defaultHomePrice: Number.isFinite(Number(obj.defaultHomePrice)) && Number(obj.defaultHomePrice) >= 0
      ? Math.round(Number(obj.defaultHomePrice))
      : DEFAULT_SHIPPING_SETTINGS.defaultHomePrice,
    defaultDeskPrice: Number.isFinite(Number(obj.defaultDeskPrice)) && Number(obj.defaultDeskPrice) >= 0
      ? Math.round(Number(obj.defaultDeskPrice))
      : DEFAULT_SHIPPING_SETTINGS.defaultDeskPrice,
    freeShippingThreshold: Number.isFinite(freeThreshold) && freeThreshold >= 0 ? Math.round(freeThreshold) : 0,
    wilayas,
  };
}

export function getAvailableWilayas(settings?: StoreShippingSettings, fallbackCities?: string[]): WilayaRate[] {
  const normalized = normalizeStoreShipping(settings);
  const active = normalized.wilayas.filter((w) => w.active);
  if (active.length > 0) return active;
  if (Array.isArray(fallbackCities) && fallbackCities.length > 0) {
    return fallbackCities.map((name, idx) => ({
      code: idx + 1,
      name,
      nameFr: name,
      parentCode: null,
      home: normalized.defaultHomePrice,
      desk: normalized.defaultDeskPrice,
      active: true,
    }));
  }
  return normalized.wilayas;
}

export function findWilayaRate(settings: StoreShippingSettings | undefined, city: string): WilayaRate | null {
  const normalized = normalizeStoreShipping(settings);
  const needle = normalizeName(city);
  if (!needle) return null;
  const codeMatch = String(city || '').trim().match(/^0*(\d{1,2})(?:\s*[-–—:.]|$)/);
  if (codeMatch) {
    const code = Number(codeMatch[1]);
    const byCode = normalized.wilayas.find((w) => w.code === code);
    if (byCode) return byCode;
  }
  return normalized.wilayas.find(
    (w) => normalizeName(w.name) === needle || normalizeName(w.nameFr) === needle,
  ) || null;
}

export function resolveDeliveryType(
  requested: string | undefined,
  settings?: StoreShippingSettings,
): DeliveryType {
  const normalized = normalizeStoreShipping(settings);
  if (requested === 'desk' && normalized.stopDeskEnabled) return 'desk';
  if (requested === 'home' && normalized.homeDeliveryEnabled) return 'home';
  return normalized.homeDeliveryEnabled ? 'home' : 'desk';
}

export function calculateDeliveryPricing({
  shippingSettings,
  productShipping,
  city,
  deliveryType,
  subtotal,
}: {
  shippingSettings?: StoreShippingSettings;
  productShipping?: ProductShippingOverride;
  city: string;
  deliveryType?: string;
  subtotal: number;
}): {
  deliveryType: DeliveryType;
  homeFee: number;
  deskFee: number;
  shippingFee: number;
  isFreeShipping: boolean;
  wilaya: WilayaRate | null;
} {
  const settings = normalizeStoreShipping(shippingSettings);
  const resolvedType = resolveDeliveryType(deliveryType, settings);
  const wilaya = findWilayaRate(settings, city);
  const mode = productShipping?.mode || 'store';

  if (mode === 'free') {
    return {
      deliveryType: resolvedType,
      homeFee: 0,
      deskFee: 0,
      shippingFee: 0,
      isFreeShipping: true,
      wilaya,
    };
  }

  if (settings.freeShippingThreshold > 0 && subtotal >= settings.freeShippingThreshold) {
    return {
      deliveryType: resolvedType,
      homeFee: 0,
      deskFee: 0,
      shippingFee: 0,
      isFreeShipping: true,
      wilaya,
    };
  }

  let homeFee: number;
  let deskFee: number;

  if (mode === 'custom') {
    const ch = Number(productShipping?.customHomePrice);
    const cd = Number(productShipping?.customDeskPrice);
    homeFee = Number.isFinite(ch) && ch >= 0 ? Math.round(ch) : settings.defaultHomePrice;
    deskFee = Number.isFinite(cd) && cd >= 0 ? Math.round(cd) : settings.defaultDeskPrice;
  } else {
    homeFee = wilaya ? wilaya.home : settings.defaultHomePrice;
    deskFee = wilaya ? wilaya.desk : settings.defaultDeskPrice;
  }

  const shippingFee = resolvedType === 'desk' ? deskFee : homeFee;

  return {
    deliveryType: resolvedType,
    homeFee,
    deskFee,
    shippingFee,
    isFreeShipping: shippingFee === 0,
    wilaya,
  };
}
