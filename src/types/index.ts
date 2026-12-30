export type ProductStatus = 'active' | 'draft' | 'archived';

export interface ProductVariant {
  id: string;
  sku?: string;
  barcode?: string;
  option1Name?: string;
  option1Value?: string;
  option2Name?: string;
  option2Value?: string;
  option3Name?: string;
  option3Value?: string;
  price: number;
  originalPrice?: number;
  costPerItem?: number;
  stockCount: number;
  weightGrams?: number;
  weightUnit?: string;
  trackQuantity?: boolean;
  chargeTax?: boolean;
  requiresShipping?: boolean;
  packedLength?: number;
  packedWidth?: number;
  packedHeight?: number;
  packedDimensionUnit?: string;
  originCountry?: string;
  hsCode?: string;
  imageUrl?: string;
}

export interface Product {
  id: string;
  handle?: string;
  name: string;
  category: 'rompers' | 'dresses' | 'overalls' | 'knitwear' | 'tees' | 'sets';
  categoryLabel: string;
  shopifyCategory?: string;
  productType?: string;
  tags?: string[];
  gender: 'boys' | 'girls' | 'unisex';
  ageGroup: '0-24M' | '2-4Y' | '4-8Y' | 'all';
  price: number;
  originalPrice: number;
  costPerItem?: number;
  discountPercent: number;
  image: string;
  secondaryImage?: string;
  galleryImages?: string[];
  imageAltText?: string;
  rating: number;
  reviewsCount: number;
  description: string;
  fabric: string;
  fit: string;
  sizes: string[];
  colors: { name: string; hex: string }[];
  status?: ProductStatus;
  publishedOnOnlineStore?: boolean;
  vendor?: string;
  sku?: string;
  barcode?: string;
  chargeTax?: boolean;
  taxCode?: string;
  weightGrams?: number;
  weightUnit?: string;
  requiresShipping?: boolean;
  fulfillmentService?: string;
  continueSellingOutOfStock?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  variants?: ProductVariant[];
  isNew?: boolean;
  isBestSeller?: boolean;
  isSale?: boolean;
  inStock: boolean;
  stockCount: number;
  features: string[];
  careInstructions: string;
}

export interface BannerSlide {
  id: string;
  image: string;
  mobileImage?: string;
  title: string;
  subtitle: string;
  tag: string;
  actionText: string;
  categoryTarget?: string;
  genderTarget?: string;
  enabled?: boolean;
}

export interface PromoCodeConfig {
  code: string;
  discountPercent?: number;
  buyQty?: number;
  freeQty?: number;
  minOrder?: number;
  freeShipping?: boolean;
  description: string;
  active?: boolean;
  usedCount?: number;
}

export interface AutoBundleOffer {
  id: string;
  title: string;
  rule: string;
  buyQty: number;
  freeQty: number;
  active?: boolean;
  usedCount?: number;
}

export interface PromoBarItem {
  id: string;
  icon: string;
  text: string;
  highlight: boolean;
  code?: string;
  active?: boolean;
}

export interface MenuLinkItem {
  id: string;
  label: string;
  target: string;
  type: 'section' | 'category' | 'modal' | 'url';
}

export interface StoreMenu {
  id: string;
  title: string;
  items: MenuLinkItem[];
}

export interface ShippingMethodConfig {
  id: string;
  name: string;
  eta: string;
  price: number;
  enabled: boolean;
}

export interface CountdownConfig {
  enabled: boolean;
  title: string;
  badgeText: string;
  durationMinutes: number;
}

export interface StoreDomainConfig {
  id: string;
  domain: string;
  isPrimary: boolean;
  status: 'connected' | 'pending_dns' | 'ssl_active' | 'redirecting';
  redirectTarget?: string;
  sslStatus: 'active' | 'provisioning';
  createdAt: string;
}

export interface StorePolicies {
  returnPolicy: string;
  privacyPolicy: string;
  termsOfService: string;
  shippingPolicy: string;
  contactInfo: string;
  legalNotice: string;
  returnRules: string;
}

export interface StoreSettings {
  storeName: string;
  supportEmail: string;
  logoUrl: string;
  announcementEnabled: boolean;
  countdown: CountdownConfig;
  shippingMethods: ShippingMethodConfig[];
  domains?: StoreDomainConfig[];
  policies?: StorePolicies;
}

export interface UploadedFileRecord {
  filename: string;
  url: string;
  size: number;
  mimeType: string;
  createdAt: string;
}

export interface CartItem {
  id: string; // `${productId}-${size}-${color}`
  product: Product;
  selectedSize: string;
  selectedColor: string;
  quantity: number;
}

export interface WishlistItem {
  productId: string;
  product: Product;
  addedAt: string;
}

export interface OrderCustomer {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  paymentMethod: 'upi' | 'card';
  orderNotes?: string;
}

export interface Order {
  id: string;
  createdAt: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  customer: OrderCustomer;
  status: 'Confirmed' | 'Preparing' | 'Shipped' | 'Out for Delivery' | 'Delivered' | 'Cancelled';
  estimatedDelivery: string;
  shippingMethodId?: string;
  shippingMethodName?: string;
  paymentStatus?: 'PAID' | 'PENDING' | 'COD';
  trackingNumber?: string;
  isDraft?: boolean;
  channel?: string;
  tags?: string[];
  promoApplied?: string;
  fulfilledAt?: string;
}

export interface AbandonedCheckoutRecord {
  id: string;
  sessionId: string;
  createdAt: string;
  updatedAt: string;
  customerName: string;
  email: string;
  phone?: string;
  city: string;
  state: string;
  country: string;
  total: number;
  itemsCount: number;
  recoveryStatus: 'not_recovered' | 'recovered';
  items: Array<{
    name: string;
    quantity: number;
    price: number;
    image?: string;
  }>;
}

export interface StorePreferences {
  privateMode: boolean;
  storePassword?: string;
  hasStorePassword?: boolean;
  b2bOnly: boolean;
  socialImage: string;
  seoTitle: string;
  seoDescription: string;
  autoHreflang: boolean;
  autoRedirectRegion: boolean;
  autoRedirectLanguage: boolean;
}

export interface PublicStorePreferences {
  privateMode: boolean;
  b2bOnly: boolean;
  socialImage: string;
  seoTitle: string;
  seoDescription: string;
  autoHreflang: boolean;
  autoRedirectRegion: boolean;
  autoRedirectLanguage: boolean;
}

export interface LiveVisitorPoint {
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

export interface OrderMapMarker {
  orderId: string;
  city: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
  total: number;
  customerName: string;
  createdAt: string;
}

export interface CollectionCondition {
  field:
    | 'category'
    | 'gender'
    | 'ageGroup'
    | 'tag'
    | 'type'
    | 'price_lt'
    | 'price_gt'
    | 'best_seller'
    | 'new_arrival';
  value: string;
}

export interface StoreCollection {
  id: string;
  title: string;
  handle: string;
  description?: string;
  image?: string;
  type: 'manual' | 'smart';
  conditions: CollectionCondition[];
  productIds: string[];
  salesChannels?: number;
  publishedOnOnlineStore?: boolean;
  categoryKey?: string;
  createdAt?: string;
}

export type PixelPageMode = 'all' | 'selected' | 'excluded';
export type StorePageType = 'home' | 'product' | 'cart' | 'checkout' | 'thank_you';

export interface FacebookPixelConfig {
  id: string;
  name: string;
  pixelId: string;
  enabled: boolean;
  trackingPages: PixelPageMode;
  selectedPages: StorePageType[];
  excludedPages: StorePageType[];
  capiEnabled: boolean;
  capiAccessToken?: string;
  capiAccessTokenMasked?: string;
  hasAccessToken?: boolean;
  testEventCode?: string;
  createdAt?: string;
}

export interface GooglePixelConfig {
  id: string;
  name: string;
  pixelType: 'ga4' | 'google_ads';
  measurementId: string; // G-XXXXXXXXXX or AW-XXXXXXXXXX
  conversionLabel?: string; // Required for Google Ads AW conversion tracking
  enabled: boolean;
  trackingPages: PixelPageMode;
  selectedPages: StorePageType[];
  excludedPages: StorePageType[];
  enhancedConversions: boolean;
  serverTrackingEnabled: boolean;
  ga4ApiSecret?: string;
  ga4ApiSecretMasked?: string;
  hasApiSecret?: boolean;
  createdAt?: string;
}

export interface PublicFacebookPixel {
  id: string;
  name: string;
  pixelId: string;
  enabled: boolean;
  trackingPages: PixelPageMode;
  selectedPages: StorePageType[];
  excludedPages: StorePageType[];
  capiEnabled: boolean;
}

export interface PublicGooglePixel {
  id: string;
  name: string;
  pixelType: 'ga4' | 'google_ads';
  measurementId: string;
  conversionLabel?: string;
  enabled: boolean;
  trackingPages: PixelPageMode;
  selectedPages: StorePageType[];
  excludedPages: StorePageType[];
  enhancedConversions: boolean;
}

export interface PublicPixelsConfig {
  facebook: PublicFacebookPixel[];
  google: PublicGooglePixel[];
}

export interface PixelEventLogEntry {
  id: string;
  timestamp: string;
  platform: 'facebook_capi' | 'google_mp';
  pixelName: string;
  pixelTargetId: string;
  eventName: string;
  eventId: string;
  value?: number;
  status: 'sent' | 'error';
  message: string;
}

export interface StoreBootstrapData {
  products: Product[];
  collections: StoreCollection[];
  banners: BannerSlide[];
  menus: StoreMenu[];
  promoBarItems: PromoBarItem[];
  promos: PromoCodeConfig[];
  autoBundles: AutoBundleOffer[];
  settings: StoreSettings;
  pixels?: PublicPixelsConfig;
  preferences?: PublicStorePreferences;
}

export interface CashfreeAdminStatus {
  configured: boolean;
  mode: 'sandbox' | 'production';
  source: 'admin' | 'env' | 'none';
  appIdMasked: string;
  secretKeyMasked: string;
}

export interface LiveAnalyticsSummary {
  visitorsRightNow: number;
  sessionsToday: number;
  activeCarts: number;
  checkingOut: number;
  purchasedCount: number;
  totalSales: number;
  ordersCount: number;
  conversionRate: number;
  sessionsByLocation: Array<{
    label: string;
    count: number;
    state: string;
    city: string;
    country?: string;
    lat?: number;
    lng?: number;
  }>;
  topProducts: Array<{ productId: string; name: string; image: string; revenue: number; units: number }>;
  newCustomersCount: number;
  returningCustomersCount: number;
  liveVisitors: LiveVisitorPoint[];
  orderMarkers: OrderMapMarker[];
  sparklineSales: number[];
  sparklineSessions: number[];
  sparklineOrders: number[];
  updatedAt: string;
}

export interface AdminCustomerRecord {
  email: string;
  name: string;
  phone: string;
  city: string;
  state: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

export interface AdminDashboardData {
  products: Product[];
  collections: StoreCollection[];
  banners: BannerSlide[];
  menus: StoreMenu[];
  promoBarItems: PromoBarItem[];
  promos: PromoCodeConfig[];
  autoBundles: AutoBundleOffer[];
  settings: StoreSettings;
  preferences: StorePreferences;
  pixels: {
    facebook: FacebookPixelConfig[];
    google: GooglePixelConfig[];
    logs: PixelEventLogEntry[];
  };
  orders: Order[];
  abandonedCheckouts: AbandonedCheckoutRecord[];
  customers: AdminCustomerRecord[];
  uploadedFiles: UploadedFileRecord[];
  analytics: LiveAnalyticsSummary;
  cashfree: CashfreeAdminStatus;
}
