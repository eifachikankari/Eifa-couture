import { ProductCardSkeleton } from '@/components/home/HomeSectionSkeletons';

export function ShopGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="catalog-product-grid" role="status" aria-label="Loading products">
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}
