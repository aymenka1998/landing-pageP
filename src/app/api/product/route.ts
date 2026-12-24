import { NextResponse } from 'next/server';
import { getProductBySlug, getProductConfigResult } from '@/config/getProduct';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug');
  if (slug) {
    try {
      const product = await getProductBySlug(slug);
      if (!product) return NextResponse.json({ error: 'المنتج غير موجود.' }, { status: 404 });
      return NextResponse.json(product, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'تعذر تحميل بيانات المنتج.';
      return NextResponse.json({ error: message }, { status: 503 });
    }
  }
  const result = await getProductConfigResult();
  return NextResponse.json(
    { ...result.config, _sync: { source: result.source, warning: result.warning ?? null } },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'X-Product-Config-Source': result.source,
        ...(result.warning ? { 'X-Product-Config-Warning': result.warning } : {}),
      },
    },
  );
}
