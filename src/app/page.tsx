import type { Metadata } from 'next';
import ProductTemplate from '@/components/templates/ProductTemplate';
import { getProductConfigResult } from '@/config/getProduct';
import { buildProductMetadata } from '@/config/productMetadata';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const result = await getProductConfigResult();
  return buildProductMetadata(result.config);
}

export default async function Home() {
  const result = await getProductConfigResult();
  return <ProductTemplate product={result.config} />;
}
