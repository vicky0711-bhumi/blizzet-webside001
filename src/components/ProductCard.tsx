import React, { useMemo, useState } from 'react';
import { Heart, ShoppingBag, Star, Check } from 'lucide-react';
import type { Product } from '../types';
import { getProductRatingSummary } from '../utils/productReviews';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAddToCart: (product: Product, size: string, color: string) => void;
}

const formatRupee = (amount: number): string => {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

const getCleanKicker = (product: Product): string => {
  const nameLower = (product.name || '').toLowerCase();
  if (nameLower.includes('buy 1 get 1')) return 'Buy 1 Get 1 Offer';
  if (nameLower.includes('co-ord') || (product.productType || '').toLowerCase().includes('co-ord')) {
    return "Women's Co-ord Set";
  }
  const typeLabel = (product.productType || product.categoryLabel || '').trim();
  const cleanType =
    typeLabel && typeLabel.toLowerCase() !== 'default' && typeLabel.length <= 24
      ? typeLabel
      : nameLower.includes('puffer')
        ? 'Puffer Jacket'
        : nameLower.includes('bomber')
          ? 'Bomber Jacket'
          : nameLower.includes('jacket') || nameLower.includes('coat')
            ? 'Jacket'
            : nameLower.includes('sweater') || nameLower.includes('pullover')
              ? 'Knit Sweater'
              : 'Blizzet Apparel';

  if (/\bmen'?s\b|\bfor men\b/i.test(product.name || '')) {
    return `${cleanType} · Men`;
  }
  if (/\bwomen'?s\b|\bfor women\b/i.test(product.name || '')) {
    return `${cleanType} · Women`;
  }
  return cleanType;
};

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isWishlisted,
  onToggleWishlist,
  onSelectProduct,
  onQuickAddToCart
}) => {
  const [imageError, setImageError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const hoverImage = useMemo(() => {
    const candidate = product.secondaryImage || product.galleryImages?.[1];
    return candidate && candidate !== product.image ? candidate : undefined;
  }, [product.secondaryImage, product.galleryImages, product.image]);

  const { displayPrice, displayCompareAt, hasPriceRange, discountPct, savings } = useMemo(() => {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const variantPrices = variants
      .map((v) => Number(v.price))
      .filter((p) => Number.isFinite(p) && p > 0);
    const minPrice = variantPrices.length > 0 ? Math.min(...variantPrices) : product.price;
    const maxPrice = variantPrices.length > 0 ? Math.max(...variantPrices) : product.price;
    const range = variantPrices.length > 1 && maxPrice > minPrice;

    const variantCompare = variants
      .map((v) => Number(v.originalPrice || 0))
      .filter((p) => Number.isFinite(p) && p > 0);
    const compareAt = Math.max(
      product.originalPrice || 0,
      variantCompare.length > 0 ? Math.max(...variantCompare) : 0
    );

    const computedPct =
      compareAt > minPrice && compareAt > 0
        ? Math.round(((compareAt - minPrice) / compareAt) * 100)
        : product.discountPercent > 0
          ? Math.round(product.discountPercent)
          : 0;

    return {
      displayPrice: minPrice,
      displayCompareAt: compareAt,
      hasPriceRange: range,
      discountPct: computedPct,
      savings: compareAt > minPrice ? Math.round(compareAt - minPrice) : 0
    };
  }, [product.variants, product.price, product.originalPrice, product.discountPercent]);

  const { averageRating: ratingValue, totalReviewCount: reviewsCount } = useMemo(
    () => getProductRatingSummary(product),
    [product]
  );

  const kicker = useMemo(() => getCleanKicker(product), [product]);

  const realColors = useMemo(() => {
    return (product.colors || []).filter(
      (c) => c && c.hex && c.name && c.name.toLowerCase() !== 'default'
    );
  }, [product.colors]);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    const firstVariant = product.variants?.[0];
    const defaultSize = product.sizes?.[0] || firstVariant?.option1Value || 'M';
    const defaultColor = product.colors?.[0]?.name || firstVariant?.option2Value || 'Default';
    onQuickAddToCart(product, defaultSize, defaultColor);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  const handleWishlist = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleWishlist(product);
  };

  return (
    <article
      onClick={() => onSelectProduct(product)}
      className="group relative flex flex-col h-full bg-white rounded-xl overflow-hidden border border-stone-200/80 transition-[transform,box-shadow,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-stone-300 hover:shadow-[0_18px_38px_-20px_rgba(15,23,42,0.25)] cursor-pointer"
    >
      {/* Framed Studio Product Stage (aspect-square keeps full sleeves, hoods & BOGO text uncropped) */}
      <div className="relative aspect-square w-full bg-[#f4f4f1] overflow-hidden">
        {!imageError && product.image ? (
          <>
            <img
              src={product.image}
              alt={product.imageAltText || product.name}
              onError={() => setImageError(true)}
              loading="lazy"
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover object-center mix-blend-multiply transition-[transform,opacity] duration-500 ease-out ${
                hoverImage
                  ? 'group-hover:opacity-0 group-hover:scale-[1.04]'
                  : 'group-hover:scale-[1.045]'
              }`}
            />
            {hoverImage && (
              <img
                src={hoverImage}
                alt={`${product.name} alternate view`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center mix-blend-multiply opacity-0 group-hover:opacity-100 group-hover:scale-[1.045] transition-[transform,opacity] duration-500 ease-out"
              />
            )}
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200/70 text-stone-500 p-5 text-center">
            <ShoppingBag className="w-6 h-6 text-stone-400 mb-2" />
            <span className="text-xs font-medium text-stone-700 line-clamp-2">{product.name}</span>
          </div>
        )}

        {/* Single Crisp Architectural Discount Tag (Top-Left, no blue circle clutter) */}
        {discountPct >= 5 && (
          <span className="absolute top-2.5 left-2.5 z-10 bg-stone-950/90 backdrop-blur-[2px] text-white text-[10px] sm:text-[10.5px] font-semibold tracking-wide leading-none px-2 py-1.5 rounded-md tabular-nums">
            {discountPct}% OFF
          </span>
        )}

        {/* Working Wishlist Toggle (Top-Right) */}
        <button
          type="button"
          onClick={handleWishlist}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className={`absolute top-2.5 right-2.5 z-10 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center backdrop-blur-sm transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 ${
            isWishlisted
              ? 'bg-white text-rose-600 shadow-sm'
              : 'bg-white/85 text-stone-600 hover:bg-white hover:text-stone-950 opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>

        {/* Sleek Slide-Up Quick Add Bar on Desktop Hover */}
        <div className="hidden sm:block absolute inset-x-2.5 bottom-2.5 z-10 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-200 ease-out">
          <button
            type="button"
            onClick={handleQuickAdd}
            className={`w-full h-9 rounded-lg backdrop-blur-md text-[11.5px] font-semibold tracking-wide flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer ${
              justAdded
                ? 'bg-emerald-700 text-white'
                : 'bg-white/95 text-stone-950 hover:bg-stone-950 hover:text-white'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Added to Bag</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Quick Add</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Clean, Perfectly Baseline-Aligned Card Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-4 gap-1.5">
        {/* Quiet 1-line unboxed kicker */}
        <p className="text-[10.5px] sm:text-[11px] font-medium text-stone-500 tracking-wide truncate">
          {kicker}
        </p>

        {/* Balanced Title (reserved 2-line min-height keeps every row aligned) */}
        <h3 className="text-[13px] sm:text-[13.5px] font-semibold leading-[1.35] text-stone-900 line-clamp-2 min-h-[2.7em] group-hover:text-stone-950">
          {product.name}
        </h3>

        {/* Subtle Swatch Dots (only when product has multiple colors) */}
        {realColors.length > 1 && (
          <div className="flex items-center gap-1.5 pt-0.5" aria-label={`${realColors.length} colors available`}>
            {realColors.slice(0, 4).map((color, idx) => (
              <span
                key={`${color.name}-${idx}`}
                title={color.name}
                className="w-2.5 h-2.5 rounded-full ring-1 ring-inset ring-black/15 shrink-0"
                style={{ backgroundColor: color.hex }}
              />
            ))}
            {realColors.length > 4 && (
              <span className="text-[10px] text-stone-400 font-medium tabular-nums">
                +{realColors.length - 4}
              </span>
            )}
          </div>
        )}

        {/* Synced Rating Summary (unboxed inline metadata) */}
        <div className="flex items-center gap-1 text-[11px] sm:text-[11.5px] text-stone-500 tabular-nums pt-0.5">
          <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
          <span className="font-semibold text-stone-800">{ratingValue.toFixed(1)}</span>
          <span aria-hidden="true" className="text-stone-300">
            ·
          </span>
          <span className="truncate">{reviewsCount.toLocaleString('en-IN')} reviews</span>
        </div>

        {/* Crisp Baseline-Aligned Price Footer */}
        <div className="mt-auto pt-2.5 border-t border-stone-100 flex items-baseline justify-between gap-2 flex-wrap">
          <div className="flex items-baseline gap-1.5 sm:gap-2">
            <span className="text-[15px] sm:text-[16px] font-bold text-stone-950 tabular-nums tracking-tight">
              {hasPriceRange ? `From ${formatRupee(displayPrice)}` : formatRupee(displayPrice)}
            </span>
            {displayCompareAt > displayPrice && (
              <span className="text-[11.5px] sm:text-[12px] text-stone-400 line-through tabular-nums">
                {formatRupee(displayCompareAt)}
              </span>
            )}
          </div>

          {savings > 0 && (
            <span className="hidden sm:inline text-[11px] font-medium text-emerald-700 tabular-nums whitespace-nowrap">
              Save {formatRupee(savings)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
