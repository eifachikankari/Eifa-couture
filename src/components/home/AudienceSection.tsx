import Link from 'next/link';

import ProductCard from '@/components/product/ProductCard';
import AudienceBanner from '@/components/audience/AudienceBanner';
import { createClient } from '@/lib/supabase/server';
import { fetchProductsByAudience } from '@/lib/data/products';
import { getAudienceContent } from '@/lib/audience-content';
import { getAudiencePanelImage } from '@/lib/data/audience-panels';
import type { Audience } from '@/lib/catalog';

interface Props {
  audience: Audience;
  limit?: number;
}

/** Every audience uses the same editorial banner, with its own existing product grid. */
export default async function AudienceSection({ audience, limit = 6 }: Props) {
  const supabase = await createClient();
  const [products, panelImage] = await Promise.all([
    fetchProductsByAudience(supabase, audience, limit),
    getAudiencePanelImage(audience),
  ]);
  const content = getAudienceContent(audience, panelImage);
  const headingId = `${audience}-products-heading`;
  const hasProducts = products.length > 0;

  return (
    <section id={audience} className={`${content.section} py-8 md:py-12`} aria-labelledby={headingId}>
      <div className="luxury-container space-y-6 md:space-y-8">
        <AudienceBanner content={content} headingId={headingId} />
        {hasProducts && (
          <div>
            <div className="catalog-product-grid">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            <div className="mt-5 flex justify-center">
              <Link href={content.path} className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-5 text-sm font-medium ${content.dark ? 'border-gold-light text-gold-light hover:bg-gold-light hover:text-espresso' : 'border-gold-deep text-ink hover:bg-gold-deep hover:text-white'}`}>
                View all {content.title} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
