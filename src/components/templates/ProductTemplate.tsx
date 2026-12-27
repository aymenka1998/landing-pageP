import type { CSSProperties } from 'react';
import type productConfig from '@/config/product';
import { ProductConfigProvider } from '@/config/ProductConfigProvider';
import TrackingPixels from '@/components/TrackingPixels';
import { resolveAccessibleBrandColor } from '@/lib/themeColor';
import ClassicTemplate from './ClassicTemplate';
import LuxuryTemplate from './LuxuryTemplate';
import ModernTemplate from './ModernTemplate';
import MedicalTemplate from './MedicalTemplate';
import StoredzTemplate from './StoredzTemplate';
import CosmeticsTemplate from './CosmeticsTemplate';
import styles from './ProductTemplate.module.css';

type Product = typeof productConfig;

export default function ProductTemplate({ product }: { product: Product }) {
  const template = product.template_id === 'classic' ? 'classic'
    : product.template_id === 'luxury' ? 'luxury'
      : product.template_id === 'modern' ? 'modern'
        : product.template_id === 'medical' ? 'medical'
          : product.template_id === 'cosmetics' ? 'cosmetics'
            : 'storedz';
  const { whatsappMessage: _whatsappMessage, ...initialConfig } = product;
  const brandColor = template === 'cosmetics'
    ? resolveAccessibleBrandColor(product.theme_color, '#0f766e')
    : (product.theme_color || '#0f766e');
  const style = { '--brand-color': brandColor } as CSSProperties;

  return (
    <div className={`${styles.page} ${styles[template]}`} data-template={template} style={style}>
      <ProductConfigProvider initialConfig={initialConfig}>
        <TrackingPixels />
        {template === 'storedz' && <StoredzTemplate />}
        {template === 'cosmetics' && <CosmeticsTemplate />}
        {template === 'luxury' && <LuxuryTemplate />}
        {template === 'modern' && <ModernTemplate />}
        {template === 'medical' && <MedicalTemplate />}
        {template === 'classic' && <ClassicTemplate />}
      </ProductConfigProvider>
    </div>
  );
}
