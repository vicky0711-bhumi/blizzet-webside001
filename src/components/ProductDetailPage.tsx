import React, { useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Heart,
  Star,
  Check,
  ShieldCheck,
  Ruler,
  ShoppingBag,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Truck,
  RotateCcw,
  BadgeCheck,
  ZoomIn,
  ZoomOut,
  X
} from 'lucide-react';
import type { Product, ProductVariant, StoreCollection } from '../types';
import { getCollectionMatchingProducts } from '../data/products';
import { ProductCard } from './ProductCard';
import { trackPixelEvent } from '../utils/pixelTracker';
import { renderSafeRichText } from '../utils/htmlSanitize';
import { getProductHindiReviews } from '../utils/productReviews';

interface ProductDetailPageProps {
  product: Product;
  allProducts: Product[];
  collections?: StoreCollection[];
  wishlistIds: Set<string>;
  isWishlisted: boolean;
  saleSecondsLeft: number;
  cartCount?: number;
  backLabel?: string;
  onBack: () => void;
  onSelectCategory: (category: string) => void;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  onAddToCart: (product: Product, size: string, color: string, quantity: number) => void;
  onBuyNow: (product: Product, size: string, color: string, quantity: number) => void;
  onOpenCart?: () => void;
  onOpenTrackOrder?: () => void;
}

function getProductFamily(p: Product): 'bogo' | 'coord' | 'jacket' | 'sweater' {
  const n = (p.name || '').toLowerCase();
  const t = (p.productType || '').toLowerCase();
  if (n.includes('buy 1 get 1')) return 'bogo';
  if (n.includes('co-ord') || t.includes('co-ord')) return 'coord';
  if (n.includes('jacket') || n.includes('coat') || n.includes('overshirt') || t.includes('jacket')) {
    return 'jacket';
  }
  return 'sweater';
}

const StarRow: React.FC<{ rating: number; size?: 'sm' | 'md' }> = ({ rating, size = 'sm' }) => {
  const cls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const fillPercent = Math.max(0, Math.min(100, (rating - (star - 1)) * 100));
        return (
          <span key={star} className={`relative inline-block ${cls}`}>
            <Star className={`${cls} fill-stone-200 text-stone-200`} />
            {fillPercent > 0 && (
              <span
                className="absolute inset-0 overflow-hidden"
                style={{ width: `${fillPercent}%` }}
              >
                <Star className={`${cls} fill-[#f5b915] text-[#f5b915]`} />
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
};

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  product,
  allProducts,
  collections,
  wishlistIds,
  isWishlisted,
  saleSecondsLeft,
  cartCount = 0,
  backLabel = 'Home',
  onBack,
  onSelectCategory,
  onSelectProduct,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onOpenCart,
  onOpenTrackOrder
}) => {
  const [selectedSize, setSelectedSize] = useState<string>(product.sizes?.[0] || 'Standard');
  const [selectedColor, setSelectedColor] = useState<string>(product.colors?.[0]?.name || 'Default');
  const [quantity, setQuantity] = useState<number>(1);
  const [activeThumb, setActiveThumb] = useState<number>(0);
  const [showSizeGuide, setShowSizeGuide] = useState<boolean>(false);
  const [addedToast, setAddedToast] = useState<boolean>(false);
  const [openSection, setOpenSection] = useState<'description' | 'fabric' | 'shipping' | null>('description');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [dragOffsetPx, setDragOffsetPx] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const sliderContainerRef = useRef<HTMLDivElement>(null);
  const pointerStartXRef = useRef<number | null>(null);
  const thumbStripRef = useRef<HTMLDivElement>(null);

  const mins = String(Math.floor(saleSecondsLeft / 60)).padStart(2, '0');
  const secs = String(saleSecondsLeft % 60).padStart(2, '0');

  // Unique Hinglish/English written reviews + high-volume 1k–2.4k rating distribution
  const { reviews, averageRating, totalReviewCount, distribution } = useMemo(
    () => getProductHindiReviews(product),
    [product]
  );

  // Collect ALL unique product images (primary, secondary, galleryImages, variant images)
  const allImages = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (url?: string) => {
      const clean = (url || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      list.push(clean);
    };
    add(product.image);
    add(product.secondaryImage);
    (product.galleryImages || []).forEach(add);
    (product.variants || []).forEach((v) => add(v.imageUrl));
    return list.length > 0 ? list : [product.image];
  }, [product]);

  // Snap viewport instantly to top before paint so the full product photo is always visible first
  useLayoutEffect(() => {
    try {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    } catch {
      // ignore scroll errors in restricted webviews
    }
  }, [product.id]);

  // Zoom state (inline desktop hover + full-screen lightbox with pinch/pan)
  const [hoverZoomPos, setHoverZoomPos] = useState<{ x: number; y: number } | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [zoomPan, setZoomPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomPanStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchStartDistRef = useRef<{ dist: number; scale: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const didDragGalleryRef = useRef<boolean>(false);

  // Reset state whenever navigating between products
  useEffect(() => {
    setSelectedSize(product.sizes?.[0] || 'Standard');
    setSelectedColor(product.colors?.[0]?.name || 'Default');
    setQuantity(1);
    setActiveThumb(0);
    setDragOffsetPx(0);
    setIsDragging(false);
    setBrokenImages({});
    setOpenSection('description');
    setHoverZoomPos(null);
    setIsLightboxOpen(false);
    setZoomScale(1);
    setZoomPan({ x: 0, y: 0 });
  }, [product.id, product.sizes, product.colors]);

  // Reset zoom pan when switching photo or closing lightbox
  useEffect(() => {
    setZoomScale(1);
    setZoomPan({ x: 0, y: 0 });
  }, [activeThumb, isLightboxOpen]);

  // Lock body scroll & keyboard controls while zoom lightbox is open
  useEffect(() => {
    if (!isLightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
      } else if (e.key === 'ArrowRight' && allImages.length > 1) {
        setActiveThumb((prev) => (prev + 1) % allImages.length);
      } else if (e.key === 'ArrowLeft' && allImages.length > 1) {
        setActiveThumb((prev) => (prev - 1 + allImages.length) % allImages.length);
      } else if (e.key === '+' || e.key === '=') {
        setZoomScale((s) => Math.min(4, Number((s + 0.5).toFixed(2))));
      } else if (e.key === '-') {
        setZoomScale((s) => {
          const next = Math.max(1, Number((s - 0.5).toFixed(2)));
          if (next === 1) setZoomPan({ x: 0, y: 0 });
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isLightboxOpen, allImages.length]);

  // Find active variant matching current size & color selection
  const activeVariant: ProductVariant | undefined = useMemo(() => {
    const list = product.variants || [];
    if (list.length === 0) return undefined;
    const sLow = selectedSize.trim().toLowerCase();
    const cLow = selectedColor.trim().toLowerCase();

    const exact = list.find((v) => {
      const vals = [v.option1Value, v.option2Value, v.option3Value]
        .filter(Boolean)
        .map((x) => String(x).trim().toLowerCase());
      const hasSize = !sLow || sLow === 'standard' || vals.includes(sLow);
      const hasColor = !cLow || cLow === 'default' || vals.includes(cLow);
      return hasSize && hasColor;
    });
    if (exact) return exact;

    const byColor =
      cLow && cLow !== 'default'
        ? list.find((v) =>
            [v.option1Value, v.option2Value, v.option3Value]
              .filter(Boolean)
              .some((x) => String(x).trim().toLowerCase() === cLow)
          )
        : undefined;
    if (byColor) return byColor;

    const bySize =
      sLow && sLow !== 'standard'
        ? list.find((v) =>
            [v.option1Value, v.option2Value, v.option3Value]
              .filter(Boolean)
              .some((x) => String(x).trim().toLowerCase() === sLow)
          )
        : undefined;
    return bySize || list[0];
  }, [product.variants, selectedSize, selectedColor]);

  const displayPrice = activeVariant?.price ?? product.price;
  const displayOriginalPrice =
    activeVariant?.originalPrice && activeVariant.originalPrice > displayPrice
      ? activeVariant.originalPrice
      : product.originalPrice > displayPrice
        ? product.originalPrice
        : displayPrice;
  const displayDiscountPercent =
    displayOriginalPrice > displayPrice
      ? Math.round(((displayOriginalPrice - displayPrice) / displayOriginalPrice) * 100)
      : 0;

  const stockInfo = (() => {
    if (activeVariant) {
      if (activeVariant.trackQuantity === false || product.continueSellingOutOfStock) {
        return { text: 'In stock', tone: 'text-emerald-700' };
      }
      if (activeVariant.stockCount <= 0) {
        return { text: 'Out of stock', tone: 'text-rose-600' };
      }
      if (activeVariant.stockCount <= 5) {
        return { text: `Only ${activeVariant.stockCount} left`, tone: 'text-amber-700' };
      }
      return { text: 'In stock & ready to ship', tone: 'text-emerald-700' };
    }
    return product.inStock
      ? { text: 'In stock & ready to ship', tone: 'text-emerald-700' }
      : { text: 'Out of stock', tone: 'text-rose-600' };
  })();

  const formatMoney = (val: number) =>
    `Rs. ${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const jumpToImageUrl = (url?: string) => {
    if (!url) return;
    const idx = allImages.findIndex((u) => u === url);
    if (idx >= 0) setActiveThumb(idx);
  };

  // Keep active thumbnail centered inside the strip ONLY (never hijacks vertical window scroll)
  useEffect(() => {
    const strip = thumbStripRef.current;
    if (!strip) return;
    const activeBtn = strip.children[activeThumb] as HTMLElement | undefined;
    if (!activeBtn) return;
    const targetLeft = activeBtn.offsetLeft - (strip.clientWidth - activeBtn.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [activeThumb]);

  useEffect(() => {
    trackPixelEvent('ViewContent', {
      pageType: 'product',
      value: displayPrice,
      currency: 'INR',
      items: [
        {
          id: product.id,
          name: product.name,
          category: product.categoryLabel,
          price: displayPrice,
          quantity: 1
        }
      ]
    });
  }, [product.id, product.name, product.categoryLabel, displayPrice]);

  const goToSlide = (nextIdx: number) => {
    if (allImages.length <= 1) return;
    setActiveThumb((nextIdx + allImages.length) % allImages.length);
  };

  const handleSliderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    didDragGalleryRef.current = false;
    if (allImages.length <= 1) return;
    pointerStartXRef.current = e.clientX;
    setIsDragging(true);
    setDragOffsetPx(0);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSliderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && !isDragging) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
        const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
        setHoverZoomPos({ x, y });
      }
    }
    if (!isDragging || pointerStartXRef.current === null) return;
    const delta = e.clientX - pointerStartXRef.current;
    if (Math.abs(delta) > 8) didDragGalleryRef.current = true;
    setDragOffsetPx(delta);
  };

  const handleSliderPointerEnd = () => {
    if (!isDragging || pointerStartXRef.current === null) return;
    const width = sliderContainerRef.current?.offsetWidth || 360;
    const threshold = Math.min(80, width * 0.16);
    if (dragOffsetPx <= -threshold) goToSlide(activeThumb + 1);
    else if (dragOffsetPx >= threshold) goToSlide(activeThumb - 1);
    pointerStartXRef.current = null;
    setDragOffsetPx(0);
    setIsDragging(false);
  };

  const handleSliderClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (didDragGalleryRef.current) {
      didDragGalleryRef.current = false;
      return;
    }
    setIsLightboxOpen(true);
  };

  const openLightbox = () => {
    setHoverZoomPos(null);
    setIsLightboxOpen(true);
  };

  const handleZoomIn = () => {
    setZoomScale((s) => Math.min(4, Number((s + 0.75).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoomScale((s) => {
      const next = Math.max(1, Number((s - 0.75).toFixed(2)));
      if (next === 1) setZoomPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleZoomReset = () => {
    setZoomScale(1);
    setZoomPan({ x: 0, y: 0 });
  };

  const handleLightboxPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoomScale <= 1) return;
    zoomPanStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: zoomPan.x,
      panY: zoomPan.y
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLightboxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!zoomPanStartRef.current || zoomScale <= 1) return;
    const dx = e.clientX - zoomPanStartRef.current.x;
    const dy = e.clientY - zoomPanStartRef.current.y;
    const maxOffset = (zoomScale - 1) * 260;
    setZoomPan({
      x: Math.max(-maxOffset, Math.min(maxOffset, zoomPanStartRef.current.panX + dx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, zoomPanStartRef.current.panY + dy))
    });
  };

  const handleLightboxPointerUp = () => {
    zoomPanStartRef.current = null;
  };

  const handleLightboxTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = { dist: Math.hypot(dx, dy), scale: zoomScale };
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        if (zoomScale > 1) handleZoomReset();
        else setZoomScale(2.5);
      }
      lastTapRef.current = now;
    }
  };

  const handleLightboxTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchStartDistRef.current.dist > 10) {
        const nextScale = Math.max(
          1,
          Math.min(4, pinchStartDistRef.current.scale * (dist / pinchStartDistRef.current.dist))
        );
        setZoomScale(Number(nextScale.toFixed(2)));
        if (nextScale <= 1.02) setZoomPan({ x: 0, y: 0 });
      }
    }
  };

  const handleLightboxTouchEnd = () => {
    pinchStartDistRef.current = null;
  };

  const handleLightboxDoubleClick = () => {
    if (zoomScale > 1) handleZoomReset();
    else setZoomScale(2.5);
  };

  // ALL similar products (no artificial 4-item limit!)
  const { similarProducts, similarHeading } = useMemo(() => {
    const published = (collections || []).filter((c) => c.publishedOnOnlineStore !== false);
    const matchingCollection = published.find((col) =>
      getCollectionMatchingProducts(col, [product]).length > 0
    );

    if (matchingCollection) {
      const items = getCollectionMatchingProducts(matchingCollection, allProducts).filter(
        (p) => p.id !== product.id
      );
      if (items.length > 0) {
        return {
          similarProducts: items,
          similarHeading: `Similar in ${matchingCollection.title}`
        };
      }
    }

    const family = getProductFamily(product);
    const sameFamily = allProducts.filter(
      (p) => p.id !== product.id && getProductFamily(p) === family
    );
    if (sameFamily.length > 0) {
      const familyTitles: Record<typeof family, string> = {
        jacket: 'Similar Jackets & Coats',
        sweater: 'Similar Sweaters & Pullovers',
        coord: "Similar Women's Co-ord Sets",
        bogo: 'More Buy 1 Get 1 Free Deals'
      };
      return {
        similarProducts: sameFamily,
        similarHeading: familyTitles[family]
      };
    }

    const sameCategory = allProducts.filter(
      (p) => p.id !== product.id && p.category === product.category
    );
    return {
      similarProducts: sameCategory,
      similarHeading: 'Similar Products'
    };
  }, [allProducts, collections, product]);

  const buildVariantProduct = (): Product => ({
    ...product,
    price: displayPrice,
    originalPrice: displayOriginalPrice,
    discountPercent: displayDiscountPercent,
    image: activeVariant?.imageUrl || allImages[activeThumb] || product.image
  });

  const handleAddToCart = () => {
    onAddToCart(buildVariantProduct(), selectedSize, selectedColor, quantity);
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2000);
  };

  const handleBuyNow = () => {
    onBuyNow(buildVariantProduct(), selectedSize, selectedColor, quantity);
  };

  const productFamily = getProductFamily(product);
  const collectionLabel =
    productFamily === 'jacket'
      ? 'Jackets & Coats'
      : productFamily === 'coord'
        ? "Women's Co-ord Sets"
        : productFamily === 'bogo'
          ? 'Buy 1 Get 1 Free'
          : 'Sweaters & Pullovers';

  const collectionTarget =
    productFamily === 'jacket'
      ? 'jackets-coats'
      : productFamily === 'coord'
        ? 'womens-coord-sets'
        : productFamily === 'bogo'
          ? 'buy-1-get-1-free'
          : 'sweaters-pullovers';

  return (
    <div className="bg-white min-h-screen text-stone-900">
      {/* Subtle Clean Breadcrumb */}
      <div className="border-b border-stone-200/70 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-2 text-xs text-stone-500 min-w-0">
          <button
            onClick={onBack}
            type="button"
            className="hover:text-stone-950 font-medium transition-colors cursor-pointer shrink-0 max-w-[140px] truncate"
          >
            {backLabel === 'Back to Shop' ? 'Home' : backLabel}
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-stone-300 shrink-0" />
          <button
            type="button"
            onClick={() => onSelectCategory(collectionTarget)}
            className="hover:text-stone-950 font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            {collectionLabel}
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-stone-300 shrink-0" />
          <span className="text-stone-900 font-medium truncate">{product.name}</span>
        </div>
      </div>

      {/* ==================== MAIN PREMIUM PRODUCT SPLIT ==================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-12 sm:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
          {/* LEFT: Edge-to-Edge Swipeable Editorial Gallery */}
          <div className="lg:col-span-7 min-w-0 max-w-full lg:sticky lg:top-20">
            <div
              ref={sliderContainerRef}
              onPointerDown={handleSliderPointerDown}
              onPointerMove={handleSliderPointerMove}
              onPointerUp={handleSliderPointerEnd}
              onPointerCancel={handleSliderPointerEnd}
              onPointerLeave={() => setHoverZoomPos(null)}
              onClick={handleSliderClick}
              className={`group relative aspect-square w-full max-w-full bg-[#f5f6f7] rounded-xl overflow-hidden select-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-zoom-in'
              } ${allImages.length > 1 ? 'touch-pan-y' : ''}`}
            >
              <div
                className={`flex w-full h-full ${
                  isDragging ? '' : 'transition-transform duration-300 ease-out'
                }`}
                style={{
                  transform: `translateX(calc(-${activeThumb * 100}% + ${dragOffsetPx}px))`
                }}
              >
                {allImages.map((imgUrl, idx) => {
                  const isActiveZoom =
                    idx === activeThumb && hoverZoomPos !== null && !isDragging;
                  return (
                    <div
                      key={`${imgUrl}-${idx}`}
                      className="w-full h-full shrink-0 overflow-hidden"
                    >
                      {!brokenImages[imgUrl] ? (
                        <img
                          src={imgUrl}
                          alt={`${product.name} - photo ${idx + 1}`}
                          draggable={false}
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [imgUrl]: true }))
                          }
                          style={
                            isActiveZoom && hoverZoomPos
                              ? {
                                  transform: 'scale(2.2)',
                                  transformOrigin: `${hoverZoomPos.x}% ${hoverZoomPos.y}%`
                                }
                              : undefined
                          }
                          className={`w-full h-full object-cover object-center pointer-events-none ${
                            isActiveZoom ? 'transition-transform duration-75 ease-out' : 'transition-transform duration-200 ease-out'
                          }`}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-stone-100 text-stone-500 p-8 text-center">
                          <span className="text-lg font-semibold text-stone-800">{product.name}</span>
                          <span className="text-sm text-stone-500 mt-1">{product.fabric}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {allImages.length > 1 && (
                <div className="absolute top-3.5 right-3.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-xs text-white text-[11px] font-mono tabular-nums pointer-events-none">
                  {activeThumb + 1} / {allImages.length}
                </div>
              )}

              {displayDiscountPercent > 0 && (
                <div className="absolute bottom-3.5 left-3.5 px-3 py-1 rounded-full bg-[#2f55b6] text-white text-[11px] font-semibold pointer-events-none">
                  Save {displayDiscountPercent}%
                </div>
              )}

              <button
                type="button"
                onClick={openLightbox}
                aria-label="Zoom product photo"
                title="Zoom in"
                className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 hover:bg-white text-stone-900 shadow-md border border-stone-200/80 text-[11px] font-semibold transition-all cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Zoom</span>
              </button>
            </div>

            {/* Clean Scrollable Thumbnails */}
            {allImages.length > 1 && (
              <div
                ref={thumbStripRef}
                className="flex gap-2.5 mt-3.5 max-w-full overflow-x-auto pb-1 snap-x no-scrollbar"
              >
                {allImages.map((imgUrl, idx) => (
                  <button
                    key={`thumb-${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveThumb(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    className={`relative w-[72px] h-[72px] sm:w-[84px] sm:h-[84px] shrink-0 snap-start rounded-lg overflow-hidden bg-[#f5f6f7] cursor-pointer transition-all ${
                      activeThumb === idx
                        ? 'ring-2 ring-stone-950 opacity-100'
                        : 'opacity-65 hover:opacity-100 border border-stone-200'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover object-center"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Clean Contiguous Luxury Purchase Module */}
          <div className="lg:col-span-5 min-w-0 max-w-full lg:sticky lg:top-20 space-y-6">
            {/* Quiet Unboxed Metadata */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                <button
                  type="button"
                  onClick={() => onSelectCategory(collectionTarget)}
                  className="hover:text-stone-950 transition-colors cursor-pointer font-medium"
                >
                  {collectionLabel}
                </button>
                <span aria-hidden="true">·</span>
                <span className={`font-medium ${stockInfo.tone}`}>{stockInfo.text}</span>
                {activeVariant?.sku && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-stone-400">{activeVariant.sku}</span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-[32px] font-semibold text-stone-950 tracking-tight leading-[1.18] [text-wrap:balance]">
                {product.name}
              </h1>

              {/* Synced Hindi Rating Summary Link */}
              <button
                type="button"
                onClick={() =>
                  document.getElementById('product-reviews')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="inline-flex items-center gap-2 group cursor-pointer"
              >
                <StarRow rating={averageRating} size="md" />
                <span className="text-xs font-semibold text-stone-900 tabular-nums">
                  {averageRating.toFixed(1)}
                </span>
                <span className="text-xs text-stone-500 group-hover:text-stone-900 underline underline-offset-2 transition-colors">
                  ({totalReviewCount.toLocaleString('en-IN')} Reviews)
                </span>
              </button>

              {/* Refined Price Row */}
              <div className="pt-1">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="text-2xl sm:text-3xl font-semibold text-stone-950 tabular-nums">
                    {formatMoney(displayPrice)}
                  </span>
                  {displayOriginalPrice > displayPrice && (
                    <span className="text-base text-stone-400 line-through tabular-nums">
                      {formatMoney(displayOriginalPrice)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-500 mt-1">
                  Inclusive of all taxes · Free shipping across India
                </p>
              </div>
            </div>

            {/* EXACT User-Requested Pastel Pink Bundle Offer Countdown Card */}
            <div className="w-full max-w-full overflow-hidden rounded-xl bg-[#ffedf7] border border-[#f9cbe3] px-4 py-5 sm:px-5 sm:py-6 text-center space-y-3">
              <div className="space-y-1">
                <div className="text-2xl sm:text-3xl font-extrabold text-[#ff66b2] tracking-tight leading-none">
                  Buy 3 Get 2 Free
                </div>
                <div className="text-xs sm:text-base font-medium text-[#d85a9b]">
                  Buy 2 Get 1 Free &amp; Buy 5 Get 3 Free
                </div>
              </div>

              <div className="flex items-start justify-center gap-2.5 sm:gap-3 font-sans tabular-nums">
                <div className="flex flex-col items-center">
                  <span className="text-4xl sm:text-5xl font-bold text-[#6c5ce7] leading-none">00</span>
                  <span className="text-[11px] sm:text-xs font-medium text-[#d85a9b] mt-1">Hrs</span>
                </div>
                <span className="text-4xl sm:text-5xl font-bold text-[#6c5ce7] leading-none">:</span>
                <div className="flex flex-col items-center">
                  <span className="text-4xl sm:text-5xl font-bold text-[#6c5ce7] leading-none">{mins}</span>
                  <span className="text-[11px] sm:text-xs font-medium text-[#d85a9b] mt-1">Mins</span>
                </div>
                <span className="text-4xl sm:text-5xl font-bold text-[#6c5ce7] leading-none">:</span>
                <div className="flex flex-col items-center">
                  <span className="text-4xl sm:text-5xl font-bold text-[#6c5ce7] leading-none">{secs}</span>
                  <span className="text-[11px] sm:text-xs font-medium text-[#d85a9b] mt-1">Secs</span>
                </div>
              </div>

              <p className="text-[11px] font-medium text-[#b83f81]">
                Automatically applied in your bag on all products
              </p>
            </div>

            {/* Variants (Color + Size + Quantity) */}
            <div className="space-y-5 pt-2 border-t border-stone-200/80">
              {product.colors.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-stone-900 mb-2.5">
                    Color: <span className="font-normal text-stone-500">{selectedColor}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {product.colors.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          setSelectedColor(c.name);
                          const match = (product.variants || []).find(
                            (v) =>
                              [v.option1Value, v.option2Value, v.option3Value].some(
                                (val) =>
                                  val && val.trim().toLowerCase() === c.name.trim().toLowerCase()
                              ) && v.imageUrl
                          );
                          if (match?.imageUrl) jumpToImageUrl(match.imageUrl);
                        }}
                        title={c.name}
                        className={`w-8 h-8 rounded-full transition-all cursor-pointer relative flex items-center justify-center ${
                          selectedColor === c.name
                            ? 'ring-2 ring-stone-950 ring-offset-2'
                            : 'border border-stone-300 hover:border-stone-500'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <div className="text-xs font-semibold text-stone-900">
                    Size: <span className="font-normal text-stone-500">{selectedSize}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSizeGuide(!showSizeGuide)}
                    className="text-xs text-stone-600 hover:text-stone-950 font-medium inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    <span>{showSizeGuide ? 'Hide size guide' : 'Size guide'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {product.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSelectedSize(s);
                        const match = (product.variants || []).find(
                          (v) =>
                            [v.option1Value, v.option2Value, v.option3Value].some(
                              (val) => val && val.trim().toLowerCase() === s.trim().toLowerCase()
                            ) && v.imageUrl
                        );
                        if (match?.imageUrl) jumpToImageUrl(match.imageUrl);
                      }}
                      className={`h-11 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        selectedSize === s
                          ? 'border-stone-950 bg-stone-950 text-white'
                          : 'border-stone-200 bg-white text-stone-800 hover:border-stone-400'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                {showSizeGuide && (
                  <div className="mt-3 p-4 bg-stone-50 rounded-lg border border-stone-200 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <span className="font-semibold text-stone-900">
                        Standard Apparel Measurements (in inches)
                      </span>
                      <span className="text-[11px] text-stone-500">
                        Size up for a relaxed fit
                      </span>
                    </div>
                    <table className="w-full text-stone-600 font-mono text-[11px] tabular-nums">
                      <thead>
                        <tr className="border-b border-stone-200 text-stone-900 text-left">
                          <th className="py-1.5">Size</th>
                          <th className="py-1.5">Chest</th>
                          <th className="py-1.5">Length</th>
                          <th className="py-1.5">Shoulder</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200/60">
                        <tr>
                          <td className="py-1.5 font-semibold text-stone-900">S</td>
                          <td className="py-1.5">38"</td>
                          <td className="py-1.5">26.5"</td>
                          <td className="py-1.5">17"</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-semibold text-stone-900">M</td>
                          <td className="py-1.5">40"</td>
                          <td className="py-1.5">27.5"</td>
                          <td className="py-1.5">17.8"</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-semibold text-stone-900">L</td>
                          <td className="py-1.5">42"</td>
                          <td className="py-1.5">28.5"</td>
                          <td className="py-1.5">18.5"</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-semibold text-stone-900">XL</td>
                          <td className="py-1.5">44"</td>
                          <td className="py-1.5">29.5"</td>
                          <td className="py-1.5">19.2"</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-semibold text-stone-900">XXL</td>
                          <td className="py-1.5">46"</td>
                          <td className="py-1.5">30.5"</td>
                          <td className="py-1.5">20"</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Quantity + Primary CTAs */}
              <div className="space-y-3 pt-1">
                <div className="flex items-stretch gap-2.5">
                  <div className="flex items-center border border-stone-200 rounded-lg bg-white h-12 w-28 shrink-0">
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      aria-label="Decrease quantity"
                      className="w-9 h-full flex items-center justify-center text-stone-700 hover:bg-stone-100 rounded-l-lg transition-colors cursor-pointer font-semibold"
                    >
                      −
                    </button>
                    <span className="flex-1 text-center text-sm font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity(quantity + 1)}
                      aria-label="Increase quantity"
                      className="w-9 h-full flex items-center justify-center text-stone-700 hover:bg-stone-100 rounded-r-lg transition-colors cursor-pointer font-semibold"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddToCart}
                    className={`flex-1 h-12 px-5 rounded-lg font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                      addedToast
                        ? 'bg-emerald-700 text-white'
                        : 'bg-stone-950 hover:bg-stone-800 text-white'
                    }`}
                  >
                    {addedToast ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Added to Cart</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4" />
                        <span>Add to Cart</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product)}
                    aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                    className={`w-12 h-12 rounded-lg border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                      isWishlisted
                        ? 'border-rose-300 bg-rose-50 text-rose-600'
                        : 'border-stone-200 hover:border-stone-400 text-stone-700'
                    }`}
                  >
                    <Heart className={`w-4.5 h-4.5 ${isWishlisted ? 'fill-rose-600' : ''}`} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="w-full h-12 px-5 rounded-lg bg-[#0d223d] hover:bg-[#16365f] text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  Buy It Now
                </button>
              </div>

              {/* Clean Trust Strip */}
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-stone-200/80 text-center">
                <div className="py-2 flex flex-col items-center gap-1.5">
                  <Truck className="w-4 h-4 text-stone-700" strokeWidth={1.7} />
                  <span className="text-[11px] font-medium text-stone-600 leading-tight">
                    Free Shipping
                  </span>
                </div>
                <div className="py-2 flex flex-col items-center gap-1.5">
                  <RotateCcw className="w-4 h-4 text-stone-700" strokeWidth={1.7} />
                  <span className="text-[11px] font-medium text-stone-600 leading-tight">
                    7-Day Easy Return
                  </span>
                </div>
                <div className="py-2 flex flex-col items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-stone-700" strokeWidth={1.7} />
                  <span className="text-[11px] font-medium text-stone-600 leading-tight">
                    COD &amp; Secure Pay
                  </span>
                </div>
              </div>
            </div>

            {/* Clean Hairline Accordions */}
            <div className="divide-y divide-stone-200 border-y border-stone-200">
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenSection(openSection === 'description' ? null : 'description')
                  }
                  className="w-full py-4 flex items-center justify-between text-left text-sm font-semibold text-stone-900 cursor-pointer"
                >
                  <span>Product Description</span>
                  <ChevronDown
                    className={`w-4 h-4 text-stone-500 transition-transform ${
                      openSection === 'description' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSection === 'description' && (
                  <div className="pb-4 text-sm text-stone-600 leading-relaxed">
                    {renderSafeRichText(product.description)}
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setOpenSection(openSection === 'fabric' ? null : 'fabric')}
                  className="w-full py-4 flex items-center justify-between text-left text-sm font-semibold text-stone-900 cursor-pointer"
                >
                  <span>Material &amp; Care</span>
                  <ChevronDown
                    className={`w-4 h-4 text-stone-500 transition-transform ${
                      openSection === 'fabric' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSection === 'fabric' && (
                  <div className="pb-4 text-sm text-stone-600 leading-relaxed space-y-2">
                    <p>
                      <span className="font-medium text-stone-900">Fabric:</span> {product.fabric}
                    </p>
                    <p>
                      <span className="font-medium text-stone-900">Fit:</span> {product.fit}
                    </p>
                    <p>
                      <span className="font-medium text-stone-900">Care:</span>{' '}
                      {product.careInstructions || 'Gentle machine wash cold. Do not bleach.'}
                    </p>
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setOpenSection(openSection === 'shipping' ? null : 'shipping')}
                  className="w-full py-4 flex items-center justify-between text-left text-sm font-semibold text-stone-900 cursor-pointer"
                >
                  <span>Shipping &amp; Returns</span>
                  <ChevronDown
                    className={`w-4 h-4 text-stone-500 transition-transform ${
                      openSection === 'shipping' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSection === 'shipping' && (
                  <div className="pb-4 text-sm text-stone-600 leading-relaxed space-y-1.5">
                    <p>Orders dispatch within 24–48 hours with free delivery across India.</p>
                    <p>7-day hassle-free size exchange &amp; return policy on unused items.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== HINDI CUSTOMER REVIEWS (4–7 REVIEWS, 4–5★) ==================== */}
      <section
        id="product-reviews"
        className="bg-[#f8f9fb] border-y border-stone-200/80 py-12 sm:py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left: Rating Summary & Histogram */}
            <div className="lg:col-span-4 space-y-4">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-stone-950">
                Customer Reviews
              </h2>
              <div className="flex items-baseline gap-3">
                <span className="text-4xl font-semibold text-stone-950 tabular-nums">
                  {averageRating.toFixed(1)}
                </span>
                <div className="space-y-1">
                  <StarRow rating={averageRating} size="md" />
                  <p className="text-xs text-stone-500">
                    Based on {totalReviewCount.toLocaleString('en-IN')} verified buyer reviews
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const cnt = distribution[star];
                  const pct = Math.round((cnt / totalReviewCount) * 100);
                  return (
                    <div key={star} className="flex items-center gap-3 text-xs text-stone-600 tabular-nums">
                      <span className="w-8 shrink-0 font-medium">{star} ★</span>
                      <div className="flex-1 h-2 bg-stone-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#f5b915] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-12 shrink-0 text-right text-stone-500">
                        {cnt.toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="text-[11px] text-stone-400 pt-1">
                Showing {reviews.length} top reviews of {totalReviewCount.toLocaleString('en-IN')} verified buyer ratings
              </p>
            </div>

            {/* Right: 5–7 Verified Hinglish & English Review Cards */}
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-white border border-stone-200/80 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <StarRow rating={rev.rating} size="sm" />
                      <span className="text-[11px] text-stone-400">{rev.date}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-stone-950 leading-snug">
                      {rev.title}
                    </h3>
                    <p className="text-[13px] text-stone-600 leading-relaxed">{rev.comment}</p>
                  </div>

                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 text-stone-900 font-medium">
                      <span>{rev.author}</span>
                      <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    </div>
                    <span className="text-stone-400">{rev.city}</span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== ALL SIMILAR PRODUCTS (NO LIMIT) ==================== */}
      {similarProducts.length > 0 && (
        <section
          id="similar-products"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
        >
          <div className="text-center mb-8 sm:mb-10">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-semibold tracking-tight text-stone-950">
              {similarHeading}
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 mt-1.5">
              {similarProducts.length} matching styles
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
            {similarProducts.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                isWishlisted={wishlistIds.has(item.id)}
                onToggleWishlist={onToggleWishlist}
                onSelectProduct={onSelectProduct}
                onQuickAddToCart={(p, size, color) => onAddToCart(p, size, color, 1)}
              />
            ))}
          </div>
        </section>
      )}
      {/* ==================== FULL-SCREEN ZOOM LIGHTBOX ==================== */}
      {isLightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Zoom view for ${product.name}`}
          className="fixed inset-0 z-[100] bg-black/95 flex flex-col select-none"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between px-4 sm:px-6 h-14 border-b border-white/10 text-white shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-mono tabular-nums text-white/80 shrink-0">
                {activeThumb + 1} / {allImages.length}
              </span>
              <span className="text-xs sm:text-sm font-medium truncate text-white/90">
                {product.name}
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomScale <= 1}
                aria-label="Zoom out"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleZoomReset}
                title="Reset zoom"
                className="px-2.5 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-mono tabular-nums transition-colors cursor-pointer"
              >
                {Math.round(zoomScale * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomScale >= 4}
                aria-label="Zoom in"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="Close zoom view"
                className="ml-1 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Zoom Canvas */}
          <div
            onPointerDown={handleLightboxPointerDown}
            onPointerMove={handleLightboxPointerMove}
            onPointerUp={handleLightboxPointerUp}
            onPointerCancel={handleLightboxPointerUp}
            onTouchStart={handleLightboxTouchStart}
            onTouchMove={handleLightboxTouchMove}
            onTouchEnd={handleLightboxTouchEnd}
            onDoubleClick={handleLightboxDoubleClick}
            className={`relative flex-1 flex items-center justify-center overflow-hidden p-4 ${
              zoomScale > 1 ? 'cursor-grab active:cursor-grabbing touch-none' : 'cursor-zoom-in'
            }`}
          >
            {allImages.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToSlide(activeThumb - 1);
                }}
                aria-label="Previous photo"
                className="absolute left-3 sm:left-6 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              src={allImages[activeThumb]}
              alt={`${product.name} - zoomed photo ${activeThumb + 1}`}
              draggable={false}
              referrerPolicy="no-referrer"
              style={{
                transform: `translate(${zoomPan.x}px, ${zoomPan.y}px) scale(${zoomScale})`
              }}
              className="max-h-full max-w-full object-contain rounded-md transition-transform duration-100 ease-out will-change-transform"
            />

            {allImages.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToSlide(activeThumb + 1);
                }}
                aria-label="Next photo"
                className="absolute right-3 sm:right-6 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}

            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/60 text-white/75 text-[11px] pointer-events-none whitespace-nowrap">
              {zoomScale > 1 ? 'Drag to pan · Double-tap to reset' : 'Double-tap or pinch to zoom'}
            </div>
          </div>

          {/* Thumbnail Strip */}
          {allImages.length > 1 && (
            <div className="flex items-center justify-center gap-2 px-4 py-3 border-t border-white/10 overflow-x-auto shrink-0">
              {allImages.map((imgUrl, idx) => (
                <button
                  key={`lb-thumb-${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setActiveThumb(idx)}
                  aria-label={`Select photo ${idx + 1}`}
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                    activeThumb === idx
                      ? 'border-white opacity-100'
                      : 'border-transparent opacity-55 hover:opacity-90'
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt={`${product.name} thumbnail ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
