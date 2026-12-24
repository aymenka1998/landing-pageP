import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getProductBySlug } from '@/config/getProduct';
import ProductTemplate from '@/components/templates/ProductTemplate';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return {};
  const title = [product.name, product.tagline].filter(Boolean).join(' | ');
  const image = product.images?.find((item) => typeof item.src === 'string' && /^https?:\/\//i.test(item.src))?.src;
  return {
    title,
    description: product.description || product.tagline || product.name,
    openGraph: { title, description: product.description || product.tagline || product.name, ...(image ? { images: [image] } : {}) },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  return <ProductTemplate product={product} />;
}
