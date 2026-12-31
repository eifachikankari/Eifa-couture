import ProductCard from '@/components/product/ProductCard';
import type { Product } from '@/types';

interface RelatedProductsProps {
  products: Product[];
}

export default function RelatedProducts({ products }: RelatedProductsProps) {
  if (products.length === 0) return null;

  return (
    <section className="bg-ivory py-6 md:py-12">
      <div className="luxury-container">
        <div className="mb-4 flex flex-col gap-2 sm:mb-6">
          <p className="text-xs font-medium uppercase tracking-[0.28em] text-gold-deep">
            You May Also Like
          </p>

          <h2 className="font-heading text-2xl text-charcoal sm:text-4xl">
            Related Pieces
          </h2>

          <p className="max-w-2xl text-sm leading-7 text-ink-muted">
            Continue exploring handcrafted silhouettes that carry the same quiet
            luxury and Lucknowi refinement.
          </p>
        </div>

        <div className="catalog-product-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}
