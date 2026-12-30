import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Search, ArrowLeft } from 'lucide-react';
import type { Product, StoreCollection } from '../types';
import { getCollectionMatchingProducts } from '../data/products';
import { ProductCard } from './ProductCard';
import { trackPixelEvent } from '../utils/pixelTracker';

interface ProductCatalogProps {
  products: Product[];
  collections?: StoreCollection[];
  wishlistIds: Set<string>;
  onToggleWishlist: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAddToCart: (product: Product, size: string, color: string) => void;
  initialCategory?: string;
  initialGender?: string;
  initialAgeGroup?: string;
  initialSearchQuery?: string;
}

const SECTION_PREVIEW_LIMIT = 8;

export const ProductCatalog: React.FC<ProductCatalogProps> = ({
  products,
  collections,
  wishlistIds,
  onToggleWishlist,
  onSelectProduct,
  onQuickAddToCart,
  initialCategory = 'all',
  initialGender = 'all',
  initialAgeGroup = 'all',
  initialSearchQuery = ''
}) => {
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('all');
  const [expandedCollections, setExpandedCollections] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState<string>(initialSearchQuery);

  const publishedCollections = useMemo(() => {
    const order = ['col-jackets', 'col-sweaters', 'col-coord-sets', 'col-bogo'];
    const handleOrder = ['jackets-coats', 'sweaters-pullovers', 'womens-coord-sets', 'buy-1-get-1-free'];
    const getRank = (c: StoreCollection): number => {
      const byId = order.indexOf(String(c.id || '').toLowerCase());
      if (byId !== -1) return byId;
      const byHandle = handleOrder.indexOf(String(c.handle || '').toLowerCase());
      if (byHandle !== -1) return byHandle;
      return order.length + 1;
    };
    return (collections || [])
      .filter((c) => c.publishedOnOnlineStore !== false)
      .sort((a, b) => {
        const ra = getRank(a);
        const rb = getRank(b);
        if (ra !== rb) return ra - rb;
        return 0;
      });
  }, [collections]);

  // Sync external category/handle jumps (from Navbar or Footer)
  useEffect(() => {
    if (!initialCategory || initialCategory === 'all') {
      setSelectedCollectionId('all');
      return;
    }
    const match = publishedCollections.find(
      (c) =>
        c.id === initialCategory ||
        c.handle === initialCategory ||
        c.categoryKey === initialCategory
    );
    setSelectedCollectionId(match ? match.id : 'all');
  }, [initialCategory, publishedCollections]);

  useEffect(() => {
    setSearchQuery(initialSearchQuery);
  }, [initialSearchQuery]);

  const lastSearchFiredRef = useRef<string>('');
  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2 || clean === lastSearchFiredRef.current) return;
    const timer = window.setTimeout(() => {
      lastSearchFiredRef.current = clean;
      trackPixelEvent('Search', {
        pageType: 'home',
        searchQuery: clean
      });
    }, 550);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Apply search/gender/age filtering uniformly when needed
  const matchesGlobalFilters = (product: Product): boolean => {
    if (initialAgeGroup !== 'all' && product.ageGroup !== initialAgeGroup && product.ageGroup !== 'all') {
      return false;
    }
    if (initialGender !== 'all' && product.gender !== initialGender && product.gender !== 'unisex') {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = product.name.toLowerCase().includes(q);
      const matchCat = product.categoryLabel.toLowerCase().includes(q);
      const matchFabric = product.fabric.toLowerCase().includes(q);
      const matchDesc = product.description.toLowerCase().includes(q);
      const matchType = (product.productType || '').toLowerCase().includes(q);
      const matchTags = (product.tags || []).some((t) => t.toLowerCase().includes(q));
      if (!matchName && !matchCat && !matchFabric && !matchDesc && !matchType && !matchTags) {
        return false;
      }
    }
    return true;
  };

  // Build separate collection sections with only non-empty published collections
  const collectionSections = useMemo(() => {
    return publishedCollections
      .map((col) => {
        const items = getCollectionMatchingProducts(col, products).filter(matchesGlobalFilters);
        return { collection: col, products: items };
      })
      .filter((section) => section.products.length > 0);
  }, [publishedCollections, products, initialAgeGroup, initialGender, searchQuery]);

  const activeSection = useMemo(() => {
    if (selectedCollectionId === 'all') return null;
    return collectionSections.find((s) => s.collection.id === selectedCollectionId) || null;
  }, [collectionSections, selectedCollectionId]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return products.filter(matchesGlobalFilters);
  }, [products, searchQuery, initialAgeGroup, initialGender]);

  const toggleExpandCollection = (collectionId: string) => {
    setExpandedCollections((prev) => {
      const next = new Set(prev);
      if (next.has(collectionId)) next.delete(collectionId);
      else next.add(collectionId);
      return next;
    });
  };

  const handleClearFilters = () => {
    setSelectedCollectionId('all');
    setSearchQuery('');
  };

  if (products.length === 0) {
    return (
      <section id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="py-20 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200 px-4">
          <h3 className="text-base font-semibold text-stone-900">No products published yet</h3>
          <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1.5">
            Your store catalog is currently empty. Add or import products from your Admin Dashboard and they will appear here live.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      {/* Search Results View */}
      {searchQuery.trim() ? (
        <div>
          <div className="text-center mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold uppercase tracking-wider text-stone-900">
              Search: {searchQuery.trim()}
            </h2>
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-900 underline underline-offset-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to collections</span>
            </button>
          </div>

          {searchResults.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
              {searchResults.map((product) => (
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
          ) : (
            <div className="py-16 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200">
              <div className="w-12 h-12 mx-auto rounded-full bg-stone-200 flex items-center justify-center text-stone-500 mb-3">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-stone-900">No matching products found</h3>
              <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1 mb-4">
                Try a different keyword or browse our collections below.
              </p>
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
              >
                Browse Collections
              </button>
            </div>
          )}
        </div>
      ) : activeSection ? (
        /* Single Focused Collection View */
        <div id={`col-${activeSection.collection.handle}`}>
          <div className="text-center mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold uppercase tracking-wider text-stone-900">
              {activeSection.collection.title}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedCollectionId('all')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-900 underline underline-offset-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>View all collections</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
            {activeSection.products.map((product) => (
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
      ) : collectionSections.length > 0 ? (
        /* Separate Collection Sections (Homepage Default) */
        <div className="space-y-8 sm:space-y-10">
          {collectionSections.map(({ collection, products: items }, idx) => {
            const isExpanded = expandedCollections.has(collection.id);
            const shownItems = isExpanded ? items : items.slice(0, SECTION_PREVIEW_LIMIT);
            const hasMore = items.length > SECTION_PREVIEW_LIMIT;

            return (
              <div
                key={collection.id}
                id={`col-${collection.handle}`}
                className={idx > 0 ? 'pt-8 sm:pt-10 border-t border-stone-200/75' : ''}
              >
                <div className="text-center mb-5 sm:mb-7">
                  <h2 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-stone-950 [text-wrap:balance]">
                    {collection.title}
                  </h2>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
                  {shownItems.map((product) => (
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

                {hasMore && (
                  <div className="flex justify-center mt-5 sm:mt-6">
                    <button
                      type="button"
                      onClick={() => toggleExpandCollection(collection.id)}
                      className="rounded-md border border-stone-900 bg-white text-stone-950 text-[11.5px] sm:text-xs font-semibold tracking-wide px-5 py-2 hover:bg-stone-950 hover:text-white transition-colors duration-200 cursor-pointer"
                    >
                      {isExpanded ? 'Show Less' : 'View All'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Uncategorized fallback: show products grouped cleanly if no collections match yet */
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
          {products.map((product) => (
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
      )}
    </section>
  );
};
