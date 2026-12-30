import type {
  Product,
  BannerSlide,
  PromoCodeConfig,
  AutoBundleOffer,
  PromoBarItem,
  StoreMenu,
  ShippingMethodConfig,
  CountdownConfig,
  StoreSettings,
  StoreCollection
} from '../types/index.ts';

export type { BannerSlide };

export const HERO_BANNERS: BannerSlide[] = [
  {
    id: 'banner-blizzet-winter-wear',
    image: '/assets/aistudio/ChatGPT_Image_Sep_11_2026_02_52_36_PM__1__60422034.webp',
    mobileImage: '/assets/aistudio/ChatGPT_Image_Sep_11_2026_02_52_36_PM__1__60422034.webp',
    title: 'Blizzet Winter Wear',
    subtitle: 'Jackets, Thermals & Zero Degree Clothing',
    tag: 'Winter Wear',
    actionText: 'Shop For Men',
    enabled: true
  }
];

export const BRAND_LOGO = '/assets/aistudio/Screenshot_2026-12-29_152419_adaaaf55.png';
export const BRAND_LOGO_LIGHT = '/assets/aistudio/blizzet-logo-light.png';
export const STORY_IMAGE = '/assets/story-craft.jpg';

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'kz-prod-1798522768247-238c',
    name: "Men's Teal Green Western Tribal Print Fleece-Lined Winter Jacket",
    category: 'sets',
    categoryLabel: 'Jacket',
    gender: 'unisex',
    ageGroup: 'all',
    price: 315,
    originalPrice: 1999,
    discountPercent: 84,
    image: 'https://cdn.shopify.com/s/files/1/0760/0357/3829/files/333.webp?v=1796100110',
    rating: 4.8,
    reviewsCount: 24,
    description: 'Warm fleece-lined winter jacket with a bold western tribal print, structured collar, and secure everyday pockets.',
    fabric: 'Fleece-Lined Cotton Blend',
    fit: 'Regular comfort fit',
    sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL'],
    colors: [
      { name: 'Bronze', hex: '#a8a29e' },
      { name: 'Gray', hex: '#9ca3af' },
      { name: 'Dusty Blue', hex: '#2563eb' }
    ],
    handle: 'mens-teal-green-western-tribal-print-winter-jacket',
    productType: 'Jacket',
    tags: ['Jacket', 'Winter Jacket', 'Fleece Jacket'],
    isNew: true,
    isBestSeller: true,
    isSale: true,
    inStock: true,
    stockCount: 40,
    vendor: 'Blizzet',
    features: ['Soft thermal fleece lining', 'Button-down structured front', 'Everyday travel & outing ready'],
    careInstructions: 'Machine wash cold gentle cycle.'
  },
  {
    id: 'kz-prod-1798522768242-b0e0',
    name: '🧶 Premium Colorblock Cable Knit Sweater',
    category: 'knitwear',
    categoryLabel: 'sweater',
    gender: 'unisex',
    ageGroup: 'all',
    price: 249,
    originalPrice: 1999,
    discountPercent: 88,
    image: 'https://cdn.shopify.com/s/files/1/0760/0357/3829/files/imgi_144_wella-patchwork-design-sweater-498349.jpg?v=1788858227',
    rating: 4.8,
    reviewsCount: 24,
    description: 'Textured colorblock cable-knit sweater crafted for cozy warmth, breathable comfort, and effortless layering.',
    fabric: 'Soft Breathable Acrylic-Cotton Knit',
    fit: 'Relaxed everyday fit',
    sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL'],
    colors: [
      { name: 'Beige', hex: '#e7e5e4' },
      { name: 'White', hex: '#fafaf9' },
      { name: 'Black', hex: '#171717' }
    ],
    handle: 'premium-colorblock-cable-knit-sweater',
    productType: 'sweater',
    tags: ['Cable Knit Sweater', 'Pullover', 'Winter Knitwear'],
    isNew: true,
    isBestSeller: true,
    isSale: true,
    inStock: true,
    stockCount: 35,
    vendor: 'Blizzet',
    features: ['Classic cable-knit texture', 'Ribbed cuffs and hem', 'Zero-itch skin-friendly yarn'],
    careInstructions: 'Gentle cold wash. Dry flat.'
  },
  {
    id: 'kz-prod-1798522768256-fdd2',
    name: "Women's Beige 3-Piece Winter Co-ord Set with High Neck Sweater, Wide-Leg Pants & Striped Cape",
    category: 'knitwear',
    categoryLabel: 'Co-ord Set',
    gender: 'unisex',
    ageGroup: 'all',
    price: 349,
    originalPrice: 2999,
    discountPercent: 88,
    image: 'https://cdn.shopify.com/s/files/1/0760/0357/3829/files/4_27044284-587b-4c74-9279-cb7759c0bd9c.webp?v=1795766268',
    rating: 4.8,
    reviewsCount: 24,
    description: 'Coordinated 3-piece winter set featuring a cozy high-neck knit sweater, wide-leg trousers, and matching striped cape.',
    fabric: 'Soft Ribbed Winter Knit',
    fit: 'Relaxed coordinated fit',
    sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL'],
    colors: [{ name: 'Default', hex: '#e7e5e4' }],
    handle: 'womens-deep-teal-blue-3-piece-winter-co-ord-set-with-high-neck-sweater-wide-leg-pants-stri',
    productType: 'Co-ord Set',
    tags: ['3 Piece Co-ord Set', 'Winter Co-ord', 'Womenswear'],
    isNew: true,
    isBestSeller: true,
    isSale: true,
    inStock: true,
    stockCount: 28,
    vendor: 'Blizzet',
    features: ['Complete 3-piece coordinated outfit', 'Comfortable wide-leg pants', 'Warm travel-friendly knit'],
    careInstructions: 'Machine wash cold gentle cycle.'
  },
  {
    id: 'kz-prod-1798522768246-57d0',
    name: 'Buy 1 Get 1 Free – Premium Reindeer Winter Sweaters',
    category: 'overalls',
    categoryLabel: 'Co-ord Set',
    gender: 'unisex',
    ageGroup: 'all',
    price: 399,
    originalPrice: 2999,
    discountPercent: 87,
    image: 'https://cdn.shopify.com/s/files/1/0760/0357/3829/files/11_6943868a-7d9b-4967-9065-bdb2097e5d6e.webp?v=1796679179',
    rating: 4.8,
    reviewsCount: 24,
    description: 'Festive reindeer and snowflake patterned knit sweater combo with Buy 1 Get 1 Free value for cozy winter styling.',
    fabric: 'Textured Winter Knit',
    fit: 'Relaxed comfort fit',
    sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL'],
    colors: [{ name: 'Default', hex: '#e7e5e4' }],
    handle: 'christmas-reindeer-snowflake-sweater-buy-1-get-1-free-copy',
    productType: 'Co-ord Set',
    tags: ['Buy 1 Get 1 Free', 'Reindeer Sweater', 'Winter Combo'],
    isNew: true,
    isBestSeller: true,
    isSale: true,
    inStock: true,
    stockCount: 30,
    vendor: 'Blizzet',
    features: ['Buy 1 Get 1 Free combo pack', 'Ribbed neckline and cuffs', 'Soft warm winter knit'],
    careInstructions: 'Machine wash cold gentle cycle.'
  }
];

export const AUTO_BUNDLE_OFFERS: AutoBundleOffer[] = [
  {
    id: 'buy-3-get-2',
    title: 'Buy 3 Get 2 Free',
    rule: 'Select 5 items · 2 lowest-priced items FREE',
    buyQty: 3,
    freeQty: 2,
    active: true
  },
  {
    id: 'buy-2-get-1',
    title: 'Buy 2 Get 1 Free',
    rule: 'Select 3 items · 1 lowest-priced item FREE',
    buyQty: 2,
    freeQty: 1,
    active: true
  },
  {
    id: 'buy-5-get-3',
    title: 'Buy 5 Get 3 Free',
    rule: 'Select 8 items · 3 lowest-priced items FREE',
    buyQty: 5,
    freeQty: 3,
    active: true
  }
];

export const STORE_PROMOS: PromoCodeConfig[] = [
  { code: 'BLIZZET20', discountPercent: 20, description: 'Flat 20% off all Blizzet styles', active: true },
  { code: 'BLIZZET15', discountPercent: 15, description: 'Extra 15% off first order', active: true },
  { code: 'FREESHIP', freeShipping: true, description: 'Free Express Priority Shipping', active: true }
];

export const DEFAULT_PROMO_BAR_ITEMS: PromoBarItem[] = [
  { id: 'pb-1', icon: '⭐', text: 'Loved by 50,000+ Shoppers', highlight: false, active: true },
  { id: 'pb-2', icon: '🎁', text: 'Buy 2 Get 1 FREE', highlight: true, code: 'BUY2GET1', active: true },
  { id: 'pb-3', icon: '🎉', text: 'Buy 3 Get 2 FREE', highlight: true, code: 'BUY3GET2', active: true },
  { id: 'pb-4', icon: '🔥', text: 'Buy 5 Get 3 FREE', highlight: true, code: 'BUY5GET3', active: true },
  { id: 'pb-5', icon: '🚚', text: 'Free Economy Shipping', highlight: false, active: true },
  { id: 'pb-6', icon: '💯', text: 'Easy Returns & Swaps', highlight: false, active: true }
];

export const DEFAULT_MENUS: StoreMenu[] = [
  {
    id: 'main-menu',
    title: 'Main menu',
    items: [
      { id: 'mm-1', label: 'Jackets & Coats', target: 'jackets-coats', type: 'section' },
      { id: 'mm-2', label: 'Sweaters & Pullovers', target: 'sweaters-pullovers', type: 'section' },
      { id: 'mm-3', label: "Women's Co-ord Sets", target: 'womens-coord-sets', type: 'section' },
      { id: 'mm-4', label: 'Buy 1 Get 1 Free', target: 'buy-1-get-1-free', type: 'section' },
      { id: 'mm-5', label: 'Our Promise', target: 'craft', type: 'section' }
    ]
  },
  {
    id: 'categories-menu',
    title: 'Collections',
    items: [
      { id: 'cm-1', label: 'Jackets & Coats', target: 'jackets-coats', type: 'category' },
      { id: 'cm-2', label: 'Sweaters & Pullovers', target: 'sweaters-pullovers', type: 'category' },
      { id: 'cm-3', label: "Women's Co-ord Sets", target: 'womens-coord-sets', type: 'category' },
      { id: 'cm-4', label: 'Buy 1 Get 1 Free', target: 'buy-1-get-1-free', type: 'category' }
    ]
  },
  {
    id: 'footer-menu',
    title: 'Help & Information',
    items: [
      { id: 'fm-1', label: 'Track Your Order', target: 'track', type: 'modal' },
      { id: 'fm-2', label: 'Saved Wishlist', target: 'wishlist', type: 'modal' }
    ]
  }
];

export const DEFAULT_SHIPPING_METHODS: ShippingMethodConfig[] = [
  {
    id: 'economy',
    name: 'Economy',
    eta: '3 to 5 business days',
    price: 0,
    enabled: true
  },
  {
    id: 'express',
    name: 'Express',
    eta: '1 to 2 business days',
    price: 60,
    enabled: true
  }
];

export const DEFAULT_COUNTDOWN_CONFIG: CountdownConfig = {
  enabled: true,
  title: 'Summer Sale',
  badgeText: 'Buy 2 Get 1 FREE · Buy 3 Get 2 FREE · Buy 5 Get 3 FREE',
  durationMinutes: 15
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'Blizzet',
  supportEmail: 'support@blizzet.shop',
  logoUrl: BRAND_LOGO,
  announcementEnabled: true,
  countdown: DEFAULT_COUNTDOWN_CONFIG,
  shippingMethods: DEFAULT_SHIPPING_METHODS,
  domains: [
    {
      id: 'dom-primary',
      domain: 'blizzet.shop',
      isPrimary: true,
      status: 'connected',
      sslStatus: 'active',
      createdAt: new Date().toISOString()
    },
    {
      id: 'dom-1',
      domain: 'blizzet.in',
      isPrimary: false,
      status: 'connected',
      sslStatus: 'active',
      createdAt: new Date().toISOString()
    }
  ],
  policies: {
    returnPolicy: 'We offer a 7-day hassle-free return and exchange policy for unused items in original packaging with tags intact.',
    privacyPolicy: 'Your personal data and payment information are encrypted and securely stored. We never sell your data.',
    termsOfService: 'By placing an order on Blizzet, you agree to our shipping, payment, and return terms.',
    shippingPolicy: 'We ship across India via reliable courier partners. Economy shipping is free on orders over ₹499.',
    contactInfo: 'For support, email support@blizzet.in or WhatsApp our helpdesk.',
    legalNotice: 'Blizzet is operated in Ahmedabad, Gujarat, India.',
    returnRules: 'Default return rules apply: items must be returned within 7 days of delivery.'
  }
};

export const DEFAULT_COLLECTIONS: StoreCollection[] = [
  {
    id: 'col-jackets',
    title: 'Jackets & Coats',
    handle: 'jackets-coats',
    description: 'Puffer, bomber, leather-style, sherpa-lined, denim, and outdoor hooded jackets.',
    type: 'manual',
    conditions: [],
    productIds: [
      'kz-prod-1798522768247-238c',
      'kz-prod-1798522768248-147d',
      'kz-prod-1798522768248-7ea0',
      'kz-prod-1798522768249-5f93',
      'kz-prod-1798522768249-775b',
      'kz-prod-1798522768249-ae4b',
      'kz-prod-1798522768249-b31d',
      'kz-prod-1798522768250-6a85',
      'kz-prod-1798522768250-7e21',
      'kz-prod-1798522768250-9922',
      'kz-prod-1798522768250-c44c',
      'kz-prod-1798522768250-e5ae',
      'kz-prod-1798522768251-023d',
      'kz-prod-1798522768251-3f18',
      'kz-prod-1798522768251-892b',
      'kz-prod-1798522768251-95d7',
      'kz-prod-1798522768252-e094',
      'kz-prod-1798522768254-18cc',
      'kz-prod-1798522768254-6483',
      'kz-prod-1798522768254-b136',
      'kz-prod-1798522768255-98ce',
      'kz-prod-1798522768255-d287',
      'kz-prod-1798522768255-ff70',
      'kz-prod-1798522768256-2a09'
    ],
    salesChannels: 2,
    publishedOnOnlineStore: true
  },
  {
    id: 'col-sweaters',
    title: 'Sweaters & Pullovers',
    handle: 'sweaters-pullovers',
    description: 'Cable knit sweaters, patchwork knits, turtlenecks, and everyday pullovers.',
    type: 'manual',
    conditions: [],
    productIds: [
      'kz-prod-1798522768242-b0e0',
      'kz-prod-1798522768247-ab94',
      'kz-prod-1798522768249-e24f',
      'kz-prod-1798522768250-d117',
      'kz-prod-1798522768251-433f',
      'kz-prod-1798522768252-5ca4',
      'kz-prod-1798522768252-b64f',
      'kz-prod-1798522768255-47eb',
      'kz-prod-1798522768255-de6f',
      'kz-prod-1798522768256-024d',
      'kz-prod-1798522768256-d562'
    ],
    salesChannels: 2,
    publishedOnOnlineStore: true
  },
  {
    id: 'col-coord-sets',
    title: "Women's Co-ord Sets",
    handle: 'womens-coord-sets',
    description: 'Matching 2-piece & 3-piece knitted sweater, wide-leg pants, and cape sets.',
    type: 'manual',
    conditions: [],
    productIds: [
      'kz-prod-1798522768256-fdd2',
      'kz-prod-1798522768257-27e1',
      'kz-prod-1798522768257-3df0',
      'kz-prod-1798522768257-540d',
      'kz-prod-1798522768257-6e2f',
      'kz-prod-1798522768257-6e64',
      'kz-prod-1798522768257-71d4',
      'kz-prod-1798522768257-912c',
      'kz-prod-1798522768258-3abc',
      'kz-prod-1798522768258-62c5',
      'kz-prod-1798522768258-6659',
      'kz-prod-1798522768258-76c6',
      'kz-prod-1798522768258-797e',
      'kz-prod-1798522768258-d70b',
      'kz-prod-1798522768258-ef0a',
      'kz-prod-1798522768258-f99d',
      'kz-prod-1798522768259-ee41'
    ],
    salesChannels: 2,
    publishedOnOnlineStore: true
  },
  {
    id: 'col-bogo',
    title: 'Buy 1 Get 1 Free',
    handle: 'buy-1-get-1-free',
    description: 'Limited-time festive reindeer sweater combo deals — Buy 1 Get 1 Free.',
    type: 'manual',
    conditions: [],
    productIds: [
      'kz-prod-1798522768246-57d0',
      'kz-prod-1798522768246-a942',
      'kz-prod-1798522768246-aee3',
      'kz-prod-1798522768246-bb2d',
      'kz-prod-1798522768247-0a00',
      'kz-prod-1798522768247-e695',
      'kz-prod-1798522768257-90ba',
      'kz-prod-1798522768257-d52e'
    ],
    salesChannels: 2,
    publishedOnOnlineStore: true
  }
];

export function getCollectionMatchingProducts(
  collection: StoreCollection,
  products: Product[]
): Product[] {
  if (collection.type === 'manual') {
    const idSet = new Set(collection.productIds || []);
    return products.filter((p) => idSet.has(p.id));
  }
  const conditions = collection.conditions || [];
  if (conditions.length === 0) {
    if (collection.categoryKey) {
      return products.filter((p) => p.category === collection.categoryKey);
    }
    return [];
  }
  return products.filter((p) =>
    conditions.every((cond) => {
      const val = (cond.value || '').trim().toLowerCase();
      if (!val) return true;
      switch (cond.field) {
        case 'category':
          return p.category.toLowerCase() === val || p.categoryLabel.toLowerCase().includes(val);
        case 'gender':
          return p.gender.toLowerCase() === val || (val !== 'unisex' && p.gender === 'unisex');
        case 'ageGroup':
          return p.ageGroup.toLowerCase() === val;
        case 'tag':
          return (p.tags || []).some((t) => t.toLowerCase().includes(val));
        case 'type':
          return (
            (p.productType || '').toLowerCase().includes(val) ||
            p.categoryLabel.toLowerCase().includes(val)
          );
        case 'price_lt':
          return p.price < Number(val);
        case 'price_gt':
          return p.price > Number(val);
        case 'best_seller':
          return val === 'true' ? Boolean(p.isBestSeller) : !p.isBestSeller;
        case 'new_arrival':
          return val === 'true' ? Boolean(p.isNew) : !p.isNew;
        default:
          return true;
      }
    })
  );
}

export function calculateAutoBundleDiscount(
  items: Array<{ product: { price: number }; quantity: number }>,
  bundleOffers: AutoBundleOffer[] = AUTO_BUNDLE_OFFERS
): {
  discountAmount: number;
  freeItemsCount: number;
  autoOfferLabel: string | null;
  bundleHint: string | null;
} {
  const activeOffers = bundleOffers
    .filter((o) => o.active !== false && o.buyQty > 0 && o.freeQty > 0)
    .sort((a, b) => (b.buyQty + b.freeQty) - (a.buyQty + a.freeQty));

  if (activeOffers.length === 0) {
    return {
      discountAmount: 0,
      freeItemsCount: 0,
      autoOfferLabel: null,
      bundleHint: null
    };
  }

  const unitPrices: number[] = [];
  for (const item of items) {
    for (let i = 0; i < item.quantity; i++) {
      unitPrices.push(item.product.price);
    }
  }
  unitPrices.sort((a, b) => a - b);
  const totalQty = unitPrices.length;

  const smallestTier = activeOffers[activeOffers.length - 1];
  const smallestRequired = smallestTier.buyQty + smallestTier.freeQty;

  if (totalQty === 0) {
    return {
      discountAmount: 0,
      freeItemsCount: 0,
      autoOfferLabel: null,
      bundleHint: `Add ${smallestRequired} items to unlock ${smallestTier.title} automatically!`
    };
  }

  let remaining = totalQty;
  let freeItemsCount = 0;
  let autoOfferLabel: string | null = null;

  for (const tier of activeOffers) {
    const groupSize = tier.buyQty + tier.freeQty;
    const groups = Math.floor(remaining / groupSize);
    if (groups > 0) {
      remaining -= groups * groupSize;
      freeItemsCount += groups * tier.freeQty;
      if (!autoOfferLabel) {
        autoOfferLabel = tier.title;
      }
    }
  }

  const discountAmount = unitPrices.slice(0, freeItemsCount).reduce((sum, price) => sum + price, 0);

  const ascendingOffers = [...activeOffers].reverse();
  const nextTier = ascendingOffers.find((t) => totalQty < t.buyQty + t.freeQty);

  let bundleHint: string | null = null;
  if (nextTier) {
    const need = nextTier.buyQty + nextTier.freeQty - totalQty;
    if (freeItemsCount > 0) {
      bundleHint = `${freeItemsCount} FREE unlocked! Add ${need} more for ${nextTier.title}`;
    } else {
      bundleHint = `Add ${need} more item${need === 1 ? '' : 's'} to get ${nextTier.freeQty} FREE (${nextTier.title})`;
    }
  } else {
    bundleHint = `${freeItemsCount} item${freeItemsCount === 1 ? '' : 's'} FREE auto-applied!`;
  }

  return { discountAmount, freeItemsCount, autoOfferLabel, bundleHint };
}

export function calculatePromoDiscount(
  items: Array<{ product: { price: number }; quantity: number }>,
  subtotal: number,
  appliedPromo: string | null,
  promos: PromoCodeConfig[] = STORE_PROMOS,
  bundleOffers: AutoBundleOffer[] = AUTO_BUNDLE_OFFERS
): {
  discountAmount: number;
  isFreeShippingCode: boolean;
  bundleHint: string | null;
  autoOfferLabel: string | null;
  freeItemsCount: number;
} {
  const autoBundle = calculateAutoBundleDiscount(items, bundleOffers);

  if (!appliedPromo) {
    return {
      discountAmount: autoBundle.discountAmount,
      isFreeShippingCode: false,
      bundleHint: autoBundle.bundleHint,
      autoOfferLabel: autoBundle.autoOfferLabel,
      freeItemsCount: autoBundle.freeItemsCount
    };
  }

  const promo = promos.find(
    (p) => p.active !== false && p.code.toUpperCase() === appliedPromo.toUpperCase()
  );
  if (!promo) {
    return {
      discountAmount: autoBundle.discountAmount,
      isFreeShippingCode: false,
      bundleHint: autoBundle.bundleHint,
      autoOfferLabel: autoBundle.autoOfferLabel,
      freeItemsCount: autoBundle.freeItemsCount
    };
  }

  const promoDiscount = promo.discountPercent ? (subtotal * promo.discountPercent) / 100 : 0;
  if (autoBundle.discountAmount >= promoDiscount) {
    return {
      discountAmount: autoBundle.discountAmount,
      isFreeShippingCode: Boolean(promo.freeShipping),
      bundleHint: autoBundle.bundleHint,
      autoOfferLabel: autoBundle.autoOfferLabel,
      freeItemsCount: autoBundle.freeItemsCount
    };
  }

  return {
    discountAmount: promoDiscount,
    isFreeShippingCode: Boolean(promo.freeShipping),
    bundleHint: autoBundle.bundleHint,
    autoOfferLabel: null,
    freeItemsCount: 0
  };
}


export const REVIEWS_HIGHLIGHTS = [
  {
    id: 'rev-s1',
    author: 'Rohan Mehta',
    location: 'Mumbai, MH',
    productName: 'Lightweight UV Summer Jacket',
    rating: 5,
    title: 'Super airy even in humid Mumbai heat!',
    content: 'Most jackets make me sweat in five minutes, but this Blizzet summer jacket feels feather-light. The breathable mesh lining keeps air flowing during my daily office ride.',
    verified: true,
    date: '2 days ago'
  },
  {
    id: 'rev-s2',
    author: 'Karan Verma',
    location: 'Jaipur, RJ',
    productName: 'Pro Sun-Shield Windbreaker',
    rating: 5,
    title: 'Best jacket for harsh afternoon sun',
    content: 'I ride around Jaipur all day and tanning used to be a huge problem. The UPF protection works brilliantly, the zip pockets fit my phone securely, and it folds tiny inside my bag.',
    verified: true,
    date: '5 days ago'
  },
  {
    id: 'rev-s3',
    author: 'Neha Patel',
    location: 'Ahmedabad, GJ',
    productName: 'Breathable Zip Summer Jacket',
    rating: 5,
    title: 'Clean fit, quick-dry & zero stickiness',
    content: 'Ordered for both daily commuting and a weekend hill trip. Handles sun in the afternoon and light breeze at night effortlessly. Stitching and zipper quality feel genuinely premium.',
    verified: true,
    date: '1 week ago'
  }
];
