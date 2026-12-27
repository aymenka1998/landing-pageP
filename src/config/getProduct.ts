import productConfig from './product';
import {
  DEFAULT_SHIPPING_SETTINGS,
  normalizeStoreShipping,
  type StoreShippingSettings,
} from './shipping';

export type ProductConfigResult = {
  config: typeof productConfig;
  source: 'supabase' | 'static';
  warning?: string;
};

async function fetchSupabaseShippingSettings(url: string, key: string): Promise<StoreShippingSettings> {
  try {
    const response = await fetch(
      `${url.replace(/\/$/, '')}/rest/v1/shipping_settings?id=eq.1&select=data&limit=1`,
      { headers: { apikey: key }, cache: 'no-store' },
    );
    if (!response.ok) return DEFAULT_SHIPPING_SETTINGS;
    const rows = await response.json();
    if (rows?.[0]?.data && typeof rows[0].data === 'object' && Object.keys(rows[0].data).length > 0) {
      return normalizeStoreShipping(rows[0].data);
    }
  } catch {}
  return DEFAULT_SHIPPING_SETTINGS;
}

export async function getProductBySlug(slug: string): Promise<typeof productConfig | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || ['api', 'privacy', 'thank-you'].includes(slug)) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase product access is not configured.');

  const [response, shippingSettings] = await Promise.all([
    fetch(
      `${url.replace(/\/$/, '')}/rest/v1/products?slug=eq.${encodeURIComponent(slug)}&select=slug,template_id,theme_color,sheet_tab,data&limit=1`,
      { headers: { apikey: key }, cache: 'no-store' },
    ),
    fetchSupabaseShippingSettings(url, key),
  ]);
  if (!response.ok) throw new Error(`Supabase returned HTTP ${response.status} while loading product ${slug}.`);

  const rows = await response.json();
  const row = rows?.[0];
  if (!row?.data || typeof row.data !== 'object') return null;
  return {
    ...productConfig,
    ...row.data,
    slug: row.slug,
    template_id: row.template_id,
    theme_color: row.theme_color,
    sheet_tab: row.sheet_tab,
    shippingSettings,
  };
}

export async function getProductConfigResult(): Promise<ProductConfigResult> {
  if (process.env.PRODUCT_CONFIG_SOURCE !== 'supabase') {
    return { config: productConfig, source: 'static' };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return {
      config: productConfig,
      source: 'static',
      warning: 'Supabase product source is enabled, but its URL or publishable key is missing.',
    };
  }

  try {
    const [productsResponse, shippingSettings] = await Promise.all([
      fetch(
        `${url.replace(/\/$/, '')}/rest/v1/products?select=slug,template_id,theme_color,sheet_tab,data&order=created_at.asc&limit=1`,
        { headers: { apikey: key }, cache: 'no-store' },
      ),
      fetchSupabaseShippingSettings(url, key),
    ]);
    if (productsResponse.ok) {
      const products = await productsResponse.json();
      const row = products?.[0];
      if (row?.data && typeof row.data === 'object') {
        return {
          config: {
            ...productConfig,
            ...row.data,
            slug: row.slug,
            template_id: row.template_id,
            theme_color: row.theme_color,
            sheet_tab: row.sheet_tab,
            shippingSettings,
          },
          source: 'supabase',
        };
      }
    }

    const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/product_settings?id=eq.1&select=data`, {
      headers: { apikey: key },
      cache: 'no-store',
    });
    if (!response.ok) {
      return { config: { ...productConfig, shippingSettings }, source: 'static', warning: `Supabase returned HTTP ${response.status}.` };
    }
    const rows = await response.json();
    if (rows?.[0]?.data && typeof rows[0].data === 'object') {
      return { config: { ...productConfig, ...rows[0].data, shippingSettings }, source: 'supabase' };
    }
    return { config: { ...productConfig, shippingSettings }, source: 'static', warning: 'No product_settings row with id=1 was found in Supabase.' };
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown connection error';
    console.error('[product-config] Supabase read failed:', detail);
    return { config: productConfig, source: 'static', warning: `Could not read product settings from Supabase: ${detail}` };
  }
}

export async function getProductConfig(slug?: string) {
  if (slug) return (await getProductBySlug(slug)) || productConfig;
  return (await getProductConfigResult()).config;
}
