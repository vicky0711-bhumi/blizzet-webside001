import type {
  PixelPageMode,
  PublicFacebookPixel,
  PublicGooglePixel,
  PublicPixelsConfig,
  StorePageType
} from '../types';

export type PixelEventName =
  | 'PageView'
  | 'ViewContent'
  | 'Search'
  | 'AddToWishlist'
  | 'AddToCart'
  | 'InitiateCheckout'
  | 'AddPaymentInfo'
  | 'Purchase';

export interface PixelContentItem {
  id: string;
  name: string;
  category?: string;
  variant?: string;
  price: number;
  quantity: number;
}

export interface PixelUserContext {
  email?: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

export interface PixelTrackPayload {
  pageType: StorePageType;
  value?: number;
  currency?: string;
  orderId?: string;
  searchQuery?: string;
  items?: PixelContentItem[];
  user?: PixelUserContext;
  eventIdOverride?: string;
  skipServerMirror?: boolean;
}

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    _fbq?: unknown;
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let activeConfig: PublicPixelsConfig = { facebook: [], google: [] };
let hasSyncedConfig = false;
const preSyncQueue: Array<{ eventName: PixelEventName; payload: PixelTrackPayload }> = [];
let fbScriptInjected = false;
let gtagScriptInjected = false;
const initializedFbPixelIds = new Set<string>();
const initializedGoogleIds = new Set<string>();

function readCookie(name: string): string {
  try {
    const prefix = `${name}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
  } catch {
    // ignore cookie errors
  }
  return '';
}

function writeCookie(name: string, value: string, days = 90): void {
  try {
    const expires = new Date(Date.now() + days * 86400000).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

export function getOrCreateFbp(): string {
  const existing = readCookie('_fbp');
  if (existing) return existing;
  const randomDigits = String(Math.floor(1000000000 + Math.random() * 9000000000));
  const fbp = `fb.1.${Date.now()}.${randomDigits}`;
  writeCookie('_fbp', fbp, 90);
  return fbp;
}

export function getOrCaptureFbc(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fbclid = (params.get('fbclid') || '').trim();
    if (fbclid && fbclid.length <= 200) {
      const fbc = `fb.1.${Date.now()}.${fbclid}`;
      writeCookie('_fbc', fbc, 90);
      try {
        sessionStorage.setItem('kz_fbc', fbc);
      } catch {
        // ignore
      }
      return fbc;
    }
  } catch {
    // ignore
  }
  const existing = readCookie('_fbc');
  if (existing) return existing;
  try {
    return sessionStorage.getItem('kz_fbc') || '';
  } catch {
    return '';
  }
}

export function getOrCreateGaClientId(): string {
  const gaCookie = readCookie('_ga');
  if (gaCookie) {
    const parts = gaCookie.split('.');
    if (parts.length >= 4) {
      return `${parts[2]}.${parts[3]}`;
    }
  }
  try {
    const stored = localStorage.getItem('kz_ga_cid');
    if (stored) return stored;
    const generated = `${Math.floor(100000000 + Math.random() * 900000000)}.${Math.floor(Date.now() / 1000)}`;
    localStorage.setItem('kz_ga_cid', generated);
    return generated;
  } catch {
    return `${Math.floor(100000000 + Math.random() * 900000000)}.${Math.floor(Date.now() / 1000)}`;
  }
}

export function generateEventId(prefix = 'evt'): string {
  try {
    if (typeof window.crypto?.randomUUID === 'function') {
      return `${prefix}_${window.crypto.randomUUID().replace(/-/g, '')}`;
    }
  } catch {
    // fallback
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function ensureFbqLoaded(): void {
  if (typeof window === 'undefined') return;
  if (!window.fbq) {
    const fn = function (...args: unknown[]) {
      if (fn.callMethod) {
        fn.callMethod(...args);
      } else {
        fn.queue?.push(args);
      }
    } as NonNullable<Window['fbq']>;
    fn.queue = [];
    fn.loaded = true;
    fn.version = '2.0';
    fn.push = fn;
    window.fbq = fn;
    if (!window._fbq) window._fbq = fn;
  }

  if (!fbScriptInjected) {
    fbScriptInjected = true;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const first = document.getElementsByTagName('script')[0];
    if (first?.parentNode) first.parentNode.insertBefore(script, first);
    else document.head.appendChild(script);
  }
}

function ensureGtagLoaded(primaryMeasurementId: string): void {
  if (typeof window === 'undefined') return;
  if (!window.dataLayer) {
    window.dataLayer = [];
  }
  if (!window.gtag) {
    window.gtag = function (...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
  }

  if (!gtagScriptInjected && primaryMeasurementId) {
    gtagScriptInjected = true;
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryMeasurementId)}`;
    document.head.appendChild(script);
  }
}

export function syncPixelsConfig(config?: PublicPixelsConfig | null): void {
  if (!config || typeof window === 'undefined') return;
  activeConfig = {
    facebook: Array.isArray(config.facebook) ? config.facebook : [],
    google: Array.isArray(config.google) ? config.google : []
  };

  // Capture attribution identifiers early on every bootstrap
  getOrCreateFbp();
  getOrCaptureFbc();
  getOrCreateGaClientId();

  const enabledFb = activeConfig.facebook.filter((p) => p.enabled && p.pixelId);
  if (enabledFb.length > 0) {
    ensureFbqLoaded();
    for (const px of enabledFb) {
      if (!initializedFbPixelIds.has(px.pixelId)) {
        initializedFbPixelIds.add(px.pixelId);
        window.fbq?.('init', px.pixelId);
      }
    }
  }

  const enabledGoogle = activeConfig.google.filter((p) => p.enabled && p.measurementId);
  if (enabledGoogle.length > 0) {
    ensureGtagLoaded(enabledGoogle[0].measurementId);
    for (const gpx of enabledGoogle) {
      if (!initializedGoogleIds.has(gpx.measurementId)) {
        initializedGoogleIds.add(gpx.measurementId);
        window.gtag?.('config', gpx.measurementId, {
          send_page_view: false
        });
      }
    }
  }

  hasSyncedConfig = true;
  if (preSyncQueue.length > 0) {
    const queued = preSyncQueue.splice(0, preSyncQueue.length);
    for (const entry of queued) {
      trackPixelEvent(entry.eventName, entry.payload);
    }
  }
}

function shouldTrackOnPage(
  pixel: {
    trackingPages: PixelPageMode;
    selectedPages: StorePageType[];
    excludedPages: StorePageType[];
  },
  pageType: StorePageType
): boolean {
  if (pixel.trackingPages === 'selected') {
    return Array.isArray(pixel.selectedPages) && pixel.selectedPages.includes(pageType);
  }
  if (pixel.trackingPages === 'excluded') {
    return !Array.isArray(pixel.excludedPages) || !pixel.excludedPages.includes(pageType);
  }
  return true;
}

function formatGoogleEventName(eventName: PixelEventName): string {
  switch (eventName) {
    case 'PageView':
      return 'page_view';
    case 'ViewContent':
      return 'view_item';
    case 'Search':
      return 'search';
    case 'AddToWishlist':
      return 'add_to_wishlist';
    case 'AddToCart':
      return 'add_to_cart';
    case 'InitiateCheckout':
      return 'begin_checkout';
    case 'AddPaymentInfo':
      return 'add_payment_info';
    case 'Purchase':
      return 'purchase';
    default:
      return 'page_view';
  }
}

function buildMetaAdvancedMatching(user?: PixelUserContext): Record<string, string> | undefined {
  if (!user) return undefined;
  const out: Record<string, string> = {};
  if (user.email?.trim()) out.em = user.email.trim().toLowerCase();
  if (user.phone) {
    const digits = user.phone.replace(/\D/g, '');
    if (digits.length === 10) out.ph = `91${digits}`;
    else if (digits.length >= 10) out.ph = digits;
  }
  if (user.firstName?.trim()) out.fn = user.firstName.trim().toLowerCase();
  if (user.lastName?.trim()) out.ln = user.lastName.trim().toLowerCase();
  if (user.city?.trim()) out.ct = user.city.trim().toLowerCase().replace(/\s+/g, '');
  if (user.state?.trim()) out.st = user.state.trim().toLowerCase().replace(/\s+/g, '');
  if (user.postalCode?.trim()) out.zp = user.postalCode.trim();
  out.country = 'in';
  return Object.keys(out).length > 1 ? out : undefined;
}

export function trackPixelEvent(
  eventName: PixelEventName,
  payload: PixelTrackPayload
): string | null {
  if (typeof window === 'undefined') return null;

  if (!hasSyncedConfig) {
    if (preSyncQueue.length < 15) {
      preSyncQueue.push({ eventName, payload });
    }
    return 'queued';
  }

  // Idempotency guard for Purchase events on page reload
  if (eventName === 'Purchase' && payload.orderId) {
    const storageKey = `kz_px_purchased_${payload.orderId}`;
    try {
      if (localStorage.getItem(storageKey)) {
        return null;
      }
      localStorage.setItem(storageKey, '1');
    } catch {
      // ignore storage errors
    }
  }

  const eventId =
    payload.eventIdOverride ||
    (eventName === 'Purchase' && payload.orderId
      ? `purchase_${payload.orderId}`
      : generateEventId(eventName.toLowerCase()));

  const currency = payload.currency || 'INR';
  const items = payload.items || [];
  const totalQty = items.reduce((s, it) => s + Math.max(1, it.quantity || 1), 0);
  const computedValue =
    typeof payload.value === 'number'
      ? Math.round(payload.value * 100) / 100
      : Math.round(
          items.reduce((s, it) => s + Number(it.price || 0) * Math.max(1, it.quantity || 1), 0) *
            100
        ) / 100;

  // 1. Fire Meta Pixel Browser Events per matching pixel (trackSingle keeps rules independent)
  const matchingFbPixels: PublicFacebookPixel[] = activeConfig.facebook.filter(
    (p) => p.enabled && p.pixelId && shouldTrackOnPage(p, payload.pageType)
  );

  if (matchingFbPixels.length > 0 && window.fbq) {
    const advMatching = buildMetaAdvancedMatching(payload.user);
    const metaCustomData: Record<string, unknown> = {
      currency
    };
    if (computedValue > 0 || eventName === 'Purchase') {
      metaCustomData.value = computedValue;
    }
    if (items.length > 0) {
      metaCustomData.content_type = 'product';
      metaCustomData.content_ids = items.map((i) => i.id);
      metaCustomData.contents = items.map((i) => ({
        id: i.id,
        quantity: Math.max(1, i.quantity || 1),
        item_price: i.price
      }));
      metaCustomData.num_items = totalQty;
      if (items.length === 1) {
        metaCustomData.content_name = items[0].name;
        if (items[0].category) metaCustomData.content_category = items[0].category;
      }
    }
    if (eventName === 'Search' && payload.searchQuery) {
      metaCustomData.search_string = payload.searchQuery;
    }
    if (payload.orderId) {
      metaCustomData.order_id = payload.orderId;
    }

    for (const px of matchingFbPixels) {
      if (advMatching) {
        window.fbq('init', px.pixelId, advMatching);
      }
      if (eventName === 'PageView') {
        window.fbq('trackSingle', px.pixelId, 'PageView', {}, { eventID: eventId });
      } else {
        window.fbq('trackSingle', px.pixelId, eventName, metaCustomData, {
          eventID: eventId
        });
      }
    }
  }

  // 2. Fire Google GA4 + Google Ads Events per matching pixel
  const matchingGooglePixels: PublicGooglePixel[] = activeConfig.google.filter(
    (p) => p.enabled && p.measurementId && shouldTrackOnPage(p, payload.pageType)
  );

  if (matchingGooglePixels.length > 0 && window.gtag) {
    const gaEventName = formatGoogleEventName(eventName);
    const gaItems = items.map((it) => ({
      item_id: it.id,
      item_name: it.name,
      item_category: it.category || 'Kids Apparel',
      item_variant: it.variant,
      price: it.price,
      quantity: Math.max(1, it.quantity || 1)
    }));

    // Set Google Enhanced Conversions user_data if user PII is available
    if (payload.user?.email || payload.user?.phone) {
      const phoneDigits = (payload.user.phone || '').replace(/\D/g, '');
      const e164Phone =
        phoneDigits.length === 10
          ? `+91${phoneDigits}`
          : phoneDigits.length >= 11
            ? `+${phoneDigits}`
            : undefined;
      if (matchingGooglePixels.some((g) => g.enhancedConversions)) {
        window.gtag('set', 'user_data', {
          ...(payload.user.email ? { email: payload.user.email.trim().toLowerCase() } : {}),
          ...(e164Phone ? { phone_number: e164Phone } : {}),
          ...(payload.user.firstName || payload.user.postalCode
            ? {
                address: {
                  first_name: payload.user.firstName || '',
                  last_name: payload.user.lastName || '',
                  street: payload.user.address || '',
                  city: payload.user.city || '',
                  region: payload.user.state || '',
                  postal_code: payload.user.postalCode || '',
                  country: 'IN'
                }
              }
            : {})
        });
      }
    }

    for (const gpx of matchingGooglePixels) {
      if (eventName === 'PageView') {
        window.gtag('event', 'page_view', {
          send_to: gpx.measurementId,
          page_title: document.title,
          page_location: window.location.href,
          page_path: window.location.pathname + window.location.hash
        });
      } else {
        const params: Record<string, unknown> = {
          send_to: gpx.measurementId,
          currency
        };
        if (computedValue > 0 || eventName === 'Purchase') {
          params.value = computedValue;
        }
        if (gaItems.length > 0) {
          params.items = gaItems;
        }
        if (payload.orderId) {
          params.transaction_id = payload.orderId;
        }
        if (eventName === 'Search' && payload.searchQuery) {
          params.search_term = payload.searchQuery;
        }
        window.gtag('event', gaEventName, params);

        // Google Ads Conversion Event (AW-XXXX/LABEL) on Purchase
        if (
          eventName === 'Purchase' &&
          gpx.pixelType === 'google_ads' &&
          gpx.conversionLabel &&
          payload.orderId
        ) {
          window.gtag('event', 'conversion', {
            send_to: `${gpx.measurementId}/${gpx.conversionLabel}`,
            value: computedValue,
            currency,
            transaction_id: payload.orderId
          });
        }
      }
    }
  }

  // 3. Server-Side Conversions API / Measurement Protocol Mirror (exact event_id deduplication)
  if (!payload.skipServerMirror && (matchingFbPixels.some((p) => p.capiEnabled) || matchingGooglePixels.length > 0)) {
    const fbp = getOrCreateFbp();
    const fbc = getOrCaptureFbc();
    const gaClientId = getOrCreateGaClientId();

    void fetch('/api/pixels/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        eventName,
        eventId,
        pageType: payload.pageType,
        sourceUrl: window.location.href,
        fbp,
        fbc,
        gaClientId,
        value: computedValue,
        currency,
        orderId: payload.orderId,
        searchQuery: payload.searchQuery,
        items,
        user: payload.user
      })
    }).catch(() => undefined);
  }

  return eventId;
}
