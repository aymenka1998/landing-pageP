import ProductTemplate from '@/components/templates/ProductTemplate';
import { getProductConfigResult } from '@/config/getProduct';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const result = await getProductConfigResult();
  return <ProductTemplate product={result.config} />;
}
