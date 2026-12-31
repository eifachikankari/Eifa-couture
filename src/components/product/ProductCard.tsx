'use client';

/* ============================================
   EIFA COUTURE — The ONE product card
   ============================================
   Used by every product surface: homepage grids, audience sections,
   shop, search, related products and wishlist. Do not create another card.
   ============================================ */

import Link from 'next/link';
import { useSyncExternalStore, type ReactNode } from 'react';

import { HOVER_LIFT } from '@/components/motion/presets';
import ProductImage from '@/components/ui/ProductImage';
import {
  formatPrice,
  getCategoryPlaceholder,
  getDiscountPercentage,
  isInStock,
  resolveVariantPrice,
} from '@/lib/utils';
import { useCartStore } from '@/store/cart-store';
import { useUIStore } from '@/store/ui-store';
import { useWishlistStore } from '@/store/wishlist-store';
import type { Product } from '@/types';

interface ProductCardProps {
  product: Product;
  /** Load the first image eagerly (above-the-fold cards only). */
  priority?: boolean;
  /** Remember the scroll position so the shop list restores on Back. */
  saveShopScroll?: boolean;
  /** Optional search-match highlighting; the accessible name stays the product name. */
  titleContent?: ReactNode;
}

const subscribeToHydration = () => () => {};

function useHasHydrated() {
  return useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false
  );
}

function resolveImage(src: string | undefined, category: string) {
  if (!src || src.includes('picsum.photos')) return getCategoryPlaceholder(category);
  return src;
}

export default function ProductCard({ product, priority = false, saveShopScroll = false, titleContent }: ProductCardProps) {
  const hasHydrated = useHasHydrated();

  const addItem = useCartStore((state) => state.addItem);
  const openCart = useUIStore((state) => state.openCart);
  const toggleWishlist = useWishlistStore((state) => state.toggleItem);
  const inWishlist = useWishlistStore((state) => state.isInWishlist(product.id));
  const wished = hasHydrated && inWishlist;

  const href = `/product/${product.slug}`;
  const image = resolveImage(product.images?.[0], product.category);
  const hoverImage = product.images?.[1] ? resolveImage(product.images[1], product.category) : null;

  const price = product.minPrice;
  const discount = product.compareAtPrice ? getDiscountPercentage(product.compareAtPrice, price) : 0;

  // A card can only add directly when there is exactly one choice to
  // make. Anything with several sizes or colours sends the shopper to the
  // product page to choose, so we never add a size they did not pick.
  const size = product.sizes[0];
  const color = product.colors[0]?.name;
  const singleChoice =
    !!size && !!color && product.sizes.length <= 1 && product.colors.length <= 1;
  const soldOut = Object.values(product.stock).every((count) => count <= 0);
  const stock = singleChoice ? product.stock[`${size}-${color}`] ?? 0 : 0;
  const canAct = singleChoice && isInStock(product.stock, size, color);

  const rememberScroll = () => {
    if (!saveShopScroll || typeof window === 'undefined') return;
    sessionStorage.setItem('eifa-shop-scroll-y', String(window.scrollY));
    sessionStorage.setItem('eifa-restore-shop-scroll', 'true');
  };

  const handleAddToCart = () => {
    if (!canAct) return;
    addItem(product, size, color, 1, stock, resolveVariantPrice(product, size, color));
    openCart();
  };

  return (
    <article
      className={`catalog-product-card group flex h-full min-w-0 w-full flex-col overflow-hidden rounded-lg bg-white ring-1 ring-gold-deep/20 ${HOVER_LIFT}`}
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-beige">
        <Link href={href} onClick={rememberScroll} aria-label={`View ${product.name}`} className="absolute inset-0 block">
          <ProductImage
            src={image}
            alt={product.name}
            fill
            priority={priority}
            sizes="(max-width: 359px) 46vw, (max-width: 639px) 32vw, (max-width: 1023px) 25vw, 20vw"
            className="object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none"
          />
          {hoverImage && (
            <ProductImage
              src={hoverImage}
              alt=""
              fill
              sizes="(max-width: 1023px) 25vw, 20vw"
              className="hidden object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100 md:block motion-reduce:transition-none"
            />
          )}
        </Link>

        <div className="pointer-events-none absolute left-1.5 top-1.5 flex flex-col items-start gap-1 md:left-3 md:top-3 md:gap-1.5">
          {product.isNewArrival && (
            <span className="bg-gold px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-espresso md:px-2 md:py-1 md:text-[10px] md:tracking-[0.14em]">
              New
            </span>
          )}
          {discount > 0 && (
            <span className="bg-maroon px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-white md:px-2 md:py-1 md:text-[10px] md:tracking-[0.14em]">
              Sale
            </span>
          )}
          {soldOut && (
            <span className="bg-espresso px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-white md:px-2 md:py-1 md:text-[10px] md:tracking-[0.14em]">
              Sold out
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-pressed={wished}
          aria-label={wished ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className="tap-feedback absolute right-0 top-0 flex h-10 w-10 items-center justify-center md:right-1.5 md:top-1.5 md:h-11 md:w-11"
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full text-sm shadow-sm md:h-9 md:w-9 md:text-base transition-colors ${
              wished ? 'bg-maroon text-white' : 'bg-ivory/95 text-maroon hover:bg-maroon hover:text-white'
            }`}
            aria-hidden="true"
          >
            {wished ? '♥' : '♡'}
          </span>
        </button>
      </div>

      <div className="flex min-w-0 flex-1 flex-col px-2 pb-2 pt-2 sm:px-2.5 lg:px-3">
        {product.fabric && (
          <p className="mb-1 hidden truncate text-[10px] font-medium uppercase tracking-[0.12em] text-gold-deep md:block">
            {product.fabric}
          </p>
        )}
        <Link href={href} onClick={rememberScroll} title={product.name} aria-label={product.name} className="group/title min-w-0">
          <h3 className="line-clamp-2 min-h-[2.5em] break-words font-heading text-[13px] leading-tight text-ink transition-colors group-hover/title:text-maroon sm:text-sm lg:text-base">
            {titleContent ?? product.name}
          </h3>
        </Link>

        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <span className="max-w-full break-words font-subheading text-[13px] font-semibold text-ink sm:text-sm lg:text-base">
            {product.hasPriceRange ? `From ${formatPrice(price)}` : formatPrice(price)}
          </span>
          {product.compareAtPrice && product.compareAtPrice > price && (
            <span className="max-w-full break-words text-[10px] text-ink-muted line-through sm:text-xs">{formatPrice(product.compareAtPrice)}</span>
          )}
          {discount > 0 && <span className="text-[10px] font-semibold text-maroon sm:text-xs">{discount}% OFF</span>}
        </div>

        <div className="mt-auto pt-2">
          {soldOut ? (
            <span className="flex min-h-9 items-center justify-center rounded-full bg-beige text-[10px] md:min-h-11 md:text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
              Sold out
            </span>
          ) : singleChoice ? (
            <div className="catalog-card-actions">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!canAct}
                className="tap-feedback min-h-9 min-w-0 rounded-full bg-maroon px-1.5 py-1.5 text-[11px] font-semibold leading-tight text-white transition-colors hover:bg-maroon-dark disabled:opacity-60 sm:min-h-10 sm:text-xs"
              >
                Add to Cart
              </button>
              <Link
                href={href}
                onClick={rememberScroll}
                aria-label={`Buy ${product.name} — view product details`}
                className="tap-feedback flex min-h-9 min-w-0 items-center justify-center rounded-full bg-gold px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight text-espresso transition-colors hover:bg-gold-light sm:min-h-10 sm:text-xs"
              >
                Buy Now
              </Link>
            </div>
          ) : (
            <Link
              href={href}
              onClick={rememberScroll}
              className="tap-feedback flex min-h-9 items-center justify-center rounded-full bg-maroon px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight text-white transition-colors hover:bg-maroon-dark sm:min-h-10 sm:text-xs"
            >
              Choose Options
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
