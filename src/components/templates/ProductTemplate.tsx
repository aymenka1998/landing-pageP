import type { CSSProperties } from 'react';
import type productConfig from '@/config/product';
import { ProductConfigProvider } from '@/config/ProductConfigProvider';
import TrackingPixels from '@/components/TrackingPixels';
import ClassicTemplate from './ClassicTemplate';
import LuxuryTemplate from './LuxuryTemplate';
import ModernTemplate from './ModernTemplate';
import MedicalTemplate from './MedicalTemplate';
import StoredzTemplate from './StoredzTemplate';
import styles from './ProductTemplate.module.css';

type Product = typeof productConfig;

export default function ProductTemplate({ product }: { product: Product }) {
  const template = product.template_id === 'classic' ? 'classic'
    : product.template_id === 'luxury' ? 'luxury'
      : product.template_id === 'modern' ? 'modern'
        : product.template_id === 'medical' ? 'medical'
          : 'storedz';
  const { whatsappMessage: _whatsappMessage, ...initialConfig } = product;
  const style = { '--brand-color': product.theme_color || '#0f766e' } as CSSProperties;

  return (
    <div className={`${styles.page} ${styles[template]}`} data-template={template} style={style}>
      <ProductConfigProvider initialConfig={initialConfig}>
        <TrackingPixels />
        {template === 'storedz' && <StoredzTemplate />}
        {template === 'luxury' && <LuxuryTemplate />}
        {template === 'modern' && <ModernTemplate />}
        {template === 'medical' && <MedicalTemplate />}
        {template === 'classic' && <ClassicTemplate />}
      </ProductConfigProvider>
    </div>
  );
}
