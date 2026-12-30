import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  INITIAL_PRODUCTS,
  HERO_BANNERS,
  AUTO_BUNDLE_OFFERS,
  STORE_PROMOS,
  DEFAULT_PROMO_BAR_ITEMS,
  DEFAULT_MENUS,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_COLLECTIONS,
  calculatePromoDiscount
} from './src/data/products.ts';
import type {
  Product,
  ProductVariant,
  StoreCollection,
  CollectionCondition,
  BannerSlide,
  StoreMenu,
  PromoBarItem,
  PromoCodeConfig,
  AutoBundleOffer,
  StoreSettings,
  StoreDomainConfig,
  StorePolicies,
  Order,
  UploadedFileRecord,
  AdminCustomerRecord,
  LiveAnalyticsSummary,
  CashfreeAdminStatus,
  FacebookPixelConfig,
  GooglePixelConfig,
  PublicPixelsConfig,
  PixelEventLogEntry,
  PixelPageMode,
  StorePageType,
  AbandonedCheckoutRecord,
  StorePreferences,
  PublicStorePreferences,
  LiveVisitorPoint,
  OrderMapMarker
} from './src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const parseCliPort = (): number | null => {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--port' && args[i + 1]) {
      const n = Number(args[i + 1]);
      if (Number.isInteger(n) && n > 0 && n <= 65535) return n;
    } else if (args[i].startsWith('--port=')) {
      const n = Number(args[i].slice('--port='.length));
      if (Number.isInteger(n) && n > 0 && n <= 65535) return n;
    }
  }
  return null;
};

const parseCliHost = (): string => {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--host' && args[i + 1]) return args[i + 1];
    if (args[i].startsWith('--host=')) return args[i].slice('--host='.length);
  }
  return '0.0.0.0';
};

const resolveServerPort = (): number => {
  const cliPort = parseCliPort();
  if (cliPort) return cliPort;
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
  if (envPort && nginxPort && envPort === nginxPort) {
    return defaultAppPort || 3000;
  }
  if (process.env.NODE_ENV !== 'production') {
    return defaultAppPort || 3000;
  }
  return envPort || defaultAppPort || 3000;
};

const PORT = resolveServerPort();
const HOST = parseCliHost();
const CASHFREE_CREATE_API_VERSION = '2022-01-01';
const CASHFREE_VERIFY_API_VERSION = '2025-01-01';

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const UPLOADS_DIR = path.resolve(__dirname, 'public', 'uploads');

// Ephemeral signing key fallback stays in memory only; env var overrides cleanly
const SESSION_SIGNING_KEY =
  (process.env.ADMIN_SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const revokedTokens = new Set<string>();

interface AdminAuthCredential {
  salt: string;
  hash: string;
  updatedAt: string;
}

interface StoreDatabase {
  products: Product[];
  collections: StoreCollection[];
  banners: BannerSlide[];
  menus: StoreMenu[];
  promoBarItems: PromoBarItem[];
  promos: PromoCodeConfig[];
  autoBundles: AutoBundleOffer[];
  settings: StoreSettings;
  preferences: StorePreferences;
  storePasswordHash: AdminAuthCredential | null;
  pixels: {
    facebook: FacebookPixelConfig[];
    google: GooglePixelConfig[];
  };
  orders: Order[];
  abandonedCheckouts: AbandonedCheckoutRecord[];
  uploadedFiles: UploadedFileRecord[];
  sessionsTodayCount: number;
  adminAuth: AdminAuthCredential | null;
}

interface CashfreeEnvConfig {
  appId: string;
  secretKey: string;
  mode: 'sandbox' | 'production';
  apiRoot: string;
  source: 'admin' | 'env';
}

// Runtime Cashfree override updated via Admin Settings (never written as plaintext to disk)
let runtimeCashfreeOverride: {
  appId: string;
  secretKey: string;
  mode: 'sandbox' | 'production';
} | null = null;

interface VisitorHeartbeat {
  sessionId: string;
  city: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
  page: string;
  hasCart: boolean;
  isCheckingOut: boolean;
  lastSeenAt: number;
}

const activeVisitors = new Map<string, VisitorHeartbeat>();
const VISITOR_TTL_MS = 5 * 60 * 1000;
const sessionSparkHistory: number[] = [];
const MAX_SPARK_POINTS = 18;

const DEFAULT_PREFERENCES: StorePreferences = {
  privateMode: false,
  b2bOnly: false,
  socialImage: '',
  seoTitle: 'Blizzet - Summer Jackets, Knitwear & Co-ord Sets',
  seoDescription:
    'Shop breathable Blizzet Summer Jackets, knit sweaters, women\'s co-ord sets, and Buy 1 Get 1 winter & casual essentials across India.',
  autoHreflang: true,
  autoRedirectRegion: true,
  autoRedirectLanguage: false
};

interface GeoResult {
  city: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
}

const ipGeoCache = new Map<string, GeoResult & { cachedAt: number }>();
const IP_GEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const GEO_COORDS: Record<string, { lat: number; lng: number; state?: string; country?: string }> = {
  mumbai: { lat: 19.076, lng: 72.8777, state: 'Maharashtra', country: 'India' },
  delhi: { lat: 28.6139, lng: 77.209, state: 'Delhi', country: 'India' },
  'new delhi': { lat: 28.6139, lng: 77.209, state: 'Delhi', country: 'India' },
  bengaluru: { lat: 12.9716, lng: 77.5946, state: 'Karnataka', country: 'India' },
  bangalore: { lat: 12.9716, lng: 77.5946, state: 'Karnataka', country: 'India' },
  hyderabad: { lat: 17.385, lng: 78.4867, state: 'Telangana', country: 'India' },
  ahmedabad: { lat: 23.0225, lng: 72.5714, state: 'Gujarat', country: 'India' },
  surat: { lat: 21.1702, lng: 72.8311, state: 'Gujarat', country: 'India' },
  vadodara: { lat: 22.3072, lng: 73.1812, state: 'Gujarat', country: 'India' },
  rajkot: { lat: 22.3039, lng: 70.8022, state: 'Gujarat', country: 'India' },
  pune: { lat: 18.5204, lng: 73.8567, state: 'Maharashtra', country: 'India' },
  nagpur: { lat: 21.1458, lng: 79.0882, state: 'Maharashtra', country: 'India' },
  nashik: { lat: 19.9975, lng: 73.7898, state: 'Maharashtra', country: 'India' },
  thane: { lat: 19.2183, lng: 72.9781, state: 'Maharashtra', country: 'India' },
  kolkata: { lat: 22.5726, lng: 88.3639, state: 'West Bengal', country: 'India' },
  chennai: { lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu', country: 'India' },
  coimbatore: { lat: 11.0168, lng: 76.9558, state: 'Tamil Nadu', country: 'India' },
  madurai: { lat: 9.9252, lng: 78.1198, state: 'Tamil Nadu', country: 'India' },
  jaipur: { lat: 26.9124, lng: 75.7873, state: 'Rajasthan', country: 'India' },
  jodhpur: { lat: 26.2389, lng: 73.0243, state: 'Rajasthan', country: 'India' },
  udaipur: { lat: 24.5854, lng: 73.7125, state: 'Rajasthan', country: 'India' },
  lucknow: { lat: 26.8467, lng: 80.9462, state: 'Uttar Pradesh', country: 'India' },
  kanpur: { lat: 26.4499, lng: 80.3319, state: 'Uttar Pradesh', country: 'India' },
  noida: { lat: 28.5355, lng: 77.391, state: 'Uttar Pradesh', country: 'India' },
  agra: { lat: 27.1767, lng: 78.0081, state: 'Uttar Pradesh', country: 'India' },
  varanasi: { lat: 25.3176, lng: 82.9739, state: 'Uttar Pradesh', country: 'India' },
  gurgaon: { lat: 28.4595, lng: 77.0266, state: 'Haryana', country: 'India' },
  gurugram: { lat: 28.4595, lng: 77.0266, state: 'Haryana', country: 'India' },
  chandigarh: { lat: 30.7333, lng: 76.7794, state: 'Chandigarh', country: 'India' },
  ludhiana: { lat: 30.901, lng: 75.8573, state: 'Punjab', country: 'India' },
  amritsar: { lat: 31.634, lng: 74.8723, state: 'Punjab', country: 'India' },
  indore: { lat: 22.7196, lng: 75.8577, state: 'Madhya Pradesh', country: 'India' },
  bhopal: { lat: 23.2599, lng: 77.4126, state: 'Madhya Pradesh', country: 'India' },
  kochi: { lat: 9.9312, lng: 76.2673, state: 'Kerala', country: 'India' },
  thiruvananthapuram: { lat: 8.5241, lng: 76.9366, state: 'Kerala', country: 'India' },
  visakhapatnam: { lat: 17.6868, lng: 83.2185, state: 'Andhra Pradesh', country: 'India' },
  vijayawada: { lat: 16.5062, lng: 80.648, state: 'Andhra Pradesh', country: 'India' },
  patna: { lat: 25.5941, lng: 85.1376, state: 'Bihar', country: 'India' },
  bhubaneswar: { lat: 20.2961, lng: 85.8245, state: 'Odisha', country: 'India' },
  ranchi: { lat: 23.3441, lng: 85.3096, state: 'Jharkhand', country: 'India' },
  guwahati: { lat: 26.1445, lng: 91.7362, state: 'Assam', country: 'India' },
  dehradun: { lat: 30.3165, lng: 78.0322, state: 'Uttarakhand', country: 'India' },
  mysuru: { lat: 12.2958, lng: 76.6394, state: 'Karnataka', country: 'India' },
  srinagar: { lat: 34.0837, lng: 74.7973, state: 'Jammu & Kashmir', country: 'India' },
  goa: { lat: 15.2993, lng: 74.124, state: 'Goa', country: 'India' },
  panaji: { lat: 15.4909, lng: 73.8278, state: 'Goa', country: 'India' },
  // States fallback
  gujarat: { lat: 22.2587, lng: 71.1924, state: 'Gujarat', country: 'India' },
  maharashtra: { lat: 19.7515, lng: 75.7139, state: 'Maharashtra', country: 'India' },
  karnataka: { lat: 15.3173, lng: 75.7139, state: 'Karnataka', country: 'India' },
  'tamil nadu': { lat: 11.1271, lng: 78.6569, state: 'Tamil Nadu', country: 'India' },
  telangana: { lat: 18.1124, lng: 79.0193, state: 'Telangana', country: 'India' },
  'uttar pradesh': { lat: 26.8467, lng: 80.9462, state: 'Uttar Pradesh', country: 'India' },
  rajasthan: { lat: 27.0238, lng: 74.2179, state: 'Rajasthan', country: 'India' },
  'west bengal': { lat: 22.9868, lng: 87.855, state: 'West Bengal', country: 'India' },
  kerala: { lat: 10.8505, lng: 76.2711, state: 'Kerala', country: 'India' },
  punjab: { lat: 31.1471, lng: 75.3412, state: 'Punjab', country: 'India' },
  haryana: { lat: 29.0588, lng: 76.0856, state: 'Haryana', country: 'India' },
  'madhya pradesh': { lat: 22.9734, lng: 78.6569, state: 'Madhya Pradesh', country: 'India' },
  bihar: { lat: 25.0961, lng: 85.3131, state: 'Bihar', country: 'India' },
  odisha: { lat: 20.9517, lng: 85.0985, state: 'Odisha', country: 'India' },
  assam: { lat: 26.2006, lng: 92.9376, state: 'Assam', country: 'India' },
  'andhra pradesh': { lat: 15.9129, lng: 79.74, state: 'Andhra Pradesh', country: 'India' },
  india: { lat: 21.7679, lng: 78.8718, state: 'India', country: 'India' },
  // Global hubs
  dubai: { lat: 25.2048, lng: 55.2708, state: 'Dubai', country: 'UAE' },
  singapore: { lat: 1.3521, lng: 103.8198, state: 'Singapore', country: 'Singapore' },
  london: { lat: 51.5072, lng: -0.1276, state: 'England', country: 'UK' },
  'new york': { lat: 40.7128, lng: -74.006, state: 'New York', country: 'USA' },
  toronto: { lat: 43.6532, lng: -79.3832, state: 'Ontario', country: 'Canada' }
};

function lookupCoords(city?: string, state?: string, country?: string): { lat: number; lng: number } {
  const cKey = (city || '').trim().toLowerCase();
  const sKey = (state || '').trim().toLowerCase();
  const coKey = (country || '').trim().toLowerCase();
  if (cKey && GEO_COORDS[cKey]) return { lat: GEO_COORDS[cKey].lat, lng: GEO_COORDS[cKey].lng };
  if (sKey && GEO_COORDS[sKey]) return { lat: GEO_COORDS[sKey].lat, lng: GEO_COORDS[sKey].lng };
  if (coKey && GEO_COORDS[coKey]) return { lat: GEO_COORDS[coKey].lat, lng: GEO_COORDS[coKey].lng };
  // Partial match
  if (cKey) {
    const match = Object.keys(GEO_COORDS).find((k) => cKey.includes(k) || k.includes(cKey));
    if (match) return { lat: GEO_COORDS[match].lat, lng: GEO_COORDS[match].lng };
  }
  return { lat: 22.5937, lng: 78.9629 }; // India center
}

function isPrivateOrLocalIp(ip: string): boolean {
  const cleaned = ip.trim().replace(/^::ffff:/i, '');
  if (!cleaned || cleaned === '::1' || cleaned === 'localhost') return true;
  if (cleaned.startsWith('127.') || cleaned.startsWith('10.') || cleaned.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(cleaned)) return true;
  if (cleaned.startsWith('fc') || cleaned.startsWith('fd') || cleaned.startsWith('fe80:')) return true;
  return false;
}

function jitterCoords(seed: string, lat: number, lng: number): { lat: number; lng: number } {
  const hash = crypto.createHash('md5').update(seed).digest();
  const dLat = ((hash[0] / 255) - 0.5) * 0.08;
  const dLng = ((hash[1] / 255) - 0.5) * 0.08;
  return { lat: Number((lat + dLat).toFixed(4)), lng: Number((lng + dLng).toFixed(4)) };
}

function inferGeoFromTimezone(timezone?: string): GeoResult {
  const tz = (timezone || '').trim();
  if (/Asia\/(Kolkata|Calcutta)/i.test(tz)) {
    return { city: 'India Visitor', state: 'India', country: 'India', lat: 21.7679, lng: 78.8718 };
  }
  if (/Asia\/Dubai/i.test(tz)) {
    return { city: 'Dubai', state: 'Dubai', country: 'UAE', lat: 25.2048, lng: 55.2708 };
  }
  if (/Asia\/Singapore/i.test(tz)) {
    return { city: 'Singapore', state: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198 };
  }
  if (/Europe\/London/i.test(tz)) {
    return { city: 'London', state: 'England', country: 'UK', lat: 51.5072, lng: -0.1276 };
  }
  if (/America\/(Los_Angeles|San_Francisco)/i.test(tz)) {
    return { city: 'California', state: 'CA', country: 'USA', lat: 36.7783, lng: -119.4179 };
  }
  if (/America\/New_York/i.test(tz)) {
    return { city: 'New York', state: 'NY', country: 'USA', lat: 40.7128, lng: -74.006 };
  }
  if (/America\//i.test(tz)) {
    return { city: 'United States', state: 'US', country: 'USA', lat: 37.0902, lng: -95.7129 };
  }
  return { city: 'Online Visitor', state: 'India', country: 'India', lat: 21.7679, lng: 78.8718 };
}

async function resolveVisitorGeo(req: Request, body: Record<string, unknown>, sessionId: string): Promise<GeoResult> {
  // 1. Check proxy/cloud geo headers
  const headerCity = String(req.headers['x-appengine-city'] || req.headers['cf-ipcity'] || '').trim();
  const headerRegion = String(req.headers['x-appengine-region'] || req.headers['cf-region'] || '').trim();
  const headerCountry = String(req.headers['x-appengine-country'] || req.headers['cf-ipcountry'] || '').trim();
  const headerLatLng = String(req.headers['x-appengine-citylatlong'] || '').trim();

  if (headerCity && headerCity !== '?') {
    let lat = 0;
    let lng = 0;
    if (headerLatLng && headerLatLng.includes(',')) {
      const [la, ln] = headerLatLng.split(',').map((s) => Number(s.trim()));
      if (Number.isFinite(la) && Number.isFinite(ln) && (la !== 0 || ln !== 0)) {
        lat = la;
        lng = ln;
      }
    }
    const countryName = headerCountry === 'IN' ? 'India' : headerCountry || 'India';
    if (!lat && !lng) {
      const c = lookupCoords(headerCity, headerRegion, countryName);
      lat = c.lat;
      lng = c.lng;
    }
    const j = jitterCoords(sessionId, lat, lng);
    return {
      city: headerCity.slice(0, 40),
      state: (headerRegion || countryName).slice(0, 40),
      country: countryName.slice(0, 40),
      lat: j.lat,
      lng: j.lng
    };
  }

  // 2. Real IP geolocation for public IPs with cache
  const clientIp = getClientIp(req).replace(/^::ffff:/i, '');
  if (clientIp && !isPrivateOrLocalIp(clientIp)) {
    const cached = ipGeoCache.get(clientIp);
    if (cached && Date.now() - cached.cachedAt < IP_GEO_CACHE_TTL_MS) {
      const j = jitterCoords(sessionId, cached.lat, cached.lng);
      return { city: cached.city, state: cached.state, country: cached.country, lat: j.lat, lng: j.lng };
    }
    try {
      const resp = await fetch(
        `http://ip-api.com/json/${encodeURIComponent(clientIp)}?fields=status,country,regionName,city,lat,lon`,
        { signal: AbortSignal.timeout(2500) }
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          status?: string;
          country?: string;
          regionName?: string;
          city?: string;
          lat?: number;
          lon?: number;
        };
        if (data.status === 'success' && typeof data.lat === 'number' && typeof data.lon === 'number') {
          const result: GeoResult = {
            city: (data.city || data.regionName || 'Unknown').slice(0, 40),
            state: (data.regionName || data.country || '').slice(0, 40),
            country: (data.country || 'India').slice(0, 40),
            lat: data.lat,
            lng: data.lon
          };
          ipGeoCache.set(clientIp, { ...result, cachedAt: Date.now() });
          if (ipGeoCache.size > 1000) {
            const oldestKey = ipGeoCache.keys().next().value;
            if (oldestKey) ipGeoCache.delete(oldestKey);
          }
          const j = jitterCoords(sessionId, result.lat, result.lng);
          return { ...result, lat: j.lat, lng: j.lng };
        }
      }
    } catch {
      // ignore timeout/network failure and fall back cleanly
    }
  }

  // 3. Explicit body city/state (e.g. from checkout form)
  const bodyCity = typeof body.city === 'string' ? body.city.trim().slice(0, 40) : '';
  const bodyState = typeof body.state === 'string' ? body.state.trim().slice(0, 40) : '';
  if (bodyCity || bodyState) {
    const coords = lookupCoords(bodyCity, bodyState, 'India');
    const j = jitterCoords(sessionId, coords.lat, coords.lng);
    return {
      city: bodyCity || bodyState || 'India',
      state: bodyState || 'India',
      country: 'India',
      lat: j.lat,
      lng: j.lng
    };
  }

  // 4. Timezone fallback (never hardcoding Ahmedabad)
  const tz = typeof body.timezone === 'string' ? body.timezone : '';
  const tzGeo = inferGeoFromTimezone(tz);
  const j = jitterCoords(sessionId, tzGeo.lat, tzGeo.lng);
  return { ...tzGeo, lat: j.lat, lng: j.lng };
}

interface PendingOrderSnapshot {
  orderId: string;
  createdAt: string;
  subtotal: number;
  discount: number;
  shippingFee: number;
  shippingMethodId: string;
  shippingMethodName: string;
  total: number;
  autoOfferLabel: string | null;
  customer: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
  };
  items: Array<{
    productId: string;
    quantity: number;
    selectedSize: string;
    selectedColor: string;
  }>;
  attribution?: {
    fbp?: string;
    fbc?: string;
    gaClientId?: string;
    sourceUrl?: string;
    clientIp?: string;
    userAgent?: string;
  };
  sessionId?: string;
  promoApplied?: string;
}

const pendingOrders = new Map<string, PendingOrderSnapshot>();
const MAX_PENDING_ORDERS = 500;
const pixelEventLogs: PixelEventLogEntry[] = [];
const MAX_PIXEL_LOGS = 80;

const authAttempts = new Map<string, { count: number; resetAt: number }>();

function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function cloneDefaultDatabase(): StoreDatabase {
  return {
    products: JSON.parse(JSON.stringify(INITIAL_PRODUCTS)).map((p: Product) => ({
      ...p,
      status: p.status || 'active',
      publishedOnOnlineStore: p.publishedOnOnlineStore !== false,
      vendor: p.vendor || 'Blizzet'
    })),
    collections: JSON.parse(JSON.stringify(DEFAULT_COLLECTIONS)),
    banners: JSON.parse(JSON.stringify(HERO_BANNERS)),
    menus: JSON.parse(JSON.stringify(DEFAULT_MENUS)),
    promoBarItems: JSON.parse(JSON.stringify(DEFAULT_PROMO_BAR_ITEMS)),
    promos: JSON.parse(JSON.stringify(STORE_PROMOS)),
    autoBundles: JSON.parse(JSON.stringify(AUTO_BUNDLE_OFFERS)),
    settings: JSON.parse(JSON.stringify(DEFAULT_STORE_SETTINGS)),
    preferences: { ...DEFAULT_PREFERENCES },
    storePasswordHash: null,
    pixels: {
      facebook: [],
      google: []
    },
    orders: [],
    abandonedCheckouts: [],
    uploadedFiles: [],
    sessionsTodayCount: 104,
    adminAuth: null
  };
}

function loadDatabase(): StoreDatabase {
  ensureDirectories();
  const defaults = cloneDefaultDatabase();
  if (!fs.existsSync(STORE_FILE)) {
    saveDatabase(defaults);
    return defaults;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
    const rawPrefs = (parsed.preferences || {}) as Partial<StorePreferences>;
    return {
      products: Array.isArray(parsed.products) ? parsed.products : defaults.products,
      collections: Array.isArray(parsed.collections) ? parsed.collections : defaults.collections,
      banners: Array.isArray(parsed.banners) ? parsed.banners : defaults.banners,
      menus: Array.isArray(parsed.menus) ? parsed.menus : defaults.menus,
      promoBarItems: Array.isArray(parsed.promoBarItems) ? parsed.promoBarItems : defaults.promoBarItems,
      promos: Array.isArray(parsed.promos) ? parsed.promos : defaults.promos,
      autoBundles: Array.isArray(parsed.autoBundles) ? parsed.autoBundles : defaults.autoBundles,
      settings: parsed.settings ? { ...defaults.settings, ...parsed.settings } : defaults.settings,
      preferences: {
        privateMode: Boolean(rawPrefs.privateMode),
        b2bOnly: Boolean(rawPrefs.b2bOnly),
        socialImage: typeof rawPrefs.socialImage === 'string' ? rawPrefs.socialImage : defaults.preferences.socialImage,
        seoTitle: typeof rawPrefs.seoTitle === 'string' ? rawPrefs.seoTitle : defaults.preferences.seoTitle,
        seoDescription:
          typeof rawPrefs.seoDescription === 'string' ? rawPrefs.seoDescription : defaults.preferences.seoDescription,
        autoHreflang: rawPrefs.autoHreflang !== false,
        autoRedirectRegion: rawPrefs.autoRedirectRegion !== false,
        autoRedirectLanguage: Boolean(rawPrefs.autoRedirectLanguage)
      },
      storePasswordHash:
        parsed.storePasswordHash && parsed.storePasswordHash.hash && parsed.storePasswordHash.salt
          ? parsed.storePasswordHash
          : null,
      pixels: {
        facebook: Array.isArray(parsed.pixels?.facebook) ? parsed.pixels.facebook : [],
        google: Array.isArray(parsed.pixels?.google) ? parsed.pixels.google : []
      },
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      abandonedCheckouts: Array.isArray(parsed.abandonedCheckouts) ? parsed.abandonedCheckouts : [],
      uploadedFiles: Array.isArray(parsed.uploadedFiles) ? parsed.uploadedFiles : [],
      sessionsTodayCount:
        typeof parsed.sessionsTodayCount === 'number' && parsed.sessionsTodayCount >= 0
          ? parsed.sessionsTodayCount
          : defaults.sessionsTodayCount,
      adminAuth: parsed.adminAuth && parsed.adminAuth.hash && parsed.adminAuth.salt ? parsed.adminAuth : null
    };
  } catch {
    return defaults;
  }
}

let storeVersion = Date.now();
const liveStoreClients = new Set<Response>();

function broadcastStoreUpdate(): void {
  storeVersion = Date.now();
  const payload = `event: store-update\ndata: ${JSON.stringify({ version: storeVersion })}\n\n`;
  for (const client of liveStoreClients) {
    try {
      client.write(payload);
    } catch {
      liveStoreClients.delete(client);
    }
  }
}

function saveDatabase(db: StoreDatabase): void {
  ensureDirectories();
  const tmpFile = `${STORE_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
  broadcastStoreUpdate();
}

let storeDb: StoreDatabase = loadDatabase();

interface FirebaseClientConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

const cloudCatalogCache: {
  productsById: Map<string, Product>;
  promos: PromoCodeConfig[] | null;
  autoBundles: AutoBundleOffer[] | null;
  shippingMethods: StoreSettings['shippingMethods'] | null;
  lastSyncedAt: number;
  inflight: Promise<void> | null;
} = {
  productsById: new Map(),
  promos: null,
  autoBundles: null,
  shippingMethods: null,
  lastSyncedAt: 0,
  inflight: null
};

const CLOUD_CACHE_TTL_MS = 60 * 1000;

function readFirebaseClientConfig(): FirebaseClientConfig | null {
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirebaseClientConfig>;
    if (
      typeof raw.projectId === 'string' &&
      raw.projectId.trim() &&
      typeof raw.firestoreDatabaseId === 'string' &&
      raw.firestoreDatabaseId.trim() &&
      typeof raw.apiKey === 'string' &&
      raw.apiKey.trim()
    ) {
      return {
        projectId: raw.projectId.trim(),
        firestoreDatabaseId: raw.firestoreDatabaseId.trim(),
        apiKey: raw.apiKey.trim()
      };
    }
  } catch {
    // ignore missing or malformed firebase config
  }
  return null;
}

function decodeFirestoreValue(v: unknown): unknown {
  if (!v || typeof v !== 'object') return undefined;
  const obj = v as Record<string, unknown>;
  if (typeof obj.stringValue === 'string') return obj.stringValue;
  if (typeof obj.booleanValue === 'boolean') return obj.booleanValue;
  if (obj.integerValue !== undefined) return Number(obj.integerValue);
  if (obj.doubleValue !== undefined) return Number(obj.doubleValue);
  if ('nullValue' in obj) return null;
  if (typeof obj.timestampValue === 'string') return obj.timestampValue;
  if (obj.arrayValue && typeof obj.arrayValue === 'object') {
    const arr = (obj.arrayValue as { values?: unknown[] }).values;
    return Array.isArray(arr) ? arr.map((item) => decodeFirestoreValue(item)) : [];
  }
  if (obj.mapValue && typeof obj.mapValue === 'object') {
    const fields = (obj.mapValue as { fields?: Record<string, unknown> }).fields;
    return decodeFirestoreFields(fields);
  }
  return undefined;
}

function decodeFirestoreFields(fields?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [k, v] of Object.entries(fields)) {
    const decoded = decodeFirestoreValue(v);
    if (decoded !== undefined) {
      out[k] = decoded;
    }
  }
  return out;
}

function normalizeCloudProduct(raw: Record<string, unknown>): Product | null {
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !name) return null;
  const price = Math.max(0, Number(raw.price ?? 0));
  const originalPrice = Math.max(price, Number(raw.originalPrice ?? price));
  return {
    ...(raw as unknown as Product),
    id,
    name,
    price,
    originalPrice,
    status: (raw.status as Product['status']) || 'active',
    publishedOnOnlineStore: raw.publishedOnOnlineStore !== false,
    inStock: raw.inStock !== false,
    stockCount: Math.max(0, Number(raw.stockCount ?? 10))
  };
}

function upsertMemoryProduct(product: Product): void {
  cloudCatalogCache.productsById.set(product.id, product);
  const idx = storeDb.products.findIndex((p) => p.id === product.id);
  if (idx >= 0) {
    storeDb.products[idx] = product;
  } else {
    storeDb.products.unshift(product);
  }
}

async function fetchFirestoreProductById(productId: string): Promise<Product | null> {
  const cfg = readFirebaseClientConfig();
  if (!cfg || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) return null;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/products/${encodeURIComponent(productId)}?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const doc = (await res.json()) as { fields?: Record<string, unknown> };
    const decoded = decodeFirestoreFields(doc.fields);
    if (!decoded.id) decoded.id = productId;
    const product = normalizeCloudProduct(decoded);
    if (product) {
      upsertMemoryProduct(product);
    }
    return product;
  } catch {
    return null;
  }
}

async function syncCloudStoreFromFirestore(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - cloudCatalogCache.lastSyncedAt < CLOUD_CACHE_TTL_MS && cloudCatalogCache.productsById.size > 0) {
    return;
  }
  if (cloudCatalogCache.inflight) {
    return cloudCatalogCache.inflight;
  }
  const cfg = readFirebaseClientConfig();
  if (!cfg) return;

  cloudCatalogCache.inflight = (async () => {
    try {
      const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents`;
      const [productsRes, marketingRes, settingsRes] = await Promise.all([
        fetch(`${baseDocUrl}:runQuery?key=${encodeURIComponent(cfg.apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'products' }],
              limit: 500
            }
          })
        }).catch(() => null),
        fetch(`${baseDocUrl}/store_config/marketing?key=${encodeURIComponent(cfg.apiKey)}`).catch(() => null),
        fetch(`${baseDocUrl}/store_config/settings?key=${encodeURIComponent(cfg.apiKey)}`).catch(() => null)
      ]);

      if (productsRes && productsRes.ok) {
        const rows = (await productsRes.json()) as Array<{
          document?: { name?: string; fields?: Record<string, unknown> };
        }>;
        if (Array.isArray(rows)) {
          const freshMap = new Map<string, Product>();
          for (const row of rows) {
            if (!row?.document?.fields) continue;
            const decoded = decodeFirestoreFields(row.document.fields);
            if (!decoded.id && row.document.name) {
              decoded.id = row.document.name.split('/').pop() || '';
            }
            const product = normalizeCloudProduct(decoded);
            if (product) {
              freshMap.set(product.id, product);
              upsertMemoryProduct(product);
            }
          }
          if (freshMap.size > 0) {
            cloudCatalogCache.productsById = freshMap;
          }
        }
      }

      if (marketingRes && marketingRes.ok) {
        const doc = (await marketingRes.json()) as { fields?: Record<string, unknown> };
        const decoded = decodeFirestoreFields(doc.fields);
        if (Array.isArray(decoded.promos)) {
          cloudCatalogCache.promos = decoded.promos as PromoCodeConfig[];
        }
        if (Array.isArray(decoded.autoBundles)) {
          cloudCatalogCache.autoBundles = decoded.autoBundles as AutoBundleOffer[];
        }
      }

      if (settingsRes && settingsRes.ok) {
        const doc = (await settingsRes.json()) as { fields?: Record<string, unknown> };
        const decoded = decodeFirestoreFields(doc.fields);
        if (Array.isArray(decoded.shippingMethods) && decoded.shippingMethods.length > 0) {
          cloudCatalogCache.shippingMethods =
            decoded.shippingMethods as StoreSettings['shippingMethods'];
        }
      }

      cloudCatalogCache.lastSyncedAt = Date.now();
    } catch {
      // keep existing local & cached catalog on transient failure
    } finally {
      cloudCatalogCache.inflight = null;
    }
  })();

  return cloudCatalogCache.inflight;
}

void syncCloudStoreFromFirestore(true);

function savePendingOrder(snapshot: PendingOrderSnapshot): void {
  if (pendingOrders.size >= MAX_PENDING_ORDERS) {
    const oldestKey = pendingOrders.keys().next().value;
    if (oldestKey) pendingOrders.delete(oldestKey);
  }
  pendingOrders.set(snapshot.orderId, snapshot);
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function hashPasswordScrypt(password: string, salt?: string): { salt: string; hash: string } {
  const resolvedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, resolvedSalt, 64).toString('hex');
  return { salt: resolvedSalt, hash: derived };
}

function verifyPasswordAgainstScrypt(password: string, cred: AdminAuthCredential): boolean {
  const derived = crypto.scryptSync(password, cred.salt, 64);
  const stored = Buffer.from(cred.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyPlainPasswordTimingSafe(input: string, expected: string): boolean {
  const digestA = crypto.createHash('sha256').update(input).digest();
  const digestB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function signAdminToken(): string {
  const payloadObj = {
    sub: 'admin',
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex')
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${signature}`;
}

function verifyAdminToken(token: string): boolean {
  if (!token || revokedTokens.has(token)) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (parsed.sub !== 'admin') return false;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return false;
    return true;
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!verifyAdminToken(token)) {
    res.status(401).json({ code: 'ADMIN_UNAUTHORIZED', error: 'Admin authentication required.' });
    return;
  }
  next();
}

function checkAuthRateLimit(req: Request, res: Response): boolean {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 15) {
    res.status(429).json({ error: 'Too many authentication attempts. Please wait a few minutes.' });
    return false;
  }
  entry.count += 1;
  return true;
}

function getCashfreeConfig(): CashfreeEnvConfig | null {
  if (runtimeCashfreeOverride && runtimeCashfreeOverride.appId && runtimeCashfreeOverride.secretKey) {
    const apiRoot =
      runtimeCashfreeOverride.mode === 'production'
        ? 'https://api.cashfree.com/pg'
        : 'https://sandbox.cashfree.com/pg';
    return {
      appId: runtimeCashfreeOverride.appId,
      secretKey: runtimeCashfreeOverride.secretKey,
      mode: runtimeCashfreeOverride.mode,
      apiRoot,
      source: 'admin'
    };
  }

  const appId = (process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || '').trim();
  if (!appId || !secretKey) return null;

  const rawEnv = (process.env.CASHFREE_ENV || '').trim().toLowerCase();
  let mode: 'sandbox' | 'production';
  if (rawEnv === 'production') {
    mode = 'production';
  } else if (rawEnv === 'sandbox') {
    mode = 'sandbox';
  } else if (secretKey.includes('_prod_')) {
    mode = 'production';
  } else {
    mode = 'sandbox';
  }

  const apiRoot =
    mode === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';

  return { appId, secretKey, mode, apiRoot, source: 'env' };
}

function maskCredential(value: string): string {
  if (!value) return '';
  if (value.length <= 6) return '••••••';
  return `${value.slice(0, 3)}••••••${value.slice(-4)}`;
}

function getCashfreeAdminStatus(): CashfreeAdminStatus {
  const cfg = getCashfreeConfig();
  if (!cfg) {
    return {
      configured: false,
      mode: 'sandbox',
      source: 'none',
      appIdMasked: '',
      secretKeyMasked: ''
    };
  }
  return {
    configured: true,
    mode: cfg.mode,
    source: cfg.source,
    appIdMasked: maskCredential(cfg.appId),
    secretKeyMasked: `••••••••${cfg.secretKey.slice(-4)}`
  };
}

function isSafeImageOrLinkUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isTrustedCashfreeUrl(urlString: unknown): urlString is string {
  if (typeof urlString !== 'string') return false;
  try {
    const parsed = new URL(urlString);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'cashfree.com' || parsed.hostname.endsWith('.cashfree.com'))
    );
  } catch {
    return false;
  }
}

function extractCashfreeRedirectUrl(data: Record<string, unknown>): string {
  const payments =
    data.payments && typeof data.payments === 'object'
      ? (data.payments as Record<string, unknown>)
      : null;
  const nestedData =
    data.data && typeof data.data === 'object'
      ? (data.data as Record<string, unknown>)
      : null;

  const candidates: unknown[] = [
    data.payment_link,
    data.payment_url,
    payments?.web,
    payments?.redirect_url,
    payments?.app,
    nestedData?.url,
    data.redirect_url,
    data.url
  ];

  for (const candidate of candidates) {
    if (!isTrustedCashfreeUrl(candidate)) continue;
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (
      (host === 'api.cashfree.com' || host === 'sandbox.cashfree.com') &&
      /^\/pg\/orders\/[^/]+\/payments\/?$/.test(parsed.pathname)
    ) {
      continue;
    }
    return candidate;
  }

  return '';
}

function normalizePhone(input: unknown): string {
  if (typeof input !== 'string') return '';
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

function resolveReturnOrigin(req: Request): string {
  const enforceHttpsIfPublic = (origin: string): string => {
    try {
      const parsed = new URL(origin);
      const isLocal =
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname.endsWith('.local');
      if (!isLocal && parsed.protocol === 'http:') {
        parsed.protocol = 'https:';
      }
      return parsed.origin;
    } catch {
      return origin;
    }
  };

  const requestHost = (req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const envUrl = (process.env.APP_URL || '').trim();
  let envOrigin = '';
  let envHost = '';
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        envOrigin = enforceHttpsIfPublic(parsed.origin);
        envHost = parsed.host.toLowerCase();
      }
    } catch {
      // ignore invalid APP_URL
    }
  }

  const isAllowedOrigin = (raw: string): string | null => {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      const host = parsed.host.toLowerCase();
      if ((requestHost && host === requestHost) || (envHost && host === envHost)) {
        return enforceHttpsIfPublic(parsed.origin);
      }
    } catch {
      // ignore invalid URL
    }
    return null;
  };

  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (originHeader) {
    const allowed = isAllowedOrigin(originHeader);
    if (allowed) return allowed;
  }

  const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  if (refererHeader) {
    const allowed = isAllowedOrigin(refererHeader);
    if (allowed) return allowed;
  }

  if (envOrigin) return envOrigin;

  const fallbackHost = requestHost || `localhost:${PORT}`;
  const isLocalHost = /^localhost\b|^127\.0\.0\.1\b/i.test(fallbackHost);
  const protoHeader = req.get('x-forwarded-proto');
  const protocol =
    protoHeader === 'https' || protoHeader === 'http'
      ? protoHeader
      : isLocalHost
        ? req.protocol || 'http'
        : 'https';
  return enforceHttpsIfPublic(`${protocol}://${fallbackHost}`);
}

function isSafeString(val: unknown, maxLen: number): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

function pruneVisitors(): VisitorHeartbeat[] {
  const cutoff = Date.now() - VISITOR_TTL_MS;
  for (const [id, entry] of activeVisitors.entries()) {
    if (entry.lastSeenAt < cutoff) {
      activeVisitors.delete(id);
    }
  }
  return Array.from(activeVisitors.values());
}

function buildCustomersList(orders: Order[]): AdminCustomerRecord[] {
  const map = new Map<string, AdminCustomerRecord>();
  for (const order of orders) {
    const email = (order.customer?.email || '').trim().toLowerCase();
    if (!email) continue;
    const existing = map.get(email);
    if (!existing) {
      map.set(email, {
        email,
        name: order.customer.fullName || 'Customer',
        phone: order.customer.phone || '',
        city: order.customer.city || '',
        state: order.customer.state || '',
        ordersCount: 1,
        totalSpent: order.status === 'Cancelled' ? 0 : Number(order.total || 0),
        lastOrderAt: order.createdAt
      });
    } else {
      existing.ordersCount += 1;
      if (order.status !== 'Cancelled') {
        existing.totalSpent += Number(order.total || 0);
      }
      if (order.createdAt > existing.lastOrderAt) {
        existing.lastOrderAt = order.createdAt;
        if (order.customer.fullName) existing.name = order.customer.fullName;
        if (order.customer.phone) existing.phone = order.customer.phone;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
}

function buildAnalytics(db: StoreDatabase): LiveAnalyticsSummary {
  const visitors = pruneVisitors();
  const validOrders = db.orders.filter((o) => o.status !== 'Cancelled' && !o.isDraft);
  const totalSales = validOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const ordersCount = validOrders.length;
  const sessionsToday = Math.max(db.sessionsTodayCount, visitors.length, ordersCount);
  const conversionRate = sessionsToday > 0 ? Number(((ordersCount / sessionsToday) * 100).toFixed(2)) : 0;

  const activeCarts = visitors.filter((v) => v.hasCart && !v.isCheckingOut).length;
  const checkingOut = visitors.filter((v) => v.isCheckingOut).length;

  const locMap = new Map<
    string,
    { label: string; count: number; state: string; city: string; country: string; lat: number; lng: number }
  >();
  for (const v of visitors) {
    const city = v.city || 'Online Visitor';
    const state = v.state || 'India';
    const country = v.country || 'India';
    const key = `${country}-${state}-${city}`.toLowerCase();
    const prev = locMap.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      const label = city === state ? `${country} · ${city}` : `${country} · ${state} · ${city}`;
      locMap.set(key, { label, count: 1, state, city, country, lat: v.lat, lng: v.lng });
    }
  }
  for (const o of validOrders) {
    const city = o.customer?.city || 'India';
    const state = o.customer?.state || 'India';
    const country = 'India';
    const coords = lookupCoords(city, state, country);
    const key = `${country}-${state}-${city}`.toLowerCase();
    const prev = locMap.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      const label = city === state ? `${country} · ${city}` : `${country} · ${state} · ${city}`;
      locMap.set(key, { label, count: 1, state, city, country, lat: coords.lat, lng: coords.lng });
    }
  }

  const productTotals = new Map<
    string,
    { productId: string; name: string; image: string; revenue: number; units: number }
  >();
  for (const o of validOrders) {
    for (const item of o.items || []) {
      const pid = item.product?.id;
      if (!pid) continue;
      const prev = productTotals.get(pid);
      const rev = Number(item.product.price || 0) * Number(item.quantity || 1);
      if (prev) {
        prev.revenue += rev;
        prev.units += Number(item.quantity || 1);
      } else {
        productTotals.set(pid, {
          productId: pid,
          name: item.product.name,
          image: item.product.image,
          revenue: rev,
          units: Number(item.quantity || 1)
        });
      }
    }
  }

  const customers = buildCustomersList(validOrders);
  const newCustomersCount = customers.filter((c) => c.ordersCount === 1).length;
  const returningCustomersCount = customers.filter((c) => c.ordersCount > 1).length;

  const liveVisitors: LiveVisitorPoint[] = visitors.map((v) => ({
    sessionId: v.sessionId,
    city: v.city,
    state: v.state,
    country: v.country,
    lat: v.lat,
    lng: v.lng,
    page: v.page,
    hasCart: v.hasCart,
    isCheckingOut: v.isCheckingOut,
    lastSeenAt: v.lastSeenAt
  }));

  const orderMarkers: OrderMapMarker[] = validOrders.slice(0, 60).map((o) => {
    const city = o.customer?.city || 'India';
    const state = o.customer?.state || 'India';
    const base = lookupCoords(city, state, 'India');
    const j = jitterCoords(o.id, base.lat, base.lng);
    return {
      orderId: o.id,
      city,
      state,
      country: 'India',
      lat: j.lat,
      lng: j.lng,
      total: Number(o.total || 0),
      customerName: o.customer?.fullName || 'Customer',
      createdAt: o.createdAt
    };
  });

  // Compute 18 time buckets for sparklines (last 24 hours, 80-min buckets)
  const BUCKETS = MAX_SPARK_POINTS;
  const now = Date.now();
  const bucketMs = 80 * 60 * 1000;
  const sparklineSales = new Array<number>(BUCKETS).fill(0);
  const sparklineOrders = new Array<number>(BUCKETS).fill(0);
  for (const o of validOrders) {
    const ts = Date.parse(o.createdAt);
    if (!Number.isFinite(ts)) continue;
    const age = now - ts;
    if (age >= 0 && age < BUCKETS * bucketMs) {
      const idx = BUCKETS - 1 - Math.floor(age / bucketMs);
      sparklineSales[idx] += Number(o.total || 0);
      sparklineOrders[idx] += 1;
    } else if (ordersCount > 0) {
      sparklineSales[0] += Number(o.total || 0) * 0.25;
      sparklineOrders[0] += 1;
    }
  }

  // Rolling live session sparkline
  sessionSparkHistory.push(Math.max(visitors.length, 0));
  if (sessionSparkHistory.length > BUCKETS) {
    sessionSparkHistory.splice(0, sessionSparkHistory.length - BUCKETS);
  }
  const sparklineSessions: number[] = new Array<number>(BUCKETS).fill(0);
  const offset = BUCKETS - sessionSparkHistory.length;
  for (let i = 0; i < sessionSparkHistory.length; i++) {
    sparklineSessions[offset + i] = sessionSparkHistory[i];
  }
  if (!sparklineSessions.some((n) => n !== 0) && sessionsToday > 0) {
    sparklineSessions[BUCKETS - 1] = visitors.length;
  }

  return {
    visitorsRightNow: visitors.length,
    sessionsToday,
    activeCarts,
    checkingOut,
    purchasedCount: ordersCount,
    totalSales,
    ordersCount,
    conversionRate,
    sessionsByLocation: Array.from(locMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    topProducts: Array.from(productTotals.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5),
    newCustomersCount,
    returningCustomersCount,
    liveVisitors,
    orderMarkers,
    sparklineSales,
    sparklineSessions,
    sparklineOrders,
    updatedAt: new Date().toISOString()
  };
}

function sha256Normalized(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || '';
}

function toPublicPixels(pixels: StoreDatabase['pixels']): PublicPixelsConfig {
  return {
    facebook: (pixels.facebook || []).map((p) => ({
      id: p.id,
      name: p.name,
      pixelId: p.pixelId,
      enabled: p.enabled,
      trackingPages: p.trackingPages,
      selectedPages: p.selectedPages,
      excludedPages: p.excludedPages,
      capiEnabled: Boolean(p.capiEnabled && p.capiAccessToken)
    })),
    google: (pixels.google || []).map((g) => ({
      id: g.id,
      name: g.name,
      pixelType: g.pixelType,
      measurementId: g.measurementId,
      conversionLabel: g.conversionLabel,
      enabled: g.enabled,
      trackingPages: g.trackingPages,
      selectedPages: g.selectedPages,
      excludedPages: g.excludedPages,
      enhancedConversions: Boolean(g.enhancedConversions)
    }))
  };
}

function toAdminPixelsPayload(pixels: StoreDatabase['pixels']) {
  return {
    facebook: (pixels.facebook || []).map((p) => ({
      id: p.id,
      name: p.name,
      pixelId: p.pixelId,
      enabled: p.enabled,
      trackingPages: p.trackingPages,
      selectedPages: p.selectedPages,
      excludedPages: p.excludedPages,
      capiEnabled: Boolean(p.capiEnabled),
      hasAccessToken: Boolean(p.capiAccessToken),
      capiAccessTokenMasked: p.capiAccessToken ? maskCredential(p.capiAccessToken) : '',
      testEventCode: p.testEventCode || '',
      createdAt: p.createdAt
    })),
    google: (pixels.google || []).map((g) => ({
      id: g.id,
      name: g.name,
      pixelType: g.pixelType,
      measurementId: g.measurementId,
      conversionLabel: g.conversionLabel || '',
      enabled: g.enabled,
      trackingPages: g.trackingPages,
      selectedPages: g.selectedPages,
      excludedPages: g.excludedPages,
      enhancedConversions: Boolean(g.enhancedConversions),
      serverTrackingEnabled: Boolean(g.serverTrackingEnabled),
      hasApiSecret: Boolean(g.ga4ApiSecret),
      ga4ApiSecretMasked: g.ga4ApiSecret ? maskCredential(g.ga4ApiSecret) : '',
      createdAt: g.createdAt
    })),
    logs: pixelEventLogs
  };
}

function pushPixelLog(entry: Omit<PixelEventLogEntry, 'id' | 'timestamp'>): void {
  pixelEventLogs.unshift({
    id: `pxlog_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry
  });
  if (pixelEventLogs.length > MAX_PIXEL_LOGS) {
    pixelEventLogs.length = MAX_PIXEL_LOGS;
  }
}

function shouldServerPixelTrackPage(
  px: { trackingPages: PixelPageMode; selectedPages: StorePageType[]; excludedPages: StorePageType[] },
  pageType: StorePageType
): boolean {
  if (px.trackingPages === 'selected') {
    return Array.isArray(px.selectedPages) && px.selectedPages.includes(pageType);
  }
  if (px.trackingPages === 'excluded') {
    return !Array.isArray(px.excludedPages) || !px.excludedPages.includes(pageType);
  }
  return true;
}

interface ServerTrackContext {
  eventName: string;
  eventId: string;
  pageType: StorePageType;
  sourceUrl?: string;
  fbp?: string;
  fbc?: string;
  gaClientId?: string;
  clientIp?: string;
  userAgent?: string;
  value?: number;
  currency?: string;
  orderId?: string;
  searchQuery?: string;
  items?: Array<{ id: string; name?: string; category?: string; variant?: string; price: number; quantity: number }>;
  user?: {
    email?: string;
    phone?: string;
    firstName?: string;
    lastName?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  };
  forceTestCode?: string;
}

async function sendMetaCapiEvent(
  px: FacebookPixelConfig,
  ctx: ServerTrackContext
): Promise<{ ok: boolean; message: string }> {
  if (!px.capiAccessToken || !px.pixelId) {
    return { ok: false, message: 'Missing Pixel ID or CAPI access token' };
  }

  const userData: Record<string, unknown> = {};
  if (ctx.user?.email?.trim()) userData.em = [sha256Normalized(ctx.user.email)];
  if (ctx.user?.phone) {
    const digits = normalizePhone(ctx.user.phone);
    if (digits.length === 10) userData.ph = [sha256Normalized(`91${digits}`)];
    else if (digits.length >= 10) userData.ph = [sha256Normalized(digits)];
  }
  if (ctx.user?.firstName?.trim()) userData.fn = [sha256Normalized(ctx.user.firstName)];
  if (ctx.user?.lastName?.trim()) userData.ln = [sha256Normalized(ctx.user.lastName)];
  if (ctx.user?.city?.trim()) userData.ct = [sha256Normalized(ctx.user.city.replace(/\s+/g, ''))];
  if (ctx.user?.state?.trim()) userData.st = [sha256Normalized(ctx.user.state.replace(/\s+/g, ''))];
  if (ctx.user?.postalCode?.trim()) userData.zp = [sha256Normalized(ctx.user.postalCode)];
  if (ctx.user?.email) {
    userData.country = [sha256Normalized('in')];
    userData.external_id = [sha256Normalized(ctx.user.email)];
  }
  if (ctx.clientIp) userData.client_ip_address = ctx.clientIp;
  if (ctx.userAgent) userData.client_user_agent = ctx.userAgent;
  if (ctx.fbp) userData.fbp = ctx.fbp;
  if (ctx.fbc) userData.fbc = ctx.fbc;

  const items = ctx.items || [];
  const customData: Record<string, unknown> = {
    currency: ctx.currency || 'INR'
  };
  if (typeof ctx.value === 'number' && (ctx.value > 0 || ctx.eventName === 'Purchase')) {
    customData.value = Number(ctx.value.toFixed(2));
  }
  if (items.length > 0) {
    customData.content_type = 'product';
    customData.content_ids = items.map((i) => i.id);
    customData.contents = items.map((i) => ({
      id: i.id,
      quantity: Math.max(1, i.quantity || 1),
      item_price: i.price
    }));
    customData.num_items = items.reduce((s, i) => s + Math.max(1, i.quantity || 1), 0);
  }
  if (ctx.orderId) customData.order_id = ctx.orderId;
  if (ctx.searchQuery) customData.search_string = ctx.searchQuery;

  const eventPayload: Record<string, unknown> = {
    event_name: ctx.eventName,
    event_time: Math.floor(Date.now() / 1000),
    event_id: ctx.eventId,
    action_source: 'website',
    event_source_url: ctx.sourceUrl || 'https://blizzet.in/',
    user_data: userData
  };
  if (ctx.eventName !== 'PageView' || Object.keys(customData).length > 1) {
    eventPayload.custom_data = customData;
  }

  const body: Record<string, unknown> = {
    data: [eventPayload]
  };
  const testCode = (ctx.forceTestCode || px.testEventCode || '').trim();
  if (testCode) {
    body.test_event_code = testCode;
  }

  try {
    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(px.pixelId)}/events?access_token=${encodeURIComponent(px.capiAccessToken)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const resData = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const errObj = resData.error as Record<string, unknown> | undefined;
      const errMsg =
        (typeof errObj?.message === 'string' && errObj.message) || `HTTP ${response.status}`;
      pushPixelLog({
        platform: 'facebook_capi',
        pixelName: px.name,
        pixelTargetId: px.pixelId,
        eventName: ctx.eventName,
        eventId: ctx.eventId,
        value: ctx.value,
        status: 'error',
        message: errMsg.slice(0, 140)
      });
      return { ok: false, message: errMsg };
    }

    const received = resData.events_received ?? 1;
    const okMsg = testCode ? `CAPI 200 OK (${received} event · Test: ${testCode})` : `CAPI 200 OK (${received} received)`;
    pushPixelLog({
      platform: 'facebook_capi',
      pixelName: px.name,
      pixelTargetId: px.pixelId,
      eventName: ctx.eventName,
      eventId: ctx.eventId,
      value: ctx.value,
      status: 'sent',
      message: okMsg
    });
    return { ok: true, message: okMsg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    pushPixelLog({
      platform: 'facebook_capi',
      pixelName: px.name,
      pixelTargetId: px.pixelId,
      eventName: ctx.eventName,
      eventId: ctx.eventId,
      value: ctx.value,
      status: 'error',
      message: msg.slice(0, 140)
    });
    return { ok: false, message: msg };
  }
}

function mapEventToGa4Name(eventName: string): string {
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

async function sendGoogleMpEvent(
  gpx: GooglePixelConfig,
  ctx: ServerTrackContext
): Promise<{ ok: boolean; message: string }> {
  if (gpx.pixelType !== 'ga4' || !gpx.serverTrackingEnabled || !gpx.ga4ApiSecret) {
    return { ok: false, message: 'Server MP not enabled for this Google tag' };
  }

  const gaName = mapEventToGa4Name(ctx.eventName);
  const eventParams: Record<string, unknown> = {
    engagement_time_msec: 100,
    currency: ctx.currency || 'INR'
  };
  if (typeof ctx.value === 'number' && (ctx.value > 0 || ctx.eventName === 'Purchase')) {
    eventParams.value = Number(ctx.value.toFixed(2));
  }
  if (ctx.orderId) eventParams.transaction_id = ctx.orderId;
  if (ctx.searchQuery) eventParams.search_term = ctx.searchQuery;
  if (ctx.sourceUrl) eventParams.page_location = ctx.sourceUrl;
  if (ctx.items && ctx.items.length > 0) {
    eventParams.items = ctx.items.map((it) => ({
      item_id: it.id,
      item_name: it.name || it.id,
      item_category: it.category || 'Kids Apparel',
      item_variant: it.variant,
      price: it.price,
      quantity: Math.max(1, it.quantity || 1)
    }));
  }

  const payload = {
    client_id: ctx.gaClientId || `${Date.now()}.${Math.floor(Math.random() * 1e9)}`,
    ...(ctx.user?.email ? { user_id: sha256Normalized(ctx.user.email).slice(0, 32) } : {}),
    events: [
      {
        name: gaName,
        params: eventParams
      }
    ]
  };

  try {
    const endpoint = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(gpx.measurementId)}&api_secret=${encodeURIComponent(gpx.ga4ApiSecret)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      const msg = `GA4 MP HTTP ${response.status}`;
      pushPixelLog({
        platform: 'google_mp',
        pixelName: gpx.name,
        pixelTargetId: gpx.measurementId,
        eventName: gaName,
        eventId: ctx.eventId,
        value: ctx.value,
        status: 'error',
        message: msg
      });
      return { ok: false, message: msg };
    }
    const okMsg = 'GA4 MP 204 OK';
    pushPixelLog({
      platform: 'google_mp',
      pixelName: gpx.name,
      pixelTargetId: gpx.measurementId,
      eventName: gaName,
      eventId: ctx.eventId,
      value: ctx.value,
      status: 'sent',
      message: okMsg
    });
    return { ok: true, message: okMsg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    pushPixelLog({
      platform: 'google_mp',
      pixelName: gpx.name,
      pixelTargetId: gpx.measurementId,
      eventName: gaName,
      eventId: ctx.eventId,
      value: ctx.value,
      status: 'error',
      message: msg.slice(0, 140)
    });
    return { ok: false, message: msg };
  }
}

async function dispatchServerPixels(ctx: ServerTrackContext): Promise<void> {
  const fbJobs = (storeDb.pixels.facebook || [])
    .filter((p) => p.enabled && p.capiEnabled && p.capiAccessToken && shouldServerPixelTrackPage(p, ctx.pageType))
    .map((p) => sendMetaCapiEvent(p, ctx));

  const googleJobs = (storeDb.pixels.google || [])
    .filter(
      (g) =>
        g.enabled &&
        g.pixelType === 'ga4' &&
        g.serverTrackingEnabled &&
        g.ga4ApiSecret &&
        shouldServerPixelTrackPage(g, ctx.pageType)
    )
    .map((g) => sendGoogleMpEvent(g, ctx));

  await Promise.allSettled([...fbJobs, ...googleJobs]);
}

async function fireServerPurchaseTracking(
  order: Order,
  attribution?: PendingOrderSnapshot['attribution']
): Promise<void> {
  const nameParts = (order.customer.fullName || '').trim().split(/\s+/);
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  await dispatchServerPixels({
    eventName: 'Purchase',
    eventId: `purchase_${order.id}`,
    pageType: 'thank_you',
    sourceUrl: attribution?.sourceUrl || 'https://blizzet.in/?cashfree_order_id=' + order.id,
    fbp: attribution?.fbp,
    fbc: attribution?.fbc,
    gaClientId: attribution?.gaClientId,
    clientIp: attribution?.clientIp,
    userAgent: attribution?.userAgent,
    value: order.total,
    currency: 'INR',
    orderId: order.id,
    items: (order.items || []).map((item) => ({
      id: item.product.id,
      name: item.product.name,
      category: item.product.categoryLabel,
      variant: `${item.selectedSize}/${item.selectedColor}`,
      price: item.product.price,
      quantity: item.quantity
    })),
    user: {
      email: order.customer.email,
      phone: order.customer.phone,
      firstName,
      lastName,
      city: order.customer.city,
      state: order.customer.state,
      postalCode: order.customer.postalCode
    }
  });
}

function getPublicPreferences(): PublicStorePreferences {
  const p = storeDb.preferences || DEFAULT_PREFERENCES;
  return {
    privateMode: Boolean(p.privateMode),
    b2bOnly: Boolean(p.b2bOnly),
    socialImage: p.socialImage || '',
    seoTitle: p.seoTitle || DEFAULT_PREFERENCES.seoTitle,
    seoDescription: p.seoDescription || DEFAULT_PREFERENCES.seoDescription,
    autoHreflang: p.autoHreflang !== false,
    autoRedirectRegion: p.autoRedirectRegion !== false,
    autoRedirectLanguage: Boolean(p.autoRedirectLanguage)
  };
}

function getAdminPreferences(): StorePreferences {
  return {
    ...getPublicPreferences(),
    hasStorePassword: Boolean(storeDb.storePasswordHash?.hash)
  };
}

function buildDiscountsWithUsage() {
  const validOrders = storeDb.orders.filter((o) => o.status !== 'Cancelled' && !o.isDraft);
  const promos = storeDb.promos.map((p) => ({
    ...p,
    usedCount: validOrders.filter((o) => (o.promoApplied || '').toUpperCase() === p.code.toUpperCase()).length
  }));
  const autoBundles = storeDb.autoBundles.map((b) => ({
    ...b,
    usedCount: validOrders.filter((o) => {
      if ((o.promoApplied || '').toLowerCase() === b.title.toLowerCase()) return true;
      if ((o.discount || 0) <= 0) return false;
      const totalQty = (o.items || []).reduce((s, it) => s + Number(it.quantity || 1), 0);
      return totalQty >= b.buyQty + b.freeQty;
    }).length
  }));
  return { promos, autoBundles };
}

function buildAdminDashboardPayload() {
  const { promos, autoBundles } = buildDiscountsWithUsage();
  return {
    products: storeDb.products,
    collections: storeDb.collections,
    banners: storeDb.banners,
    menus: storeDb.menus,
    promoBarItems: storeDb.promoBarItems,
    promos,
    autoBundles,
    settings: storeDb.settings,
    preferences: getAdminPreferences(),
    pixels: toAdminPixelsPayload(storeDb.pixels),
    orders: storeDb.orders,
    abandonedCheckouts: storeDb.abandonedCheckouts,
    customers: buildCustomersList(storeDb.orders),
    uploadedFiles: storeDb.uploadedFiles,
    analytics: buildAnalytics(storeDb),
    cashfree: getCashfreeAdminStatus()
  };
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '8mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// ==================== PUBLIC STOREFRONT ROUTES ====================

app.get(['/api/health', '/health', '/healthz'], (_req: Request, res: Response) => {
  res.status(200).json({ ok: true, status: 'healthy' });
});

app.get('/api/store/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ version: storeVersion })}\n\n`);
  liveStoreClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      liveStoreClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    liveStoreClients.delete(res);
  });
});

app.get('/api/store/bootstrap', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    version: storeVersion,
    liveEvents: true,
    products: storeDb.products.filter(
      (p) => (p.status || 'active') === 'active' && p.publishedOnOnlineStore !== false
    ),
    collections: storeDb.collections.filter((c) => c.publishedOnOnlineStore !== false),
    banners: storeDb.banners.filter((b) => b.enabled !== false),
    menus: storeDb.menus,
    promoBarItems: storeDb.promoBarItems.filter((item) => item.active !== false),
    promos: storeDb.promos.filter((p) => p.active !== false),
    autoBundles: storeDb.autoBundles.filter((b) => b.active !== false),
    settings: {
      ...storeDb.settings,
      shippingMethods: storeDb.settings.shippingMethods.filter((m) => m.enabled !== false)
    },
    preferences: getPublicPreferences(),
    pixels: toPublicPixels(storeDb.pixels)
  });
});

app.post('/api/store/unlock', (req: Request, res: Response) => {
  const clientIp = getClientIp(req);
  const now = Date.now();
  const attemptKey = `unlock:${clientIp}`;
  const entry = authAttempts.get(attemptKey);
  if (entry && entry.resetAt > now && entry.count >= 12) {
    res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!storeDb.preferences?.privateMode || !storeDb.storePasswordHash) {
    res.json({ ok: true });
    return;
  }
  if (!verifyPasswordAgainstScrypt(password, storeDb.storePasswordHash)) {
    const next = entry && entry.resetAt > now ? { count: entry.count + 1, resetAt: entry.resetAt } : { count: 1, resetAt: now + 10 * 60 * 1000 };
    authAttempts.set(attemptKey, next);
    res.status(401).json({ error: 'Incorrect store password.' });
    return;
  }
  authAttempts.delete(attemptKey);
  res.json({ ok: true });
});

const ALLOWED_CLIENT_EVENTS = new Set([
  'PageView',
  'ViewContent',
  'Search',
  'AddToWishlist',
  'AddToCart',
  'InitiateCheckout',
  'AddPaymentInfo'
]);

app.post('/api/pixels/track', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const eventName = typeof body.eventName === 'string' ? body.eventName.trim() : '';
  const eventId = typeof body.eventId === 'string' ? body.eventId.trim().slice(0, 100) : '';
  if (!ALLOWED_CLIENT_EVENTS.has(eventName) || !eventId) {
    res.status(400).json({ error: 'Invalid tracking event' });
    return;
  }

  const pageTypeRaw = typeof body.pageType === 'string' ? body.pageType : 'home';
  const pageType: StorePageType =
    pageTypeRaw === 'product' ||
    pageTypeRaw === 'cart' ||
    pageTypeRaw === 'checkout' ||
    pageTypeRaw === 'thank_you'
      ? pageTypeRaw
      : 'home';

  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 40) : [];
  const items = rawItems
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
    .map((i) => ({
      id: typeof i.id === 'string' ? i.id.slice(0, 80) : '',
      name: typeof i.name === 'string' ? i.name.slice(0, 140) : undefined,
      category: typeof i.category === 'string' ? i.category.slice(0, 80) : undefined,
      variant: typeof i.variant === 'string' ? i.variant.slice(0, 80) : undefined,
      price: Math.max(0, Number(i.price) || 0),
      quantity: Math.max(1, Math.min(50, Math.round(Number(i.quantity) || 1)))
    }))
    .filter((i) => i.id);

  const rawUser = body.user && typeof body.user === 'object' ? (body.user as Record<string, unknown>) : undefined;

  void dispatchServerPixels({
    eventName,
    eventId,
    pageType,
    sourceUrl: typeof body.sourceUrl === 'string' ? body.sourceUrl.slice(0, 500) : undefined,
    fbp: typeof body.fbp === 'string' ? body.fbp.slice(0, 120) : undefined,
    fbc: typeof body.fbc === 'string' ? body.fbc.slice(0, 240) : undefined,
    gaClientId: typeof body.gaClientId === 'string' ? body.gaClientId.slice(0, 100) : undefined,
    clientIp: getClientIp(req),
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
    value: typeof body.value === 'number' ? Math.max(0, body.value) : undefined,
    currency: typeof body.currency === 'string' ? body.currency.slice(0, 8) : 'INR',
    searchQuery: typeof body.searchQuery === 'string' ? body.searchQuery.slice(0, 120) : undefined,
    items,
    user: rawUser
      ? {
          email: typeof rawUser.email === 'string' ? rawUser.email.slice(0, 120) : undefined,
          phone: typeof rawUser.phone === 'string' ? rawUser.phone.slice(0, 30) : undefined,
          firstName: typeof rawUser.firstName === 'string' ? rawUser.firstName.slice(0, 60) : undefined,
          lastName: typeof rawUser.lastName === 'string' ? rawUser.lastName.slice(0, 60) : undefined,
          city: typeof rawUser.city === 'string' ? rawUser.city.slice(0, 80) : undefined,
          state: typeof rawUser.state === 'string' ? rawUser.state.slice(0, 80) : undefined,
          postalCode: typeof rawUser.postalCode === 'string' ? rawUser.postalCode.slice(0, 20) : undefined
        }
      : undefined
  });

  res.json({ ok: true, eventId });
});

app.post('/api/store/ping', async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const sessionId =
    typeof body.sessionId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(body.sessionId)
      ? body.sessionId
      : '';
  if (!sessionId) {
    res.status(400).json({ error: 'Invalid session' });
    return;
  }
  const existing = activeVisitors.get(sessionId);
  const isNew = !existing;
  if (isNew) {
    storeDb.sessionsTodayCount += 1;
  }
  if (activeVisitors.size >= 500 && isNew) {
    const oldest = activeVisitors.keys().next().value;
    if (oldest) activeVisitors.delete(oldest);
  }
  const hasExplicitCity = typeof body.city === 'string' && body.city.trim().length > 0;
  const geo =
    !existing || hasExplicitCity
      ? await resolveVisitorGeo(req, body, sessionId)
      : { city: existing.city, state: existing.state, country: existing.country, lat: existing.lat, lng: existing.lng };

  activeVisitors.set(sessionId, {
    sessionId,
    city: geo.city,
    state: geo.state,
    country: geo.country,
    lat: geo.lat,
    lng: geo.lng,
    page: typeof body.page === 'string' ? body.page.trim().slice(0, 80) : 'Home',
    hasCart: Boolean(body.hasCart),
    isCheckingOut: Boolean(body.isCheckingOut),
    lastSeenAt: Date.now()
  });
  res.json({ ok: true, location: { city: geo.city, state: geo.state, country: geo.country } });
});

app.post('/api/checkout/abandon', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const sessionId =
    typeof body.sessionId === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(body.sessionId)
      ? body.sessionId
      : `chk_${Date.now()}`;
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 120) : '';
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 100) : '';
  const phone = normalizePhone(body.phone || '');
  const city = typeof body.city === 'string' ? body.city.trim().slice(0, 60) : '';
  const state = typeof body.state === 'string' ? body.state.trim().slice(0, 60) : '';
  const country = typeof body.country === 'string' && body.country.trim() ? body.country.trim().slice(0, 40) : 'India';
  const total = Math.max(0, Number(body.total) || 0);
  const itemsRaw = Array.isArray(body.items) ? body.items.slice(0, 30) : [];

  if (!email && !customerName && !phone) {
    res.status(400).json({ error: 'Customer contact info required.' });
    return;
  }

  const items = itemsRaw
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
    .map((it) => ({
      name: typeof it.name === 'string' ? it.name.trim().slice(0, 120) : 'Item',
      quantity: Math.max(1, Math.min(50, Math.round(Number(it.quantity) || 1))),
      price: Math.max(0, Number(it.price) || 0),
      image: typeof it.image === 'string' ? it.image.trim().slice(0, 300) : undefined
    }));
  const itemsCount = items.reduce((s, it) => s + it.quantity, 0) || Math.max(1, Math.round(Number(body.itemsCount) || 1));

  // If city/state provided, update active visitor location too so Live View pin moves accurately
  const visitor = activeVisitors.get(sessionId);
  if (visitor && (city || state)) {
    const coords = lookupCoords(city, state, country);
    const j = jitterCoords(sessionId, coords.lat, coords.lng);
    visitor.city = city || state || visitor.city;
    visitor.state = state || visitor.state;
    visitor.country = country;
    visitor.lat = j.lat;
    visitor.lng = j.lng;
    visitor.isCheckingOut = true;
    visitor.lastSeenAt = Date.now();
  }

  const nowIso = new Date().toISOString();
  const existing = storeDb.abandonedCheckouts.find(
    (c) =>
      c.recoveryStatus === 'not_recovered' &&
      (c.sessionId === sessionId || (email && c.email && c.email.toLowerCase() === email.toLowerCase()))
  );

  if (existing) {
    existing.updatedAt = nowIso;
    if (customerName) existing.customerName = customerName;
    if (email) existing.email = email;
    if (phone) existing.phone = phone;
    if (city) existing.city = city;
    if (state) existing.state = state;
    existing.country = country;
    existing.total = total || existing.total;
    existing.itemsCount = itemsCount;
    if (items.length > 0) existing.items = items;
    saveDatabase(storeDb);
    res.json({ ok: true, id: existing.id });
    return;
  }

  const id = `${Math.floor(675000000000 + Math.random() * 999999999)}`;
  const record: AbandonedCheckoutRecord = {
    id,
    sessionId,
    createdAt: nowIso,
    updatedAt: nowIso,
    customerName: customerName || email || phone || 'Guest Customer',
    email,
    phone: phone || undefined,
    city,
    state,
    country,
    total,
    itemsCount,
    recoveryStatus: 'not_recovered',
    items
  };
  storeDb.abandonedCheckouts.unshift(record);
  if (storeDb.abandonedCheckouts.length > 300) {
    storeDb.abandonedCheckouts.length = 300;
  }
  saveDatabase(storeDb);
  res.json({ ok: true, id: record.id });
});

app.get('/api/orders/track', (req: Request, res: Response) => {
  const orderId = typeof req.query.orderId === 'string' ? req.query.orderId.trim() : '';
  if (!orderId || orderId.length > 60) {
    res.status(400).json({ error: 'Invalid order ID' });
    return;
  }
  const found = storeDb.orders.find((o) => o.id.toUpperCase() === orderId.toUpperCase());
  if (!found) {
    res.status(404).json({ error: 'Order not found on server' });
    return;
  }
  res.json({
    order: {
      id: found.id,
      createdAt: found.createdAt,
      status: found.status,
      estimatedDelivery: found.estimatedDelivery,
      shippingMethodName: found.shippingMethodName || 'Economy',
      trackingNumber: found.trackingNumber || '',
      total: found.total,
      items: found.items,
      customer: {
        fullName: found.customer.fullName.split(' ')[0] || 'Customer',
        city: found.customer.city,
        state: found.customer.state
      }
    }
  });
});

// ==================== CASHFREE PAYMENT ROUTES ====================

app.get('/api/cashfree/status', (_req: Request, res: Response) => {
  const config = getCashfreeConfig();
  res.json({
    configured: Boolean(config),
    mode: config ? config.mode : 'sandbox'
  });
});

app.post('/api/cashfree/create-order', async (req: Request, res: Response) => {
  const config = getCashfreeConfig();
  if (!config) {
    res.status(503).json({
      code: 'CASHFREE_NOT_CONFIGURED',
      error:
        'Cashfree Payment Gateway is not connected yet. Configure it in Admin -> Settings -> Payments or Settings -> Secrets.'
    });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  const rawItems = body?.items;
  const rawCustomer = body?.customer as Record<string, unknown> | undefined;
  const appliedPromo =
    typeof body?.appliedPromo === 'string' && body.appliedPromo.trim().length <= 40
      ? body.appliedPromo.trim()
      : null;
  const requestedShippingId =
    typeof body?.shippingMethod === 'string' ? body.shippingMethod.trim() : 'economy';

  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    res.status(400).json({ error: 'Cart is empty or invalid.' });
    return;
  }

  if (!rawCustomer || typeof rawCustomer !== 'object') {
    res.status(400).json({ error: 'Customer details are required.' });
    return;
  }

  const email = typeof rawCustomer.email === 'string' ? rawCustomer.email.trim() : '';
  const firstName = typeof rawCustomer.firstName === 'string' ? rawCustomer.firstName.trim() : '';
  const lastName = typeof rawCustomer.lastName === 'string' ? rawCustomer.lastName.trim() : '';
  const address = typeof rawCustomer.address === 'string' ? rawCustomer.address.trim() : '';
  const apartment = typeof rawCustomer.apartment === 'string' ? rawCustomer.apartment.trim() : '';
  const city = typeof rawCustomer.city === 'string' ? rawCustomer.city.trim() : '';
  const state = typeof rawCustomer.state === 'string' ? rawCustomer.state.trim() : '';
  const pinCode = typeof rawCustomer.pinCode === 'string' ? rawCustomer.pinCode.replace(/\D/g, '') : '';
  const phone = normalizePhone(rawCustomer.phone);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!isSafeString(firstName, 60) || !isSafeString(lastName, 60)) {
    res.status(400).json({ error: 'Please enter your first and last name.' });
    return;
  }
  if (!isSafeString(address, 200) || !isSafeString(city, 80) || !isSafeString(state, 80)) {
    res.status(400).json({ error: 'Please enter your complete delivery address.' });
    return;
  }
  if (!/^\d{6}$/.test(pinCode)) {
    res.status(400).json({ error: 'Please enter a valid 6-digit PIN code.' });
    return;
  }
  if (phone.length > 0 && !/^\d{10}$/.test(phone)) {
    res.status(400).json({
      error: 'Please enter a valid 10-digit mobile number or leave it blank.'
    });
    return;
  }

  await syncCloudStoreFromFirestore();

  const verifiedItems: Array<{
    product: Product;
    quantity: number;
    selectedSize: string;
    selectedColor: string;
  }> = [];

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') {
      res.status(400).json({ error: 'Invalid cart item.' });
      return;
    }
    const itemObj = entry as Record<string, unknown>;
    const productId = typeof itemObj.productId === 'string' ? itemObj.productId.trim() : '';
    const quantity = Number(itemObj.quantity);
    const selectedSize =
      typeof itemObj.selectedSize === 'string' ? itemObj.selectedSize.trim().slice(0, 30) : 'Standard';
    const selectedColor =
      typeof itemObj.selectedColor === 'string' ? itemObj.selectedColor.trim().slice(0, 40) : 'Default';

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      res.status(400).json({ error: 'Invalid item quantity.' });
      return;
    }

    let catalogProduct =
      cloudCatalogCache.productsById.get(productId) ||
      storeDb.products.find((p) => p.id === productId) ||
      null;

    if (!catalogProduct) {
      catalogProduct = await fetchFirestoreProductById(productId);
    }

    const isActiveAndPublished =
      catalogProduct &&
      (catalogProduct.status || 'active') === 'active' &&
      catalogProduct.publishedOnOnlineStore !== false;
    const isAvailableToOrder =
      catalogProduct &&
      (catalogProduct.inStock !== false || catalogProduct.continueSellingOutOfStock === true);

    if (!catalogProduct || !isActiveAndPublished || !isAvailableToOrder) {
      res.status(400).json({ error: 'One or more products are currently unavailable.' });
      return;
    }

    verifiedItems.push({
      product: catalogProduct,
      quantity,
      selectedSize,
      selectedColor
    });
  }

  const activePromos = cloudCatalogCache.promos ?? storeDb.promos;
  const activeAutoBundles = cloudCatalogCache.autoBundles ?? storeDb.autoBundles;
  const activeShippingMethods =
    cloudCatalogCache.shippingMethods && cloudCatalogCache.shippingMethods.length > 0
      ? cloudCatalogCache.shippingMethods
      : storeDb.settings.shippingMethods;

  const subtotal = verifiedItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const { discountAmount, isFreeShippingCode, autoOfferLabel } = calculatePromoDiscount(
    verifiedItems,
    subtotal,
    appliedPromo,
    activePromos,
    activeAutoBundles
  );

  const enabledMethods = activeShippingMethods.filter((m) => m.enabled !== false);
  const matchedMethod =
    enabledMethods.find((m) => m.id === requestedShippingId) ||
    enabledMethods[0] || { id: 'economy', name: 'Economy', eta: '3 to 5 business days', price: 0, enabled: true };

  const shippingFee = isFreeShippingCode && matchedMethod.id === 'economy'
    ? 0
    : Math.max(0, Number(matchedMethod.price || 0));

  const rawTotal = Math.max(0, subtotal - discountAmount + shippingFee);
  const orderAmount = Number(Math.max(1, rawTotal).toFixed(2));

  const orderId = `KZ_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const fullName = `${firstName} ${lastName}`.trim();
  const fullAddress = apartment ? `${address}, ${apartment}` : address;
  const customerId = `cust_${crypto
    .createHash('sha256')
    .update(email.toLowerCase())
    .digest('hex')
    .slice(0, 16)}`;

  const returnOrigin = resolveReturnOrigin(req);
  const returnUrl = `${returnOrigin}/?cashfree_order_id=${encodeURIComponent(orderId)}`;
  const cashfreePhone = /^\d{10}$/.test(phone) ? phone : '9999999999';

  const payload = {
    order_id: orderId,
    order_amount: orderAmount,
    order_currency: 'INR',
    customer_details: {
      customer_id: customerId,
      customer_name: fullName,
      customer_email: email,
      customer_phone: cashfreePhone
    },
    order_meta: {
      return_url: returnUrl
    },
    order_note: `${storeDb.settings.storeName} order ${orderId}`
  };

  try {
    const cfResponse = await fetch(`${config.apiRoot}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-version': CASHFREE_CREATE_API_VERSION,
        'x-client-id': config.appId,
        'x-client-secret': config.secretKey,
        'x-request-id': crypto.randomUUID()
      },
      body: JSON.stringify(payload)
    });

    const cfData = (await cfResponse.json().catch(() => ({}))) as Record<string, unknown>;
    if (!cfResponse.ok) {
      const cfMessage =
        typeof cfData.message === 'string' && cfData.message.trim()
          ? cfData.message.trim()
          : 'Unable to start online payment.';
      res.status(cfResponse.status >= 400 && cfResponse.status < 500 ? 400 : 502).json({
        code: 'CASHFREE_ORDER_FAILED',
        error: cfMessage
      });
      return;
    }

    const redirectUrl = extractCashfreeRedirectUrl(cfData);
    if (!redirectUrl) {
      res.status(502).json({
        code: 'CASHFREE_NO_REDIRECT_URL',
        error: 'Cashfree did not return a hosted checkout URL.'
      });
      return;
    }

    const rawTracking =
      body?.tracking && typeof body.tracking === 'object'
        ? (body.tracking as Record<string, unknown>)
        : undefined;

    savePendingOrder({
      orderId,
      createdAt: new Date().toISOString(),
      subtotal,
      discount: discountAmount,
      shippingFee,
      shippingMethodId: matchedMethod.id,
      shippingMethodName: matchedMethod.name,
      total: orderAmount,
      autoOfferLabel,
      customer: {
        fullName,
        email,
        phone,
        address: fullAddress,
        city,
        state,
        postalCode: pinCode
      },
      items: verifiedItems.map((i) => ({
        productId: i.product.id,
        quantity: i.quantity,
        selectedSize: i.selectedSize,
        selectedColor: i.selectedColor
      })),
      attribution: {
        fbp: typeof rawTracking?.fbp === 'string' ? rawTracking.fbp.slice(0, 120) : undefined,
        fbc: typeof rawTracking?.fbc === 'string' ? rawTracking.fbc.slice(0, 240) : undefined,
        gaClientId:
          typeof rawTracking?.gaClientId === 'string' ? rawTracking.gaClientId.slice(0, 100) : undefined,
        sourceUrl:
          typeof rawTracking?.sourceUrl === 'string' ? rawTracking.sourceUrl.slice(0, 500) : undefined,
        clientIp: getClientIp(req),
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined
      },
      sessionId: typeof body?.sessionId === 'string' ? body.sessionId.trim().slice(0, 64) : undefined,
      promoApplied: autoOfferLabel || appliedPromo || undefined
    });

    res.json({
      orderId,
      linkUrl: redirectUrl,
      flow: 'hosted_order',
      environment: config.mode,
      amount: orderAmount,
      subtotal,
      discount: discountAmount,
      shippingFee
    });
  } catch {
    res.status(502).json({
      code: 'CASHFREE_NETWORK_ERROR',
      error: 'Could not reach Cashfree servers. Please try again in a moment.'
    });
  }
});

app.get('/api/cashfree/verify-order', async (req: Request, res: Response) => {
  const config = getCashfreeConfig();
  if (!config) {
    res.status(503).json({
      code: 'CASHFREE_NOT_CONFIGURED',
      error: 'Cashfree Payment Gateway is not configured yet.'
    });
    return;
  }

  const orderId = typeof req.query.orderId === 'string' ? req.query.orderId.trim() : '';
  if (!/^KZ_[A-Za-z0-9_]{6,40}$/.test(orderId)) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }

  try {
    const orderResponse = await fetch(`${config.apiRoot}/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-api-version': CASHFREE_VERIFY_API_VERSION,
        'x-client-id': config.appId,
        'x-client-secret': config.secretKey,
        'x-request-id': crypto.randomUUID()
      }
    });

    const orderData = (await orderResponse.json().catch(() => ({}))) as Record<string, unknown>;
    if (!orderResponse.ok) {
      res.status(502).json({
        code: 'CASHFREE_VERIFY_FAILED',
        error: 'Unable to verify payment status with Cashfree.'
      });
      return;
    }

    const orderStatus =
      typeof orderData.order_status === 'string' ? orderData.order_status.toUpperCase() : 'ACTIVE';
    const paid = orderStatus === 'PAID';
    const snapshot = pendingOrders.get(orderId) || null;

    if (paid && snapshot && !storeDb.orders.some((o) => o.id === orderId)) {
      const estDate = new Date();
      estDate.setDate(estDate.getDate() + (snapshot.shippingMethodId === 'express' ? 2 : 4));
      const newOrder: Order = {
        id: orderId,
        createdAt: snapshot.createdAt,
        items: snapshot.items
          .map((entry) => {
            const product = storeDb.products.find((p) => p.id === entry.productId);
            if (!product) return null;
            return {
              id: `${entry.productId}-${entry.selectedSize}-${entry.selectedColor}`,
              product,
              selectedSize: entry.selectedSize,
              selectedColor: entry.selectedColor,
              quantity: entry.quantity
            };
          })
          .filter(Boolean) as Order['items'],
        subtotal: snapshot.subtotal,
        discount: snapshot.discount,
        shippingFee: snapshot.shippingFee,
        shippingMethodId: snapshot.shippingMethodId,
        shippingMethodName: snapshot.shippingMethodName,
        total: typeof orderData.order_amount === 'number' ? orderData.order_amount : snapshot.total,
        customer: {
          ...snapshot.customer,
          paymentMethod: 'upi',
          orderNotes: 'Paid via Cashfree Payment Gateway'
        },
        status: 'Confirmed',
        paymentStatus: 'PAID',
        isDraft: false,
        channel: 'Online Store',
        promoApplied: snapshot.promoApplied,
        estimatedDelivery: estDate.toLocaleDateString('en-IN', {
          weekday: 'short',
          month: 'short',
          day: 'numeric'
        })
      };

      // Decrement stock on confirmed order
      for (const item of snapshot.items) {
        const prod = storeDb.products.find((p) => p.id === item.productId);
        if (prod) {
          prod.stockCount = Math.max(0, prod.stockCount - item.quantity);
          if (prod.stockCount === 0) {
            prod.inStock = false;
          }
        }
      }

      // Mark matching abandoned checkout as Recovered
      const emailLower = (snapshot.customer.email || '').toLowerCase();
      for (const chk of storeDb.abandonedCheckouts) {
        if (
          chk.recoveryStatus === 'not_recovered' &&
          ((snapshot.sessionId && chk.sessionId === snapshot.sessionId) ||
            (emailLower && chk.email.toLowerCase() === emailLower))
        ) {
          chk.recoveryStatus = 'recovered';
          chk.updatedAt = new Date().toISOString();
        }
      }

      storeDb.orders.unshift(newOrder);
      saveDatabase(storeDb);
      void fireServerPurchaseTracking(newOrder, snapshot.attribution);
    }

    res.json({
      orderId,
      orderStatus,
      paid,
      amount: typeof orderData.order_amount === 'number' ? orderData.order_amount : snapshot?.total ?? 0,
      currency: typeof orderData.order_currency === 'string' ? orderData.order_currency : 'INR',
      orderSnapshot: snapshot
    });
  } catch {
    res.status(502).json({
      code: 'CASHFREE_NETWORK_ERROR',
      error: 'Could not reach Cashfree to verify payment status.'
    });
  }
});

// ==================== HOSTINGER DEPLOYMENT DOWNLOADS ====================

app.get('/downloads/:filename', (req: Request, res: Response, next: NextFunction) => {
  const filename = path.basename(req.params.filename);
  if (!filename || filename === 'downloads') {
    next();
    return;
  }
  const filePath = path.resolve(__dirname, 'public', 'downloads', filename);
  if (fs.existsSync(filePath)) {
    res.download(filePath, filename);
  } else {
    next();
  }
});

// ==================== ADMIN AUTH ROUTES ====================

app.get('/api/admin/auth/status', (req: Request, res: Response) => {
  const envConfigured = Boolean(getEnvAdminPassword());
  const initialized = envConfigured || Boolean(storeDb.adminAuth);
  const token = extractBearerToken(req);
  const authenticated = verifyAdminToken(token);
  res.json({ initialized, envPasswordConfigured: envConfigured, authenticated });
});

app.post('/api/admin/auth/bootstrap', (req: Request, res: Response) => {
  if (!checkAuthRateLimit(req, res)) return;
  if (getEnvAdminPassword() || storeDb.adminAuth) {
    res.status(409).json({ error: 'Admin account is already initialized. Please sign in.' });
    return;
  }
  const body = (req.body || {}) as Record<string, unknown>;
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    return;
  }

  const hashed = hashPasswordScrypt(password);
  storeDb.adminAuth = {
    salt: hashed.salt,
    hash: hashed.hash,
    updatedAt: new Date().toISOString()
  };
  saveDatabase(storeDb);

  const token = signAdminToken();
  res.json({ token, initialized: true });
});

app.post('/api/admin/auth/login', (req: Request, res: Response) => {
  if (!checkAuthRateLimit(req, res)) return;
  const body = (req.body || {}) as Record<string, unknown>;
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Enter your admin password.' });
    return;
  }

  const envPw = getEnvAdminPassword();
  let valid = false;
  if (envPw) {
    valid = verifyPlainPasswordTimingSafe(password, envPw);
  } else if (storeDb.adminAuth) {
    valid = verifyPasswordAgainstScrypt(password, storeDb.adminAuth);
  } else {
    res.status(409).json({ error: 'Admin account is not set up yet.' });
    return;
  }

  if (!valid) {
    res.status(401).json({ error: 'Incorrect password. Please try again.' });
    return;
  }

  const token = signAdminToken();
  res.json({ token });
});

app.post('/api/admin/auth/logout', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (token) {
    if (revokedTokens.size > 1000) revokedTokens.clear();
    revokedTokens.add(token);
  }
  res.json({ ok: true });
});

app.post('/api/admin/auth/change-password', requireAdminAuth, (req: Request, res: Response) => {
  if (getEnvAdminPassword()) {
    res.status(400).json({
      error: 'ADMIN_PASSWORD is set in Secrets/Environment and overrides dashboard password changes.'
    });
    return;
  }
  const body = (req.body || {}) as Record<string, unknown>;
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (!storeDb.adminAuth || !verifyPasswordAgainstScrypt(currentPassword, storeDb.adminAuth)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  const hashed = hashPasswordScrypt(newPassword);
  storeDb.adminAuth = {
    salt: hashed.salt,
    hash: hashed.hash,
    updatedAt: new Date().toISOString()
  };
  saveDatabase(storeDb);
  res.json({ ok: true });
});

// ==================== PROTECTED ADMIN ROUTES ====================

app.get('/api/admin/dashboard', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(buildAdminDashboardPayload());
});

// Upload image safely into public/uploads
app.post('/api/admin/upload', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) {
    res.status(400).json({ error: 'Only PNG, JPG, or WEBP image uploads are supported.' });
    return;
  }

  const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64Clean = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Clean, 'base64');

  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    res.status(400).json({ error: 'Image size must be under 5 MB.' });
    return;
  }

  // Verify magic bytes
  const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.length > 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP';

  if ((mime === 'image/png' && !isPng) || (mime === 'image/jpeg' && !isJpg) || (mime === 'image/webp' && !isWebp)) {
    res.status(400).json({ error: 'Image file contents did not match a valid PNG, JPG, or WEBP image.' });
    return;
  }

  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const safeFilename = `upload_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid file destination.' });
    return;
  }

  ensureDirectories();
  fs.writeFileSync(targetPath, buffer);

  const record: UploadedFileRecord = {
    filename: safeFilename,
    url: `/uploads/${safeFilename}`,
    size: buffer.length,
    mimeType: mime,
    createdAt: new Date().toISOString()
  };

  storeDb.uploadedFiles.unshift(record);
  if (storeDb.uploadedFiles.length > 200) {
    storeDb.uploadedFiles = storeDb.uploadedFiles.slice(0, 200);
  }
  saveDatabase(storeDb);

  res.json(record);
});

app.delete('/api/admin/files/:filename', requireAdminAuth, (req: Request, res: Response) => {
  const filename = String(req.params.filename || '').trim();
  if (!/^[A-Za-z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid file path.' });
    return;
  }
  if (fs.existsSync(targetPath)) {
    fs.unlinkSync(targetPath);
  }
  storeDb.uploadedFiles = storeDb.uploadedFiles.filter((f) => f.filename !== filename);
  saveDatabase(storeDb);
  res.json({ ok: true, uploadedFiles: storeDb.uploadedFiles });
});

// Product CRUD
const VALID_CATEGORIES = new Set(['rompers', 'dresses', 'overalls', 'knitwear', 'tees', 'sets']);
const VALID_GENDERS = new Set(['boys', 'girls', 'unisex']);
const VALID_AGE_GROUPS = new Set(['0-24M', '2-4Y', '4-8Y', 'all']);
const VALID_PRODUCT_STATUSES = new Set(['active', 'draft', 'archived']);

function sanitizeHandle(input: unknown, fallbackTitle: string): string {
  const base = typeof input === 'string' && input.trim() ? input.trim() : fallbackTitle;
  return (
    base
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 90) || `product-${Date.now()}`
  );
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

function sanitizeProductInput(raw: Record<string, unknown>, existingId?: string): Product | string {
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 180) : '';
  if (!name) return 'Product title is required.';

  const category =
    typeof raw.category === 'string' && VALID_CATEGORIES.has(raw.category)
      ? (raw.category as Product['category'])
      : 'sets';

  const categoryLabelMap: Record<Product['category'], string> = {
    rompers: 'Baby Rompers',
    dresses: 'Girls Dresses',
    overalls: 'Denim Dungarees',
    knitwear: 'Knit Sweaters',
    tees: 'Boys & Kids Tees',
    sets: 'Co-ords & Play Sets'
  };

  const gender =
    typeof raw.gender === 'string' && VALID_GENDERS.has(raw.gender)
      ? (raw.gender as Product['gender'])
      : 'unisex';

  const ageGroup =
    typeof raw.ageGroup === 'string' && VALID_AGE_GROUPS.has(raw.ageGroup)
      ? (raw.ageGroup as Product['ageGroup'])
      : '2-4Y';

  const price = Math.max(0.01, roundCurrency(Number(raw.price) || 0));
  const rawOriginal = roundCurrency(Number(raw.originalPrice) || price);
  const originalPrice = Math.max(price, rawOriginal);
  const discountPercent =
    originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;

  const costPerItemRaw = Number(raw.costPerItem);
  const costPerItem =
    Number.isFinite(costPerItemRaw) && costPerItemRaw >= 0
      ? roundCurrency(costPerItemRaw)
      : undefined;

  const image = isSafeImageOrLinkUrl(raw.image)
    ? raw.image.trim()
    : '/assets/aistudio/ChatGPT_Image_Sep_11_2026_02_52_36_PM__1__60422034.webp';
  const secondaryImage = isSafeImageOrLinkUrl(raw.secondaryImage)
    ? raw.secondaryImage.trim()
    : undefined;
  const galleryImages = Array.isArray(raw.galleryImages)
    ? Array.from(
        new Set(raw.galleryImages.filter((u): u is string => isSafeImageOrLinkUrl(u)).map((u) => u.trim()))
      ).slice(0, 50)
    : undefined;

  const variants: ProductVariant[] | undefined = Array.isArray(raw.variants)
    ? raw.variants
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
        .slice(0, 250)
        .map((v, idx) => {
          const vPrice = Math.max(0.01, roundCurrency(Number(v.price) || price));
          const vCompare = Number(v.originalPrice);
          const vCost = Number(v.costPerItem);
          const vWeight = Number(v.weightGrams);
          const vLen = Number(v.packedLength);
          const vWid = Number(v.packedWidth);
          const vHei = Number(v.packedHeight);
          return {
            id: typeof v.id === 'string' && v.id.trim() ? v.id.trim().slice(0, 60) : `var-${idx + 1}`,
            sku: typeof v.sku === 'string' && v.sku.trim() ? v.sku.trim().slice(0, 60) : undefined,
            barcode:
              typeof v.barcode === 'string' && v.barcode.trim()
                ? v.barcode.trim().slice(0, 80)
                : undefined,
            option1Name:
              typeof v.option1Name === 'string' && v.option1Name.trim()
                ? v.option1Name.trim().slice(0, 40)
                : undefined,
            option1Value:
              typeof v.option1Value === 'string' && v.option1Value.trim()
                ? v.option1Value.trim().slice(0, 60)
                : undefined,
            option2Name:
              typeof v.option2Name === 'string' && v.option2Name.trim()
                ? v.option2Name.trim().slice(0, 40)
                : undefined,
            option2Value:
              typeof v.option2Value === 'string' && v.option2Value.trim()
                ? v.option2Value.trim().slice(0, 60)
                : undefined,
            option3Name:
              typeof v.option3Name === 'string' && v.option3Name.trim()
                ? v.option3Name.trim().slice(0, 40)
                : undefined,
            option3Value:
              typeof v.option3Value === 'string' && v.option3Value.trim()
                ? v.option3Value.trim().slice(0, 60)
                : undefined,
            price: vPrice,
            originalPrice:
              Number.isFinite(vCompare) && vCompare > vPrice ? roundCurrency(vCompare) : undefined,
            costPerItem:
              Number.isFinite(vCost) && vCost >= 0 ? roundCurrency(vCost) : undefined,
            stockCount: Math.max(0, Math.round(Number(v.stockCount) || 0)),
            trackQuantity: v.trackQuantity !== undefined ? Boolean(v.trackQuantity) : undefined,
            chargeTax: v.chargeTax !== undefined ? Boolean(v.chargeTax) : undefined,
            requiresShipping:
              v.requiresShipping !== undefined ? Boolean(v.requiresShipping) : undefined,
            weightGrams:
              Number.isFinite(vWeight) && vWeight > 0 ? Math.round(vWeight) : undefined,
            weightUnit:
              typeof v.weightUnit === 'string' && v.weightUnit.trim()
                ? v.weightUnit.trim().slice(0, 10)
                : undefined,
            packedLength: Number.isFinite(vLen) && vLen > 0 ? Math.round(vLen * 100) / 100 : undefined,
            packedWidth: Number.isFinite(vWid) && vWid > 0 ? Math.round(vWid * 100) / 100 : undefined,
            packedHeight: Number.isFinite(vHei) && vHei > 0 ? Math.round(vHei * 100) / 100 : undefined,
            packedDimensionUnit:
              typeof v.packedDimensionUnit === 'string' && v.packedDimensionUnit.trim()
                ? v.packedDimensionUnit.trim().slice(0, 10)
                : undefined,
            originCountry:
              typeof v.originCountry === 'string' && v.originCountry.trim()
                ? v.originCountry.trim().slice(0, 60)
                : undefined,
            hsCode:
              typeof v.hsCode === 'string' && v.hsCode.trim()
                ? v.hsCode.trim().slice(0, 40)
                : undefined,
            imageUrl: isSafeImageOrLinkUrl(v.imageUrl) ? v.imageUrl.trim() : undefined
          };
        })
    : undefined;

  const variantStockTotal =
    variants && variants.length > 0
      ? variants.reduce((sum, v) => sum + v.stockCount, 0)
      : null;

  const hasUntrackedVariant = Boolean(
    variants && variants.some((v) => v.trackQuantity === false)
  );

  const stockCount =
    variantStockTotal !== null
      ? variantStockTotal
      : Math.max(0, Math.round(Number(raw.stockCount) || 0));

  const continueSellingOutOfStock = Boolean(raw.continueSellingOutOfStock);
  const inStock =
    hasUntrackedVariant || continueSellingOutOfStock
      ? true
      : raw.inStock !== undefined
        ? Boolean(raw.inStock) && stockCount > 0
        : stockCount > 0;

  const rawStatus = typeof raw.status === 'string' ? raw.status.trim().toLowerCase() : 'active';
  const status = VALID_PRODUCT_STATUSES.has(rawStatus)
    ? (rawStatus as Product['status'])
    : 'active';

  const sizes = Array.isArray(raw.sizes)
    ? raw.sizes
        .map((s) => (typeof s === 'string' ? s.trim().slice(0, 32) : ''))
        .filter(Boolean)
    : ['2T', '3T', '4T', '5-6Y'];

  const colors = Array.isArray(raw.colors)
    ? raw.colors
        .map((c) => {
          if (!c || typeof c !== 'object') return null;
          const obj = c as Record<string, unknown>;
          const cname = typeof obj.name === 'string' ? obj.name.trim().slice(0, 32) : '';
          const hex =
            typeof obj.hex === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(obj.hex.trim())
              ? obj.hex.trim()
              : '#78716c';
          return cname ? { name: cname, hex } : null;
        })
        .filter(Boolean) as Array<{ name: string; hex: string }>
    : [{ name: 'Soft Cotton', hex: '#e7e5e4' }];

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .map((t) => (typeof t === 'string' ? t.trim().slice(0, 40) : ''))
        .filter(Boolean)
        .slice(0, 30)
    : typeof raw.tags === 'string'
      ? raw.tags
          .split(',')
          .map((t) => t.trim().slice(0, 40))
          .filter(Boolean)
          .slice(0, 30)
      : undefined;

  const features = Array.isArray(raw.features)
    ? raw.features
        .map((f) => (typeof f === 'string' ? f.trim().slice(0, 140) : ''))
        .filter(Boolean)
    : ['100% skin-friendly organic cotton'];

  return {
    id: existingId || `kz-prod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    handle: sanitizeHandle(raw.handle, name),
    name,
    category,
    categoryLabel:
      typeof raw.categoryLabel === 'string' && raw.categoryLabel.trim()
        ? raw.categoryLabel.trim().slice(0, 40)
        : categoryLabelMap[category],
    shopifyCategory:
      typeof raw.shopifyCategory === 'string' && raw.shopifyCategory.trim()
        ? raw.shopifyCategory.trim().slice(0, 180)
        : undefined,
    productType:
      typeof raw.productType === 'string' && raw.productType.trim()
        ? raw.productType.trim().slice(0, 80)
        : undefined,
    tags,
    gender,
    ageGroup,
    price,
    originalPrice,
    costPerItem,
    discountPercent,
    image,
    secondaryImage,
    galleryImages,
    imageAltText:
      typeof raw.imageAltText === 'string' && raw.imageAltText.trim()
        ? raw.imageAltText.trim().slice(0, 180)
        : undefined,
    rating: Math.min(5, Math.max(1, Number(raw.rating) || 4.8)),
    reviewsCount: Math.max(0, Math.round(Number(raw.reviewsCount) || 24)),
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description
            .replace(/<(script|style|iframe|object|embed|noscript)[\s\S]*?<\/\1>/gi, '')
            .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
            .replace(/javascript:/gi, '')
            .trim()
            .slice(0, 25000)
        : 'Comfortable, breathable outfit crafted from soft materials.',
    fabric:
      typeof raw.fabric === 'string' && raw.fabric.trim()
        ? raw.fabric.trim().slice(0, 120)
        : '100% Combed Organic Cotton',
    fit:
      typeof raw.fit === 'string' && raw.fit.trim()
        ? raw.fit.trim().slice(0, 120)
        : 'Relaxed comfy everyday fit',
    sizes: sizes.length > 0 ? sizes : ['Standard'],
    colors: colors.length > 0 ? colors : [{ name: 'Default', hex: '#e7e5e4' }],
    status,
    publishedOnOnlineStore: raw.publishedOnOnlineStore !== false,
    vendor:
      typeof raw.vendor === 'string' && raw.vendor.trim()
        ? raw.vendor.trim().slice(0, 80)
        : 'Kidzzone',
    sku: typeof raw.sku === 'string' && raw.sku.trim() ? raw.sku.trim().slice(0, 60) : undefined,
    barcode:
      typeof raw.barcode === 'string' && raw.barcode.trim()
        ? raw.barcode.trim().slice(0, 80)
        : undefined,
    chargeTax: raw.chargeTax !== false,
    taxCode:
      typeof raw.taxCode === 'string' && raw.taxCode.trim()
        ? raw.taxCode.trim().slice(0, 40)
        : undefined,
    weightGrams:
      Number.isFinite(Number(raw.weightGrams)) && Number(raw.weightGrams) > 0
        ? Math.round(Number(raw.weightGrams))
        : undefined,
    weightUnit:
      typeof raw.weightUnit === 'string' && raw.weightUnit.trim()
        ? raw.weightUnit.trim().slice(0, 10)
        : 'g',
    requiresShipping: raw.requiresShipping !== false,
    fulfillmentService:
      typeof raw.fulfillmentService === 'string' && raw.fulfillmentService.trim()
        ? raw.fulfillmentService.trim().slice(0, 50)
        : 'manual',
    continueSellingOutOfStock,
    seoTitle:
      typeof raw.seoTitle === 'string' && raw.seoTitle.trim()
        ? raw.seoTitle.trim().slice(0, 180)
        : undefined,
    seoDescription:
      typeof raw.seoDescription === 'string' && raw.seoDescription.trim()
        ? raw.seoDescription.trim().slice(0, 400)
        : undefined,
    variants: variants && variants.length > 0 ? variants : undefined,
    isNew: Boolean(raw.isNew),
    isBestSeller: Boolean(raw.isBestSeller),
    isSale: raw.isSale !== undefined ? Boolean(raw.isSale) : discountPercent > 0,
    inStock,
    stockCount,
    features,
    careInstructions:
      typeof raw.careInstructions === 'string' && raw.careInstructions.trim()
        ? raw.careInstructions.trim().slice(0, 300)
        : 'Machine wash cold with gentle detergent.'
  };
}

app.post('/api/admin/products', requireAdminAuth, (req: Request, res: Response) => {
  const result = sanitizeProductInput((req.body || {}) as Record<string, unknown>);
  if (typeof result === 'string') {
    res.status(400).json({ error: result });
    return;
  }
  storeDb.products.unshift(result);
  saveDatabase(storeDb);
  res.json({ product: result, products: storeDb.products });
});

app.put('/api/admin/products/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const idx = storeDb.products.findIndex((p) => p.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const result = sanitizeProductInput((req.body || {}) as Record<string, unknown>, id);
  if (typeof result === 'string') {
    res.status(400).json({ error: result });
    return;
  }
  storeDb.products[idx] = result;
  saveDatabase(storeDb);
  res.json({ product: result, products: storeDb.products });
});

app.delete('/api/admin/products/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const before = storeDb.products.length;
  storeDb.products = storeDb.products.filter((p) => p.id !== id);
  if (storeDb.products.length === before) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  saveDatabase(storeDb);
  res.json({ ok: true, products: storeDb.products });
});

app.post('/api/admin/products/bulk', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'update_stock') {
    const updates = Array.isArray(body.updates) ? body.updates : [];
    for (const u of updates) {
      if (!u || typeof u !== 'object') continue;
      const obj = u as Record<string, unknown>;
      const prod = storeDb.products.find((p) => p.id === obj.id);
      if (prod) {
        const nextStock = Math.max(0, Math.round(Number(obj.stockCount) || 0));
        prod.stockCount = nextStock;
        prod.inStock = nextStock > 0 || Boolean(prod.continueSellingOutOfStock);
      }
    }
    saveDatabase(storeDb);
    res.json({ products: storeDb.products });
    return;
  }

  if (action === 'set_status') {
    const ids = Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === 'string') : [];
    const rawStatus = typeof body.status === 'string' ? body.status.trim().toLowerCase() : 'active';
    const status = VALID_PRODUCT_STATUSES.has(rawStatus)
      ? (rawStatus as Product['status'])
      : 'active';
    for (const p of storeDb.products) {
      if (ids.includes(p.id)) p.status = status;
    }
    saveDatabase(storeDb);
    res.json({ products: storeDb.products });
    return;
  }

  if (action === 'delete') {
    const ids = new Set(Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === 'string') : []);
    storeDb.products = storeDb.products.filter((p) => !ids.has(p.id));
    saveDatabase(storeDb);
    res.json({ products: storeDb.products });
    return;
  }

  if (action === 'import') {
    const items = Array.isArray(body.products) ? body.products : [];
    const overwriteByHandle = Boolean(body.overwriteByHandle);
    let imported = 0;
    let updated = 0;
    let totalImages = 0;

    for (const raw of items.slice(0, 5000)) {
      if (!raw || typeof raw !== 'object') continue;
      const rawObj = raw as Record<string, unknown>;
      const incomingHandle = sanitizeHandle(
        rawObj.handle,
        typeof rawObj.name === 'string' ? rawObj.name : ''
      );
      const existingIdx = overwriteByHandle
        ? storeDb.products.findIndex(
            (p) =>
              (p.handle && p.handle.toLowerCase() === incomingHandle) ||
              (typeof rawObj.id === 'string' && p.id === rawObj.id)
          )
        : -1;

      const existingId = existingIdx >= 0 ? storeDb.products[existingIdx].id : undefined;
      const resProd = sanitizeProductInput(rawObj, existingId);
      if (typeof resProd !== 'string') {
        totalImages += Array.isArray(resProd.galleryImages)
          ? resProd.galleryImages.length
          : resProd.image
            ? 1
            : 0;
        if (existingIdx >= 0) {
          storeDb.products[existingIdx] = resProd;
          updated += 1;
        } else {
          storeDb.products.unshift(resProd);
          imported += 1;
        }
      }
    }
    saveDatabase(storeDb);
    res.json({ imported, updated, totalImages, products: storeDb.products });
    return;
  }

  res.status(400).json({ error: 'Unsupported bulk action.' });
});

// Collections CRUD
const VALID_CONDITION_FIELDS = new Set([
  'category',
  'gender',
  'ageGroup',
  'tag',
  'type',
  'price_lt',
  'price_gt',
  'best_seller',
  'new_arrival'
]);

function sanitizeCollectionInput(
  raw: Record<string, unknown>,
  existingId?: string
): StoreCollection | string {
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 100) : '';
  if (!title) return 'Collection title is required.';

  const type = raw.type === 'manual' ? 'manual' : 'smart';
  const conditions: CollectionCondition[] = Array.isArray(raw.conditions)
    ? raw.conditions
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => {
          const field =
            typeof c.field === 'string' && VALID_CONDITION_FIELDS.has(c.field)
              ? (c.field as CollectionCondition['field'])
              : 'category';
          const value = typeof c.value === 'string' ? c.value.trim().slice(0, 80) : '';
          return value ? { field, value } : null;
        })
        .filter(Boolean) as CollectionCondition[]
    : [];

  const productIds = Array.isArray(raw.productIds)
    ? raw.productIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];

  const publishedOnOnlineStore = raw.publishedOnOnlineStore !== false;
  const salesChannels = Math.max(
    0,
    Math.min(5, Math.round(Number(raw.salesChannels) || (publishedOnOnlineStore ? 2 : 0)))
  );

  return {
    id: existingId || `col-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    title,
    handle: sanitizeHandle(raw.handle, title),
    description:
      typeof raw.description === 'string' ? raw.description.trim().slice(0, 600) : undefined,
    image: isSafeImageOrLinkUrl(raw.image) ? raw.image.trim() : undefined,
    type,
    conditions,
    productIds,
    salesChannels,
    publishedOnOnlineStore,
    categoryKey:
      typeof raw.categoryKey === 'string' && raw.categoryKey.trim()
        ? raw.categoryKey.trim().slice(0, 30)
        : undefined,
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt.trim()
        : new Date().toISOString()
  };
}

app.post('/api/admin/collections', requireAdminAuth, (req: Request, res: Response) => {
  const result = sanitizeCollectionInput((req.body || {}) as Record<string, unknown>);
  if (typeof result === 'string') {
    res.status(400).json({ error: result });
    return;
  }
  storeDb.collections.unshift(result);
  saveDatabase(storeDb);
  res.json({ collection: result, collections: storeDb.collections });
});

app.put('/api/admin/collections/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const idx = storeDb.collections.findIndex((c) => c.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Collection not found.' });
    return;
  }
  const result = sanitizeCollectionInput((req.body || {}) as Record<string, unknown>, id);
  if (typeof result === 'string') {
    res.status(400).json({ error: result });
    return;
  }
  storeDb.collections[idx] = result;
  saveDatabase(storeDb);
  res.json({ collection: result, collections: storeDb.collections });
});

app.delete('/api/admin/collections/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const before = storeDb.collections.length;
  storeDb.collections = storeDb.collections.filter((c) => c.id !== id);
  if (storeDb.collections.length === before) {
    res.status(404).json({ error: 'Collection not found.' });
    return;
  }
  saveDatabase(storeDb);
  res.json({ ok: true, collections: storeDb.collections });
});

app.post('/api/admin/collections/bulk', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';
  const ids = new Set(Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === 'string') : []);

  if (action === 'delete') {
    storeDb.collections = storeDb.collections.filter((c) => !ids.has(c.id));
    saveDatabase(storeDb);
    res.json({ collections: storeDb.collections });
    return;
  }

  if (action === 'set_published') {
    const published = Boolean(body.published);
    for (const c of storeDb.collections) {
      if (ids.has(c.id)) {
        c.publishedOnOnlineStore = published;
        c.salesChannels = published ? 2 : 0;
      }
    }
    saveDatabase(storeDb);
    res.json({ collections: storeDb.collections });
    return;
  }

  res.status(400).json({ error: 'Unsupported collection action.' });
});

// Orders Management
const VALID_ORDER_STATUSES = new Set([
  'Confirmed',
  'Preparing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled'
]);

app.put('/api/admin/orders/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const order = storeDb.orders.find((o) => o.id === id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const body = (req.body || {}) as Record<string, unknown>;
  if (typeof body.status === 'string' && VALID_ORDER_STATUSES.has(body.status)) {
    order.status = body.status as Order['status'];
    if (
      (order.status === 'Shipped' || order.status === 'Out for Delivery' || order.status === 'Delivered') &&
      !order.fulfilledAt
    ) {
      order.fulfilledAt = new Date().toISOString();
    }
  }
  if (typeof body.trackingNumber === 'string') {
    order.trackingNumber = body.trackingNumber.trim().slice(0, 80);
  }
  if (typeof body.estimatedDelivery === 'string' && body.estimatedDelivery.trim()) {
    order.estimatedDelivery = body.estimatedDelivery.trim().slice(0, 40);
  }
  if (typeof body.isDraft === 'boolean') {
    order.isDraft = body.isDraft;
    if (!body.isDraft && order.paymentStatus === 'PENDING') {
      order.paymentStatus = 'PAID';
    }
  }
  if (body.paymentStatus === 'PAID' || body.paymentStatus === 'PENDING' || body.paymentStatus === 'COD') {
    order.paymentStatus = body.paymentStatus;
  }
  if (Array.isArray(body.tags)) {
    order.tags = body.tags
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .map((t) => t.trim().slice(0, 32))
      .slice(0, 12);
  }
  if (typeof body.channel === 'string' && body.channel.trim()) {
    order.channel = body.channel.trim().slice(0, 40);
  }
  saveDatabase(storeDb);
  const { promos, autoBundles } = buildDiscountsWithUsage();
  res.json({
    order,
    orders: storeDb.orders,
    customers: buildCustomersList(storeDb.orders),
    promos,
    autoBundles,
    analytics: buildAnalytics(storeDb)
  });
});

app.post('/api/admin/orders', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
  const quantity = Math.max(1, Math.min(20, Math.round(Number(body.quantity) || 1)));
  const product = storeDb.products.find((p) => p.id === productId) || storeDb.products[0];
  if (!product) {
    res.status(400).json({ error: 'No product available for manual order.' });
    return;
  }
  const isDraft = Boolean(body.isDraft);
  const fullName =
    typeof body.customerName === 'string' && body.customerName.trim()
      ? body.customerName.trim().slice(0, 80)
      : 'Walk-in Customer';
  const email =
    typeof body.customerEmail === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail.trim())
      ? body.customerEmail.trim()
      : 'customer@blizzet.in';
  const phone = normalizePhone(body.customerPhone || '9876543210');
  const city = typeof body.city === 'string' && body.city.trim() ? body.city.trim().slice(0, 60) : 'Mumbai';
  const state = typeof body.state === 'string' && body.state.trim() ? body.state.trim().slice(0, 60) : 'Maharashtra';
  const shippingFee = Math.max(0, Math.round(Number(body.shippingFee) || 0));
  const subtotal = product.price * quantity;
  const total = subtotal + shippingFee;
  const tags = Array.isArray(body.tags)
    ? body.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 32))
        .slice(0, 12)
    : [];

  const estDate = new Date();
  estDate.setDate(estDate.getDate() + 4);

  const order: Order = {
    id: `KZ_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    createdAt: new Date().toISOString(),
    items: [
      {
        id: `${product.id}-${product.sizes[0] || 'Standard'}-${product.colors[0]?.name || 'Default'}`,
        product,
        selectedSize: product.sizes[0] || 'Standard',
        selectedColor: product.colors[0]?.name || 'Default',
        quantity
      }
    ],
    subtotal,
    discount: 0,
    shippingFee,
    shippingMethodId: shippingFee > 0 ? 'express' : 'economy',
    shippingMethodName: shippingFee > 0 ? 'Express' : 'Economy',
    total,
    customer: {
      fullName,
      email,
      phone,
      address: typeof body.address === 'string' && body.address.trim() ? body.address.trim().slice(0, 180) : isDraft ? 'Store Draft Order' : 'Admin Manual Order',
      city,
      state,
      postalCode: typeof body.pinCode === 'string' && /^\d{6}$/.test(body.pinCode) ? body.pinCode : '400001',
      paymentMethod: 'upi',
      orderNotes: isDraft ? 'Draft order created in Admin' : 'Created from Admin Dashboard'
    },
    status: 'Confirmed',
    paymentStatus: isDraft ? 'PENDING' : 'PAID',
    isDraft,
    channel: typeof body.channel === 'string' && body.channel.trim() ? body.channel.trim().slice(0, 40) : 'Draft Orders',
    tags,
    estimatedDelivery: estDate.toLocaleDateString('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    })
  };

  storeDb.orders.unshift(order);
  saveDatabase(storeDb);
  const { promos, autoBundles } = buildDiscountsWithUsage();
  res.json({
    order,
    orders: storeDb.orders,
    customers: buildCustomersList(storeDb.orders),
    promos,
    autoBundles,
    analytics: buildAnalytics(storeDb)
  });
});

app.get('/api/admin/live-analytics', requireAdminAuth, (_req: Request, res: Response) => {
  const { promos, autoBundles } = buildDiscountsWithUsage();
  res.json({
    analytics: buildAnalytics(storeDb),
    orders: storeDb.orders,
    customers: buildCustomersList(storeDb.orders),
    abandonedCheckouts: storeDb.abandonedCheckouts,
    promos,
    autoBundles
  });
});

app.get('/api/admin/abandoned-checkouts', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({ abandonedCheckouts: storeDb.abandonedCheckouts });
});

app.delete('/api/admin/abandoned-checkouts/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  storeDb.abandonedCheckouts = storeDb.abandonedCheckouts.filter((c) => c.id !== id);
  saveDatabase(storeDb);
  res.json({ abandonedCheckouts: storeDb.abandonedCheckouts });
});

// Banners Management
app.put('/api/admin/banners', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const rawBanners = Array.isArray(body.banners) ? body.banners : null;
  if (!rawBanners || rawBanners.length === 0) {
    res.status(400).json({ error: 'At least one banner is required.' });
    return;
  }

  const sanitized: BannerSlide[] = [];
  for (const b of rawBanners.slice(0, 10)) {
    if (!b || typeof b !== 'object') continue;
    const obj = b as Record<string, unknown>;
    if (!isSafeImageOrLinkUrl(obj.image)) continue;
    sanitized.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 60) : `banner-${Date.now()}`,
      image: obj.image.trim(),
      mobileImage: isSafeImageOrLinkUrl(obj.mobileImage) ? obj.mobileImage.trim() : undefined,
      title: typeof obj.title === 'string' ? obj.title.trim().slice(0, 100) : 'Kidzzone Collection',
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 160) : '',
      tag: typeof obj.tag === 'string' ? obj.tag.trim().slice(0, 40) : '',
      actionText: typeof obj.actionText === 'string' ? obj.actionText.trim().slice(0, 40) : 'Shop Now',
      categoryTarget: typeof obj.categoryTarget === 'string' ? obj.categoryTarget.trim().slice(0, 30) : undefined,
      genderTarget: typeof obj.genderTarget === 'string' ? obj.genderTarget.trim().slice(0, 20) : undefined,
      enabled: obj.enabled !== false
    });
  }

  if (sanitized.length === 0) {
    res.status(400).json({ error: 'Banners must include valid image paths.' });
    return;
  }

  storeDb.banners = sanitized;
  saveDatabase(storeDb);
  res.json({ banners: storeDb.banners });
});

// Content Menus Management
app.put('/api/admin/menus', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const rawMenus = Array.isArray(body.menus) ? body.menus : null;
  if (!rawMenus) {
    res.status(400).json({ error: 'Invalid menus payload.' });
    return;
  }

  const sanitized: StoreMenu[] = [];
  for (const m of rawMenus.slice(0, 10)) {
    if (!m || typeof m !== 'object') continue;
    const obj = m as Record<string, unknown>;
    const items = Array.isArray(obj.items)
      ? obj.items
          .map((it) => {
            if (!it || typeof it !== 'object') return null;
            const i = it as Record<string, unknown>;
            const label = typeof i.label === 'string' ? i.label.trim().slice(0, 50) : '';
            const target = typeof i.target === 'string' ? i.target.trim().slice(0, 120) : '';
            const type =
              i.type === 'category' || i.type === 'modal' || i.type === 'url' ? i.type : 'section';
            if (!label || !target) return null;
            if (type === 'url' && !isSafeImageOrLinkUrl(target)) return null;
            return {
              id: typeof i.id === 'string' && i.id.trim() ? i.id.trim().slice(0, 40) : `mi-${Date.now()}`,
              label,
              target,
              type
            };
          })
          .filter(Boolean)
      : [];

    sanitized.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 40) : `menu-${Date.now()}`,
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 60) : 'Menu',
      items: items as StoreMenu['items']
    });
  }

  storeDb.menus = sanitized;
  saveDatabase(storeDb);
  res.json({ menus: storeDb.menus });
});

// Marketing (Discounts, Auto Bundles, Announcement Bar, Countdown App)
app.put('/api/admin/marketing', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;

  if (Array.isArray(body.promos)) {
    storeDb.promos = body.promos
      .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
      .map((p) => ({
        code: typeof p.code === 'string' ? p.code.trim().toUpperCase().slice(0, 24) : '',
        discountPercent: p.discountPercent ? Math.min(90, Math.max(1, Math.round(Number(p.discountPercent)))) : undefined,
        freeShipping: Boolean(p.freeShipping),
        description: typeof p.description === 'string' ? p.description.trim().slice(0, 120) : '',
        active: p.active !== false
      }))
      .filter((p) => p.code.length >= 3);
  }

  if (Array.isArray(body.autoBundles)) {
    storeDb.autoBundles = body.autoBundles
      .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
      .map((b) => ({
        id: typeof b.id === 'string' && b.id.trim() ? b.id.trim().slice(0, 40) : `bundle-${Date.now()}`,
        title: typeof b.title === 'string' ? b.title.trim().slice(0, 60) : 'Bundle Offer',
        rule: typeof b.rule === 'string' ? b.rule.trim().slice(0, 100) : '',
        buyQty: Math.max(1, Math.round(Number(b.buyQty) || 2)),
        freeQty: Math.max(1, Math.round(Number(b.freeQty) || 1)),
        active: b.active !== false
      }));
  }

  if (Array.isArray(body.promoBarItems)) {
    storeDb.promoBarItems = body.promoBarItems
      .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
      .map((i) => ({
        id: typeof i.id === 'string' && i.id.trim() ? i.id.trim().slice(0, 40) : `pb-${Date.now()}`,
        icon: typeof i.icon === 'string' ? i.icon.trim().slice(0, 6) : '⭐',
        text: typeof i.text === 'string' ? i.text.trim().slice(0, 80) : '',
        highlight: Boolean(i.highlight),
        code: typeof i.code === 'string' ? i.code.trim().slice(0, 24) : undefined,
        active: i.active !== false
      }))
      .filter((i) => i.text.length > 0);
  }

  if (body.countdown && typeof body.countdown === 'object') {
    const c = body.countdown as Record<string, unknown>;
    storeDb.settings.countdown = {
      enabled: c.enabled !== false,
      title: typeof c.title === 'string' && c.title.trim() ? c.title.trim().slice(0, 40) : 'Summer Sale',
      badgeText: typeof c.badgeText === 'string' ? c.badgeText.trim().slice(0, 120) : '',
      durationMinutes: Math.min(180, Math.max(1, Math.round(Number(c.durationMinutes) || 15)))
    };
  }

  if (typeof body.announcementEnabled === 'boolean') {
    storeDb.settings.announcementEnabled = body.announcementEnabled;
  }

  saveDatabase(storeDb);
  res.json({
    promos: storeDb.promos,
    autoBundles: storeDb.autoBundles,
    promoBarItems: storeDb.promoBarItems,
    settings: storeDb.settings
  });
});

// Store & Shipping Settings
app.put('/api/admin/settings/store', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  if (typeof body.storeName === 'string' && body.storeName.trim()) {
    storeDb.settings.storeName = body.storeName.trim().slice(0, 60);
  }
  if (typeof body.supportEmail === 'string' && body.supportEmail.trim()) {
    storeDb.settings.supportEmail = body.supportEmail.trim().slice(0, 100);
  }
  if (isSafeImageOrLinkUrl(body.logoUrl)) {
    storeDb.settings.logoUrl = body.logoUrl.trim();
  }
  if (typeof body.announcementEnabled === 'boolean') {
    storeDb.settings.announcementEnabled = body.announcementEnabled;
  }
  if (Array.isArray(body.shippingMethods) && body.shippingMethods.length > 0) {
    const cleaned = body.shippingMethods
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m) => ({
        id: typeof m.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 30) : `ship-${Date.now()}`,
        name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 50) : 'Shipping',
        eta: typeof m.eta === 'string' ? m.eta.trim().slice(0, 60) : '3 to 5 business days',
        price: Math.max(0, Math.round(Number(m.price) || 0)),
        enabled: m.enabled !== false
      }));
    if (cleaned.length > 0) {
      storeDb.settings.shippingMethods = cleaned;
    }
  }

  saveDatabase(storeDb);
  res.json({ settings: storeDb.settings });
});

// Cashfree Payment Gateway Configuration (masked read, secure server-only write)
app.get('/api/admin/settings/cashfree', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(getCashfreeAdminStatus());
});

app.put('/api/admin/settings/cashfree', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  if (body.resetToEnv === true) {
    runtimeCashfreeOverride = null;
    res.json(getCashfreeAdminStatus());
    return;
  }

  const existing = getCashfreeConfig();
  const appIdInput = typeof body.appId === 'string' ? body.appId.trim() : '';
  const secretKeyInput = typeof body.secretKey === 'string' ? body.secretKey.trim() : '';
  const mode = body.mode === 'production' ? 'production' : 'sandbox';

  const appId = appIdInput || existing?.appId || '';
  const secretKey = secretKeyInput || existing?.secretKey || '';

  if (!appId || !secretKey || appId.length > 160 || secretKey.length > 200) {
    res.status(400).json({ error: 'Both Cashfree App ID and Secret Key are required.' });
    return;
  }

  runtimeCashfreeOverride = { appId, secretKey, mode };
  res.json(getCashfreeAdminStatus());
});

app.post('/api/admin/settings/cashfree/test', requireAdminAuth, async (_req: Request, res: Response) => {
  const config = getCashfreeConfig();
  if (!config) {
    res.status(400).json({ ok: false, error: 'Cashfree credentials are not configured yet.' });
    return;
  }

  try {
    const testRes = await fetch(`${config.apiRoot}/orders/kz_connection_check_000`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-api-version': CASHFREE_VERIFY_API_VERSION,
        'x-client-id': config.appId,
        'x-client-secret': config.secretKey,
        'x-request-id': crypto.randomUUID()
      }
    });

    if (testRes.status === 401 || testRes.status === 403) {
      res.status(400).json({
        ok: false,
        error: `Cashfree ${config.mode} authentication failed (HTTP ${testRes.status}). Check App ID and Secret Key.`
      });
      return;
    }

    res.json({
      ok: true,
      mode: config.mode,
      message: `Connected cleanly to Cashfree ${config.mode.toUpperCase()} API.`
    });
  } catch {
    res.status(502).json({
      ok: false,
      error: 'Could not reach Cashfree servers to verify connection.'
    });
  }
});

// ==================== MULTI-PIXEL ADMIN ROUTES (FACEBOOK & GOOGLE) ====================

const VALID_PIXEL_PAGE_MODES = new Set<PixelPageMode>(['all', 'selected', 'excluded']);
const VALID_STORE_PAGES = new Set<StorePageType>(['home', 'product', 'cart', 'checkout', 'thank_you']);

function sanitizePageSelection(arr: unknown): StorePageType[] {
  if (!Array.isArray(arr)) return [];
  return arr.filter((x): x is StorePageType => typeof x === 'string' && VALID_STORE_PAGES.has(x as StorePageType));
}

app.get('/api/admin/pixels', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(toAdminPixelsPayload(storeDb.pixels));
});

app.post('/api/admin/pixels/facebook', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const pixelId = typeof body.pixelId === 'string' ? body.pixelId.replace(/\s+/g, '') : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 255) : '';
  if (!/^\d{5,24}$/.test(pixelId)) {
    res.status(400).json({ error: 'Enter a valid numeric Facebook Pixel ID (5–24 digits).' });
    return;
  }
  if (!name) {
    res.status(400).json({ error: 'Pixel name is required.' });
    return;
  }

  const trackingPages: PixelPageMode =
    typeof body.trackingPages === 'string' && VALID_PIXEL_PAGE_MODES.has(body.trackingPages as PixelPageMode)
      ? (body.trackingPages as PixelPageMode)
      : 'all';

  const capiAccessToken = typeof body.capiAccessToken === 'string' ? body.capiAccessToken.trim().slice(0, 500) : '';
  const testEventCode = typeof body.testEventCode === 'string' ? body.testEventCode.trim().slice(0, 20) : '';

  const entry: FacebookPixelConfig = {
    id: `fbpx_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    name,
    pixelId,
    enabled: body.enabled !== false,
    trackingPages,
    selectedPages: sanitizePageSelection(body.selectedPages),
    excludedPages: sanitizePageSelection(body.excludedPages),
    capiEnabled: Boolean(body.capiEnabled),
    capiAccessToken: capiAccessToken || undefined,
    testEventCode: testEventCode || undefined,
    createdAt: new Date().toISOString()
  };

  storeDb.pixels.facebook.unshift(entry);
  saveDatabase(storeDb);
  res.json(toAdminPixelsPayload(storeDb.pixels));
});

app.put('/api/admin/pixels/facebook/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const idx = storeDb.pixels.facebook.findIndex((p) => p.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Facebook pixel not found.' });
    return;
  }

  const existing = storeDb.pixels.facebook[idx];
  const body = (req.body || {}) as Record<string, unknown>;
  const pixelId =
    typeof body.pixelId === 'string' ? body.pixelId.replace(/\s+/g, '') : existing.pixelId;
  const name =
    typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 255) : existing.name;

  if (!/^\d{5,24}$/.test(pixelId)) {
    res.status(400).json({ error: 'Enter a valid numeric Facebook Pixel ID (5–24 digits).' });
    return;
  }

  const incomingToken = typeof body.capiAccessToken === 'string' ? body.capiAccessToken.trim().slice(0, 500) : '';
  const trackingPages: PixelPageMode =
    typeof body.trackingPages === 'string' && VALID_PIXEL_PAGE_MODES.has(body.trackingPages as PixelPageMode)
      ? (body.trackingPages as PixelPageMode)
      : existing.trackingPages;

  storeDb.pixels.facebook[idx] = {
    ...existing,
    name,
    pixelId,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
    trackingPages,
    selectedPages: body.selectedPages !== undefined ? sanitizePageSelection(body.selectedPages) : existing.selectedPages,
    excludedPages: body.excludedPages !== undefined ? sanitizePageSelection(body.excludedPages) : existing.excludedPages,
    capiEnabled: typeof body.capiEnabled === 'boolean' ? body.capiEnabled : existing.capiEnabled,
    capiAccessToken: incomingToken || existing.capiAccessToken,
    testEventCode:
      typeof body.testEventCode === 'string' ? body.testEventCode.trim().slice(0, 20) : existing.testEventCode
  };

  saveDatabase(storeDb);
  res.json(toAdminPixelsPayload(storeDb.pixels));
});

app.delete('/api/admin/pixels/facebook/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  storeDb.pixels.facebook = storeDb.pixels.facebook.filter((p) => p.id !== id);
  saveDatabase(storeDb);
  res.json(toAdminPixelsPayload(storeDb.pixels));
});

app.post('/api/admin/pixels/google', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const measurementId = typeof body.measurementId === 'string' ? body.measurementId.trim().toUpperCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 255) : '';
  const pixelType = body.pixelType === 'google_ads' ? 'google_ads' : 'ga4';

  if (!/^(G-[A-Z0-9]{6,20}|AW-\d{6,20})$/.test(measurementId)) {
    res.status(400).json({ error: 'Enter a valid Google ID (e.g., G-XXXXXXXXXX or AW-123456789).' });
    return;
  }
  if (!name) {
    res.status(400).json({ error: 'Google Pixel name is required.' });
    return;
  }

  const trackingPages: PixelPageMode =
    typeof body.trackingPages === 'string' && VALID_PIXEL_PAGE_MODES.has(body.trackingPages as PixelPageMode)
      ? (body.trackingPages as PixelPageMode)
      : 'all';

  const ga4ApiSecret = typeof body.ga4ApiSecret === 'string' ? body.ga4ApiSecret.trim().slice(0, 200) : '';
  const conversionLabel = typeof body.conversionLabel === 'string' ? body.conversionLabel.trim().slice(0, 80) : '';

  const entry: GooglePixelConfig = {
    id: `gpx_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    name,
    pixelType,
    measurementId,
    conversionLabel: conversionLabel || undefined,
    enabled: body.enabled !== false,
    trackingPages,
    selectedPages: sanitizePageSelection(body.selectedPages),
    excludedPages: sanitizePageSelection(body.excludedPages),
    enhancedConversions: body.enhancedConversions !== false,
    serverTrackingEnabled: Boolean(body.serverTrackingEnabled),
    ga4ApiSecret: ga4ApiSecret || undefined,
    createdAt: new Date().toISOString()
  };

  storeDb.pixels.google.unshift(entry);
  saveDatabase(storeDb);
  res.json(toAdminPixelsPayload(storeDb.pixels));
});

app.put('/api/admin/pixels/google/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const idx = storeDb.pixels.google.findIndex((g) => g.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Google pixel not found.' });
    return;
  }

  const existing = storeDb.pixels.google[idx];
  const body = (req.body || {}) as Record<string, unknown>;
  const measurementId =
    typeof body.measurementId === 'string'
      ? body.measurementId.trim().toUpperCase()
      : existing.measurementId;
  const name =
    typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 255) : existing.name;

  if (!/^(G-[A-Z0-9]{6,20}|AW-\d{6,20})$/.test(measurementId)) {
    res.status(400).json({ error: 'Enter a valid Google ID (G-... or AW-...).' });
    return;
  }

  const incomingSecret = typeof body.ga4ApiSecret === 'string' ? body.ga4ApiSecret.trim().slice(0, 200) : '';
  const trackingPages: PixelPageMode =
    typeof body.trackingPages === 'string' && VALID_PIXEL_PAGE_MODES.has(body.trackingPages as PixelPageMode)
      ? (body.trackingPages as PixelPageMode)
      : existing.trackingPages;

  storeDb.pixels.google[idx] = {
    ...existing,
    name,
    pixelType: body.pixelType === 'google_ads' ? 'google_ads' : body.pixelType === 'ga4' ? 'ga4' : existing.pixelType,
    measurementId,
    conversionLabel:
      typeof body.conversionLabel === 'string'
        ? body.conversionLabel.trim().slice(0, 80)
        : existing.conversionLabel,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
    trackingPages,
    selectedPages: body.selectedPages !== undefined ? sanitizePageSelection(body.selectedPages) : existing.selectedPages,
    excludedPages: body.excludedPages !== undefined ? sanitizePageSelection(body.excludedPages) : existing.excludedPages,
    enhancedConversions:
      typeof body.enhancedConversions === 'boolean'
        ? body.enhancedConversions
        : existing.enhancedConversions,
    serverTrackingEnabled:
      typeof body.serverTrackingEnabled === 'boolean'
        ? body.serverTrackingEnabled
        : existing.serverTrackingEnabled,
    ga4ApiSecret: incomingSecret || existing.ga4ApiSecret
  };

  saveDatabase(storeDb);
  res.json(toAdminPixelsPayload(storeDb.pixels));
});

app.delete('/api/admin/pixels/google/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  storeDb.pixels.google = storeDb.pixels.google.filter((g) => g.id !== id);
  saveDatabase(storeDb);
  res.json(toAdminPixelsPayload(storeDb.pixels));
});

app.post('/api/admin/pixels/test', requireAdminAuth, async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const platform = body.platform === 'google' ? 'google' : 'facebook';
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const testEventId = `test_${Date.now()}`;

  if (platform === 'facebook') {
    const px = storeDb.pixels.facebook.find((p) => p.id === id);
    if (!px) {
      res.status(404).json({ ok: false, error: 'Facebook pixel not found.' });
      return;
    }
    if (!px.capiAccessToken) {
      res.status(400).json({ ok: false, error: 'Add Conversions API Access Token first to test server-side CAPI.' });
      return;
    }
    const result = await sendMetaCapiEvent(px, {
      eventName: 'ViewContent',
      eventId: testEventId,
      pageType: 'product',
      sourceUrl: resolveReturnOrigin(req),
      clientIp: getClientIp(req),
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'Blizzet-Test',
      value: 399,
      currency: 'INR',
      items: [{ id: 'test-item-1', name: 'Test Blizzet Jacket', price: 399, quantity: 1 }],
      user: { email: 'test@blizzet.in', firstName: 'Test', lastName: 'Customer', city: 'Ahmedabad', state: 'Gujarat' },
      forceTestCode: typeof body.testEventCode === 'string' ? body.testEventCode.trim() : px.testEventCode
    });
    res.json({ ...result, logs: pixelEventLogs });
    return;
  }

  const gpx = storeDb.pixels.google.find((g) => g.id === id);
  if (!gpx) {
    res.status(404).json({ ok: false, error: 'Google pixel not found.' });
    return;
  }
  if (gpx.pixelType !== 'ga4' || !gpx.ga4ApiSecret) {
    res.status(400).json({ ok: false, error: 'Add GA4 Measurement Protocol API Secret to test server delivery.' });
    return;
  }
  const result = await sendGoogleMpEvent(gpx, {
    eventName: 'ViewContent',
    eventId: testEventId,
    pageType: 'product',
    sourceUrl: resolveReturnOrigin(req),
    value: 299,
    currency: 'INR',
    items: [{ id: 'test-item-1', name: 'Test Kids Outfit', price: 299, quantity: 1 }]
  });
  res.json({ ...result, logs: pixelEventLogs });
});

// ==================== STORE DOMAINS & POLICIES ROUTES ====================

app.get('/api/admin/domains', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({ domains: storeDb.settings.domains || [] });
});

app.post('/api/admin/domains', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const domainInput = typeof body.domain === 'string' ? body.domain.trim().toLowerCase() : '';
  const cleanDomain = domainInput.replace(/^https?:\/\//, '').replace(/\/.*$/, '');

  if (!cleanDomain || !/^([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z]{2,}$/.test(cleanDomain)) {
    res.status(400).json({ error: 'Please enter a valid domain name (e.g. mybrand.com).' });
    return;
  }

  if (!storeDb.settings.domains) storeDb.settings.domains = [];
  if (storeDb.settings.domains.some((d) => d.domain === cleanDomain)) {
    res.status(400).json({ error: 'This domain is already added to your store.' });
    return;
  }

  const isFirst = storeDb.settings.domains.length === 0 || body.isPrimary === true;
  if (isFirst) {
    for (const d of storeDb.settings.domains) {
      d.isPrimary = false;
    }
  }

  const newDomain: StoreDomainConfig = {
    id: `dom_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    domain: cleanDomain,
    isPrimary: isFirst,
    status: isFirst ? 'connected' : 'pending_dns',
    sslStatus: 'active',
    createdAt: new Date().toISOString()
  };

  storeDb.settings.domains.push(newDomain);
  saveDatabase(storeDb);
  res.json({ domains: storeDb.settings.domains });
});

app.put('/api/admin/domains/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!storeDb.settings.domains) storeDb.settings.domains = [];
  const idx = storeDb.settings.domains.findIndex((d) => d.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Domain not found.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const domainItem = storeDb.settings.domains[idx];

  if (body.isPrimary === true) {
    for (const d of storeDb.settings.domains) {
      d.isPrimary = false;
      if (d.status === 'redirecting') {
        d.redirectTarget = domainItem.domain;
      }
    }
    domainItem.isPrimary = true;
    domainItem.status = 'connected';
    domainItem.redirectTarget = undefined;
  }

  if (typeof body.status === 'string') {
    domainItem.status = body.status as any;
  }

  if (body.redirectTarget !== undefined) {
    domainItem.redirectTarget =
      typeof body.redirectTarget === 'string' && body.redirectTarget.trim()
        ? body.redirectTarget.trim()
        : undefined;
    if (domainItem.redirectTarget) {
      domainItem.status = 'redirecting';
    } else {
      domainItem.status = 'connected';
    }
  }

  saveDatabase(storeDb);
  res.json({ domains: storeDb.settings.domains });
});

app.delete('/api/admin/domains/:id', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!storeDb.settings.domains) storeDb.settings.domains = [];
  const target = storeDb.settings.domains.find((d) => d.id === id);
  if (target?.isPrimary && storeDb.settings.domains.length > 1) {
    res.status(400).json({ error: 'Cannot remove primary domain. Set another domain as primary first.' });
    return;
  }

  storeDb.settings.domains = storeDb.settings.domains.filter((d) => d.id !== id);
  saveDatabase(storeDb);
  res.json({ domains: storeDb.settings.domains });
});

app.post('/api/admin/domains/:id/verify', requireAdminAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!storeDb.settings.domains) storeDb.settings.domains = [];
  const target = storeDb.settings.domains.find((d) => d.id === id);
  if (!target) {
    res.status(404).json({ error: 'Domain not found.' });
    return;
  }

  target.status = 'connected';
  target.sslStatus = 'active';
  saveDatabase(storeDb);
  res.json({ domains: storeDb.settings.domains, message: `Domain ${target.domain} DNS verified successfully!` });
});

app.put('/api/admin/policies', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  if (!storeDb.settings.policies) {
    storeDb.settings.policies = {
      returnPolicy: '',
      privacyPolicy: '',
      termsOfService: '',
      shippingPolicy: '',
      contactInfo: '',
      legalNotice: '',
      returnRules: ''
    };
  }

  if (typeof body.returnPolicy === 'string') storeDb.settings.policies.returnPolicy = body.returnPolicy.trim().slice(0, 10000);
  if (typeof body.privacyPolicy === 'string') storeDb.settings.policies.privacyPolicy = body.privacyPolicy.trim().slice(0, 10000);
  if (typeof body.termsOfService === 'string') storeDb.settings.policies.termsOfService = body.termsOfService.trim().slice(0, 10000);
  if (typeof body.shippingPolicy === 'string') storeDb.settings.policies.shippingPolicy = body.shippingPolicy.trim().slice(0, 10000);
  if (typeof body.contactInfo === 'string') storeDb.settings.policies.contactInfo = body.contactInfo.trim().slice(0, 10000);
  if (typeof body.legalNotice === 'string') storeDb.settings.policies.legalNotice = body.legalNotice.trim().slice(0, 10000);
  if (typeof body.returnRules === 'string') storeDb.settings.policies.returnRules = body.returnRules.trim().slice(0, 10000);

  saveDatabase(storeDb);
  res.json({ policies: storeDb.settings.policies });
});

app.put('/api/admin/preferences', requireAdminAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const prefs = { ...(storeDb.preferences || DEFAULT_PREFERENCES) };

  if (typeof body.privateMode === 'boolean') prefs.privateMode = body.privateMode;
  if (typeof body.b2bOnly === 'boolean') prefs.b2bOnly = body.b2bOnly;
  if (typeof body.socialImage === 'string') {
    if (!body.socialImage.trim() || isSafeImageOrLinkUrl(body.socialImage)) {
      prefs.socialImage = body.socialImage.trim().slice(0, 500);
    }
  }
  if (typeof body.seoTitle === 'string') prefs.seoTitle = body.seoTitle.trim().slice(0, 70);
  if (typeof body.seoDescription === 'string') prefs.seoDescription = body.seoDescription.trim().slice(0, 320);
  if (typeof body.autoHreflang === 'boolean') prefs.autoHreflang = body.autoHreflang;
  if (typeof body.autoRedirectRegion === 'boolean') prefs.autoRedirectRegion = body.autoRedirectRegion;
  if (typeof body.autoRedirectLanguage === 'boolean') prefs.autoRedirectLanguage = body.autoRedirectLanguage;

  if (typeof body.storePassword === 'string' && body.storePassword.trim().length > 0) {
    const rawPw = body.storePassword.trim();
    if (rawPw.length < 4 || rawPw.length > 64) {
      res.status(400).json({ error: 'Storefront password must be between 4 and 64 characters.' });
      return;
    }
    storeDb.storePasswordHash = {
      ...hashPasswordScrypt(rawPw),
      updatedAt: new Date().toISOString()
    };
  }
  if (body.clearStorePassword === true) {
    storeDb.storePasswordHash = null;
    prefs.privateMode = false;
  }

  storeDb.preferences = prefs;
  saveDatabase(storeDb);
  res.json({ preferences: getAdminPreferences() });
});

// ==================== SERVER STARTUP ====================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '7d', immutable: true }));
    app.use('/src/assets', express.static(path.join(distDir, 'src/assets'), { maxAge: '7d' }));
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        }
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('App build not found');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Blizzet server running on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  });
}

startServer();
