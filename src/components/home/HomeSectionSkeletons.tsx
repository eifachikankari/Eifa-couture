/* ============================================
   EIFA COUTURE — Home Section Skeletons
   ============================================
   Suspense fallbacks for the async homepage sections. Each mirrors the
   real section's heading copy exactly (so nothing "jumps" when data
   resolves) and only the product/category grid is replaced with the
   existing `.shimmer` placeholder — no new visual language introduced.
   ============================================ */

interface ProductCardSkeletonProps {
  /** Extra classes to layer on the outer article (e.g. aspect helpers). */
  className?: string;
}

export function ProductCardSkeleton({ className = '' }: ProductCardSkeletonProps) {
  return (
    <div className={`catalog-product-card flex h-full min-w-0 flex-col overflow-hidden rounded-lg bg-white ring-1 ring-gold-deep/20 ${className}`}>
      <div className="shimmer aspect-[4/5] w-full" aria-hidden="true" />

      <div className="flex flex-grow flex-col gap-1.5 p-2 sm:px-2.5 lg:px-3">
        <div className="shimmer h-2.5 w-1/3" aria-hidden="true" />
        <div className="shimmer h-4 w-4/5" aria-hidden="true" />
        <div className="shimmer h-3 w-1/2" aria-hidden="true" />
        <div className="catalog-card-actions mt-1">
          <div className="shimmer h-9 rounded-full" aria-hidden="true" />
          <div className="shimmer h-9 rounded-full" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ eyebrow, title, headingId }: {
  eyebrow: string;
  title: string;
  headingId: string;
}) {
  return (
    <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 md:mb-6">
      <div>
        <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-gold-deep md:text-xs">{eyebrow}</span>
        <h2 id={headingId} className="mt-1 font-heading text-2xl leading-tight text-ink md:text-4xl">{title}</h2>
      </div>
      <div className="shimmer h-11 w-20 rounded-full" aria-hidden="true" />
    </div>
  );
}

export function FeaturedCollectionSkeleton() {
  return (
    <section className="bg-ivory py-6 md:py-10 lg:py-12" aria-hidden="true">
      <div className="luxury-container">
        <SectionHeading
          headingId="featured-heading-skeleton"
          eyebrow="Curated for You"
          title="Featured"
        />

        <div className="catalog-product-grid">
          {Array.from({ length: 4 }).map((_, index) => (
            <ProductCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function NewArrivalsSkeleton() {
  return (
    <section className="bg-cream py-6 md:py-10 lg:py-12" aria-hidden="true">
      <div className="luxury-container">
        <SectionHeading
          headingId="new-arrivals-heading-skeleton"
          eyebrow="Just Arrived"
          title="New Arrivals"
        />

        <div className="catalog-product-grid">
          {Array.from({ length: 6 }).map((_, index) => (
            <ProductCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function BestSellersSkeleton() {
  return (
    <section className="bg-cream py-6 md:py-10 lg:py-12" aria-hidden="true">
      <div className="luxury-container">
        <SectionHeading
          headingId="bestsellers-heading-skeleton"
          eyebrow="Most Loved"
          title="Best Sellers"
        />

        <div className="catalog-product-grid">
          {Array.from({ length: 4 }).map((_, index) => (
            <ProductCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function ShopByCategorySkeleton() {
  return (
    <section className="bg-beige py-10 sm:py-12 md:py-16 lg:py-24" aria-hidden="true">
      <div className="luxury-container">
        <div className="mb-8 flex flex-col gap-4 text-center md:mb-12 md:items-center">
          <div>
            <span className="mb-3 block font-body text-[10px] uppercase tracking-[0.28em] text-gold-deep md:text-xs">
              Explore
            </span>

            <h2 className="font-heading text-3xl leading-tight text-charcoal md:text-5xl lg:text-6xl">
              Shop by Category
            </h2>

            <div className="divider-gold mx-auto mt-4 w-20 md:mt-5 md:w-24" />
          </div>

          <p className="mx-auto max-w-xl text-sm leading-7 text-ink-soft md:text-base md:leading-8">
            Move directly into the collection you are looking for — from
            handcrafted Chikankari classics to festive accessories.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-2.5 gap-y-5 sm:gap-x-5 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="overflow-hidden rounded-xl bg-white">
              <div className="shimmer aspect-[4/5] w-full" />
              <div className="flex min-h-[64px] items-center p-3"><div className="shimmer h-5 w-3/4 rounded" /></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
