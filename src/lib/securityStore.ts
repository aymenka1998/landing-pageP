import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  defaultSecuritySettings,
  normalizePhone,
  normalizeSecuritySettings,
  type SecuritySecrets,
  type SecuritySettings,
} from './antiFraud';

const SUPABASE_TIMEOUT_MS = 2500;

function supabaseServerConfig() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const enabled = process.env.PRODUCT_CONFIG_SOURCE === 'supabase' && Boolean(url && key);
  return { enabled, url, key };
}

function supabaseHeaders(key: string, extra: Record<string, string> = {}) {
  const isJwt = key.split('.').length === 3;
  return {
    apikey: key,
    ...(isJwt ? { Authorization: `Bearer ${key}` } : {}),
    'Content-Type': 'application/json',
    ...extra,
  };
}

function deriveFallbackSecret(purpose: string): string {
  const seed = (
    process.env.ORDER_HMAC_SECRET ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GOOGLE_SHEET_ACCESS_TOKEN ||
    'storedz-local-dev-fallback-secret'
  ).trim();
  return crypto.createHmac('sha256', seed).update(`storedz:${purpose}`).digest('hex');
}

function localDashboardDir(): string {
  return path.resolve(process.cwd(), '..', 'product-dashboard');
}

function readLocalJson<T>(filename: string, fallback: T): T {
  try {
    const filePath = path.join(localDashboardDir(), filename);
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(filename: string, data: unknown) {
  try {
    const filePath = path.join(localDashboardDir(), filename);
    const tmp = `${filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {}
}

export async function loadServerSecurityState(): Promise<{
  settings: SecuritySettings;
  secrets: SecuritySecrets;
}> {
  const sb = supabaseServerConfig();
  if (sb.enabled) {
    try {
      const res = await fetch(
        `${sb.url}/rest/v1/security_config?id=eq.1&select=settings,hmac_secret,ip_hash_secret,turnstile_secret_key&limit=1`,
        { headers: supabaseHeaders(sb.key), signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS), cache: 'no-store' },
      );
      if (res.ok) {
        const rows = (await res.json().catch(() => null)) as Array<{
          settings?: unknown;
          hmac_secret?: string;
          ip_hash_secret?: string;
          turnstile_secret_key?: string;
        }> | null;
        if (rows?.[0]) {
          const row = rows[0];
          return {
            settings: normalizeSecuritySettings(row.settings),
            secrets: {
              hmacSecret: String(row.hmac_secret || process.env.ORDER_HMAC_SECRET || '').trim() || deriveFallbackSecret('hmac'),
              ipHashSecret: String(row.ip_hash_secret || process.env.IP_HASH_SECRET || '').trim() || deriveFallbackSecret('ip'),
              turnstileSecretKey: String(row.turnstile_secret_key || process.env.TURNSTILE_SECRET_KEY || '').trim(),
            },
          };
        }
      }
    } catch {}
    return {
      settings: defaultSecuritySettings(),
      secrets: {
        hmacSecret: (process.env.ORDER_HMAC_SECRET || '').trim() || deriveFallbackSecret('hmac'),
        ipHashSecret: (process.env.IP_HASH_SECRET || '').trim() || deriveFallbackSecret('ip'),
        turnstileSecretKey: (process.env.TURNSTILE_SECRET_KEY || '').trim(),
      },
    };
  }

  // Local mode reads shared dashboard security file if present
  const local = readLocalJson<{ settings?: unknown; secrets?: Partial<SecuritySecrets> } | null>('.security-config.json', null);
  return {
    settings: normalizeSecuritySettings(local?.settings),
    secrets: {
      hmacSecret: String(local?.secrets?.hmacSecret || process.env.ORDER_HMAC_SECRET || '').trim() || deriveFallbackSecret('hmac'),
      ipHashSecret: String(local?.secrets?.ipHashSecret || process.env.IP_HASH_SECRET || '').trim() || deriveFallbackSecret('ip'),
      turnstileSecretKey: String(local?.secrets?.turnstileSecretKey || process.env.TURNSTILE_SECRET_KEY || '').trim(),
    },
  };
}

export async function checkServerBlacklist({ phone }: { phone: string }): Promise<{ blocked: boolean; reason?: string }> {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) return { blocked: false };

  const sb = supabaseServerConfig();
  if (process.env.PRODUCT_CONFIG_SOURCE === 'supabase' && !sb.enabled) {
    console.error('[anti-fraud] SUPABASE_SECRET_KEY is missing in product-landing environment.');
    throw new Error('SUPABASE_SECRET_KEY missing');
  }
  if (sb.enabled) {
    const res = await fetch(
      `${sb.url}/rest/v1/security_blacklist?phone=eq.${encodeURIComponent(cleanPhone)}&select=phone,reason&limit=1`,
      { headers: supabaseHeaders(sb.key), signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS), cache: 'no-store' },
    );
    if (!res.ok) {
      console.warn(`[anti-fraud] Blacklist lookup failed: HTTP ${res.status}`);
      throw new Error(`Blacklist lookup failed (HTTP ${res.status})`);
    }
    const rows = (await res.json().catch(() => null)) as Array<{ phone?: string; reason?: string }> | null;
    if (rows?.[0]) {
      return { blocked: true, reason: rows[0].reason || 'الرقم مدرج في القائمة السوداء اليدوية' };
    }
    return { blocked: false };
  }

  const stored = readLocalJson<{ items?: Array<{ phone?: string; reason?: string }> }>('.security-blacklist.json', { items: [] });
  const list = Array.isArray(stored?.items) ? stored.items : [];
  const found = list.find((item) => normalizePhone(item.phone) === cleanPhone);
  return found ? { blocked: true, reason: found.reason || 'الرقم مدرج في القائمة السوداء اليدوية' } : { blocked: false };
}

export async function countServerSignals({
  phone,
  ipHash,
  now = Date.now(),
}: {
  phone: string;
  ipHash: string;
  now?: number;
}): Promise<{ ipHitsLastHour: number; phoneHitsLastDay: number }> {
  const cleanPhone = normalizePhone(phone);
  const hourAgo = now - 60 * 60 * 1000;
  const dayAgo = now - 24 * 60 * 60 * 1000;

  const sb = supabaseServerConfig();
  if (sb.enabled) {
    const [ipRes, phoneRes] = await Promise.all([
      ipHash
        ? fetch(
            `${sb.url}/rest/v1/order_signals?ip_hash=eq.${encodeURIComponent(ipHash)}&created_at=gte.${encodeURIComponent(new Date(hourAgo).toISOString())}&select=id`,
            { headers: supabaseHeaders(sb.key), signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS), cache: 'no-store' },
          )
        : Promise.resolve(null),
      cleanPhone
        ? fetch(
            `${sb.url}/rest/v1/order_signals?phone=eq.${encodeURIComponent(cleanPhone)}&created_at=gte.${encodeURIComponent(new Date(dayAgo).toISOString())}&select=id`,
            { headers: supabaseHeaders(sb.key), signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS), cache: 'no-store' },
          )
        : Promise.resolve(null),
    ]);
    if ((ipRes && !ipRes.ok) || (phoneRes && !phoneRes.ok)) {
      throw new Error('Signal lookup failed');
    }
    const ipRows = ipRes ? ((await ipRes.json().catch(() => [])) as unknown[]) : [];
    const phoneRows = phoneRes ? ((await phoneRes.json().catch(() => [])) as unknown[]) : [];
    return {
      ipHitsLastHour: Array.isArray(ipRows) ? ipRows.length : 0,
      phoneHitsLastDay: Array.isArray(phoneRows) ? phoneRows.length : 0,
    };
  }

  const stored = readLocalJson<{ items?: Array<{ phone?: string; ipHash?: string; ts?: number }> }>('.security-signals.json', { items: [] });
  const list = Array.isArray(stored?.items) ? stored.items : [];
  const valid = list.filter((s) => Number(s.ts) >= dayAgo);
  return {
    ipHitsLastHour: ipHash ? valid.filter((s) => s.ipHash === ipHash && Number(s.ts) >= hourAgo).length : 0,
    phoneHitsLastDay: cleanPhone ? valid.filter((s) => normalizePhone(s.phone) === cleanPhone && Number(s.ts) >= dayAgo).length : 0,
  };
}

export async function recordServerSignal({
  phone,
  ipHash,
  now = Date.now(),
}: {
  phone: string;
  ipHash: string;
  now?: number;
}): Promise<void> {
  const cleanPhone = normalizePhone(phone);
  const sb = supabaseServerConfig();
  if (sb.enabled) {
    await fetch(`${sb.url}/rest/v1/order_signals`, {
      method: 'POST',
      headers: supabaseHeaders(sb.key, { Prefer: 'return=minimal' }),
      body: JSON.stringify({
        phone: cleanPhone,
        ip_hash: ipHash,
        created_at: new Date(now).toISOString(),
      }),
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
      cache: 'no-store',
    }).catch(() => {});
    return;
  }

  const dayAgo = now - 24 * 60 * 60 * 1000;
  const stored = readLocalJson<{ items?: Array<{ phone: string; ipHash: string; ts: number }> }>('.security-signals.json', { items: [] });
  const list = Array.isArray(stored?.items) ? stored.items.filter((s) => Number(s.ts) >= dayAgo) : [];
  list.push({ phone: cleanPhone, ipHash, ts: now });
  if (list.length > 5000) list.splice(0, list.length - 5000);
  writeLocalJson('.security-signals.json', { items: list });
}

export async function saveQuarantinedOrder(record: {
  slug: string;
  sheet_tab: string;
  customer_name: string;
  phone: string;
  city: string;
  address: string;
  product: string;
  quantity: number;
  delivery_type: string;
  shipping_fee: number;
  total: number;
  block_reason: string;
  risk_score: number;
  risk_reasons: string[];
  ip_hash: string;
  order_payload: Record<string, unknown>;
}): Promise<string> {
  const id = crypto.randomUUID();
  const entry = {
    id,
    created_at: new Date().toISOString(),
    ...record,
    phone: normalizePhone(record.phone),
    status: 'quarantined',
  };

  const sb = supabaseServerConfig();
  if (sb.enabled) {
    await fetch(`${sb.url}/rest/v1/blocked_orders`, {
      method: 'POST',
      headers: supabaseHeaders(sb.key, { Prefer: 'return=minimal' }),
      body: JSON.stringify(entry),
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
      cache: 'no-store',
    }).catch(() => {});
    return id;
  }

  const stored = readLocalJson<{ items?: Array<Record<string, unknown>> }>('.security-blocked-orders.json', { items: [] });
  const list = Array.isArray(stored?.items) ? stored.items : [];
  list.unshift(entry);
  if (list.length > 500) list.length = 500;
  writeLocalJson('.security-blocked-orders.json', { items: list });
  return id;
}
