'use client';

import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import productConfig from './product';

type InitialProductConfig = Omit<typeof productConfig, 'whatsappMessage'>;

const ProductContext = createContext(productConfig);

export function ProductConfigProvider({
  children,
  initialConfig,
}: {
  children: ReactNode;
  initialConfig?: InitialProductConfig;
}) {
  const config = useMemo(
    () => ({ ...productConfig, ...initialConfig }),
    [initialConfig],
  );

  useEffect(() => {
    const title = [config.name, config.tagline].filter(Boolean).join(' | ');
    if (title) document.title = title;
  }, [config.name, config.tagline]);

  return <ProductContext.Provider value={config}>{children}</ProductContext.Provider>;
}

export const useProductConfig = () => useContext(ProductContext);
