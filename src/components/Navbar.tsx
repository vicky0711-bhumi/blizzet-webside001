import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ShoppingBag, Heart, Search, Package, X, ChevronRight } from 'lucide-react';
import { BRAND_LOGO, DEFAULT_MENUS } from '../data/products';
import { AnimatedBlizzetLogo } from './AnimatedBlizzetLogo';
import type { MenuLinkItem, Product } from '../types';

interface NavbarProps {
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onOpenTrackOrder: () => void;
  onSearchToggle: () => void;
  isSearchOpen: boolean;
  onCloseSearch?: () => void;
  onSubmitSearch?: (query: string) => void;
  products?: Product[];
  onSelectProduct?: (product: Product) => void;
  activeCategory: string;
  onSelectCategory: (cat: string) => void;
  onNavigateSection: (sectionId: string) => void;
  logoUrl?: string;
  storeName?: string;
  menuItems?: MenuLinkItem[];
}

const isSafeExternalOrPathUrl = (target: string): boolean => {
  if (target.startsWith('/') || target.startsWith('#')) return true;
  try {
    const parsed = new URL(target);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const formatRupee = (amount: number): string => {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

export const Navbar: React.FC<NavbarProps> = ({
  cartCount,
  wishlistCount,
  onOpenCart,
  onOpenWishlist,
  onOpenTrackOrder,
  onSearchToggle,
  isSearchOpen,
  onCloseSearch,
  onSubmitSearch,
  products = [],
  onSelectProduct,
  onSelectCategory,
  onNavigateSection,
  logoUrl = BRAND_LOGO,
  storeName = 'Blizzet',
  menuItems
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const searchPopoverRef = useRef<HTMLDivElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const navItems: MenuLinkItem[] =
    menuItems && menuItems.length > 0 ? menuItems : DEFAULT_MENUS[0].items;

  // Focus input when popover opens
  useEffect(() => {
    if (isSearchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [isSearchOpen]);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!isSearchOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        searchPopoverRef.current &&
        !searchPopoverRef.current.contains(target) &&
        searchTriggerRef.current &&
        !searchTriggerRef.current.contains(target)
      ) {
        onCloseSearch?.();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseSearch?.();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isSearchOpen, onCloseSearch]);

  // Instant matching suggestions while typing
  const liveMatches = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (q.length < 2) return [];
    return products
      .filter((p) => {
        return (
          p.name.toLowerCase().includes(q) ||
          (p.productType || '').toLowerCase().includes(q) ||
          (p.categoryLabel || '').toLowerCase().includes(q) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice(0, 5);
  }, [products, searchInput]);

  const handleSearchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim();
    onSubmitSearch?.(cleaned);
    onCloseSearch?.();
  };

  const triggerMenuItem = (item: MenuLinkItem) => {
    setIsMobileMenuOpen(false);
    if (item.type === 'category') {
      onSelectCategory(item.target);
      setTimeout(() => {
        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    if (item.type === 'modal') {
      if (item.target === 'track') onOpenTrackOrder();
      else if (item.target === 'wishlist') onOpenWishlist();
      else if (item.target === 'cart') onOpenCart();
      return;
    }
    if (item.type === 'url') {
      if (item.target.startsWith('#')) {
        window.location.hash = item.target;
      } else if (isSafeExternalOrPathUrl(item.target)) {
        window.location.assign(item.target);
      }
      return;
    }
    onNavigateSection(item.target);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200/80 transition-colors">
        <div className="relative max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 grid grid-cols-3 md:flex items-center md:justify-between md:gap-8">
          {/* Mobile Left: Clean Staggered Menu Trigger */}
          <div className="flex items-center md:hidden justify-self-start">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open menu"
              className="p-2 -ml-1 text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                className="w-6 h-6"
                aria-hidden="true"
              >
                <line x1="3" y1="6" x2="20" y2="6" />
                <line x1="3" y1="12" x2="14" y2="12" />
                <line x1="3" y1="18" x2="9" y2="18" />
              </svg>
            </button>
          </div>

          {/* Brand Logo: Centered on mobile, Left-aligned on desktop */}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection('home');
            }}
            className="flex items-center justify-self-center md:justify-self-start whitespace-nowrap shrink-0 group focus:outline-none"
          >
            <AnimatedBlizzetLogo
              src={logoUrl}
              alt={storeName}
              className="h-10 sm:h-12"
              tone="light"
            />
          </a>

          {/* Desktop Center: Clean Single-Line Category Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
            {navItems.map((item) => {
              const isDeals = item.target === 'deals' || item.label.toLowerCase().includes('deal');
              return (
                <button
                  key={item.id}
                  onClick={() => triggerMenuItem(item)}
                  className={
                    isDeals
                      ? 'hover:text-orange-600 font-semibold text-stone-800 hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
                      : 'hover:text-stone-900 hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Actions: Minimal Icons (Search + Bag on mobile; + Track & Wishlist on desktop) */}
          <div className="flex items-center gap-1 sm:gap-2 justify-self-end shrink-0">
            <button
              ref={searchTriggerRef}
              type="button"
              onClick={onSearchToggle}
              aria-label="Search Blizzet apparel"
              title="Search apparel"
              aria-expanded={isSearchOpen}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                isSearchOpen
                  ? 'bg-stone-950 text-white'
                  : 'text-stone-800 hover:text-stone-900 hover:bg-stone-100'
              }`}
            >
              {isSearchOpen ? (
                <X className="w-[21px] h-[21px]" strokeWidth={1.75} />
              ) : (
                <Search className="w-[21px] h-[21px]" strokeWidth={1.65} />
              )}
            </button>

            <button
              onClick={onOpenTrackOrder}
              aria-label="Track existing order"
              title="Track my order"
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Package className="w-4 h-4 text-stone-500" strokeWidth={1.65} />
              <span>Track</span>
            </button>

            <button
              onClick={onOpenWishlist}
              aria-label="Saved Wishlist"
              title="View saved favorites"
              className="hidden md:inline-flex relative p-2 text-stone-800 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
            >
              <Heart className="w-[20px] h-[20px]" strokeWidth={1.65} />
              {wishlistCount > 0 && (
                <span className="absolute top-0.5 right-0.5 text-[10.5px] font-semibold text-orange-600 leading-none tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button
              onClick={onOpenCart}
              aria-label="Open Shopping Bag"
              title="Shopping Bag"
              className="relative p-2 text-stone-800 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-[21px] h-[21px]" strokeWidth={1.65} />
              <span className="absolute top-0.5 right-0.5 text-[11px] font-semibold text-orange-600 leading-none tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>

          {/* Attached Search Dropdown Popover (Blizzet Theme) */}
          {isSearchOpen && (
            <div
              ref={searchPopoverRef}
              className="fixed sm:absolute top-14 sm:top-full inset-x-3 sm:inset-x-auto sm:right-6 lg:right-8 sm:w-[370px] mt-1.5 z-50 bg-white border border-stone-200/90 rounded-xl shadow-[0_20px_48px_-18px_rgba(8,22,47,0.28)] overflow-hidden"
            >
              <form onSubmit={handleSearchFormSubmit} className="p-3">
                <div className="flex items-stretch h-11 rounded-lg border border-stone-300 bg-white overflow-hidden focus-within:border-stone-950 focus-within:ring-1 focus-within:ring-stone-950 transition-all">
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search jackets, sweaters, co-ords..."
                    className="flex-1 min-w-0 px-3.5 text-[13.5px] text-stone-900 placeholder:text-stone-400 bg-transparent focus:outline-none"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        onSubmitSearch?.('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="px-2 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="submit"
                    aria-label="Submit search"
                    className="w-12 bg-stone-950 hover:bg-[#08162F] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Search className="w-[18px] h-[18px]" strokeWidth={2} />
                  </button>
                </div>
              </form>

              {/* Live Instant Product Matches */}
              {searchInput.trim().length >= 2 && (
                <div className="border-t border-stone-100 max-h-[300px] overflow-y-auto">
                  {liveMatches.length > 0 ? (
                    <div className="divide-y divide-stone-100">
                      {liveMatches.map((prod) => (
                        <button
                          key={prod.id}
                          type="button"
                          onClick={() => {
                            onCloseSearch?.();
                            onSelectProduct?.(prod);
                          }}
                          className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-stone-50 transition-colors cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-md bg-[#f4f4f1] overflow-hidden shrink-0">
                            <img
                              src={prod.image}
                              alt={prod.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover mix-blend-multiply"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-semibold text-stone-900 truncate">
                              {prod.name}
                            </p>
                            <p className="text-[11.5px] font-medium text-stone-500 tabular-nums mt-0.5">
                              {formatRupee(prod.price)}
                            </p>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-stone-300 shrink-0" />
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          onSubmitSearch?.(searchInput.trim());
                          onCloseSearch?.();
                        }}
                        className="w-full py-2.5 px-3 text-center text-[12px] font-semibold text-stone-950 bg-stone-50 hover:bg-stone-100 transition-colors cursor-pointer"
                      >
                        View all results for &ldquo;{searchInput.trim()}&rdquo;
                      </button>
                    </div>
                  ) : (
                    <p className="px-4 py-5 text-center text-xs text-stone-500">
                      No matching products found
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Clean Slide-Out Mobile Navigation Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/35 backdrop-blur-xs transition-opacity"
          />
          <nav
            aria-label="Mobile navigation"
            className="relative w-[82%] max-w-xs bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200"
          >
            {/* Drawer Header */}
            <div className="px-5 h-14 border-b border-stone-200 flex items-center justify-between">
              <AnimatedBlizzetLogo
                src={logoUrl}
                alt={storeName}
                className="h-9"
                tone="light"
              />
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-2 -mr-2 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Category Links */}
            <div className="flex-1 overflow-y-auto px-5 py-4 divide-y divide-stone-100">
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onNavigateSection('catalog');
                }}
                className="w-full py-3.5 flex items-center justify-between text-sm font-medium text-stone-900 hover:text-orange-600 transition-colors cursor-pointer"
              >
                <span>Shop All Apparel</span>
                <ChevronRight className="w-4 h-4 text-stone-400" />
              </button>
              {navItems.map((item) => {
                const isDeals = item.target === 'deals' || item.label.toLowerCase().includes('deal');
                return (
                  <button
                    key={item.id}
                    onClick={() => triggerMenuItem(item)}
                    className={`w-full py-3.5 flex items-center justify-between text-sm transition-colors cursor-pointer ${
                      isDeals
                        ? 'font-semibold text-orange-600'
                        : 'font-medium text-stone-900 hover:text-orange-600'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronRight
                      className={`w-4 h-4 ${isDeals ? 'text-orange-400' : 'text-stone-400'}`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Bottom Utility Links */}
            <div className="p-5 border-t border-stone-200 bg-stone-50/70 space-y-2.5">
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenWishlist();
                }}
                className="w-full py-2.5 px-3.5 rounded-lg bg-white border border-stone-200 flex items-center justify-between text-xs font-semibold text-stone-800 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-stone-600" />
                  <span>Saved Wishlist</span>
                </span>
                <span className="font-mono text-stone-500 tabular-nums">{wishlistCount}</span>
              </button>

              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenTrackOrder();
                }}
                className="w-full py-2.5 px-3.5 rounded-lg bg-white border border-stone-200 flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer"
              >
                <Package className="w-4 h-4 text-stone-600" />
                <span>Track Existing Order</span>
              </button>
            </div>
          </nav>
        </div>
      )}
    </>
  );
};
