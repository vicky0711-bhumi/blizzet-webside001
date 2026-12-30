import React, { useState, useEffect, useCallback } from 'react';
import {
  Home,
  Inbox,
  Tag,
  Users,
  Percent,
  FileText,
  BarChart3,
  Store,
  Timer,
  Settings,
  Search,
  ExternalLink,
  LogOut,
  Menu,
  X,
  CreditCard,
  Truck,
  Package,
  Image as ImageIcon,
  ArrowRight,
  Activity,
  Globe,
  Cloud,
  CloudOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Download
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  auth,
  isCloudAdminUser,
  signInCloudAdmin,
  signOutCloudAdmin
} from '../../lib/firebase';
import { BRAND_LOGO, BRAND_LOGO_LIGHT } from '../../data/products';
import {
  cleanLegacyBannersInCloudIfPresent,
  formatFirestoreErrorMessage,
  pushAllLocalStoreToCloud,
  subscribeToCloudStore,
  syncBannersToCloud,
  syncMarketingToCloud,
  syncMenusToCloud,
  syncPreferencesToCloud,
  syncPublicPixelsToCloud,
  syncSettingsToCloud
} from '../../lib/cloudSync';
import type {
  AdminDashboardData,
  Product,
  Order,
  BannerSlide,
  StoreMenu,
  UploadedFileRecord,
  StoreCollection
} from '../../types';
import { AdminAuthGate } from './AdminAuthGate';
import { AdminProductsView } from './AdminProductsView';
import { AdminCollectionsView } from './AdminCollectionsView';
import { AdminAnalyticsView } from './AdminAnalyticsView';
import { AdminContentView } from './AdminContentView';
import { AdminOrdersCustomersView } from './AdminOrdersCustomersView';
import { AdminMarketingStoreView } from './AdminMarketingStoreView';
import { AdminSettingsView } from './AdminSettingsView';
import { AdminPixelsView } from './AdminPixelsView';
import { AdminDomainsView } from './AdminDomainsView';
import { AdminPoliciesView } from './AdminPoliciesView';

type AdminSection =
  | 'home'
  | 'orders'
  | 'drafts'
  | 'abandoned'
  | 'products'
  | 'collections'
  | 'inventory'
  | 'customers'
  | 'discounts'
  | 'menus'
  | 'files'
  | 'live_view'
  | 'reports'
  | 'online_store'
  | 'preferences'
  | 'countdown'
  | 'pixels'
  | 'domains'
  | 'policies'
  | 'settings';

interface AdminDashboardProps {
  onExitToStore: () => void;
  onStoreDataChanged: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onExitToStore,
  onStoreDataChanged
}) => {
  // Auth token strictly in React state memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{
    checked: boolean;
    initialized: boolean;
    envPasswordConfigured: boolean;
  }>({ checked: false, initialized: true, envPasswordConfigured: false });

  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [section, setSection] = useState<AdminSection>('home');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');

  // Cross-platform Firebase Cloud Sync state
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudInitialized, setCloudInitialized] = useState(false);
  const [cloudProductCount, setCloudProductCount] = useState<number | null>(null);
  const [cloudSyncState, setCloudSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [cloudMessage, setCloudMessage] = useState<string | null>(null);
  const cloudAdminActive = isCloudAdminUser(cloudUser);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setCloudReady(true);
    });
    return () => unsub();
  }, []);

  // Permanently replace removed legacy default banners in Firestore once admin connects
  const legacyBannersCleanedRef = React.useRef(false);
  useEffect(() => {
    if (!cloudAdminActive || legacyBannersCleanedRef.current) return;
    legacyBannersCleanedRef.current = true;
    void cleanLegacyBannersInCloudIfPresent();
  }, [cloudAdminActive]);

  const pushSlice = useCallback(
    async (label: string, fn: () => Promise<void>) => {
      if (!isCloudAdminUser(auth.currentUser)) {
        setCloudSyncState('error');
        setCloudMessage(`Local saved. Connect Google (${ADMIN_EMAIL}) above to sync ${label} to all platforms.`);
        return;
      }
      setCloudSyncState('syncing');
      setCloudMessage(`Syncing ${label} to all platforms...`);
      try {
        await fn();
        setCloudSyncState('synced');
        setCloudMessage(`${label} synced live across Preview, Shared App & Live.`);
        window.setTimeout(() => {
          setCloudSyncState((prev) => (prev === 'synced' ? 'idle' : prev));
        }, 3500);
      } catch (err) {
        setCloudSyncState('error');
        setCloudMessage(`${label}: ${formatFirestoreErrorMessage(err)}`);
      }
    },
    []
  );

  const handleConnectCloud = async () => {
    setCloudMessage(null);
    try {
      const user = await signInCloudAdmin();
      if (!isCloudAdminUser(user)) {
        setCloudSyncState('error');
        setCloudMessage(`Signed in as ${user.email}. Please use ${ADMIN_EMAIL} to sync changes.`);
      } else {
        setCloudSyncState('idle');
        setCloudMessage(null);
      }
    } catch {
      setCloudSyncState('error');
      setCloudMessage('Google sign-in popup was closed or blocked.');
    }
  };

  const handlePushAllToCloud = async () => {
    if (!dashboard || !isCloudAdminUser(auth.currentUser)) return;
    setCloudSyncState('syncing');
    setCloudMessage(`Pushing ${dashboard.products.length} products & store settings to cloud...`);
    try {
      await pushAllLocalStoreToCloud(dashboard);
      setCloudInitialized(true);
      setCloudProductCount(dashboard.products.length);
      setCloudSyncState('synced');
      setCloudMessage(
        `All ${dashboard.products.length} products & settings synced to all platforms!`
      );
      onStoreDataChanged();
    } catch (err) {
      setCloudSyncState('error');
      setCloudMessage(formatFirestoreErrorMessage(err, 'Failed to push local catalog to cloud.'));
    }
  };

  const cloudInitializedRef = React.useRef(false);
  const cloudCollectionsInitRef = React.useRef(false);
  const cloudSlicesRef = React.useRef<{
    banners: BannerSlide[] | null;
    menus: StoreMenu[] | null;
    marketing: {
      promoBarItems?: AdminDashboardData['promoBarItems'];
      promos?: AdminDashboardData['promos'];
      autoBundles?: AdminDashboardData['autoBundles'];
    } | null;
    settings: AdminDashboardData['settings'] | null;
    preferences: Partial<AdminDashboardData['preferences']> | null;
  }>({
    banners: null,
    menus: null,
    marketing: null,
    settings: null,
    preferences: null
  });
  const latestCloudProductsRef = React.useRef<Product[] | null>(null);
  const latestCloudCollectionsRef = React.useRef<StoreCollection[] | null>(null);

  // Subscribe Admin Dashboard to live Firestore updates when cloud catalog is active
  useEffect(() => {
    if (!authToken) return;
    const unsub = subscribeToCloudStore((partial) => {
      if (Array.isArray(partial.products)) {
        latestCloudProductsRef.current = partial.products;
        setCloudProductCount(partial.products.length);
      }
      if (Array.isArray(partial.collections)) {
        latestCloudCollectionsRef.current = partial.collections;
      }
      if (partial.catalogInitialized === true) {
        cloudInitializedRef.current = true;
        setCloudInitialized(true);
      }
      if (partial.collectionsInitialized === true) {
        cloudCollectionsInitRef.current = true;
      }
      if (Array.isArray(partial.banners)) cloudSlicesRef.current.banners = partial.banners;
      if (Array.isArray(partial.menus) && partial.menus.length > 0) {
        cloudSlicesRef.current.menus = partial.menus;
      }
      if (partial.promoBarItems || partial.promos || partial.autoBundles) {
        cloudSlicesRef.current.marketing = {
          promoBarItems: partial.promoBarItems ?? cloudSlicesRef.current.marketing?.promoBarItems,
          promos: partial.promos ?? cloudSlicesRef.current.marketing?.promos,
          autoBundles: partial.autoBundles ?? cloudSlicesRef.current.marketing?.autoBundles
        };
      }
      if (partial.settings) cloudSlicesRef.current.settings = partial.settings;
      if (partial.preferences) cloudSlicesRef.current.preferences = partial.preferences;

      setDashboard((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          products:
            cloudInitializedRef.current && latestCloudProductsRef.current !== null
              ? latestCloudProductsRef.current
              : prev.products,
          collections:
            cloudCollectionsInitRef.current && latestCloudCollectionsRef.current !== null
              ? latestCloudCollectionsRef.current
              : prev.collections,
          banners: Array.isArray(partial.banners) ? partial.banners : prev.banners,
          menus:
            Array.isArray(partial.menus) && partial.menus.length > 0 ? partial.menus : prev.menus,
          promoBarItems: Array.isArray(partial.promoBarItems)
            ? partial.promoBarItems
            : prev.promoBarItems,
          promos: Array.isArray(partial.promos) ? partial.promos : prev.promos,
          autoBundles: Array.isArray(partial.autoBundles) ? partial.autoBundles : prev.autoBundles,
          preferences: partial.preferences
            ? { ...prev.preferences, ...partial.preferences }
            : prev.preferences,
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
            : prev.settings
        };
      });
    });
    return () => unsub();
  }, [authToken]);

  // Check admin auth bootstrap/login state on mount
  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      const urls = ['/api/admin/auth/status', '/api/admin/index.php?route=auth/status'];
      for (const url of urls) {
        try {
          const r = await fetch(url, { cache: 'no-store' });
          const ct = r.headers.get('content-type') || '';
          if (!r.ok || !ct.includes('application/json')) continue;
          const data = await r.json();
          if (!active) return;
          setAuthStatus({
            checked: true,
            initialized: Boolean(data.initialized),
            envPasswordConfigured: Boolean(data.envPasswordConfigured)
          });
          return;
        } catch {
          // try next fallback
        }
      }
      if (!active) return;
      setAuthStatus({ checked: true, initialized: true, envPasswordConfigured: false });
    };
    void fetchStatus();
    return () => {
      active = false;
    };
  }, []);

  const fetchDashboard = useCallback(async (token: string) => {
    setLoadingDashboard(true);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        setAuthToken(null);
        return;
      }
      const data = (await res.json().catch(() => null)) as AdminDashboardData | null;
      if (res.ok && data) {
        // Never overwrite live Firestore slices with stale container-local store.json
        const cs = cloudSlicesRef.current;
        setDashboard({
          ...data,
          products:
            cloudInitializedRef.current && latestCloudProductsRef.current !== null
              ? latestCloudProductsRef.current
              : data.products,
          collections:
            cloudCollectionsInitRef.current && latestCloudCollectionsRef.current !== null
              ? latestCloudCollectionsRef.current
              : data.collections,
          banners: cs.banners ?? data.banners,
          menus: cs.menus ?? data.menus,
          promoBarItems: cs.marketing?.promoBarItems ?? data.promoBarItems,
          promos: cs.marketing?.promos ?? data.promos,
          autoBundles: cs.marketing?.autoBundles ?? data.autoBundles,
          preferences: cs.preferences ? { ...data.preferences, ...cs.preferences } : data.preferences,
          settings: cs.settings
            ? {
                ...data.settings,
                ...cs.settings,
                countdown: {
                  ...data.settings.countdown,
                  ...(cs.settings.countdown || {})
                },
                shippingMethods:
                  Array.isArray(cs.settings.shippingMethods) &&
                  cs.settings.shippingMethods.length > 0
                    ? cs.settings.shippingMethods
                    : data.settings.shippingMethods
              }
            : data.settings
        });
      }
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    if (authToken) {
      void fetchDashboard(authToken);
    }
  }, [authToken, fetchDashboard]);

  // Live polling every 4 seconds for Live View map, Orders, Abandoned Checkouts & Discount counts
  useEffect(() => {
    if (!authToken) return;
    const poll = async () => {
      try {
        const res = await fetch('/api/admin/live-analytics', {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        if (!res.ok) return;
        const data = await res.json();
        const hasCloudMarketing = Boolean(cloudSlicesRef.current.marketing);
        setDashboard((prev) =>
          prev
            ? {
                ...prev,
                analytics: data.analytics || prev.analytics,
                orders: Array.isArray(data.orders) ? data.orders : prev.orders,
                customers: Array.isArray(data.customers) ? data.customers : prev.customers,
                abandonedCheckouts: Array.isArray(data.abandonedCheckouts)
                  ? data.abandonedCheckouts
                  : prev.abandonedCheckouts,
                promos:
                  !hasCloudMarketing && Array.isArray(data.promos) ? data.promos : prev.promos,
                autoBundles:
                  !hasCloudMarketing && Array.isArray(data.autoBundles)
                    ? data.autoBundles
                    : prev.autoBundles
              }
            : prev
        );
      } catch {
        // silent retry on next interval
      }
    };
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void poll();
      }
    }, 20000);
    return () => window.clearInterval(id);
  }, [authToken]);

  // Ctrl+K / Cmd+K shortcut for Shopify command search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` }
      }).catch(() => undefined);
    }
    setAuthToken(null);
    setDashboard(null);
  };

  if (!authStatus.checked) {
    return (
      <div className="min-h-screen bg-[#f1f1f1] flex items-center justify-center text-xs text-[#616161]">
        Loading Store Admin...
      </div>
    );
  }

  if (!authToken) {
    return (
      <AdminAuthGate
        initialized={authStatus.initialized}
        envPasswordConfigured={authStatus.envPasswordConfigured}
        onAuthenticated={(tok) => {
          setAuthStatus((prev) => ({ ...prev, initialized: true }));
          setAuthToken(tok);
        }}
        onExitToStore={onExitToStore}
      />
    );
  }

  if (!dashboard || loadingDashboard) {
    return (
      <div className="min-h-screen bg-[#f1f1f1] flex items-center justify-center text-xs text-[#616161]">
        Loading store workspace...
      </div>
    );
  }

  const unfulfilledCount = dashboard.orders.filter(
    (o) => !o.isDraft && o.status !== 'Delivered' && o.status !== 'Cancelled'
  ).length;
  const draftOrdersCount = dashboard.orders.filter((o) => Boolean(o.isDraft)).length;
  const abandonedOpenCount = (dashboard.abandonedCheckouts || []).filter(
    (c) => c.recoveryStatus === 'not_recovered'
  ).length;

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning!' : hour < 17 ? 'Good afternoon!' : 'Good evening!';

  const quickNavItems: Array<{ label: string; hint: string; target: AdminSection }> = [
    { label: 'Upload / Manage Products', hint: `${dashboard.products.length} items`, target: 'products' },
    { label: 'Collections (Add / Delete)', hint: `${(dashboard.collections || []).length} collections`, target: 'collections' },
    { label: 'Inventory Stock Levels', hint: 'Quick bulk edit', target: 'inventory' },
    { label: 'Cashfree Payment Gateway', hint: dashboard.cashfree.configured ? dashboard.cashfree.mode : 'Setup', target: 'settings' },
    { label: 'Shipping & Delivery Rates', hint: 'Economy & Express', target: 'settings' },
    { label: 'Orders & Fulfillment', hint: `${unfulfilledCount} pending`, target: 'orders' },
    { label: 'Draft Orders', hint: `${draftOrdersCount} drafts`, target: 'drafts' },
    { label: 'Abandoned Checkouts', hint: `${abandonedOpenCount} incomplete`, target: 'abandoned' },
    { label: 'Customers Directory', hint: `${dashboard.customers.length} buyers`, target: 'customers' },
    { label: 'Discounts & Auto Bundles', hint: 'Buy 2 Get 1, Codes', target: 'discounts' },
    { label: 'Essential Countdown & Promo Bar', hint: 'Summer Sale timer', target: 'countdown' },
    { label: 'Facebook & Google Pixels (CAPI)', hint: `${(dashboard.pixels?.facebook?.filter((p) => p.enabled).length || 0) + (dashboard.pixels?.google?.filter((g) => g.enabled).length || 0)} active pixels`, target: 'pixels' },
    { label: 'Hero Banners & Online Store', hint: 'Desktop + Mobile slides', target: 'online_store' },
    { label: 'Store Preferences & SEO', hint: 'Private mode, SEO image', target: 'preferences' },
    { label: 'Navigation Menus', hint: 'Header & Footer links', target: 'menus' },
    { label: 'Media Files Library', hint: `${dashboard.uploadedFiles.length} uploads`, target: 'files' },
    { label: 'Live View Analytics', hint: `${dashboard.analytics.visitorsRightNow} active`, target: 'live_view' }
  ];

  const filteredCommands = commandQuery.trim()
    ? quickNavItems.filter(
        (c) =>
          c.label.toLowerCase().includes(commandQuery.toLowerCase()) ||
          c.hint.toLowerCase().includes(commandQuery.toLowerCase())
      )
    : quickNavItems;

  const goSection = (next: AdminSection) => {
    setSection(next);
    setMobileSidebarOpen(false);
    setCommandOpen(false);
    setCommandQuery('');
  };

  const navBtnClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-[#303030] text-white'
        : 'text-[#d4d4d4] hover:bg-[#242424] hover:text-white'
    }`;

  const subBtnClass = (active: boolean) =>
    `w-full text-left pl-8 pr-2.5 py-1 rounded-lg text-[12.5px] transition-colors cursor-pointer ${
      active ? 'bg-[#303030] text-white font-medium' : 'text-[#a3a3a3] hover:text-white'
    }`;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#1a1a1a] text-white select-none">
      {/* Top Store Bag Icon + Exit to Store */}
      <div className="px-3 h-13 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => goSection('home')}
          className="flex items-center gap-2 cursor-pointer"
        >
          <img
            src={
              !dashboard.settings.logoUrl || dashboard.settings.logoUrl === BRAND_LOGO
                ? BRAND_LOGO_LIGHT
                : dashboard.settings.logoUrl
            }
            alt={dashboard.settings.storeName || 'Blizzet'}
            className="h-8 w-auto object-contain bg-transparent shrink-0"
          />
          <span className="text-sm font-semibold tracking-tight text-white">
            {dashboard.settings.storeName}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onStoreDataChanged();
            onExitToStore();
          }}
          title="View live storefront"
          className="p-1.5 rounded-lg text-[#a3a3a3] hover:text-white hover:bg-[#2b2b2b] cursor-pointer"
        >
          <ExternalLink className="w-4 h-4" />
        </button>
      </div>

      {/* Search Ctrl+K Trigger */}
      <div className="px-3 pt-3 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="w-full h-8 px-2.5 rounded-lg bg-[#2a2a2a] border border-white/10 hover:border-white/20 flex items-center justify-between text-xs text-[#a3a3a3] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#1a1a1a] text-[10px] font-mono text-[#8a8a8a]">
            Ctrl K
          </span>
        </button>
      </div>

      {/* Primary Sidebar Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5">
        <button type="button" onClick={() => goSection('home')} className={navBtnClass(section === 'home')}>
          <span className="flex items-center gap-2.5">
            <Home className="w-4 h-4" />
            <span>Home</span>
          </span>
        </button>

        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => goSection('orders')}
            className={navBtnClass(
              section === 'orders' || section === 'drafts' || section === 'abandoned'
            )}
          >
            <span className="flex items-center gap-2.5">
              <Inbox className="w-4 h-4" />
              <span>Orders</span>
            </span>
            {unfulfilledCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#303030] text-[11px] font-mono tabular-nums text-[#e5e5e5]">
                {unfulfilledCount}
              </span>
            )}
          </button>
          {(section === 'orders' || section === 'drafts' || section === 'abandoned') && (
            <div className="space-y-0.5 pb-1">
              <button
                type="button"
                onClick={() => goSection('drafts')}
                className={subBtnClass(section === 'drafts')}
              >
                Drafts {draftOrdersCount > 0 ? `(${draftOrdersCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => goSection('abandoned')}
                className={subBtnClass(section === 'abandoned')}
              >
                Abandoned checkouts {abandonedOpenCount > 0 ? `(${abandonedOpenCount})` : ''}
              </button>
            </div>
          )}
        </div>

        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => goSection('products')}
            className={navBtnClass(
              section === 'products' || section === 'collections' || section === 'inventory'
            )}
          >
            <span className="flex items-center gap-2.5">
              <Tag className="w-4 h-4" />
              <span>Products</span>
            </span>
          </button>
          {(section === 'products' || section === 'collections' || section === 'inventory') && (
            <div className="space-y-0.5 pb-1">
              <button
                type="button"
                onClick={() => goSection('products')}
                className={subBtnClass(section === 'products')}
              >
                All products
              </button>
              <button
                type="button"
                onClick={() => goSection('collections')}
                className={subBtnClass(section === 'collections')}
              >
                Collections
              </button>
              <button
                type="button"
                onClick={() => goSection('inventory')}
                className={subBtnClass(section === 'inventory')}
              >
                Inventory
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => goSection('customers')}
          className={navBtnClass(section === 'customers')}
        >
          <span className="flex items-center gap-2.5">
            <Users className="w-4 h-4" />
            <span>Customers</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => goSection('discounts')}
          className={navBtnClass(section === 'discounts')}
        >
          <span className="flex items-center gap-2.5">
            <Percent className="w-4 h-4" />
            <span>Discounts</span>
          </span>
        </button>

        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => goSection('menus')}
            className={navBtnClass(section === 'menus' || section === 'files')}
          >
            <span className="flex items-center gap-2.5">
              <FileText className="w-4 h-4" />
              <span>Content</span>
            </span>
          </button>
          {(section === 'menus' || section === 'files') && (
            <div className="space-y-0.5 pb-1">
              <button
                type="button"
                onClick={() => goSection('menus')}
                className={subBtnClass(section === 'menus')}
              >
                Menus
              </button>
              <button
                type="button"
                onClick={() => goSection('files')}
                className={subBtnClass(section === 'files')}
              >
                Files
              </button>
            </div>
          )}
        </div>

        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => goSection('live_view')}
            className={navBtnClass(section === 'live_view' || section === 'reports')}
          >
            <span className="flex items-center gap-2.5">
              <BarChart3 className="w-4 h-4" />
              <span>Analytics</span>
            </span>
          </button>
          {(section === 'live_view' || section === 'reports') && (
            <div className="space-y-0.5 pb-1">
              <button
                type="button"
                onClick={() => goSection('reports')}
                className={subBtnClass(section === 'reports')}
              >
                Reports
              </button>
              <button
                type="button"
                onClick={() => goSection('live_view')}
                className={subBtnClass(section === 'live_view')}
              >
                Live View
              </button>
            </div>
          )}
        </div>

        <div className="pt-3 pb-1 px-2.5 text-[11px] font-semibold text-[#8a8a8a]">
          Sales channels
        </div>
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => goSection('online_store')}
            className={navBtnClass(section === 'online_store' || section === 'preferences')}
          >
            <span className="flex items-center gap-2.5">
              <Store className="w-4 h-4" />
              <span>Online Store</span>
            </span>
          </button>
          {(section === 'online_store' || section === 'preferences') && (
            <div className="space-y-0.5 pb-1">
              <button
                type="button"
                onClick={() => goSection('online_store')}
                className={subBtnClass(section === 'online_store')}
              >
                Themes & Banners
              </button>
              <button
                type="button"
                onClick={() => goSection('preferences')}
                className={subBtnClass(section === 'preferences')}
              >
                Preferences
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => goSection('domains')}
          className={navBtnClass(section === 'domains')}
        >
          <span className="flex items-center gap-2.5">
            <Globe className="w-4 h-4" />
            <span>Domains</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => goSection('policies')}
          className={navBtnClass(section === 'policies')}
        >
          <span className="flex items-center gap-2.5">
            <FileText className="w-4 h-4" />
            <span>Policies</span>
          </span>
        </button>

        <a
          href="/downloads"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 flex items-center justify-between transition-colors border border-emerald-200/70"
        >
          <span className="flex items-center gap-2">
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Hostinger Deploy</span>
          </span>
          <span className="text-[10px] font-bold bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded">
            Zip
          </span>
        </a>

        <div className="pt-3 pb-1 px-2.5 text-[11px] font-semibold text-[#8a8a8a]">Apps</div>
        <button
          type="button"
          onClick={() => goSection('countdown')}
          className={navBtnClass(section === 'countdown')}
        >
          <span className="flex items-center gap-2.5">
            <Timer className="w-4 h-4" />
            <span>Essential Countdown</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => goSection('pixels')}
          className={navBtnClass(section === 'pixels')}
        >
          <span className="flex items-center gap-2.5">
            <Activity className="w-4 h-4" />
            <span>FB &amp; Google Pixels</span>
          </span>
          {(dashboard.pixels?.facebook?.length || 0) + (dashboard.pixels?.google?.length || 0) > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#303030] text-[11px] font-mono tabular-nums text-[#e5e5e5]">
              {(dashboard.pixels?.facebook?.filter((p) => p.enabled).length || 0) +
                (dashboard.pixels?.google?.filter((g) => g.enabled).length || 0)}
            </span>
          )}
        </button>
      </nav>

      {/* Bottom Settings & Store Badge */}
      <div className="p-2.5 border-t border-white/10 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => goSection('settings')}
          className={navBtnClass(section === 'settings')}
        >
          <span className="flex items-center gap-2.5">
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </span>
        </button>

        <div className="px-2.5 py-2 flex items-center justify-between gap-2 rounded-lg bg-[#242424]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-md bg-[#95bf47] text-[#1a1a1a] font-extrabold text-[10px] flex items-center justify-center shrink-0">
              KZ
            </span>
            <span className="text-xs font-semibold text-white truncate">
              {dashboard.settings.storeName}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out of Admin"
            className="p-1 text-[#a3a3a3] hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f1f1f1] text-[#1a1a1a] flex font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-[240px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/50"
          />
          <aside className="relative w-[250px] h-full z-10">{sidebarContent}</aside>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="relative z-10 m-3 p-2 h-9 w-9 rounded-full bg-white text-[#1a1a1a]"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="md:hidden h-13 px-4 bg-[#1a1a1a] text-white flex items-center justify-between sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="p-1.5 -ml-1 rounded-lg hover:bg-[#303030] cursor-pointer"
            aria-label="Open admin menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-semibold">{dashboard.settings.storeName} Admin</span>
          <button
            type="button"
            onClick={() => {
              onStoreDataChanged();
              onExitToStore();
            }}
            className="text-xs font-medium text-[#95bf47] flex items-center gap-1 cursor-pointer"
          >
            <span>Store</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </header>

        <main
          className={`flex-1 ${
            section === 'home' ? 'bg-white' : 'bg-[#f1f1f1]'
          } p-4 sm:p-6 lg:p-8`}
        >
          {/* All-Platform Firebase Cloud Sync Status Bar */}
          <div className="mb-4 rounded-xl border border-[#e3e3e3] bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              {cloudAdminActive ? (
                cloudSyncState === 'syncing' ? (
                  <RefreshCw className="w-4 h-4 text-[#2563eb] animate-spin shrink-0" />
                ) : cloudSyncState === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                )
              ) : (
                <CloudOff className="w-4 h-4 text-[#d97706] shrink-0" />
              )}
              <div className="min-w-0">
                <span className="font-semibold text-[#1a1a1a]">
                  {cloudAdminActive
                    ? 'All-Platform Cloud Sync Active'
                    : 'Cloud Sync Disconnected'}
                </span>
                <span className="text-[#616161] ml-2">
                  {cloudMessage
                    ? cloudMessage
                    : cloudAdminActive
                      ? cloudInitialized
                        ? `Preview, Shared App & Live synced (${cloudProductCount ?? dashboard.products.length} products)`
                        : 'Click "Push Local → Cloud" once to sync your imported products everywhere.'
                      : 'Sign in with Google to sync changes across Preview, Shared App & Live.'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {cloudAdminActive ? (
                <>
                  <button
                    type="button"
                    disabled={cloudSyncState === 'syncing'}
                    onClick={() => void handlePushAllToCloud()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] disabled:opacity-60 text-white font-semibold cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Push Local → Cloud ({dashboard.products.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutCloudAdmin()}
                    title="Disconnect Google Cloud Sync"
                    className="px-2.5 py-1.5 rounded-lg border border-[#d4d4d4] hover:bg-[#f7f7f7] text-[#303030] font-medium cursor-pointer"
                  >
                    Disconnect
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!cloudReady}
                  onClick={() => void handleConnectCloud()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white font-semibold cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>{cloudUser ? 'Switch Google Account' : 'Connect Google Cloud'}</span>
                </button>
              )}
            </div>
          </div>

          {/* ==================== SHOPIFY HOME VIEW ==================== */}
          {section === 'home' && (
            <div className="max-w-5xl mx-auto space-y-8">
              {/* Top Metric Strip matching screenshot 1 */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#efefef] text-xs">
                <div className="font-medium text-[#616161]">Today · All channels</div>

                <div className="flex flex-wrap items-center gap-6 sm:gap-9">
                  <div>
                    <div className="text-[#616161]">Sessions</div>
                    <div className="font-semibold font-mono tabular-nums text-sm text-[#1a1a1a] mt-0.5">
                      {dashboard.analytics.sessionsToday}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#616161]">Total sales</div>
                    <div className="font-semibold font-mono tabular-nums text-sm text-[#1a1a1a] mt-0.5">
                      ₹{dashboard.analytics.totalSales.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#616161]">Orders</div>
                    <div className="font-semibold font-mono tabular-nums text-sm text-[#1a1a1a] mt-0.5">
                      {dashboard.analytics.ordersCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#616161]">Conversion rate</div>
                    <div className="font-semibold font-mono tabular-nums text-sm text-[#1a1a1a] mt-0.5">
                      {dashboard.analytics.conversionRate}%
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => goSection('live_view')}
                  className="text-xs font-medium text-[#303030] hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Live visitors</span>
                  <span className="font-mono font-bold tabular-nums">
                    {dashboard.analytics.visitorsRightNow}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-[#16a34a]" />
                </button>
              </div>

              {/* Greeting + Quick Command Input */}
              <div className="max-w-2xl mx-auto text-center space-y-5 pt-4">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1a1a1a] text-balance">
                  {greeting}
                  <br />
                  Let&apos;s continue growing your business.
                </h1>

                <div className="bg-white border border-[#e3e3e3] rounded-2xl shadow-sm p-3 text-left">
                  <div className="flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#8a8a8a] shrink-0" />
                    <input
                      type="text"
                      value={commandQuery}
                      onChange={(e) => setCommandQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && filteredCommands[0]) {
                          goSection(filteredCommands[0].target);
                        }
                      }}
                      placeholder="Quick jump: type product, Cashfree, shipping, banner, menu, or order..."
                      className="w-full text-sm text-[#1a1a1a] placeholder:text-[#8a8a8a] focus:outline-none"
                    />
                  </div>
                  {commandQuery.trim() && (
                    <div className="mt-2 pt-2 border-t border-[#efefef] flex flex-wrap gap-1.5">
                      {filteredCommands.slice(0, 5).map((cmd) => (
                        <button
                          key={cmd.label}
                          type="button"
                          onClick={() => goSection(cmd.target)}
                          className="px-2.5 py-1 rounded-lg bg-[#f4f4f4] hover:bg-[#e5e5e5] text-xs font-medium text-[#1a1a1a] cursor-pointer"
                        >
                          {cmd.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => goSection('orders')}
                    className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-[#e3e3e3] hover:bg-[#fafafa] text-xs font-medium text-[#1a1a1a] shadow-2xs cursor-pointer"
                  >
                    <span>Fulfill orders</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-[#f1f1f1] font-mono tabular-nums font-semibold">
                      {unfulfilledCount}
                    </span>
                  </button>
                </div>
              </div>

              {/* Action Cards Grid matching screenshot 1 */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="h-24 rounded-xl bg-gradient-to-br from-[#fff7ed] to-[#fef3c7] border border-[#fde68a] flex items-center justify-center">
                      <Package className="w-9 h-9 text-[#d97706]" />
                    </div>
                    <div className="text-xs text-[#616161] pt-1">
                      {dashboard.products.length} catalog products
                    </div>
                    <h3 className="text-sm font-semibold text-[#1a1a1a]">
                      Upload or update kids products
                    </h3>
                    <p className="text-xs text-[#616161] leading-relaxed">
                      Add new outfits, upload product photos, edit sizes, colors, prices & stock.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goSection('products')}
                    className="self-start px-3.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold text-[#1a1a1a] cursor-pointer"
                  >
                    Manage products
                  </button>
                </div>

                <div className="bg-[#111111] text-white border border-[#262626] rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="h-24 rounded-xl bg-gradient-to-br from-[#1f2937] to-[#0f172a] border border-white/10 flex flex-col items-center justify-center gap-1">
                      <CreditCard className="w-8 h-8 text-[#95bf47]" />
                      <span className="text-[11px] font-mono uppercase text-[#95bf47]">
                        {dashboard.cashfree.configured
                          ? `${dashboard.cashfree.mode} active`
                          : 'Needs keys'}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white pt-1">
                      Cashfree Payment Gateway
                    </h3>
                    <p className="text-xs text-[#a3a3a3] leading-relaxed">
                      Switch between Sandbox and Production mode, update App ID / Secret Key & test live checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goSection('settings')}
                    className="self-start px-3.5 py-1.5 rounded-lg bg-white text-[#1a1a1a] hover:bg-[#e5e5e5] text-xs font-semibold cursor-pointer"
                  >
                    Configure Cashfree
                  </button>
                </div>

                <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="h-24 rounded-xl bg-gradient-to-br from-[#eff6ff] to-[#e0f2fe] border border-[#bfdbfe] flex items-center justify-center">
                      <Truck className="w-9 h-9 text-[#2563eb]" />
                    </div>
                    <div className="text-xs text-[#616161] pt-1">
                      {dashboard.settings.shippingMethods.length} active delivery options
                    </div>
                    <h3 className="text-sm font-semibold text-[#1a1a1a]">
                      Customize shipping & delivery
                    </h3>
                    <p className="text-xs text-[#616161] leading-relaxed">
                      Edit Economy (FREE) & Express (₹60) shipping titles, delivery days, or prices.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goSection('settings')}
                    className="self-start px-3.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold text-[#1a1a1a] cursor-pointer"
                  >
                    Edit shipping rates
                  </button>
                </div>

                <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#db2777]">
                      <Percent className="w-4 h-4" />
                      <span>Auto Bundle Deals</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#1a1a1a]">
                      Discounts & Promo Codes
                    </h3>
                    <p className="text-xs text-[#616161] leading-relaxed">
                      Control Buy 2 Get 1, Buy 3 Get 2, Buy 5 Get 3 bundles and coupon codes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goSection('discounts')}
                    className="self-start inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
                  >
                    <span>Open discounts</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#ea580c]">
                      <Timer className="w-4 h-4" />
                      <span>Essential Countdown</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#1a1a1a]">
                      Summer Sale Timer & Top Bar
                    </h3>
                    <p className="text-xs text-[#616161] leading-relaxed">
                      Update the Summer Sale countdown text, timer duration, and scrolling announcements.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goSection('countdown')}
                    className="self-start inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
                  >
                    <span>Customize timer</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#0d9488]">
                      <ImageIcon className="w-4 h-4" />
                      <span>Online Store Design</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#1a1a1a]">
                      Hero Banners & Menus
                    </h3>
                    <p className="text-xs text-[#616161] leading-relaxed">
                      Change Desktop (1433×672) and Mobile (500×600) banners or edit navigation menus.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goSection('online_store')}
                    className="self-start inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
                  >
                    <span>Customize banners</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#2563eb]">
                      <Activity className="w-4 h-4" />
                      <span>Multi-Pixel + CAPI</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#1a1a1a]">
                      Facebook &amp; Google Pixels
                    </h3>
                    <p className="text-xs text-[#616161] leading-relaxed">
                      Add multiple Meta Pixels (with CAPI) and Google GA4 / Ads tags with server-verified Purchase tracking.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goSection('pixels')}
                    className="self-start inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
                  >
                    <span>Manage pixels</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==================== PRODUCTS & INVENTORY ==================== */}
          {(section === 'products' || section === 'inventory') && (
            <AdminProductsView
              products={dashboard.products}
              uploadedFiles={dashboard.uploadedFiles}
              mode={section === 'inventory' ? 'inventory' : 'products'}
              authToken={authToken}
              cloudAdminActive={cloudAdminActive}
              onProductsChanged={(nextProducts: Product[]) => {
                setDashboard((prev) => (prev ? { ...prev, products: nextProducts } : prev));
                if (cloudAdminActive) {
                  latestCloudProductsRef.current = nextProducts;
                  setCloudProductCount(nextProducts.length);
                  setCloudInitialized(true);
                  cloudInitializedRef.current = true;
                  setCloudSyncState('synced');
                  setCloudMessage('Products synced live across Preview, Shared App & Live.');
                } else {
                  setCloudSyncState('error');
                  setCloudMessage(
                    `Local saved. Connect Google (${ADMIN_EMAIL}) above to sync products everywhere.`
                  );
                }
                onStoreDataChanged();
              }}
              onFileUploaded={(file: UploadedFileRecord) => {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, uploadedFiles: [file, ...prev.uploadedFiles] }
                    : prev
                );
              }}
            />
          )}

          {/* ==================== COLLECTIONS ==================== */}
          {section === 'collections' && (
            <AdminCollectionsView
              collections={dashboard.collections || []}
              products={dashboard.products}
              authToken={authToken}
              cloudAdminActive={cloudAdminActive}
              onCollectionsChanged={(nextCollections: StoreCollection[]) => {
                setDashboard((prev) =>
                  prev ? { ...prev, collections: nextCollections } : prev
                );
                if (cloudAdminActive) {
                  latestCloudCollectionsRef.current = nextCollections;
                  cloudCollectionsInitRef.current = true;
                  setCloudSyncState('synced');
                  setCloudMessage('Collections synced live across Preview, Shared App & Live.');
                } else {
                  setCloudSyncState('error');
                  setCloudMessage(
                    `Local saved. Connect Google (${ADMIN_EMAIL}) above to sync collections everywhere.`
                  );
                }
                onStoreDataChanged();
              }}
              onFileUploaded={(file: UploadedFileRecord) => {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, uploadedFiles: [file, ...prev.uploadedFiles] }
                    : prev
                );
              }}
            />
          )}

          {/* ==================== ORDERS, DRAFTS, ABANDONED & CUSTOMERS ==================== */}
          {(section === 'orders' ||
            section === 'drafts' ||
            section === 'abandoned' ||
            section === 'customers') && (
            <AdminOrdersCustomersView
              mode={section}
              orders={dashboard.orders}
              abandonedCheckouts={dashboard.abandonedCheckouts || []}
              customers={dashboard.customers}
              products={dashboard.products}
              authToken={authToken}
              onOrdersUpdated={(nextOrders: Order[], nextCustomers) => {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        orders: nextOrders,
                        customers: nextCustomers || prev.customers
                      }
                    : prev
                );
              }}
              onAbandonedUpdated={(nextAbandoned) => {
                setDashboard((prev) =>
                  prev ? { ...prev, abandonedCheckouts: nextAbandoned } : prev
                );
              }}
            />
          )}

          {/* ==================== ANALYTICS: LIVE VIEW & REPORTS ==================== */}
          {(section === 'live_view' || section === 'reports') && (
            <AdminAnalyticsView
              analytics={dashboard.analytics}
              orders={dashboard.orders}
              products={dashboard.products}
              initialTab={section === 'reports' ? 'reports' : 'live'}
            />
          )}

          {/* ==================== CONTENT: MENUS & FILES ==================== */}
          {(section === 'menus' || section === 'files') && (
            <AdminContentView
              menus={dashboard.menus}
              uploadedFiles={dashboard.uploadedFiles}
              initialTab={section === 'files' ? 'files' : 'menus'}
              authToken={authToken}
              onMenusChanged={(nextMenus: StoreMenu[]) => {
                cloudSlicesRef.current.menus = nextMenus;
                setDashboard((prev) => (prev ? { ...prev, menus: nextMenus } : prev));
                void pushSlice('Menus', () => syncMenusToCloud(nextMenus));
                onStoreDataChanged();
              }}
              onFilesChanged={(nextFiles: UploadedFileRecord[]) => {
                setDashboard((prev) =>
                  prev ? { ...prev, uploadedFiles: nextFiles } : prev
                );
              }}
            />
          )}

          {/* ==================== DISCOUNTS, COUNTDOWN, ONLINE STORE & PREFERENCES ==================== */}
          {(section === 'discounts' ||
            section === 'countdown' ||
            section === 'online_store' ||
            section === 'preferences') && (
            <AdminMarketingStoreView
              mode={section}
              banners={dashboard.banners}
              promos={dashboard.promos}
              autoBundles={dashboard.autoBundles}
              promoBarItems={dashboard.promoBarItems}
              settings={dashboard.settings}
              preferences={
                dashboard.preferences || {
                  privateMode: false,
                  b2bOnly: false,
                  socialImage: '',
                  seoTitle: '',
                  seoDescription: '',
                  autoHreflang: true,
                  autoRedirectRegion: true,
                  autoRedirectLanguage: false
                }
              }
              authToken={authToken}
              cloudAdminActive={cloudAdminActive}
              onMarketingUpdated={(payload) => {
                cloudSlicesRef.current.marketing = {
                  promoBarItems: payload.promoBarItems,
                  promos: payload.promos,
                  autoBundles: payload.autoBundles
                };
                cloudSlicesRef.current.settings = payload.settings;
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        promos: payload.promos,
                        autoBundles: payload.autoBundles,
                        promoBarItems: payload.promoBarItems,
                        settings: payload.settings
                      }
                    : prev
                );
                void pushSlice('Discounts & Timer', async () => {
                  await syncMarketingToCloud({
                    promoBarItems: payload.promoBarItems,
                    promos: payload.promos,
                    autoBundles: payload.autoBundles
                  });
                  await syncSettingsToCloud(payload.settings);
                });
                onStoreDataChanged();
              }}
              onPreferencesUpdated={(nextPrefs) => {
                cloudSlicesRef.current.preferences = nextPrefs;
                setDashboard((prev) =>
                  prev ? { ...prev, preferences: nextPrefs } : prev
                );
                void pushSlice('Preferences & SEO', () => syncPreferencesToCloud(nextPrefs));
                onStoreDataChanged();
              }}
              onBannersUpdated={(nextBanners: BannerSlide[]) => {
                cloudSlicesRef.current.banners = nextBanners;
                setDashboard((prev) =>
                  prev ? { ...prev, banners: nextBanners } : prev
                );
                void pushSlice('Banners', () => syncBannersToCloud(nextBanners));
                onStoreDataChanged();
              }}
              onFileUploaded={(file: UploadedFileRecord) => {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, uploadedFiles: [file, ...prev.uploadedFiles] }
                    : prev
                );
              }}
              onViewStore={() => {
                onStoreDataChanged();
                onExitToStore();
              }}
            />
          )}

          {/* ==================== APPS: FACEBOOK & GOOGLE PIXELS ==================== */}
          {section === 'pixels' && (
            <AdminPixelsView
              pixels={dashboard.pixels || { facebook: [], google: [], logs: [] }}
              authToken={authToken}
              onPixelsChanged={(nextPixels) => {
                setDashboard((prev) => (prev ? { ...prev, pixels: nextPixels } : prev));
                void pushSlice('Pixels', () =>
                  syncPublicPixelsToCloud({
                    facebook: nextPixels.facebook || [],
                    google: nextPixels.google || []
                  })
                );
                onStoreDataChanged();
              }}
            />
          )}

          {/* ==================== DOMAINS ==================== */}
          {section === 'domains' && (
            <AdminDomainsView
              domains={dashboard.settings.domains || []}
              authToken={authToken}
              onDomainsChanged={(nextDomains) => {
                setDashboard((prev) => {
                  if (!prev) return prev;
                  const nextSettings = { ...prev.settings, domains: nextDomains };
                  cloudSlicesRef.current.settings = nextSettings;
                  void pushSlice('Domains', () => syncSettingsToCloud(nextSettings));
                  return { ...prev, settings: nextSettings };
                });
                onStoreDataChanged();
              }}
            />
          )}

          {/* ==================== POLICIES ==================== */}
          {section === 'policies' && (
            <AdminPoliciesView
              policies={
                dashboard.settings.policies || {
                  returnPolicy: '',
                  privacyPolicy: '',
                  termsOfService: '',
                  shippingPolicy: '',
                  contactInfo: '',
                  legalNotice: '',
                  returnRules: ''
                }
              }
              authToken={authToken}
              onPoliciesChanged={(nextPolicies) => {
                setDashboard((prev) => {
                  if (!prev) return prev;
                  const nextSettings = { ...prev.settings, policies: nextPolicies };
                  cloudSlicesRef.current.settings = nextSettings;
                  void pushSlice('Policies', () => syncSettingsToCloud(nextSettings));
                  return { ...prev, settings: nextSettings };
                });
                onStoreDataChanged();
              }}
            />
          )}

          {/* ==================== SETTINGS: CASHFREE, SHIPPING, SECURITY ==================== */}
          {section === 'settings' && (
            <AdminSettingsView
              cashfree={dashboard.cashfree}
              settings={dashboard.settings}
              authToken={authToken}
              onCashfreeUpdated={(nextCf) => {
                setDashboard((prev) => (prev ? { ...prev, cashfree: nextCf } : prev));
              }}
              onSettingsUpdated={(nextSettings) => {
                cloudSlicesRef.current.settings = nextSettings;
                setDashboard((prev) => (prev ? { ...prev, settings: nextSettings } : prev));
                void pushSlice('Settings', () => syncSettingsToCloud(nextSettings));
                onStoreDataChanged();
              }}
              onFileUploaded={(file: UploadedFileRecord) => {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, uploadedFiles: [file, ...prev.uploadedFiles] }
                    : prev
                );
              }}
            />
          )}
        </main>
      </div>

      {/* Ctrl+K Command Palette Modal */}
      {commandOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
          <div
            onClick={() => setCommandOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-2xs"
          />
          <div className="relative z-10 w-full max-w-lg bg-white border border-[#e3e3e3] rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-3 border-b border-[#efefef] flex items-center gap-2.5">
              <Search className="w-4 h-4 text-[#616161]" />
              <input
                type="text"
                autoFocus
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder="Jump to Products, Orders, Cashfree, Shipping, Live View..."
                className="flex-1 text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="text-xs px-2 py-0.5 rounded bg-[#f3f3f3] text-[#616161] cursor-pointer"
              >
                Esc
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#f5f5f5]">
              {filteredCommands.map((cmd) => (
                <button
                  key={cmd.label}
                  type="button"
                  onClick={() => goSection(cmd.target)}
                  className="w-full px-4 py-2.5 text-left flex items-center justify-between hover:bg-[#f7f7f7] text-xs cursor-pointer"
                >
                  <span className="font-semibold text-[#1a1a1a]">{cmd.label}</span>
                  <span className="text-[#616161]">{cmd.hint}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
