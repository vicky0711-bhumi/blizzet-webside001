import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BRAND_LOGO,
  DEFAULT_COLLECTIONS,
  DEFAULT_MENUS,
  HERO_BANNERS
} from '../data/products';
import type {
  AdminDashboardData,
  AutoBundleOffer,
  BannerSlide,
  FacebookPixelConfig,
  GooglePixelConfig,
  Product,
  PromoBarItem,
  PromoCodeConfig,
  PublicPixelsConfig,
  PublicStorePreferences,
  StoreCollection,
  StoreMenu,
  StorePreferences,
  StoreSettings
} from '../types';

export const ALLOWED_CONFIG_KEYS = [
  'meta',
  'banners',
  'menus',
  'marketing',
  'settings',
  'preferences',
  'pixels'
] as const;

export interface CloudCatalogSnapshot {
  products: Product[];
  collections: StoreCollection[];
  banners: BannerSlide[] | null;
  menus: StoreMenu[] | null;
  promoBarItems: PromoBarItem[] | null;
  promos: PromoCodeConfig[] | null;
  autoBundles: AutoBundleOffer[] | null;
  settings: StoreSettings | null;
  preferences: PublicStorePreferences | null;
  pixels: PublicPixelsConfig | null;
  catalogInitialized: boolean;
  collectionsInitialized: boolean;
}

const VALID_CATEGORIES = new Set(['rompers', 'dresses', 'overalls', 'knitwear', 'tees', 'sets']);
const VALID_GENDERS = new Set(['boys', 'girls', 'unisex']);
const VALID_AGES = new Set(['0-24M', '2-4Y', '4-8Y', 'all']);
const VALID_STATUSES = new Set(['active', 'draft', 'archived']);

export function toSafeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
  return cleaned || `item_${Date.now().toString(36)}`;
}

const utf8Encoder = new TextEncoder();

/** Clamp a string strictly by UTF-8 byte length to match Firestore rules .size() semantics. */
const clampStr = (val: unknown, maxBytes: number, fallback = ''): string => {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  if (utf8Encoder.encode(s).length <= maxBytes) return s;
  let bytes = 0;
  let out = '';
  for (const ch of s) {
    const chBytes = utf8Encoder.encode(ch).length;
    if (bytes + chBytes > maxBytes) break;
    out += ch;
    bytes += chBytes;
  }
  return out;
};

/** Extract a concise, human-readable error message from handleFirestoreError JSON strings. */
export function formatFirestoreErrorMessage(err: unknown, fallback = 'Cloud sync failed.'): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: string; path?: string };
    if (parsed && typeof parsed.error === 'string') {
      const cleanPath = parsed.path ? ` (${parsed.path})` : '';
      return `${parsed.error}${cleanPath}`;
    }
  } catch {
    // not JSON
  }
  return err.message.slice(0, 180) || fallback;
}

const clampNum = (val: unknown, min: number, max?: number, fallback = 0): number => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const floored = Math.max(min, n);
  return max !== undefined ? Math.min(max, floored) : floored;
};

const clampStrList = (val: unknown, maxItems: number, maxItemLen: number): string[] => {
  if (!Array.isArray(val)) return [];
  return val
    .map((v) => clampStr(v, maxItemLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
};

/** Recursively strip undefined keys so Firestore never rejects payloads. */
function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

/** Reject raw base64 data URLs from Firestore docs to protect the 1 MiB limit. */
const cleanImageUrl = (url: unknown): string => {
  const s = clampStr(url, 2000).trim();
  if (/^data:/i.test(s)) return '';
  return s;
};

export function toFirestoreProductPayload(product: Product): Record<string, unknown> {
  const id = toSafeDocId(product.id);
  const category = VALID_CATEGORIES.has(product.category) ? product.category : 'sets';
  const gender = VALID_GENDERS.has(product.gender) ? product.gender : 'unisex';
  const ageGroup = VALID_AGES.has(product.ageGroup) ? product.ageGroup : 'all';

  const price = clampNum(product.price, 0);
  const originalPrice = Math.max(price, clampNum(product.originalPrice, 0, undefined, price));
  const computedDiscount =
    originalPrice > price && originalPrice > 0
      ? Math.round(((originalPrice - price) / originalPrice) * 100)
      : 0;
  const discountPercent = clampNum(product.discountPercent ?? computedDiscount, 0, 100, computedDiscount);

  const colors = Array.isArray(product.colors)
    ? product.colors
        .slice(0, 40)
        .filter((c) => c && typeof c === 'object')
        .map((c) => ({
          name: clampStr(c.name, 80, 'Default'),
          hex: clampStr(c.hex, 30, '#111111')
        }))
    : [];

  const variants = Array.isArray(product.variants)
    ? product.variants.slice(0, 250).map((v) =>
        stripUndefined({
          id: clampStr(v.id, 128, `var_${Math.random().toString(36).slice(2, 8)}`),
          sku: v.sku ? clampStr(v.sku, 120) : undefined,
          barcode: v.barcode ? clampStr(v.barcode, 120) : undefined,
          option1Name: v.option1Name ? clampStr(v.option1Name, 80) : undefined,
          option1Value: v.option1Value ? clampStr(v.option1Value, 120) : undefined,
          option2Name: v.option2Name ? clampStr(v.option2Name, 80) : undefined,
          option2Value: v.option2Value ? clampStr(v.option2Value, 120) : undefined,
          option3Name: v.option3Name ? clampStr(v.option3Name, 80) : undefined,
          option3Value: v.option3Value ? clampStr(v.option3Value, 120) : undefined,
          price: clampNum(v.price, 0, undefined, price),
          originalPrice:
            v.originalPrice !== undefined ? clampNum(v.originalPrice, 0) : undefined,
          costPerItem: v.costPerItem !== undefined ? clampNum(v.costPerItem, 0) : undefined,
          stockCount: Math.round(clampNum(v.stockCount, 0)),
          weightGrams: v.weightGrams !== undefined ? clampNum(v.weightGrams, 0) : undefined,
          weightUnit: v.weightUnit ? clampStr(v.weightUnit, 20) : undefined,
          trackQuantity: typeof v.trackQuantity === 'boolean' ? v.trackQuantity : undefined,
          chargeTax: typeof v.chargeTax === 'boolean' ? v.chargeTax : undefined,
          requiresShipping:
            typeof v.requiresShipping === 'boolean' ? v.requiresShipping : undefined,
          packedLength:
            v.packedLength !== undefined ? clampNum(v.packedLength, 0) : undefined,
          packedWidth: v.packedWidth !== undefined ? clampNum(v.packedWidth, 0) : undefined,
          packedHeight:
            v.packedHeight !== undefined ? clampNum(v.packedHeight, 0) : undefined,
          packedDimensionUnit: v.packedDimensionUnit
            ? clampStr(v.packedDimensionUnit, 20)
            : undefined,
          originCountry: v.originCountry ? clampStr(v.originCountry, 80) : undefined,
          hsCode: v.hsCode ? clampStr(v.hsCode, 40) : undefined,
          imageUrl: v.imageUrl ? cleanImageUrl(v.imageUrl) : undefined
        })
      )
    : undefined;

  const galleryImages = Array.isArray(product.galleryImages)
    ? product.galleryImages
        .map((u) => cleanImageUrl(u))
        .filter((u) => u.length > 0)
        .slice(0, 50)
    : undefined;

  const payload: Record<string, unknown> = {
    id,
    name: clampStr(product.name, 240, 'Untitled Product').trim() || 'Untitled Product',
    category,
    categoryLabel: clampStr(product.categoryLabel, 120, category),
    gender,
    ageGroup,
    price,
    originalPrice,
    discountPercent,
    image: cleanImageUrl(product.image),
    rating: clampNum(product.rating, 0, 5, 4.8),
    reviewsCount: Math.round(clampNum(product.reviewsCount, 0, undefined, 0)),
    description: clampStr(product.description, 60000, ''),
    fabric: clampStr(product.fabric, 500, ''),
    fit: clampStr(product.fit, 300, ''),
    sizes: clampStrList(product.sizes, 40, 80),
    colors,
    inStock: Boolean(product.inStock),
    stockCount: Math.round(clampNum(product.stockCount, 0, undefined, 0)),
    features: clampStrList(product.features, 30, 300),
    careInstructions: clampStr(product.careInstructions, 1000, ''),
    updatedAt: serverTimestamp()
  };

  if (product.handle) payload.handle = clampStr(product.handle, 200);
  if (product.shopifyCategory) payload.shopifyCategory = clampStr(product.shopifyCategory, 240);
  if (product.productType) payload.productType = clampStr(product.productType, 120);
  if (Array.isArray(product.tags)) payload.tags = clampStrList(product.tags, 60, 80);
  if (product.costPerItem !== undefined) payload.costPerItem = clampNum(product.costPerItem, 0);
  if (product.secondaryImage) payload.secondaryImage = cleanImageUrl(product.secondaryImage);
  if (galleryImages && galleryImages.length > 0) payload.galleryImages = galleryImages;
  if (product.imageAltText) payload.imageAltText = clampStr(product.imageAltText, 300);
  if (product.status && VALID_STATUSES.has(product.status)) payload.status = product.status;
  if (typeof product.publishedOnOnlineStore === 'boolean') {
    payload.publishedOnOnlineStore = product.publishedOnOnlineStore;
  }
  if (product.vendor) payload.vendor = clampStr(product.vendor, 160);
  if (product.sku) payload.sku = clampStr(product.sku, 120);
  if (product.barcode) payload.barcode = clampStr(product.barcode, 120);
  if (typeof product.chargeTax === 'boolean') payload.chargeTax = product.chargeTax;
  if (product.taxCode) payload.taxCode = clampStr(product.taxCode, 120);
  if (product.weightGrams !== undefined) payload.weightGrams = clampNum(product.weightGrams, 0);
  if (product.weightUnit) payload.weightUnit = clampStr(product.weightUnit, 20);
  if (typeof product.requiresShipping === 'boolean') {
    payload.requiresShipping = product.requiresShipping;
  }
  if (product.fulfillmentService) {
    payload.fulfillmentService = clampStr(product.fulfillmentService, 80);
  }
  if (typeof product.continueSellingOutOfStock === 'boolean') {
    payload.continueSellingOutOfStock = product.continueSellingOutOfStock;
  }
  if (product.seoTitle) payload.seoTitle = clampStr(product.seoTitle, 300);
  if (product.seoDescription) payload.seoDescription = clampStr(product.seoDescription, 600);
  if (variants) payload.variants = variants;
  if (typeof product.isNew === 'boolean') payload.isNew = product.isNew;
  if (typeof product.isBestSeller === 'boolean') payload.isBestSeller = product.isBestSeller;
  if (typeof product.isSale === 'boolean') payload.isSale = product.isSale;

  return payload;
}

export function toFirestoreCollectionPayload(col: StoreCollection): Record<string, unknown> {
  const id = toSafeDocId(col.id);
  const payload: Record<string, unknown> = {
    id,
    title: clampStr(col.title, 160, 'Collection').trim() || 'Collection',
    handle: clampStr(col.handle, 160, id).trim() || id,
    type: col.type === 'smart' ? 'smart' : 'manual',
    conditions: Array.isArray(col.conditions)
      ? col.conditions.slice(0, 25).map((c) => ({
          field: clampStr(c.field, 40),
          value: clampStr(c.value, 200)
        }))
      : [],
    productIds: clampStrList(col.productIds, 500, 128),
    updatedAt: serverTimestamp()
  };
  if (col.description) payload.description = clampStr(col.description, 2000);
  if (col.image) payload.image = cleanImageUrl(col.image);
  if (typeof col.salesChannels === 'number' && Number.isFinite(col.salesChannels)) {
    payload.salesChannels = col.salesChannels;
  }
  if (typeof col.publishedOnOnlineStore === 'boolean') {
    payload.publishedOnOnlineStore = col.publishedOnOnlineStore;
  }
  if (col.categoryKey) payload.categoryKey = clampStr(col.categoryKey, 80);
  if (col.createdAt) payload.createdAt = clampStr(col.createdAt, 64);
  return payload;
}

/** Sync full product catalog to Firestore using chunked batches (max 400 ops/batch). */
export async function syncProductsToCloud(products: Product[]): Promise<void> {
  try {
    const existingSnap = await getDocs(query(collection(db, 'products'), limit(500)));
    const nextIds = new Set(products.map((p) => toSafeDocId(p.id)));
    const ops: Array<{ type: 'set' | 'delete'; id: string; data?: Record<string, unknown> }> = [];

    for (const p of products) {
      const id = toSafeDocId(p.id);
      ops.push({ type: 'set', id, data: toFirestoreProductPayload(p) });
    }
    for (const d of existingSnap.docs) {
      if (!nextIds.has(d.id)) {
        ops.push({ type: 'delete', id: d.id });
      }
    }

    const CHUNK = 40;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + CHUNK)) {
        const ref = doc(db, 'products', op.id);
        if (op.type === 'set' && op.data) {
          batch.set(ref, op.data);
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();
    }

    await setDoc(doc(db, 'store_config', 'meta'), {
      docKey: 'meta',
      catalogInitialized: true,
      collectionsInitialized: true,
      productCount: Math.max(0, Math.round(products.length)),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function syncCollectionsToCloud(collections: StoreCollection[]): Promise<void> {
  try {
    const existingSnap = await getDocs(query(collection(db, 'collections'), limit(200)));
    const nextIds = new Set(collections.map((c) => toSafeDocId(c.id)));
    const batch = writeBatch(db);

    for (const col of collections) {
      const id = toSafeDocId(col.id);
      batch.set(doc(db, 'collections', id), toFirestoreCollectionPayload(col));
    }
    for (const d of existingSnap.docs) {
      if (!nextIds.has(d.id)) {
        batch.delete(doc(db, 'collections', d.id));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'collections');
  }
}

export async function markCatalogInitializedInCloud(productCount: number): Promise<void> {
  await setDoc(doc(db, 'store_config', 'meta'), {
    docKey: 'meta',
    catalogInitialized: true,
    collectionsInitialized: true,
    productCount: Math.max(0, Math.round(productCount)),
    updatedAt: serverTimestamp()
  });
}

export async function upsertProductInCloud(product: Product, totalCount?: number): Promise<void> {
  const id = toSafeDocId(product.id);
  try {
    await setDoc(doc(db, 'products', id), toFirestoreProductPayload({ ...product, id }));
    await markCatalogInitializedInCloud(totalCount ?? 1);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
  }
}

export async function deleteProductInCloud(productId: string, totalCount?: number): Promise<void> {
  const id = toSafeDocId(productId);
  try {
    await deleteDoc(doc(db, 'products', id));
    await markCatalogInitializedInCloud(totalCount ?? 0);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
  }
}

export async function batchUpsertProductsInCloud(
  productsToSave: Product[],
  totalCount?: number
): Promise<void> {
  try {
    const CHUNK = 40;
    for (let i = 0; i < productsToSave.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const p of productsToSave.slice(i, i + CHUNK)) {
        const id = toSafeDocId(p.id);
        batch.set(doc(db, 'products', id), toFirestoreProductPayload({ ...p, id }));
      }
      await batch.commit();
    }
    await markCatalogInitializedInCloud(totalCount ?? productsToSave.length);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function batchDeleteProductsInCloud(
  ids: string[],
  totalCount?: number
): Promise<void> {
  try {
    const CHUNK = 40;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const rawId of ids.slice(i, i + CHUNK)) {
        batch.delete(doc(db, 'products', toSafeDocId(rawId)));
      }
      await batch.commit();
    }
    await markCatalogInitializedInCloud(totalCount ?? 0);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'products');
  }
}

export async function upsertCollectionInCloud(col: StoreCollection): Promise<void> {
  const id = toSafeDocId(col.id);
  try {
    await setDoc(doc(db, 'collections', id), toFirestoreCollectionPayload({ ...col, id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `collections/${id}`);
  }
}

export async function deleteCollectionInCloud(collectionId: string): Promise<void> {
  const id = toSafeDocId(collectionId);
  try {
    await deleteDoc(doc(db, 'collections', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `collections/${id}`);
  }
}

export async function batchDeleteCollectionsInCloud(ids: string[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const rawId of ids.slice(0, 380)) {
      batch.delete(doc(db, 'collections', toSafeDocId(rawId)));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'collections');
  }
}

const REMOVED_LEGACY_BANNER_IDS = new Set([
  'banner-summer-stars',
  'banner-cozy-coords',
  'banner-boys-arrivals'
]);

function filterLegacyBanners(items: BannerSlide[]): BannerSlide[] {
  const cleaned = items.filter((b) => b && !REMOVED_LEGACY_BANNER_IDS.has(String(b.id || '')));
  return cleaned.length > 0 ? cleaned : HERO_BANNERS.map((b) => ({ ...b }));
}

const LEGACY_LOGO_URL = '/assets/aistudio/kidzzone-logo_2585fb97.png';
const BLIZZET_SEO_TITLE = 'Blizzet - Summer Jackets, Knitwear & Co-ord Sets';
const BLIZZET_SEO_DESCRIPTION =
  "Shop breathable Blizzet Summer Jackets, knit sweaters, women's co-ord sets, and Buy 1 Get 1 winter & casual essentials across India.";

function normalizeLogoUrl(url: unknown): string {
  const s = typeof url === 'string' ? url.trim() : '';
  if (!s || s === LEGACY_LOGO_URL) return BRAND_LOGO;
  return s;
}

function normalizeStoreName(name: unknown): string {
  const s = typeof name === 'string' ? name.trim() : '';
  if (!s || s.toLowerCase() === 'kidzzone') return 'Blizzet';
  return s;
}

function normalizeSeoTitle(title: unknown): string {
  const s = typeof title === 'string' ? title.trim() : '';
  if (!s || /kidzzone/i.test(s)) return BLIZZET_SEO_TITLE;
  return s;
}

function normalizeSeoDescription(desc: unknown): string {
  const s = typeof desc === 'string' ? desc.trim() : '';
  if (!s || /kidzzone/i.test(s)) return BLIZZET_SEO_DESCRIPTION;
  return s;
}

const REMOVED_LEGACY_COLLECTION_IDS = new Set([
  'col-tees',
  'col-rompers',
  'col-dresses',
  'col-overalls',
  'col-knitwear',
  'col-sets',
  'col-bestsellers'
]);

const LEGACY_MENU_TARGETS = new Set(['baby', 'girls', 'boys', 'rompers', 'dresses', 'overalls']);

const COLLECTION_SORT_ORDER = ['col-jackets', 'col-sweaters', 'col-coord-sets', 'col-bogo'];

function filterLegacyCollections(items: StoreCollection[]): StoreCollection[] {
  const cleaned = items.filter((c) => c && !REMOVED_LEGACY_COLLECTION_IDS.has(String(c.id || '')));
  const list = cleaned.length > 0 ? cleaned : DEFAULT_COLLECTIONS.map((c) => ({ ...c, productIds: [...c.productIds] }));
  return list.sort((a, b) => {
    const idxA = COLLECTION_SORT_ORDER.indexOf(a.id);
    const idxB = COLLECTION_SORT_ORDER.indexOf(b.id);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.title.localeCompare(b.title);
  });
}

function isLegacyMenus(items: StoreMenu[]): boolean {
  return items.some((m) =>
    Array.isArray(m?.items) && m.items.some((it) => LEGACY_MENU_TARGETS.has(String(it?.target || '')))
  );
}

export async function cleanLegacyBannersInCloudIfPresent(): Promise<boolean> {
  let updated = false;
  try {
    const snap = await getDoc(doc(db, 'store_config', 'banners'));
    if (snap.exists()) {
      const rawItems = Array.isArray(snap.data()?.items) ? (snap.data().items as BannerSlide[]) : [];
      const hasLegacy = rawItems.some((b) => b && REMOVED_LEGACY_BANNER_IDS.has(String(b.id || '')));
      if (hasLegacy) {
        await syncBannersToCloud(filterLegacyBanners(rawItems));
        updated = true;
      }
    }
  } catch (error) {
    console.warn('Legacy banner cloud cleanup skipped:', error);
  }
  try {
    const settingsSnap = await getDoc(doc(db, 'store_config', 'settings'));
    if (settingsSnap.exists()) {
      const data = settingsSnap.data() as Record<string, unknown>;
      const currentLogo = typeof data.logoUrl === 'string' ? data.logoUrl.trim() : '';
      const currentName = typeof data.storeName === 'string' ? data.storeName.trim() : '';
      if (!currentLogo || currentLogo === LEGACY_LOGO_URL || !currentName || currentName.toLowerCase() === 'kidzzone') {
        const { docKey: _dk, updatedAt: _ua, ...rest } = data;
        await syncSettingsToCloud({
          ...(rest as unknown as StoreSettings),
          storeName: normalizeStoreName(data.storeName),
          logoUrl: normalizeLogoUrl(data.logoUrl)
        });
        updated = true;
      }
    }
  } catch (error) {
    console.warn('Legacy logo cloud cleanup skipped:', error);
  }
  try {
    const prefsSnap = await getDoc(doc(db, 'store_config', 'preferences'));
    if (prefsSnap.exists()) {
      const data = prefsSnap.data() as Record<string, unknown>;
      const currentTitle = typeof data.seoTitle === 'string' ? data.seoTitle : '';
      const currentDesc = typeof data.seoDescription === 'string' ? data.seoDescription : '';
      if (/kidzzone/i.test(currentTitle) || /kidzzone/i.test(currentDesc)) {
        const { docKey: _dk, updatedAt: _ua, ...rest } = data;
        await syncPreferencesToCloud({
          ...(rest as unknown as PublicStorePreferences),
          seoTitle: normalizeSeoTitle(currentTitle),
          seoDescription: normalizeSeoDescription(currentDesc)
        });
        updated = true;
      }
    }
  } catch (error) {
    console.warn('Legacy SEO preferences cloud cleanup skipped:', error);
  }
  try {
    const colSnap = await getDocs(query(collection(db, 'collections'), limit(200)));
    const legacyIds: string[] = [];
    const nonLegacyCount = colSnap.docs.filter((d) => {
      if (REMOVED_LEGACY_COLLECTION_IDS.has(d.id)) {
        legacyIds.push(d.id);
        return false;
      }
      return true;
    }).length;
    if (legacyIds.length > 0) {
      await batchDeleteCollectionsInCloud(legacyIds);
      if (nonLegacyCount === 0) {
        await syncCollectionsToCloud(DEFAULT_COLLECTIONS);
      }
      updated = true;
    }
  } catch (error) {
    console.warn('Legacy collections cloud cleanup skipped:', error);
  }
  try {
    const menusSnap = await getDoc(doc(db, 'store_config', 'menus'));
    if (menusSnap.exists()) {
      const rawMenus = Array.isArray(menusSnap.data()?.items) ? (menusSnap.data().items as StoreMenu[]) : [];
      if (rawMenus.length === 0 || isLegacyMenus(rawMenus)) {
        await syncMenusToCloud(DEFAULT_MENUS);
        updated = true;
      }
    }
  } catch (error) {
    console.warn('Legacy menus cloud cleanup skipped:', error);
  }
  return updated;
}

export async function syncBannersToCloud(banners: BannerSlide[]): Promise<void> {
  try {
    await setDoc(doc(db, 'store_config', 'banners'), {
      docKey: 'banners',
      items: stripUndefined(banners).slice(0, 30),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_config/banners');
  }
}

export async function syncMenusToCloud(menus: StoreMenu[]): Promise<void> {
  try {
    await setDoc(doc(db, 'store_config', 'menus'), {
      docKey: 'menus',
      items: stripUndefined(menus).slice(0, 20),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_config/menus');
  }
}

export async function syncMarketingToCloud(payload: {
  promoBarItems: PromoBarItem[];
  promos: PromoCodeConfig[];
  autoBundles: AutoBundleOffer[];
}): Promise<void> {
  try {
    await setDoc(doc(db, 'store_config', 'marketing'), {
      docKey: 'marketing',
      promoBarItems: stripUndefined(payload.promoBarItems || []).slice(0, 30),
      promos: stripUndefined(payload.promos || []).slice(0, 100),
      autoBundles: stripUndefined(payload.autoBundles || []).slice(0, 50),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_config/marketing');
  }
}

export async function syncSettingsToCloud(settings: StoreSettings): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      docKey: 'settings',
      storeName: clampStr(settings.storeName, 120, 'Blizzet'),
      supportEmail: clampStr(settings.supportEmail, 254, ''),
      logoUrl: cleanImageUrl(settings.logoUrl),
      announcementEnabled: Boolean(settings.announcementEnabled),
      countdown: stripUndefined(settings.countdown || { enabled: false, title: '', badgeText: '', durationMinutes: 15 }),
      shippingMethods: stripUndefined(settings.shippingMethods || []).slice(0, 20),
      updatedAt: serverTimestamp()
    };
    if (Array.isArray(settings.domains)) {
      payload.domains = stripUndefined(settings.domains).slice(0, 30);
    }
    if (settings.policies && typeof settings.policies === 'object') {
      payload.policies = stripUndefined(settings.policies);
    }
    await setDoc(doc(db, 'store_config', 'settings'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_config/settings');
  }
}

/** Public-only preferences (NEVER writes storePassword to Firestore). */
export async function syncPreferencesToCloud(
  prefs: StorePreferences | PublicStorePreferences
): Promise<void> {
  try {
    await setDoc(doc(db, 'store_config', 'preferences'), {
      docKey: 'preferences',
      privateMode: Boolean(prefs.privateMode),
      b2bOnly: Boolean(prefs.b2bOnly),
      socialImage: cleanImageUrl(prefs.socialImage),
      seoTitle: clampStr(prefs.seoTitle, 300, ''),
      seoDescription: clampStr(prefs.seoDescription, 600, ''),
      autoHreflang: Boolean(prefs.autoHreflang),
      autoRedirectRegion: Boolean(prefs.autoRedirectRegion),
      autoRedirectLanguage: Boolean(prefs.autoRedirectLanguage),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_config/preferences');
  }
}

/** Public-only pixel config (NEVER writes capiAccessToken or ga4ApiSecret to Firestore). */
export async function syncPublicPixelsToCloud(pixels: {
  facebook: FacebookPixelConfig[];
  google: GooglePixelConfig[];
}): Promise<void> {
  try {
    const publicFb = (pixels.facebook || []).slice(0, 30).map((p) => ({
      id: clampStr(p.id, 128),
      name: clampStr(p.name, 160),
      pixelId: clampStr(p.pixelId, 120),
      enabled: Boolean(p.enabled),
      trackingPages: p.trackingPages || 'all',
      selectedPages: Array.isArray(p.selectedPages) ? p.selectedPages : [],
      excludedPages: Array.isArray(p.excludedPages) ? p.excludedPages : [],
      capiEnabled: Boolean(p.capiEnabled)
    }));
    const publicGoogle = (pixels.google || []).slice(0, 30).map((g) => ({
      id: clampStr(g.id, 128),
      name: clampStr(g.name, 160),
      pixelType: g.pixelType === 'google_ads' ? 'google_ads' : 'ga4',
      measurementId: clampStr(g.measurementId, 120),
      conversionLabel: clampStr(g.conversionLabel || '', 120),
      enabled: Boolean(g.enabled),
      trackingPages: g.trackingPages || 'all',
      selectedPages: Array.isArray(g.selectedPages) ? g.selectedPages : [],
      excludedPages: Array.isArray(g.excludedPages) ? g.excludedPages : [],
      enhancedConversions: Boolean(g.enhancedConversions)
    }));
    await setDoc(doc(db, 'store_config', 'pixels'), {
      docKey: 'pixels',
      facebook: publicFb,
      google: publicGoogle,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_config/pixels');
  }
}

/** Push complete local dashboard catalog + public store configs to Firestore in one shot. */
export async function pushAllLocalStoreToCloud(dashboard: AdminDashboardData): Promise<void> {
  await syncProductsToCloud(dashboard.products || []);
  await syncCollectionsToCloud(dashboard.collections || []);
  await Promise.all([
    syncBannersToCloud(dashboard.banners || []),
    syncMenusToCloud(dashboard.menus || []),
    syncMarketingToCloud({
      promoBarItems: dashboard.promoBarItems || [],
      promos: dashboard.promos || [],
      autoBundles: dashboard.autoBundles || []
    }),
    syncSettingsToCloud(dashboard.settings),
    syncPreferencesToCloud(dashboard.preferences),
    syncPublicPixelsToCloud({
      facebook: dashboard.pixels?.facebook || [],
      google: dashboard.pixels?.google || []
    })
  ]);
}

/** Real-time multi-platform listener used by Storefront (App.tsx) and Admin. */
export function subscribeToCloudStore(
  onUpdate: (partial: Partial<CloudCatalogSnapshot>) => void,
  onError?: (err: unknown) => void
): () => void {
  const unsubProducts = onSnapshot(
    query(collection(db, 'products'), limit(500)),
    (snap) => {
      const products = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return { ...data, id: String(data.id || d.id) } as Product;
      });
      onUpdate({ products });
    },
    (error) => {
      if (onError) onError(error);
      else console.error('Cloud products snapshot error:', error);
    }
  );

  const unsubCollections = onSnapshot(
    query(collection(db, 'collections'), limit(200)),
    (snap) => {
      const rawCollections = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return { ...data, id: String(data.id || d.id) } as StoreCollection;
      });
      onUpdate({ collections: filterLegacyCollections(rawCollections) });
    },
    (error) => {
      if (onError) onError(error);
      else console.error('Cloud collections snapshot error:', error);
    }
  );

  const unsubConfig = onSnapshot(
    query(
      collection(db, 'store_config'),
      where('docKey', 'in', [...ALLOWED_CONFIG_KEYS]),
      limit(10)
    ),
    (snap) => {
      const update: Partial<CloudCatalogSnapshot> = {};
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        const key = String(data.docKey || d.id);
        if (key === 'meta') {
          update.catalogInitialized = Boolean(data.catalogInitialized);
          update.collectionsInitialized = Boolean(data.collectionsInitialized);
        } else if (key === 'banners' && Array.isArray(data.items)) {
          update.banners = filterLegacyBanners(data.items as BannerSlide[]);
        } else if (key === 'menus' && Array.isArray(data.items)) {
          const rawMenus = data.items as StoreMenu[];
          update.menus = isLegacyMenus(rawMenus) ? DEFAULT_MENUS : rawMenus;
        } else if (key === 'marketing') {
          if (Array.isArray(data.promoBarItems)) {
            update.promoBarItems = data.promoBarItems as PromoBarItem[];
          }
          if (Array.isArray(data.promos)) {
            update.promos = data.promos as PromoCodeConfig[];
          }
          if (Array.isArray(data.autoBundles)) {
            update.autoBundles = data.autoBundles as AutoBundleOffer[];
          }
        } else if (key === 'settings') {
          const { docKey: _dk, updatedAt: _ua, ...rest } = data;
          const settingsData = rest as unknown as StoreSettings;
          update.settings = {
            ...settingsData,
            storeName: normalizeStoreName(settingsData.storeName),
            logoUrl: normalizeLogoUrl(settingsData.logoUrl)
          };
        } else if (key === 'preferences') {
          const { docKey: _dk, updatedAt: _ua, ...rest } = data;
          const prefsData = rest as unknown as PublicStorePreferences;
          update.preferences = {
            ...prefsData,
            seoTitle: normalizeSeoTitle(prefsData.seoTitle),
            seoDescription: normalizeSeoDescription(prefsData.seoDescription)
          };
        } else if (key === 'pixels') {
          update.pixels = {
            facebook: Array.isArray(data.facebook) ? (data.facebook as PublicPixelsConfig['facebook']) : [],
            google: Array.isArray(data.google) ? (data.google as PublicPixelsConfig['google']) : []
          };
        }
      }
      onUpdate(update);
    },
    (error) => {
      if (onError) onError(error);
      else console.error('Cloud store_config snapshot error:', error);
    }
  );

  return () => {
    unsubProducts();
    unsubCollections();
    unsubConfig();
  };
}
