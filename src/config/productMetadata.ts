import type { Metadata } from 'next';
import type productConfig from './product';

type MetadataProduct = Partial<typeof productConfig> & {
  name?: string;
  type?: string;
  tagline?: string;
  description?: string;
  images?: Array<{ src?: string; title?: string; desc?: string }>;
};

export function buildProductMetadata(product: MetadataProduct): Metadata {
  const name = typeof product.name === 'string' ? product.name.trim() : '';
  const tagline = typeof product.tagline === 'string' ? product.tagline.trim() : '';
  const type = typeof product.type === 'string' ? product.type.trim() : '';
  const title = [name, tagline].filter(Boolean).join(' | ') || 'متجر إلكتروني';
  const description = (typeof product.description === 'string' && product.description.trim()) || tagline || name || title;
  const image = Array.isArray(product.images)
    ? product.images.find((item) => typeof item?.src === 'string' && /^https?:\/\//i.test(item.src))?.src
    : undefined;

  const keywords = Array.from(
    new Set([name, type, 'الدفع عند الاستلام', 'الجزائر'].map((item) => item.trim()).filter(Boolean)),
  );

  return {
    title,
    description,
    keywords,
    openGraph: {
      title,
      description,
      type: 'website',
      images: image ? [{ url: image, alt: title }] : [],
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images: image ? [image] : [],
    },
  };
}
