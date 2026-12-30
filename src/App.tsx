/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { PromoBar } from './components/PromoBar';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { ProductCatalog } from './components/ProductCatalog';
import { ProductDetailPage } from './components/ProductDetailPage';
import { StoryCraftSection } from './components/StoryCraftSection';
import { FeaturedCollectionBand } from './components/FeaturedCollectionBand';
import { ReviewsSection } from './components/ReviewsSection';
import { Footer } from './components/Footer';

const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer }))
);
const CheckoutModal = lazy(() =>
  import('./components/CheckoutModal').then((m) => ({ default: m.CheckoutModal }))
);
const WishlistDrawer = lazy(() =>
  import('./components/WishlistDrawer').then((m) => ({ default: m.WishlistDrawer }))
);
const OrderTrackingModal = lazy(() =>
  import('./components/OrderTrackingModal').then((m) => ({ default: m.OrderTrackingModal }))
);
const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const HostingerDeployPage = lazy(() =>
  import('./components/HostingerDeployPage').then((m) => ({ default: m.HostingerDeployPage }))
);

import type { Product, CartItem, Order, StoreBootstrapData, StorePageType } from './types';
import { syncPixelsConfig, trackPixelEvent } from './utils/pixelTracker';
import { subscribeToCloudStore } from './lib/cloudSync';
import {
  INITIAL_PRODUCTS,
  DEFAULT_COLLECTIONS,
  HERO_BANNERS,
  DEFAULT_MENUS,
  DEFAULT_PROMO_BAR_ITEMS,
  STORE_PROMOS,
  AUTO_BUNDLE_OFFERS,
  DEFAULT_STORE_SETTINGS,
  calculatePromoDiscount
} from './data/products';

const SALE_TIMER_STORAGE_KEY = 'kidzzone_sale_end_ts';

const LIVE_SYNC_CHANNEL = 'kidzzone_live_sync';

const DEFAULT_BOOTSTRAP: StoreBootstrapData = {
  products: INITIAL_PRODUCTS,
  collections: DEFAULT_COLLECTIONS,
  banners: HERO_BANNERS,
  menus: DEFAULT_MENUS,
  promoBarItems: DEFAULT_PROMO_BAR_ITEMS,
  promos: STORE_PROMOS,
  autoBundles: AUTO_BUNDLE_OFFERS,
  settings: DEFAULT_STORE_SETTINGS,
  pixels: { facebook: [], google: [] }
};

const getOrResetSaleEndTs = (durationMs: number): number => {
  const now = Date.now();
  try {
    const saved = Number(localStorage.getItem(SALE_TIMER_STORAGE_KEY));
    if (saved && saved > now && saved - now <= durationMs + 5000) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  const next = now + durationMs;
  try {
    localStorage.setItem(SALE_TIMER_STORAGE_KEY, String(next));
  } catch {
    // ignore storage errors
  }
  return next;
};

const checkIsAdminLocation = (): boolean => {
  try {
    const cleanPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const cleanHash = window.location.hash.replace(/\/+$/, '').toLowerCase();
    return (
      cleanPath === '/vickywebside' ||
      cleanPath.startsWith('/vickywebside/') ||
      cleanPath === '/vickywebsite' ||
      cleanPath.startsWith('/vickywebsite/') ||
      cleanPath === '/admin' ||
      cleanPath.startsWith('/admin/') ||
      cleanHash === '#vickywebside' ||
      cleanHash.startsWith('#vickywebside/') ||
      cleanHash === '#vickywebsite' ||
      cleanHash.startsWith('#vickywebsite/') ||
      cleanHash === '#admin' ||
      cleanHash.startsWith('#admin/')
    );
  } catch {
    return false;
  }
};

const checkIsDownloadsLocation = (): boolean => {
  try {
    const cleanPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const cleanHash = window.location.hash.replace(/\/+$/, '').toLowerCase();
    return (
      cleanPath === '/downloads' ||
      cleanPath === '/hostinger' ||
      cleanHash === '#downloads' ||
      cleanHash === '#hostinger'
    );
  } catch {
    return false;
  }
};

const createVisitorSessionId = (): string => {
  try {
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    return `kz_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
  } catch {
    return `kz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
};

export default function App() {
  const [storeData, setStoreData] = useState<StoreBootstrapData>(DEFAULT_BOOTSTRAP);
  const [isAdminView, setIsAdminView] = useState<boolean>(() => checkIsAdminLocation());
  const [isDownloadsView, setIsDownloadsView] = useState<boolean>(() => checkIsDownloadsLocation());
  const [storeUnlocked, setStoreUnlocked] = useState<boolean>(false);
  const [storePwInput, setStorePwInput] = useState('');
  const [storePwError, setStorePwError] = useState<string | null>(null);
  const [unlockingStore, setUnlockingStore] = useState(false);
  const visitorSessionIdRef = useRef<string>(createVisitorSessionId());

  const [isStoreLoaded, setIsStoreLoaded] = useState<boolean>(false);
  const products = React.useMemo(
    () =>
      storeData.products.filter(
        (p) => (p.status || 'active') === 'active' && p.publishedOnOnlineStore !== false
      ),
    [storeData.products]
  );
  const lastVersionRef = useRef<number>(0);
  const cloudAuthRef = useRef<{
    catalog: boolean;
    collections: boolean;
    banners: boolean;
    menus: boolean;
    marketing: boolean;
    settings: boolean;
    preferences: boolean;
    pixels: boolean;
  }>({
    catalog: false,
    collections: false,
    banners: false,
    menus: false,
    marketing: false,
    settings: false,
    preferences: false,
    pixels: false
  });
  const latestCloudProductsRef = useRef<Product[] | null>(null);
  const latestCloudCollectionsRef = useRef<StoreBootstrapData['collections'] | null>(null);

  const notifyOtherTabs = useCallback(() => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(LIVE_SYNC_CHANNEL);
        ch.postMessage({ type: 'store-update', ts: Date.now() });
        ch.close();
      }
    } catch {
      // ignore BroadcastChannel errors
    }
    try {
      localStorage.setItem('kidzzone_last_store_update', String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const [liveEventsSupported, setLiveEventsSupported] = useState(false);

  const refreshBootstrap = useCallback(async () => {
    try {
      const candidates = [
        '/api/store/bootstrap',
        '/api/store/bootstrap.php',
        '/api/store/bootstrap.json'
      ];
      let data: (Partial<StoreBootstrapData> & { version?: number; liveEvents?: boolean }) | null =
        null;
      for (const url of candidates) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          const ct = res.headers.get('content-type') || '';
          if (!res.ok || !ct.includes('application/json')) continue;
          data = (await res.json()) as Partial<StoreBootstrapData> & {
            version?: number;
            liveEvents?: boolean;
          };
          if (data.liveEvents === true) {
            setLiveEventsSupported(true);
          }
          break;
        } catch {
          // try next fallback
        }
      }
      if (!data) return;
      if (typeof data.version === 'number') {
        lastVersionRef.current = data.version;
      }
      const c = cloudAuthRef.current;
      setStoreData((prev) => ({
        products: !c.catalog && Array.isArray(data.products) ? data.products : prev.products,
        collections:
          !c.collections && Array.isArray(data.collections) ? data.collections : prev.collections,
        banners: !c.banners && Array.isArray(data.banners) ? data.banners : prev.banners,
        menus:
          !c.menus && Array.isArray(data.menus) && data.menus.length > 0 ? data.menus : prev.menus,
        promoBarItems:
          !c.marketing && Array.isArray(data.promoBarItems)
            ? data.promoBarItems
            : prev.promoBarItems,
        promos: !c.marketing && Array.isArray(data.promos) ? data.promos : prev.promos,
        autoBundles:
          !c.marketing && Array.isArray(data.autoBundles) ? data.autoBundles : prev.autoBundles,
        settings:
          !c.settings && data.settings
            ? {
                ...prev.settings,
                ...data.settings,
                countdown: {
                  ...prev.settings.countdown,
                  ...(data.settings.countdown || {})
                },
                shippingMethods:
                  Array.isArray(data.settings.shippingMethods) &&
                  data.settings.shippingMethods.length > 0
                    ? data.settings.shippingMethods
                    : prev.settings.shippingMethods
              }
            : prev.settings,
        pixels: !c.pixels && data.pixels ? data.pixels : prev.pixels,
        preferences: !c.preferences && data.preferences ? data.preferences : prev.preferences
      }));
      setIsStoreLoaded(true);
    } catch {
      setIsStoreLoaded(true);
    }
  }, []);

  // Cross-platform real-time Firestore subscription (Preview + Shared App + Deployed Live)
  useEffect(() => {
    const unsubscribe = subscribeToCloudStore((partial) => {
      const c = cloudAuthRef.current;
      if (partial.products) {
        latestCloudProductsRef.current = partial.products;
      }
      if (partial.collections) {
        latestCloudCollectionsRef.current = partial.collections;
      }
      if (partial.catalogInitialized === true) {
        c.catalog = true;
      }
      if (partial.collectionsInitialized === true) {
        c.collections = true;
      }
      if (partial.banners) c.banners = true;
      if (partial.menus) c.menus = true;
      if (partial.promoBarItems || partial.promos || partial.autoBundles) c.marketing = true;
      if (partial.settings) c.settings = true;
      if (partial.preferences) c.preferences = true;
      if (partial.pixels) c.pixels = true;

      setStoreData((prev) => ({
        products:
          c.catalog && latestCloudProductsRef.current !== null
            ? latestCloudProductsRef.current
            : partial.catalogInitialized === true && partial.products
              ? partial.products
              : prev.products,
        collections:
          c.collections && latestCloudCollectionsRef.current !== null
            ? latestCloudCollectionsRef.current
            : prev.collections,
        banners: partial.banners ?? prev.banners,
        menus: partial.menus && partial.menus.length > 0 ? partial.menus : prev.menus,
        promoBarItems: partial.promoBarItems ?? prev.promoBarItems,
        promos: partial.promos ?? prev.promos,
        autoBundles: partial.autoBundles ?? prev.autoBundles,
        settings: partial.settings
          ? {
              ...prev.settings,
              ...partial.settings,
              countdown: {
                ...prev.settings.countdown,
                ...(partial.settings.countdown || {})
              },
              shippingMethods:
                Array.isArray(partial.settings.shippingMethods) &&
                partial.settings.shippingMethods.length > 0
                  ? partial.settings.shippingMethods
                  : prev.settings.shippingMethods
            }
          : prev.settings,
        pixels: partial.pixels ?? prev.pixels,
        preferences: partial.preferences ?? prev.preferences
      }));
      if (c.catalog || partial.settings || partial.banners) {
        setIsStoreLoaded(true);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  // Real-time live sync: SSE push (only when Node backend signals support) + BroadcastChannel + storage event + focus refresh
  useEffect(() => {
    let es: EventSource | null = null;
    let sseConnected = false;

    try {
      if (liveEventsSupported && typeof EventSource !== 'undefined') {
        es = new EventSource('/api/store/events');
        es.addEventListener('connected', (evt) => {
          sseConnected = true;
          try {
            const payload = JSON.parse((evt as MessageEvent).data) as { version?: number };
            if (payload.version && payload.version !== lastVersionRef.current) {
              void refreshBootstrap();
            }
          } catch {
            // ignore
          }
        });
        es.addEventListener('store-update', () => {
          void refreshBootstrap();
        });
        es.onerror = () => {
          sseConnected = false;
        };
      }
    } catch {
      sseConnected = false;
    }

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(LIVE_SYNC_CHANNEL);
        bc.onmessage = () => {
          void refreshBootstrap();
        };
      }
    } catch {
      bc = null;
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'kidzzone_last_store_update') {
        void refreshBootstrap();
      }
    };
    let lastFocusRefresh = 0;
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastFocusRefresh < 20000) return;
        lastFocusRefresh = now;
        void refreshBootstrap();
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    // Gentle safety poll if SSE is interrupted by a proxy (60s to avoid rate limits)
    const fallbackPoll = window.setInterval(() => {
      if (!sseConnected && document.visibilityState === 'visible') {
        void refreshBootstrap();
      }
    }, 60000);

    return () => {
      es?.close();
      bc?.close();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(fallbackPoll);
    };
  }, [refreshBootstrap, liveEventsSupported]);

  useEffect(() => {
    if (storeData.pixels) {
      syncPixelsConfig(storeData.pixels);
    }
  }, [storeData.pixels]);

  // Live-sync SEO title, meta description, and social OpenGraph image from Admin Preferences
  useEffect(() => {
    const prefs = storeData.preferences;
    if (!prefs) return;
    const rawTitle = (prefs.seoTitle || '').trim();
    const resolvedTitle =
      !rawTitle || /kidzzone/i.test(rawTitle)
        ? 'Blizzet - Summer Jackets, Knitwear & Co-ord Sets'
        : rawTitle;
    const rawDesc = (prefs.seoDescription || '').trim();
    const resolvedDesc =
      !rawDesc || /kidzzone/i.test(rawDesc)
        ? "Shop breathable Blizzet Summer Jackets, knit sweaters, women's co-ord sets, and Buy 1 Get 1 winter & casual essentials across India."
        : rawDesc;
    document.title = resolvedTitle;
    const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
      if (!content) return;
      let tag = document.querySelector(selector);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', 'name', 'description', resolvedDesc);
    setMeta('meta[property="og:title"]', 'property', 'og:title', resolvedTitle);
    setMeta('meta[property="og:description"]', 'property', 'og:description', resolvedDesc);
    if (prefs.socialImage) {
      const absImg = prefs.socialImage.startsWith('http')
        ? prefs.socialImage
        : `${window.location.origin}${prefs.socialImage}`;
      setMeta('meta[property="og:image"]', 'property', 'og:image', absImg);
    }
  }, [storeData.preferences]);

  // Dynamic countdown duration configurable via Admin -> Essential Countdown
  const saleDurationSeconds =
    Math.max(1, Number(storeData.settings.countdown?.durationMinutes) || 15) * 60;
  const saleDurationMs = saleDurationSeconds * 1000;

  const [saleSecondsLeft, setSaleSecondsLeft] = useState<number>(() => {
    const endTs = getOrResetSaleEndTs(15 * 60 * 1000);
    return Math.min(15 * 60, Math.max(1, Math.ceil((endTs - Date.now()) / 1000)));
  });

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      let endTs = getOrResetSaleEndTs(saleDurationMs);
      let remaining = Math.ceil((endTs - now) / 1000);
      if (remaining <= 0 || remaining > saleDurationSeconds) {
        endTs = now + saleDurationMs;
        try {
          localStorage.setItem(SALE_TIMER_STORAGE_KEY, String(endTs));
        } catch {
          // ignore
        }
        remaining = saleDurationSeconds;
      }
      setSaleSecondsLeft(Math.min(saleDurationSeconds, remaining));
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [saleDurationMs, saleDurationSeconds]);

  // Cart state persisted in localStorage
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('riva_cloth_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Wishlist state persisted in localStorage
  const [wishlist, setWishlist] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem('riva_cloth_wishlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Orders history persisted in localStorage
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      const saved = localStorage.getItem('riva_cloth_orders');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Optional extra promo code (bundle offers auto-apply on all products)
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);

  // Product navigation stack (step-by-step Back: P3 -> P2 -> P1 -> Home)
  const [productHistory, setProductHistory] = useState<Product[]>([]);
  const productHistoryRef = useRef<Product[]>(productHistory);
  productHistoryRef.current = productHistory;
  const ignoreNextPopRef = useRef<boolean>(false);
  const homeScrollYRef = useRef<number>(0);

  const selectedProduct = productHistory.length > 0 ? productHistory[productHistory.length - 1] : null;
  const previousProduct = productHistory.length > 1 ? productHistory[productHistory.length - 2] : null;
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [pendingCashfreeOrderId, setPendingCashfreeOrderId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const id = params.get('cashfree_order_id') || params.get('order_id');
      return id && /^KZ_[A-Za-z0-9_]{6,40}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  });
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const id = params.get('cashfree_order_id') || params.get('order_id');
      return Boolean(id && /^KZ_[A-Za-z0-9_]{6,40}$/.test(id));
    } catch {
      return false;
    }
  });
  const [isTrackOrderOpen, setIsTrackOrderOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [headerSearchQuery, setHeaderSearchQuery] = useState('');

  // Catalog navigation filters
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedGender, setSelectedGender] = useState<string>('all');
  const [selectedAgeGroup, setSelectedAgeGroup] = useState<string>('all');

  const lastTrackedPageKeyRef = useRef<string>('');
  useEffect(() => {
    if (isAdminView) return;
    const pageType: StorePageType = isCheckoutOpen
      ? pendingCashfreeOrderId
        ? 'thank_you'
        : 'checkout'
      : isCartOpen
        ? 'cart'
        : selectedProduct
          ? 'product'
          : 'home';
    const key = `${pageType}:${selectedProduct?.id || ''}`;
    if (lastTrackedPageKeyRef.current === key) return;
    lastTrackedPageKeyRef.current = key;
    trackPixelEvent('PageView', { pageType });
  }, [isAdminView, isCheckoutOpen, pendingCashfreeOrderId, isCartOpen, selectedProduct]);

  const restoredDeepLinkRef = useRef<boolean>(false);

  // Keep selected product history & wishlist live-synchronized with Admin Dashboard changes
  useEffect(() => {
    if (!isStoreLoaded) return;
    if (productHistoryRef.current.length > 0) {
      setProductHistory((prev) =>
        prev
          .filter((item) => products.some((p) => p.id === item.id))
          .map((item) => products.find((p) => p.id === item.id) || item)
      );
    } else if (!restoredDeepLinkRef.current) {
      restoredDeepLinkRef.current = true;
      // Restore deep-linked #product/:id once from live store catalog after initial load
      try {
        const match = window.location.hash.match(/^#product\/(.+)$/);
        if (match) {
          const found = products.find((p) => p.id === match[1]);
          if (found) setProductHistory([found]);
        }
      } catch {
        // ignore
      }
    }
    setWishlist((prev) => {
      const next = prev
        .filter((item) => products.some((p) => p.id === item.id))
        .map((item) => products.find((p) => p.id === item.id) || item);
      return next.length === prev.length && next.every((p, i) => p === prev[i]) ? prev : next;
    });
  }, [products, isStoreLoaded]);

  // Listen for hash changes (#admin, #downloads, etc.)
  useEffect(() => {
    const handleHashChange = () => {
      setIsAdminView(checkIsAdminLocation());
      setIsDownloadsView(checkIsDownloadsLocation());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Real-time visitor telemetry heartbeat for Admin Live View (no hardcoded city)
  useEffect(() => {
    if (isAdminView) return;
    const currentPage = isCheckoutOpen
      ? 'Checkout'
      : isCartOpen
        ? 'Cart'
        : selectedProduct
          ? `Product: ${selectedProduct.name.slice(0, 42)}`
          : 'Home';
    let tz = '';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      tz = '';
    }
    const sendHeartbeat = () => {
      if (document.visibilityState !== 'visible') return;
      void fetch('/api/store/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: visitorSessionIdRef.current,
          timezone: tz,
          page: currentPage,
          hasCart: cartItems.length > 0,
          isCheckingOut: isCheckoutOpen
        })
      }).catch(() => undefined);
    };
    const initialTimer = window.setTimeout(sendHeartbeat, 2500);
    const timer = window.setInterval(sendHeartbeat, 60000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [isAdminView, cartItems.length, isCheckoutOpen, isCartOpen, selectedProduct]);

  // Sync cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('riva_cloth_cart', JSON.stringify(cartItems));
    } catch {
      // storage quota or private browsing
    }
  }, [cartItems]);

  // Sync wishlist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('riva_cloth_wishlist', JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist]);

  // Sync orders to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('riva_cloth_orders', JSON.stringify(orders));
    } catch {
      // ignore
    }
  }, [orders]);

  // Calculations for Checkout
  const subtotal = cartItems.reduce((acc, item) => acc + item.product.price * item.quantity, 0);

  const { discountAmount, isFreeShippingCode, autoOfferLabel } = calculatePromoDiscount(
    cartItems,
    subtotal,
    appliedPromo,
    storeData.promos,
    storeData.autoBundles
  );

  const defaultShippingOption =
    storeData.settings.shippingMethods.find((m) => m.enabled !== false) ||
    storeData.settings.shippingMethods[0];
  const baseShippingPrice = Math.max(0, Number(defaultShippingOption?.price ?? 0));
  const shippingFee = isFreeShippingCode || subtotal === 0 ? 0 : baseShippingPrice;
  const total = Math.max(0, subtotal - discountAmount + shippingFee);

  // Cart operations
  const handleAddToCart = (product: Product, size: string, color: string, quantity = 1) => {
    const instanceId = `${product.id}-${size}-${color}`;
    setCartItems((prev) => {
      const existing = prev.find((item) => item.id === instanceId);
      if (existing) {
        return prev.map((item) =>
          item.id === instanceId ? { ...item, quantity: item.quantity + quantity } : item
        );
      }
      return [
        ...prev,
        {
          id: instanceId,
          product,
          selectedSize: size,
          selectedColor: color,
          quantity
        }
      ];
    });
    trackPixelEvent('AddToCart', {
      pageType: selectedProduct ? 'product' : 'home',
      value: product.price * quantity,
      currency: 'INR',
      items: [
        {
          id: product.id,
          name: product.name,
          category: product.categoryLabel,
          variant: `${size}/${color}`,
          price: product.price,
          quantity
        }
      ]
    });
  };

  // Persist navigation stack in sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(
        'kidzzone_product_history',
        JSON.stringify(productHistory.map((p) => p.id))
      );
    } catch {
      // ignore
    }
  }, [productHistory]);

  // Seed initial history state once and sync browser Back / Forward buttons
  useEffect(() => {
    try {
      const initialIds = productHistoryRef.current.map((p) => p.id);
      if (!checkIsAdminLocation()) {
        window.history.replaceState(
          { productIds: initialIds },
          '',
          initialIds.length > 0
            ? `#product/${initialIds[initialIds.length - 1]}`
            : window.location.pathname + window.location.search
        );
      }
    } catch {
      // ignore history errors in restricted iframes
    }

    const handlePopState = (event: PopStateEvent) => {
      setIsAdminView(checkIsAdminLocation());
      setIsDownloadsView(checkIsDownloadsLocation());

      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }

      const stateStack = event.state?.productIds as string[] | undefined;
      if (Array.isArray(stateStack)) {
        const restored = stateStack
          .map((id) => products.find((p) => p.id === id))
          .filter(Boolean) as Product[];
        setProductHistory(restored);
        if (restored.length === 0) {
          setTimeout(() => window.scrollTo(0, homeScrollYRef.current), 0);
        } else {
          window.scrollTo(0, 0);
        }
        return;
      }

      const match = window.location.hash.match(/^#product\/(.+)$/);
      if (match) {
        const found = products.find((p) => p.id === match[1]);
        if (found) {
          const current = productHistoryRef.current;
          const idx = current.map((p) => p.id).lastIndexOf(found.id);
          if (idx >= 0) {
            setProductHistory(current.slice(0, idx + 1));
          } else {
            setProductHistory([found]);
          }
          window.scrollTo(0, 0);
          return;
        }
      }

      setProductHistory([]);
      setTimeout(() => window.scrollTo(0, homeScrollYRef.current), 0);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [products]);

  const handleExitAdmin = () => {
    setIsAdminView(false);
    try {
      const path = window.location.pathname.toLowerCase();
      const isCustomAdminPath =
        path.startsWith('/vickywebside') ||
        path.startsWith('/vickywebsite') ||
        path.startsWith('/admin');
      const nextPath = isCustomAdminPath ? '/' : window.location.pathname;
      window.history.replaceState({ productIds: [] }, '', nextPath + window.location.search);
    } catch {
      window.location.hash = '';
    }
    void refreshBootstrap();
    window.scrollTo(0, 0);
  };

  const handleSelectProduct = (product: Product) => {
    const current = productHistoryRef.current;
    if (current.length > 0 && current[current.length - 1].id === product.id) {
      window.scrollTo(0, 0);
      return;
    }

    if (current.length === 0) {
      homeScrollYRef.current = window.scrollY;
    }

    const next = [...current, product];
    productHistoryRef.current = next;
    setProductHistory(next);

    try {
      window.history.pushState(
        { productIds: next.map((p) => p.id) },
        '',
        `#product/${product.id}`
      );
    } catch {
      // ignore history errors in restricted iframes
    }

    try {
      window.scrollTo(0, 0);
    } catch {
      // ignore scroll errors
    }
    requestAnimationFrame(() => {
      try {
        window.scrollTo(0, 0);
      } catch {
        // ignore scroll errors
      }
    });
  };

  const handleBackStep = () => {
    const current = productHistoryRef.current;
    if (current.length === 0) return;

    const next = current.slice(0, -1);
    productHistoryRef.current = next;
    setProductHistory(next);

    if (next.length === 0) {
      requestAnimationFrame(() => {
        try {
          window.scrollTo(0, homeScrollYRef.current);
        } catch {
          // ignore
        }
      });
    } else {
      try {
        window.scrollTo(0, 0);
      } catch {
        // ignore
      }
    }

    try {
      const histIds = window.history.state?.productIds as string[] | undefined;
      if (Array.isArray(histIds) && histIds.length === current.length) {
        ignoreNextPopRef.current = true;
        window.history.back();
        window.setTimeout(() => {
          ignoreNextPopRef.current = false;
        }, 150);
      } else {
        window.history.replaceState(
          { productIds: next.map((p) => p.id) },
          '',
          next.length > 0
            ? `#product/${next[next.length - 1].id}`
            : window.location.pathname + window.location.search
        );
      }
    } catch {
      // ignore
    }
  };

  const handleClearProductStack = () => {
    productHistoryRef.current = [];
    setProductHistory([]);
    try {
      window.history.replaceState(
        { productIds: [] },
        '',
        window.location.pathname + window.location.search
      );
    } catch {
      // ignore
    }
  };

  const handleBuyNow = (product: Product, size: string, color: string, quantity = 1) => {
    handleAddToCart(product, size, color, quantity);
    trackPixelEvent('InitiateCheckout', {
      pageType: 'checkout',
      value: product.price * quantity,
      currency: 'INR',
      items: [
        {
          id: product.id,
          name: product.name,
          category: product.categoryLabel,
          variant: `${size}/${color}`,
          price: product.price,
          quantity
        }
      ]
    });
    setIsCheckoutOpen(true);
  };

  const handleUpdateQuantity = (id: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const handleRemoveFromCart = (id: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== id));
  };

  // Wishlist operations
  const wishlistIds = new Set(wishlist.map((p) => p.id));

  const handleToggleWishlist = (product: Product) => {
    const exists = wishlist.some((p) => p.id === product.id);
    setWishlist((prev) => {
      if (prev.some((p) => p.id === product.id)) {
        return prev.filter((p) => p.id !== product.id);
      }
      return [...prev, product];
    });
    if (!exists) {
      trackPixelEvent('AddToWishlist', {
        pageType: selectedProduct ? 'product' : 'home',
        value: product.price,
        currency: 'INR',
        items: [
          {
            id: product.id,
            name: product.name,
            category: product.categoryLabel,
            price: product.price,
            quantity: 1
          }
        ]
      });
    }
  };

  const handleMoveWishlistToCart = (product: Product) => {
    handleAddToCart(product, product.sizes[0] || 'M', product.colors[0]?.name || 'Default', 1);
    handleToggleWishlist(product);
    setIsCartOpen(true);
  };

  // Promo code operations
  const handleApplyPromo = (code: string) => {
    const found = storeData.promos.some(
      (p) => p.active !== false && p.code.toUpperCase() === code.toUpperCase()
    );
    if (found) {
      setAppliedPromo(code.toUpperCase());
      return true;
    }
    return false;
  };

  const handleRemovePromo = () => {
    setAppliedPromo(null);
  };

  // Order placement success
  const handleOrderSuccess = (newOrder: Order) => {
    setOrders((prev) => [newOrder, ...prev]);
    setCartItems([]);
  };

  // Smooth scroll and section navigation
  const handleNavigateSection = (sectionId: string) => {
    handleClearProductStack();
    const scrollToTarget = (id: string) => {
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    };

    if (sectionId === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (sectionId === 'catalog') {
      setSelectedCategory('all');
      setSelectedGender('all');
      setSelectedAgeGroup('all');
      scrollToTarget('catalog');
    } else if (sectionId === 'baby') {
      setSelectedCategory('all');
      setSelectedGender('all');
      setSelectedAgeGroup('0-24M');
      scrollToTarget('catalog');
    } else if (sectionId === 'girls') {
      setSelectedCategory('all');
      setSelectedGender('girls');
      setSelectedAgeGroup('all');
      scrollToTarget('catalog');
    } else if (sectionId === 'boys') {
      setSelectedCategory('all');
      setSelectedGender('boys');
      setSelectedAgeGroup('all');
      scrollToTarget('catalog');
    } else if (sectionId === 'deals') {
      setSelectedCategory('buy-1-get-1-free');
      setSelectedGender('all');
      setSelectedAgeGroup('all');
      scrollToTarget('catalog');
    } else if (sectionId === 'craft') {
      scrollToTarget('craft');
    } else {
      setSelectedCategory(sectionId);
      setSelectedGender('all');
      setSelectedAgeGroup('all');
      scrollToTarget('catalog');
    }
  };

  if (isDownloadsView) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#fcfbf9]" />}>
        <HostingerDeployPage
          onBackToStore={() => {
            setIsDownloadsView(false);
            try {
              window.history.pushState({}, '', '/');
            } catch {
              window.location.hash = '';
            }
            window.scrollTo(0, 0);
          }}
          onGoToAdmin={() => {
            setIsDownloadsView(false);
            setIsAdminView(true);
            try {
              window.history.pushState({ admin: true }, '', '/vickywebside');
            } catch {
              window.location.hash = '#vickywebside';
            }
            window.scrollTo(0, 0);
          }}
          storeName={storeData.settings.storeName}
        />
      </Suspense>
    );
  }

  if (isAdminView) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#fcfbf9]" />}>
        <AdminDashboard
          onExitToStore={handleExitAdmin}
          onStoreDataChanged={() => {
            notifyOtherTabs();
            void refreshBootstrap();
          }}
        />
      </Suspense>
    );
  }

  // Private Mode Storefront Password Gate (configured in Admin -> Online Store -> Preferences)
  if (storeData.preferences?.privateMode && !storeUnlocked && !pendingCashfreeOrderId) {
    const handleUnlockStore = async (e: React.FormEvent) => {
      e.preventDefault();
      setUnlockingStore(true);
      setStorePwError(null);
      try {
        const res = await fetch('/api/store/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: storePwInput })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          setStoreUnlocked(true);
          setStorePwInput('');
        } else {
          setStorePwError(data.error || 'Incorrect password.');
        }
      } catch {
        setStorePwError('Unable to verify password. Please try again.');
      } finally {
        setUnlockingStore(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#fcfbf9] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-8 shadow-sm text-center space-y-5">
          <div className="flex justify-center">
            <img
              src={storeData.settings.logoUrl || '/assets/aistudio/Screenshot_2026-12-29_152419_adaaaf55.png'}
              alt={storeData.settings.storeName || 'Blizzet'}
              className="h-14 w-auto object-contain"
            />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              {storeData.settings.storeName || 'Blizzet'}
            </h1>
            <p className="text-xs text-stone-500">
              This store is currently in private mode. Enter the store password to browse.
            </p>
          </div>
          {storePwError && (
            <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {storePwError}
            </div>
          )}
          <form onSubmit={handleUnlockStore} className="space-y-3 text-left">
            <input
              type="password"
              required
              value={storePwInput}
              onChange={(e) => setStorePwInput(e.target.value)}
              placeholder="Enter store password"
              className="w-full h-10 px-3.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-stone-900"
            />
            <button
              type="submit"
              disabled={unlockingStore}
              className="w-full h-10 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold cursor-pointer"
            >
              {unlockingStore ? 'Entering...' : 'Enter store'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (isCheckoutOpen) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#fcfbf9]" />}>
        <CheckoutModal
          isOpen={isCheckoutOpen}
          sessionId={visitorSessionIdRef.current}
          onClose={() => {
            setIsCheckoutOpen(false);
            setPendingCashfreeOrderId(null);
            try {
              const url = new URL(window.location.href);
              if (url.searchParams.has('cashfree_order_id') || url.searchParams.has('order_id')) {
                url.searchParams.delete('cashfree_order_id');
                url.searchParams.delete('order_id');
                window.history.replaceState({}, '', url.pathname + url.search + url.hash);
              }
            } catch {
              // ignore
            }
          }}
          items={cartItems}
          subtotal={subtotal}
          discount={discountAmount}
          shippingFee={shippingFee}
          total={total}
          appliedPromo={autoOfferLabel || appliedPromo}
          onOrderSuccess={handleOrderSuccess}
          initialCashfreeOrderId={pendingCashfreeOrderId}
          onClearCashfreeOrderId={() => {
            setPendingCashfreeOrderId(null);
            try {
              const url = new URL(window.location.href);
              if (url.searchParams.has('cashfree_order_id') || url.searchParams.has('order_id')) {
                url.searchParams.delete('cashfree_order_id');
                url.searchParams.delete('order_id');
                window.history.replaceState({}, '', url.pathname + url.search + url.hash);
              }
            } catch {
              // ignore
            }
          }}
          shippingMethods={storeData.settings.shippingMethods}
          logoUrl={storeData.settings.logoUrl}
          storeName={storeData.settings.storeName}
          allProducts={products}
        />
      </Suspense>
    );
  }

  const mainMenu = storeData.menus.find((m) => m.id === 'main-menu') || storeData.menus[0];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#fcfbf9] text-stone-900 flex flex-col font-sans">
      {/* 1. Slim Announcement Bar */}
      <PromoBar
        onApplyCode={handleApplyPromo}
        items={storeData.promoBarItems}
        enabled={storeData.settings.announcementEnabled}
      />

      {/* 2. Top Bar Navigation (Strict 3-zone contract) */}
      <Navbar
        cartCount={cartItems.reduce((sum, item) => sum + item.quantity, 0)}
        wishlistCount={wishlist.length}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenWishlist={() => setIsWishlistOpen(true)}
        onOpenTrackOrder={() => setIsTrackOrderOpen(true)}
        onSearchToggle={() => setIsSearchOpen((prev) => !prev)}
        onCloseSearch={() => setIsSearchOpen(false)}
        onSubmitSearch={(query) => {
          handleClearProductStack();
          setHeaderSearchQuery(query);
          if (query.trim()) {
            setTimeout(() => {
              document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
            }, 60);
          }
        }}
        products={products}
        onSelectProduct={handleSelectProduct}
        isSearchOpen={isSearchOpen}
        activeCategory={selectedCategory}
        onSelectCategory={(cat) => {
          handleClearProductStack();
          setSelectedCategory(cat);
        }}
        onNavigateSection={handleNavigateSection}
        logoUrl={storeData.settings.logoUrl}
        storeName={storeData.settings.storeName}
        menuItems={mainMenu?.items}
      />

      {/* Main Content Area */}
      <main className="flex-1">
        {selectedProduct ? (
          <ProductDetailPage
            key={selectedProduct.id}
            product={selectedProduct}
            allProducts={products}
            collections={storeData.collections}
            wishlistIds={wishlistIds}
            isWishlisted={wishlistIds.has(selectedProduct.id)}
            saleSecondsLeft={saleSecondsLeft}
            cartCount={cartItems.reduce((sum, item) => sum + item.quantity, 0)}
            backLabel={previousProduct ? `Back to ${previousProduct.name}` : 'Back to Shop'}
            onBack={handleBackStep}
            onSelectCategory={(cat) => {
              handleClearProductStack();
              setSelectedCategory(cat);
              setSelectedGender('all');
              setSelectedAgeGroup('all');
              setTimeout(() => {
                document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
              }, 60);
            }}
            onSelectProduct={handleSelectProduct}
            onToggleWishlist={handleToggleWishlist}
            onAddToCart={(p, size, color, qty) => handleAddToCart(p, size, color, qty)}
            onBuyNow={handleBuyNow}
            onOpenCart={() => setIsCartOpen(true)}
            onOpenTrackOrder={() => setIsTrackOrderOpen(true)}
          />
        ) : (
          <>
            {/* 3. Hero Section with Full-Size Banner Carousel */}
            <Hero
              saleSecondsLeft={saleSecondsLeft}
              banners={storeData.banners}
              countdownConfig={storeData.settings.countdown}
              onSelectBanner={(banner) => {
                if (banner.categoryTarget) {
                  setSelectedCategory(banner.categoryTarget);
                }
                if (banner.genderTarget) {
                  setSelectedGender(banner.genderTarget);
                }
                document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />

            {/* 4. Product Catalog with 4-Column Grid & ALL PRODUCTS button */}
            <ProductCatalog
              products={products}
              collections={storeData.collections}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onSelectProduct={handleSelectProduct}
              onQuickAddToCart={(p, size, color) => handleAddToCart(p, size, color, 1)}
              initialCategory={selectedCategory}
              initialGender={selectedGender}
              initialAgeGroup={selectedAgeGroup}
              initialSearchQuery={headerSearchQuery}
            />

            {/* 5. Fabric & Craft Story Section */}
            <StoryCraftSection />

            {/* 6. Most Loved Picks Showcase Collection */}
            <FeaturedCollectionBand
              products={products}
              collections={storeData.collections}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onSelectProduct={handleSelectProduct}
              onQuickAddToCart={(p, size, color) => handleAddToCart(p, size, color, 1)}
              onExploreAll={() => {
                setSelectedCategory('all');
                window.setTimeout(() => {
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              }}
            />

            {/* 7. Verified Customer Testimonials */}
            <ReviewsSection />
          </>
        )}
      </main>

      {/* 7. Footer */}
      <Footer
        onOpenTrackOrder={() => setIsTrackOrderOpen(true)}
        onSelectCategory={(cat) => {
          handleClearProductStack();
          setSelectedCategory(cat);
          setTimeout(() => {
            document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
          }, 60);
        }}
        onOpenWishlist={() => setIsWishlistOpen(true)}
        logoUrl={storeData.settings.logoUrl}
        storeName={storeData.settings.storeName}
        policies={storeData.settings.policies}
        supportEmail={storeData.settings.supportEmail}
      />

      {/* Slide-Overs & Checkout Modals */}
      <Suspense fallback={null}>
        {isCartOpen && (
          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            items={cartItems}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveFromCart}
            onProceedToCheckout={() => {
              trackPixelEvent('InitiateCheckout', {
                pageType: 'checkout',
                value: total,
                currency: 'INR',
                items: cartItems.map((it) => ({
                  id: it.product.id,
                  name: it.product.name,
                  category: it.product.categoryLabel,
                  variant: `${it.selectedSize}/${it.selectedColor}`,
                  price: it.product.price,
                  quantity: it.quantity
                }))
              });
              setIsCheckoutOpen(true);
            }}
            appliedPromo={appliedPromo}
            onApplyPromo={handleApplyPromo}
            onRemovePromo={handleRemovePromo}
            saleSecondsLeft={saleSecondsLeft}
            promos={storeData.promos}
            autoBundles={storeData.autoBundles}
            shippingMethods={storeData.settings.shippingMethods}
            logoUrl={storeData.settings.logoUrl}
            storeName={storeData.settings.storeName}
          />
        )}

        {isWishlistOpen && (
          <WishlistDrawer
            isOpen={isWishlistOpen}
            onClose={() => setIsWishlistOpen(false)}
            wishlistProducts={wishlist}
            onRemoveFromWishlist={handleToggleWishlist}
            onMoveToCart={handleMoveWishlistToCart}
            saleSecondsLeft={saleSecondsLeft}
            autoBundles={storeData.autoBundles}
            logoUrl={storeData.settings.logoUrl}
            storeName={storeData.settings.storeName}
          />
        )}

        {isTrackOrderOpen && (
          <OrderTrackingModal
            isOpen={isTrackOrderOpen}
            onClose={() => setIsTrackOrderOpen(false)}
            recentOrders={orders}
            logoUrl={storeData.settings.logoUrl}
            storeName={storeData.settings.storeName}
          />
        )}
      </Suspense>
    </div>
  );
}
