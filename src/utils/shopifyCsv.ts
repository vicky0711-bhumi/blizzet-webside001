import type { Product, ProductStatus, ProductVariant } from '../types';

const COLOR_HEX_MAP: Record<string, string> = {
  red: '#dc2626',
  green: '#16a34a',
  gray: '#9ca3af',
  grey: '#9ca3af',
  blue: '#2563eb',
  'sky blue': '#60a5fa',
  navy: '#1e3a8a',
  yellow: '#facc15',
  'sun yellow': '#fde047',
  black: '#171717',
  white: '#fafaf9',
  cream: '#fef3c7',
  beige: '#e7e5e4',
  pink: '#f472b6',
  blush: '#fbcfe8',
  orange: '#f97316',
  purple: '#9333ea',
  olive: '#65a30d',
  sage: '#7b9578',
  brown: '#92400e',
  terracotta: '#b45309',
  peach: '#fed7aa',
  mustard: '#eab308',
  mint: '#6ee7b7'
};

export function resolveColorHex(name: string): string {
  const lower = name.trim().toLowerCase();
  if (COLOR_HEX_MAP[lower]) return COLOR_HEX_MAP[lower];
  for (const [key, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (lower.includes(key)) return hex;
  }
  return '#a8a29e';
}

export function slugifyHandle(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 90) || `product-${Date.now()}`
  );
}

/**
 * Full RFC-4180 CSV parser supporting quoted newlines, escaped quotes (""), CRLF, and UTF-8 BOM.
 */
export function parseCsvRows(rawCsv: string): string[][] {
  const text = rawCsv.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function sanitizeImportedDescription(input: string): string {
  if (!input) return '';
  return input
    .replace(/<(script|style|iframe|object|embed|noscript)[\s\S]*?<\/\1>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .trim();
}

function normalizeStatus(rawStatus: string, publishedRaw?: string): ProductStatus {
  const s = rawStatus.trim().toLowerCase();
  if (s === 'archived') return 'archived';
  if (s === 'draft') return 'draft';
  if (s === 'active') return 'active';
  if (publishedRaw && publishedRaw.trim().toLowerCase() === 'false') return 'draft';
  return 'active';
}

function parseBool(raw: string, fallback: boolean): boolean {
  const s = raw.trim().toLowerCase();
  if (s === 'true' || s === 'yes' || s === '1') return true;
  if (s === 'false' || s === 'no' || s === '0') return false;
  return fallback;
}

function inferStoreCategory(
  shopifyCat: string,
  productType: string,
  title: string,
  tags: string[]
): Product['category'] {
  const haystack = `${shopifyCat} ${productType} ${title} ${tags.join(' ')}`.toLowerCase();
  if (/\bromper|\bsleepsuit|\bonesie|\bbodysuit/.test(haystack)) return 'rompers';
  if (/\bdress|\bfrock|\bgown|\bskirt/.test(haystack)) return 'dresses';
  if (/\boverall|\bdungaree|\bdenim/.test(haystack)) return 'overalls';
  if (/\bknit|\bcardigan|\bsweater|\bhoodie/.test(haystack)) return 'knitwear';
  if (/\bset|\bco-ord|\bcombo|\bkit|\bperfume|\bbook|\bebook/.test(haystack)) return 'sets';
  if (/\btee|\bt-shirt|\bshirt|\btop/.test(haystack)) return 'tees';
  return 'sets';
}

function inferGender(rawGender: string, tags: string[]): Product['gender'] {
  const g = `${rawGender} ${tags.join(' ')}`.toLowerCase();
  if (/\bunisex/.test(g)) return 'unisex';
  if (/\bboys|\bmen\b|\bmale/.test(g) && !/\bgirls|\bwomen/.test(g)) return 'boys';
  if (/\bgirls|\bwomen|\bfemale/.test(g) && !/\bboys|\bmen\b/.test(g)) return 'girls';
  return 'unisex';
}

function inferAgeGroup(rawAge: string, tags: string[]): Product['ageGroup'] {
  const a = `${rawAge} ${tags.join(' ')}`.toLowerCase();
  if (/0-24|newborn|infant|baby/.test(a)) return '0-24M';
  if (/2-4|toddler/.test(a)) return '2-4Y';
  if (/4-8|kids/.test(a)) return '4-8Y';
  return 'all';
}

export interface ParsedCsvImportResult {
  products: Partial<Product>[];
  totalRows: number;
  totalVariants: number;
  totalImages: number;
  skippedRows: number;
  format: 'shopify' | 'simple';
}

/**
 * Parses either:
 * 1) Official Shopify Product CSV (both modern `URL handle`/`Product image URL` & classic `Handle`/`Image Src`), OR
 * 2) Simple tabular Product CSV (`ID, Name, Category, Price, Stock, Status`)
 */
export function parseShopifyProductsCsv(rawCsv: string): ParsedCsvImportResult {
  const rows = parseCsvRows(rawCsv);
  if (rows.length < 2) {
    return {
      products: [],
      totalRows: 0,
      totalVariants: 0,
      totalImages: 0,
      skippedRows: 0,
      format: 'shopify'
    };
  }

  const headers = rows[0].map((h) => h.trim());
  const headerIndex = new Map<string, number>();
  headers.forEach((h, idx) => headerIndex.set(h.toLowerCase(), idx));

  const getVal = (row: string[], ...aliases: string[]): string => {
    for (const alias of aliases) {
      const idx = headerIndex.get(alias.toLowerCase());
      if (idx !== undefined && idx < row.length) {
        return (row[idx] || '').trim();
      }
    }
    return '';
  };

  const hasShopifyColumns =
    headerIndex.has('url handle') ||
    headerIndex.has('handle') ||
    headerIndex.has('title');

  const format: 'shopify' | 'simple' = hasShopifyColumns ? 'shopify' : 'simple';

  // Group multi-row variants by URL handle / Handle / ID
  const groups = new Map<string, string[][]>();
  const groupOrder: string[] = [];
  let skippedRows = 0;

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    const title = getVal(row, 'Title', 'Name');
    const handle = getVal(row, 'URL handle', 'Handle', 'ID');
    const key = handle || (title ? slugifyHandle(title) : '');
    if (!key) {
      skippedRows += 1;
      continue;
    }
    if (!groups.has(key)) {
      groups.set(key, []);
      groupOrder.push(key);
    }
    groups.get(key)!.push(row);
  }

  const products: Partial<Product>[] = [];
  let totalVariants = 0;
  let totalImages = 0;

  for (const key of groupOrder) {
    const groupRows = groups.get(key)!;
    const primary = groupRows.find((r) => getVal(r, 'Title', 'Name')) || groupRows[0];

    const title = getVal(primary, 'Title', 'Name');
    if (!title) {
      skippedRows += groupRows.length;
      continue;
    }

    const handle = getVal(primary, 'URL handle', 'Handle') || slugifyHandle(title);
    const description = sanitizeImportedDescription(
      getVal(primary, 'Description', 'Body (HTML)')
    );
    const vendor = getVal(primary, 'Vendor') || 'Kidzzone';
    const shopifyCategory = getVal(primary, 'Product category', 'Category');
    const productType = getVal(primary, 'Type');
    const tagsRaw = getVal(primary, 'Tags');
    const tags = tagsRaw
      ? tagsRaw
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const publishedRaw = getVal(primary, 'Published on online store', 'Published');
    const publishedOnOnlineStore = publishedRaw ? parseBool(publishedRaw, true) : true;
    const statusRaw = getVal(primary, 'Status');
    const status = normalizeStatus(statusRaw, publishedRaw);

    const opt1Name = getVal(primary, 'Option1 name') || 'Size';
    const opt2Name = getVal(primary, 'Option2 name') || 'Color';
    const opt3Name = getVal(primary, 'Option3 name');

    const taxCode = getVal(primary, 'Tax code');
    const chargeTax = parseBool(getVal(primary, 'Charge tax', 'Variant Taxable'), true);
    const weightUnit = getVal(primary, 'Weight unit for display', 'Variant Weight Unit') || 'g';
    const requiresShipping = parseBool(
      getVal(primary, 'Requires shipping', 'Variant Requires Shipping'),
      true
    );
    const fulfillmentService =
      getVal(primary, 'Fulfillment service', 'Variant Fulfillment Service') || 'manual';
    const seoTitle = getVal(primary, 'SEO title');
    const seoDescription = getVal(primary, 'SEO description');
    const imageAltText = getVal(primary, 'Image alt text');
    const gGender = getVal(primary, 'Google Shopping / Gender', 'Gender');
    const gAge = getVal(primary, 'Google Shopping / Age group', 'AgeGroup');
    const colorMetafield = getVal(primary, 'Color (product.metafields.shopify.color-pattern)');

    const galleryEntries: Array<{ url: string; pos: number; order: number }> = [];
    const gallerySeen = new Set<string>();
    const variantImageUrls: string[] = [];
    const variants: ProductVariant[] = [];
    const sizeSet = new Set<string>();
    const colorSet = new Set<string>();

    let firstSku = '';
    let firstBarcode = '';
    let firstPrice = 0;
    let firstComparePrice = 0;
    let firstCost = 0;
    let firstWeight = 0;
    let totalStock = 0;
    let hasExplicitStock = false;
    let hasUntrackedVariant = false;
    let continueSellingOutOfStock = false;
    let entryOrder = 0;

    const addGalleryEntry = (url: string, rawPos?: string) => {
      const clean = url.trim();
      if (!clean || gallerySeen.has(clean)) return;
      gallerySeen.add(clean);
      const posNum = rawPos !== undefined && rawPos !== '' ? Number(rawPos) : NaN;
      galleryEntries.push({
        url: clean,
        pos: Number.isFinite(posNum) && posNum > 0 ? posNum : 9999 + entryOrder,
        order: entryOrder++
      });
    };

    groupRows.forEach((row, idx) => {
      const sku = getVal(row, 'SKU', 'Variant SKU');
      const barcode = getVal(row, 'Variant Barcodes', 'Variant Barcode');
      const o1Val = getVal(row, 'Option1 value');
      const o2Val = getVal(row, 'Option2 value');
      const o3Val = getVal(row, 'Option3 value');

      const priceRaw = getVal(row, 'Price', 'Variant Price');
      const compareRaw = getVal(
        row,
        'Compare-at price',
        'Variant Compare At Price',
        'OriginalPrice'
      );
      const costRaw = getVal(row, 'Cost per item');
      const priceNum = priceRaw !== '' ? Number(priceRaw) : NaN;
      const compareNum = compareRaw !== '' ? Number(compareRaw) : NaN;
      const costNum = costRaw !== '' ? Number(costRaw) : NaN;
      const qtyRaw = getVal(row, 'Inventory quantity', 'Variant Inventory Qty', 'Stock');
      const qtyNum = qtyRaw !== '' ? Math.max(0, Math.round(Number(qtyRaw) || 0)) : 0;
      const invTrackerRaw = getVal(row, 'Inventory tracker', 'Variant Inventory Tracker');
      const rowTrackQty =
        invTrackerRaw !== '' ? invTrackerRaw.toLowerCase() !== 'none' : qtyRaw !== '';
      const rowChargeTax = getVal(row, 'Charge tax', 'Variant Taxable')
        ? parseBool(getVal(row, 'Charge tax', 'Variant Taxable'), chargeTax)
        : chargeTax;
      const rowRequiresShipping = getVal(row, 'Requires shipping', 'Variant Requires Shipping')
        ? parseBool(getVal(row, 'Requires shipping', 'Variant Requires Shipping'), requiresShipping)
        : requiresShipping;
      const rowWeightUnit =
        getVal(row, 'Weight unit for display', 'Variant Weight Unit') || weightUnit;
      const weightNum = Number(getVal(row, 'Weight value (grams)', 'Variant Grams')) || 0;
      const packedLength = Number(getVal(row, 'Packed product length')) || 0;
      const packedWidth = Number(getVal(row, 'Packed product width')) || 0;
      const packedHeight = Number(getVal(row, 'Packed product height')) || 0;
      const packedDimensionUnit = getVal(row, 'Packed product dimension unit') || 'cm';

      const policyRaw = getVal(row, 'Continue selling when out of stock', 'Variant Inventory Policy');
      if (policyRaw.toUpperCase() === 'CONTINUE') {
        continueSellingOutOfStock = true;
      }

      const imgSrc = getVal(row, 'Product image URL', 'Image Src');
      const imgPos = getVal(row, 'Image position', 'Image Position');
      const varImg = getVal(row, 'Variant image URL', 'Variant Image');
      if (imgSrc) addGalleryEntry(imgSrc, imgPos);
      if (varImg) variantImageUrls.push(varImg);

      const isVariantRow = Boolean(
        sku ||
          o1Val ||
          o2Val ||
          o3Val ||
          (priceRaw !== '' && Number.isFinite(priceNum)) ||
          qtyRaw !== ''
      );

      if (isVariantRow) {
        if (qtyRaw !== '') hasExplicitStock = true;
        if (!rowTrackQty) hasUntrackedVariant = true;
        totalStock += qtyNum;

        if (!firstSku && sku) firstSku = sku;
        if (!firstBarcode && barcode) firstBarcode = barcode;
        if (!firstPrice && Number.isFinite(priceNum) && priceNum > 0) firstPrice = priceNum;
        if (!firstComparePrice && Number.isFinite(compareNum) && compareNum > 0) {
          firstComparePrice = compareNum;
        }
        if (!firstCost && Number.isFinite(costNum) && costNum > 0) firstCost = costNum;
        if (!firstWeight && weightNum > 0) firstWeight = weightNum;

        // Classify Option values into sizes vs colors cleanly
        if (o1Val) {
          if (opt1Name.toLowerCase().includes('color') || opt1Name.toLowerCase().includes('colour')) {
            colorSet.add(o1Val);
          } else {
            sizeSet.add(o1Val);
          }
        }
        if (o2Val) {
          if (opt2Name.toLowerCase().includes('size') || opt2Name.toLowerCase().includes('format')) {
            sizeSet.add(o2Val);
          } else {
            colorSet.add(o2Val);
          }
        }
        if (o3Val) {
          if (opt3Name.toLowerCase().includes('color') || opt3Name.toLowerCase().includes('colour')) {
            colorSet.add(o3Val);
          } else {
            sizeSet.add(o3Val);
          }
        }

        variants.push({
          id: sku || `${handle}-v${idx + 1}`,
          sku: sku || undefined,
          barcode: barcode || undefined,
          option1Name: o1Val ? opt1Name || 'Size' : opt1Name || undefined,
          option1Value: o1Val || undefined,
          option2Name: o2Val ? opt2Name || 'Color' : undefined,
          option2Value: o2Val || undefined,
          option3Name: o3Val ? opt3Name || 'Option3' : undefined,
          option3Value: o3Val || undefined,
          price: Number.isFinite(priceNum) && priceNum > 0 ? priceNum : firstPrice || 199,
          originalPrice:
            Number.isFinite(compareNum) && compareNum > 0 ? compareNum : undefined,
          costPerItem: Number.isFinite(costNum) && costNum > 0 ? costNum : undefined,
          stockCount: qtyNum,
          trackQuantity: rowTrackQty,
          chargeTax: rowChargeTax,
          requiresShipping: rowRequiresShipping,
          weightGrams: weightNum > 0 ? weightNum : undefined,
          weightUnit: rowWeightUnit,
          packedLength: packedLength > 0 ? packedLength : undefined,
          packedWidth: packedWidth > 0 ? packedWidth : undefined,
          packedHeight: packedHeight > 0 ? packedHeight : undefined,
          packedDimensionUnit:
            packedLength > 0 || packedWidth > 0 || packedHeight > 0
              ? packedDimensionUnit
              : undefined,
          imageUrl: varImg || undefined
        });
      }
    });

    // Append any variant-only images not already in the product image gallery
    for (const vImg of variantImageUrls) {
      addGalleryEntry(vImg);
    }

    galleryEntries.sort((a, b) => a.pos - b.pos || a.order - b.order);

    if (colorSet.size === 0 && colorMetafield) {
      colorMetafield
        .split(/[;,]/)
        .map((c) => c.trim())
        .filter(Boolean)
        .forEach((c) => colorSet.add(c));
    }

    const galleryImages = galleryEntries.map((e) => e.url);
    totalImages += galleryImages.length;
    const primaryImage =
      galleryImages[0] || '/assets/aistudio/ChatGPT_Image_Sep_11_2026_02_52_36_PM__1__60422034.webp';
    const secondaryImage = galleryImages[1];

    const category = inferStoreCategory(shopifyCategory, productType, title, tags);
    const leafShopifyCategory = shopifyCategory
      ? shopifyCategory.split('>').pop()?.trim() || ''
      : '';
    const categoryLabel = (productType || leafShopifyCategory || 'Store Catalog').slice(0, 40);

    const resolvedPrice = firstPrice > 0 ? Math.round(firstPrice * 100) / 100 : 199;
    const resolvedCompare =
      firstComparePrice > resolvedPrice
        ? Math.round(firstComparePrice * 100) / 100
        : resolvedPrice;

    const effectiveStock = hasExplicitStock ? totalStock : continueSellingOutOfStock ? 99 : 20;

    totalVariants += Math.max(1, variants.length);

    products.push({
      handle,
      name: title,
      description: description || `${title} — imported from Shopify CSV.`,
      vendor,
      category,
      categoryLabel,
      shopifyCategory: shopifyCategory || undefined,
      productType: productType || undefined,
      tags,
      publishedOnOnlineStore,
      status,
      sku: firstSku || undefined,
      barcode: firstBarcode || undefined,
      price: resolvedPrice,
      originalPrice: resolvedCompare,
      costPerItem: firstCost > 0 ? Math.round(firstCost * 100) / 100 : undefined,
      chargeTax,
      taxCode: taxCode || undefined,
      stockCount: effectiveStock,
      inStock: effectiveStock > 0 || continueSellingOutOfStock || hasUntrackedVariant,
      continueSellingOutOfStock,
      weightGrams: firstWeight > 0 ? firstWeight : undefined,
      weightUnit,
      requiresShipping,
      fulfillmentService,
      image: primaryImage,
      secondaryImage,
      galleryImages,
      imageAltText: imageAltText || undefined,
      seoTitle: seoTitle || undefined,
      seoDescription: seoDescription || undefined,
      gender: inferGender(gGender, tags),
      ageGroup: inferAgeGroup(gAge, tags),
      sizes: sizeSet.size > 0 ? Array.from(sizeSet) : ['Standard'],
      colors:
        colorSet.size > 0
          ? Array.from(colorSet).map((cname) => ({
              name: cname.charAt(0).toUpperCase() + cname.slice(1),
              hex: resolveColorHex(cname)
            }))
          : [{ name: 'Default', hex: '#e7e5e4' }],
      variants: variants.length > 0 ? variants : undefined,
      fabric: tags.slice(0, 2).join(' · ') || productType || 'Premium Quality',
      fit: productType || 'Standard Store Fit'
    });
  }

  return {
    products,
    totalRows: rows.length - 1,
    totalVariants,
    totalImages,
    skippedRows,
    format
  };
}

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const SHOPIFY_EXPORT_HEADERS = [
  'Title',
  'URL handle',
  'Description',
  'Vendor',
  'Product category',
  'Type',
  'Tags',
  'Published on online store',
  'Status',
  'SKU',
  'Variant Barcodes',
  'Option1 name',
  'Option1 value',
  'Option2 name',
  'Option2 value',
  'Price',
  'Compare-at price',
  'Cost per item',
  'Charge tax',
  'Tax code',
  'Inventory tracker',
  'Inventory quantity',
  'Continue selling when out of stock',
  'Weight value (grams)',
  'Weight unit for display',
  'Requires shipping',
  'Fulfillment service',
  'Product image URL',
  'Image position',
  'Image alt text',
  'Variant image URL',
  'SEO title',
  'SEO description',
  'Google Shopping / Gender',
  'Google Shopping / Age group'
];

export function exportShopifyProductsCsv(products: Product[]): string {
  const lines: string[] = [SHOPIFY_EXPORT_HEADERS.map(csvCell).join(',')];

  for (const p of products) {
    const handle = p.handle || slugifyHandle(p.name) || p.id;
    const statusLabel =
      p.status === 'archived' ? 'Archived' : p.status === 'draft' ? 'Draft' : 'Active';
    const publishedFlag = p.publishedOnOnlineStore === false ? 'FALSE' : 'TRUE';
    const tagsStr = (p.tags || []).join(', ');
    const variants: ProductVariant[] =
      p.variants && p.variants.length > 0
        ? p.variants
        : [
            {
              id: p.id,
              sku: p.sku || p.id,
              barcode: p.barcode,
              option1Name: 'Size',
              option1Value: p.sizes[0] || 'Standard',
              option2Name: p.colors[0] ? 'Color' : undefined,
              option2Value: p.colors[0]?.name,
              price: p.price,
              originalPrice: p.originalPrice > p.price ? p.originalPrice : undefined,
              costPerItem: p.costPerItem,
              stockCount: p.stockCount,
              weightGrams: p.weightGrams,
              imageUrl: ''
            }
          ];

    const allGallery = Array.from(
      new Set(
        [p.image, p.secondaryImage, ...(p.galleryImages || [])].filter(
          (u): u is string => Boolean(u && u.trim())
        )
      )
    );
    const totalExportRows = Math.max(variants.length, allGallery.length);

    for (let idx = 0; idx < totalExportRows; idx += 1) {
      const isFirst = idx === 0;
      const v = variants[idx];
      const imgUrl = allGallery[idx] || '';
      const row = [
        isFirst ? p.name : '',
        handle,
        isFirst ? p.description : '',
        isFirst ? p.vendor || 'Kidzzone' : '',
        isFirst ? p.shopifyCategory || p.categoryLabel : '',
        isFirst ? p.productType || p.categoryLabel : '',
        isFirst ? tagsStr : '',
        isFirst ? publishedFlag : '',
        isFirst ? statusLabel : '',
        v?.sku || '',
        v?.barcode || '',
        isFirst ? v?.option1Name || 'Size' : '',
        v?.option1Value || '',
        isFirst ? v?.option2Name || '' : '',
        v?.option2Value || '',
        v ? v.price : '',
        v?.originalPrice && v.originalPrice > v.price ? v.originalPrice : '',
        v?.costPerItem ?? '',
        v ? (v.chargeTax ?? p.chargeTax) === false ? 'FALSE' : 'TRUE' : '',
        isFirst ? p.taxCode || '' : '',
        v ? (v.trackQuantity === false ? 'none' : 'shopify') : '',
        v ? v.stockCount : '',
        v ? (p.continueSellingOutOfStock ? 'CONTINUE' : 'DENY') : '',
        v ? v.weightGrams ?? p.weightGrams ?? '' : '',
        v ? v.weightUnit || p.weightUnit || 'g' : '',
        v ? (v.requiresShipping ?? p.requiresShipping) === false ? 'FALSE' : 'TRUE' : '',
        v ? p.fulfillmentService || 'manual' : '',
        imgUrl,
        imgUrl ? idx + 1 : '',
        isFirst ? p.imageAltText || p.name : '',
        v?.imageUrl || '',
        isFirst ? p.seoTitle || '' : '',
        isFirst ? p.seoDescription || '' : '',
        isFirst ? p.gender : '',
        isFirst ? p.ageGroup : ''
      ];
      lines.push(row.map(csvCell).join(','));
    }
  }

  return lines.join('\n');
}
