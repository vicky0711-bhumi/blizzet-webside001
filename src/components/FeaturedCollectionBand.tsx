import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Product, StoreCollection } from '../types';
import { getCollectionMatchingProducts } from '../data/products';
import { getProductRatingSummary } from '../utils/productReviews';
import { ProductCard } from './ProductCard';

interface FeaturedCollectionBandProps {
  products: Product[];
  collections?: StoreCollection[];
  wishlistIds: Set<string>;
  onToggleWishlist: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAddToCart: (product: Product, size: string, color: string) => void;
  onExploreAll: () => void;
}

const FEATURED_LIMIT = 8;

/**
 * Curated "Most Loved Picks" collection band placed right below the Blizzet Promise band.
 * Selects the highest-demand (highest review count) products across every live collection
 * so the homepage finishes with a balanced, cohesive 8-product showcase.
 */
export const FeaturedCollectionBand: React.FC<FeaturedCollectionBandProps> = ({
  products,
  collections,
  wishlistIds,
  onToggleWishlist,
  onSelectProduct,
  onQuickAddToCart,
  onExploreAll
}) => {
  const featuredProducts = useMemo(() => {
    if (!products || products.length === 0) return [];

    const scoreById = new Map<string, number>();
    for (const p of products) {
      const summary = getProductRatingSummary(p);
      scoreById.set(p.id, summary.totalReviewCount);
    }

    const picked: Product[] = [];
    const seen = new Set<string>();

    const published = (collections || []).filter((c) => c.publishedOnOnlineStore !== false);
    if (published.length > 0) {
      // Pick up to 2 highest-ordered products from each collection in round-robin order
      const buckets = published
        .map((col) =>
          getCollectionMatchingProducts(col, products).sort(
            (a, b) => (scoreById.get(b.id) || 0) - (scoreById.get(a.id) || 0)
          )
        )
        .filter((b) => b.length > 0);

      let round = 0;
      while (picked.length < FEATURED_LIMIT && round < 8) {
        let addedAny = false;
        for (const bucket of buckets) {
          if (picked.length >= FEATURED_LIMIT) break;
          const next = bucket.find((item) => !seen.has(item.id));
          if (next) {
            seen.add(next.id);
            picked.push(next);
            addedAny = true;
          }
        }
        if (!addedAny) break;
        round += 1;
      }
    }

    // Fill any remaining slots with overall highest-reviewed products
    if (picked.length < FEATURED_LIMIT) {
      const sortedAll = [...products].sort(
        (a, b) => (scoreById.get(b.id) || 0) - (scoreById.get(a.id) || 0)
      );
      for (const item of sortedAll) {
        if (picked.length >= FEATURED_LIMIT) break;
        if (!seen.has(item.id)) {
          seen.add(item.id);
          picked.push(item);
        }
      }
    }

    return picked;
  }, [products, collections]);

  if (featuredProducts.length === 0) return null;

  return (
    <section
      id="best-sellers"
      className="bg-white border-b border-stone-200/75 py-14 sm:py-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 [text-wrap:balance]">
              Most Loved Picks
            </h2>
            <p className="text-xs sm:text-[13.5px] text-stone-500 max-w-lg">
              Top-rated customer favorites across jackets, sweaters, co-ord sets &amp; combo offers
              <span aria-hidden="true" className="mx-1.5 text-stone-300">
                ·
              </span>
              <span className="tabular-nums font-medium text-stone-600">
                {featuredProducts.length} best sellers
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onExploreAll}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto text-xs sm:text-[13px] font-semibold text-stone-950 hover:text-stone-600 border-b border-stone-950 pb-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Explore all collections</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
          {featuredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.has(product.id)}
              onToggleWishlist={onToggleWishlist}
              onSelectProduct={onSelectProduct}
              onQuickAddToCart={onQuickAddToCart}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
