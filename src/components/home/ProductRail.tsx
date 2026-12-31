import type { ReactNode } from 'react';

import SectionHeader from '@/components/home/SectionHeader';
import ProductCard from '@/components/product/ProductCard';
import type { Product } from '@/types';

interface ProductRailProps {
  id: string;
  eyebrow: string;
  title: string;
  subtitle?: string | null;
  products: Product[];
  viewAllHref: string;
  viewAllLabel: string;
  tone?: Tone;
  /** When set, the section still renders with this content if there are no products. */
  emptyState?: ReactNode;
}

type Tone = 'ivory' | 'cream' | 'parchment' | 'dark';

const TONES: Record<Tone, { section: string; header: 'light' | 'dark' }> = {
  ivory: { section: 'bg-ivory', header: 'light' },
  cream: { section: 'bg-cream', header: 'light' },
  parchment: { section: 'bg-parchment', header: 'light' },
  dark: { section: 'bg-maroon-dark', header: 'dark' },
};

/**
 * Shared homepage product section: rows of compact cards, with vertical browsing
 * and empty slots kept at the end of an incomplete row.
 */
export default function ProductRail({
  id,
  eyebrow,
  title,
  subtitle,
  products,
  viewAllHref,
  viewAllLabel,
  tone = 'ivory',
  emptyState,
}: ProductRailProps) {
  if (products.length === 0 && !emptyState) return null;

  const t = TONES[tone];

  return (
    <section className={`${t.section} py-6 md:py-10 lg:py-12`} aria-labelledby={id}>
      <div className="luxury-container">
        <SectionHeader
          id={id}
          eyebrow={eyebrow}
          title={title}
          subtitle={subtitle}
          tone={t.header}
          viewAllHref={viewAllHref}
          viewAllLabel={viewAllLabel}
          compact
        />

        {products.length === 0 ? (
          emptyState
        ) : (
          <div className="catalog-product-grid">
            {products.map((product, index) => (
              <ProductCard key={product.id} product={product} priority={index < 2} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
