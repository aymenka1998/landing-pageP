import { Cairo } from 'next/font/google';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { ProductConfigProvider } from '@/config/ProductConfigProvider';
import { getProductConfig } from '@/config/getProduct';
import { buildProductMetadata } from '@/config/productMetadata';

export const dynamic = 'force-dynamic';

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const product = await getProductConfig();
  return buildProductMetadata(product);
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0f766e',
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const product = await getProductConfig();
  const { whatsappMessage: _whatsappMessage, ...initialConfig } = product;

  return (
    <html lang="ar" dir="rtl" className={cairo.className}>
      <body>
        <ProductConfigProvider initialConfig={initialConfig}>
          <main>{children}</main>
        </ProductConfigProvider>
      </body>
    </html>
  );
}
