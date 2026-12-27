import { NextResponse } from 'next/server';
import { createFormToken, extractPublicSecurityConfig } from '@/lib/antiFraud';
import { loadServerSecurityState } from '@/lib/securityStore';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = (searchParams.get('slug') || '').trim().slice(0, 100);
    const { settings, secrets } = await loadServerSecurityState();
    const token = createFormToken({ secret: secrets.hmacSecret, slug });
    const pub = extractPublicSecurityConfig(settings);
    const refreshAfterMs = Math.max(60_000, Math.round(settings.tokenTtlMs * 0.75));

    return NextResponse.json(
      {
        token,
        refreshAfterMs,
        turnstileEnabled: pub.turnstileEnabled,
        turnstileSiteKey: pub.turnstileSiteKey,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { token: '', refreshAfterMs: 300_000, turnstileEnabled: false, turnstileSiteKey: '' },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
