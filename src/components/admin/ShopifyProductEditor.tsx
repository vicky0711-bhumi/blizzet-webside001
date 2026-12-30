import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Plus,
  Star,
  Trash2,
  X,
  Upload,
  Image as ImageIcon,
  Search,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Link2,
  Code2,
  RemoveFormatting,
  Columns2,
  MoreHorizontal,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  GitBranch
} from 'lucide-react';
import type { Product, ProductStatus, ProductVariant, UploadedFileRecord } from '../../types';
import { sanitizeRichHtml } from '../../utils/htmlSanitize';
import { resolveColorHex } from '../../utils/shopifyCsv';

interface ShopifyProductEditorProps {
  product: Partial<Product>;
  isCreating: boolean;
  uploadedFiles: UploadedFileRecord[];
  authToken: string;
  isSaving: boolean;
  feedback: { type: 'ok' | 'err'; text: string } | null;
  onChange: (next: Partial<Product>) => void;
  onSave: (e: React.FormEvent) => void;
  onDiscard: () => void;
  onFileUploaded: (file: UploadedFileRecord) => void;
  onShowMessage: (type: 'ok' | 'err', text: string) => void;
}

const STORE_CATEGORY_LABELS: Record<Product['category'], string> = {
  rompers: 'Baby Rompers',
  dresses: 'Girls Dresses',
  overalls: 'Denim Dungarees',
  knitwear: 'Knit Sweaters',
  tees: 'Boys & Kids Tees',
  sets: 'Co-ords & Play Sets'
};

function getDeduplicatedImages(product: Partial<Product>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (u?: string) => {
    const clean = (u || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push(clean);
  };
  push(product.image);
  push(product.secondaryImage);
  (product.galleryImages || []).forEach(push);
  (product.variants || []).forEach((v) => push(v.imageUrl));
  return out;
}

function getVariantLabel(v: ProductVariant): string {
  const parts = [v.option1Value, v.option2Value, v.option3Value].filter(Boolean);
  return parts.length > 0 ? parts.join(' / ') : v.sku || 'Default';
}

function syncProductDerivedFromVariants(
  base: Partial<Product>,
  nextVariants: ProductVariant[]
): Partial<Product> {
  const first = nextVariants[0];
  const opt1Name = (first?.option1Name || 'Size').toLowerCase();
  const opt2Name = (first?.option2Name || 'Color').toLowerCase();

  const sizesSet = new Set<string>();
  const colorsSet = new Set<string>();
  let totalStock = 0;
  let hasUntracked = false;

  for (const v of nextVariants) {
    totalStock += Math.max(0, Number(v.stockCount) || 0);
    if (v.trackQuantity === false) hasUntracked = true;
    const o1n = (v.option1Name || opt1Name).toLowerCase();
    const o2n = (v.option2Name || opt2Name).toLowerCase();
    if (v.option1Value) {
      if (o1n.includes('color') || o1n.includes('colour')) colorsSet.add(v.option1Value);
      else sizesSet.add(v.option1Value);
    }
    if (v.option2Value) {
      if (o2n.includes('size') || o2n.includes('format')) sizesSet.add(v.option2Value);
      else colorsSet.add(v.option2Value);
    }
    if (v.option3Value) {
      const o3n = (v.option3Name || '').toLowerCase();
      if (o3n.includes('color') || o3n.includes('colour')) colorsSet.add(v.option3Value);
      else sizesSet.add(v.option3Value);
    }
  }

  const nextPrice = first?.price && first.price > 0 ? first.price : base.price || 199;
  const nextOrig =
    first?.originalPrice && first.originalPrice >= nextPrice
      ? first.originalPrice
      : base.originalPrice && base.originalPrice >= nextPrice
        ? base.originalPrice
        : nextPrice;

  return {
    ...base,
    variants: nextVariants,
    price: nextPrice,
    originalPrice: nextOrig,
    stockCount: totalStock,
    inStock: hasUntracked || totalStock > 0 || Boolean(base.continueSellingOutOfStock),
    sizes: sizesSet.size > 0 ? Array.from(sizesSet) : base.sizes || ['Standard'],
    colors:
      colorsSet.size > 0
        ? Array.from(colorsSet).map((cname) => ({
            name: cname,
            hex:
              base.colors?.find((c) => c.name.toLowerCase() === cname.toLowerCase())?.hex ||
              resolveColorHex(cname)
          }))
        : base.colors || [{ name: 'Default', hex: '#e7e5e4' }]
  };
}

export const ShopifyProductEditor: React.FC<ShopifyProductEditorProps> = ({
  product,
  isCreating,
  uploadedFiles,
  authToken,
  isSaving,
  feedback,
  onChange,
  onSave,
  onDiscard,
  onFileUploaded,
  onShowMessage
}) => {
  const allImages = useMemo(() => getDeduplicatedImages(product), [product]);

  // Ensure variants array always has at least 1 editable row in the split-pane editor
  const variants: ProductVariant[] = useMemo(() => {
    if (product.variants && product.variants.length > 0) return product.variants;
    return [
      {
        id: 'default-v1',
        sku: product.sku || '',
        barcode: product.barcode || '',
        option1Name: 'Size',
        option1Value: product.sizes?.[0] || 'Standard',
        option2Name: product.colors?.[0]?.name && product.colors[0].name !== 'Default' ? 'Color' : undefined,
        option2Value:
          product.colors?.[0]?.name && product.colors[0].name !== 'Default'
            ? product.colors[0].name
            : undefined,
        price: Number(product.price) || 299,
        originalPrice:
          Number(product.originalPrice) > Number(product.price || 0)
            ? Number(product.originalPrice)
            : undefined,
        costPerItem: product.costPerItem,
        stockCount: Number(product.stockCount) || 0,
        trackQuantity: true,
        chargeTax: product.chargeTax !== false,
        requiresShipping: product.requiresShipping !== false,
        weightGrams: product.weightGrams,
        weightUnit: product.weightUnit || 'kg',
        imageUrl: undefined
      }
    ];
  }, [product]);

  // Media UI state
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [showAddUrlBox, setShowAddUrlBox] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [showRecentPicker, setShowRecentPicker] = useState(false);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const variantImgInputRef = useRef<HTMLInputElement>(null);

  // Rich description editor state
  const [htmlMode, setHtmlMode] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrlDraft, setLinkUrlDraft] = useState('https://');
  const richEditorRef = useRef<HTMLDivElement>(null);
  const lastSyncedProductIdRef = useRef<string | undefined>(undefined);

  // Sync contentEditable content when opening a product or exiting HTML mode
  useEffect(() => {
    if (htmlMode) return;
    const el = richEditorRef.current;
    if (!el) return;
    const pid = String(product.id || '__new__');
    if (lastSyncedProductIdRef.current !== pid) {
      el.innerHTML = sanitizeRichHtml(product.description || '');
      lastSyncedProductIdRef.current = pid;
    } else if (!el.matches(':focus') && el.innerHTML !== (product.description || '')) {
      el.innerHTML = sanitizeRichHtml(product.description || '');
    }
  }, [product.id, product.description, htmlMode]);

  // Split-pane Variants state
  const [variantSearch, setVariantSearch] = useState('');
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [checkedVariantIds, setCheckedVariantIds] = useState<string[]>([]);
  const [variantViewMode, setVariantViewMode] = useState<'split' | 'table'>('split');
  const [showVariantMenu, setShowVariantMenu] = useState(false);
  const [showVariantImagePicker, setShowVariantImagePicker] = useState(false);
  const [showCostField, setShowCostField] = useState(false);
  const [showCompareField, setShowCompareField] = useState(true);
  const [showBarcodeField, setShowBarcodeField] = useState(false);
  const [showOriginField, setShowOriginField] = useState(false);
  const [showHsField, setShowHsField] = useState(false);

  // Option group chips state
  const [addingOptionGroup, setAddingOptionGroup] = useState(false);
  const [newOptionGroupName, setNewOptionGroupName] = useState('Color');
  const [newOptionGroupValue, setNewOptionGroupValue] = useState('');
  const [addingValueForOpt, setAddingValueForOpt] = useState<1 | 2 | null>(null);
  const [inlineOptionValue, setInlineOptionValue] = useState('');

  // Right sidebar state
  const [showAddTag, setShowAddTag] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [showSeoCard, setShowSeoCard] = useState(false);
  const [showFabricCard, setShowFabricCard] = useState(false);
  const [newFeatureInput, setNewFeatureInput] = useState('');

  const safeSelectedIdx = Math.min(selectedVariantIdx, Math.max(0, variants.length - 1));
  const activeVariant = variants[safeSelectedIdx];

  const filteredVariantEntries = useMemo(() => {
    const q = variantSearch.trim().toLowerCase();
    return variants
      .map((v, idx) => ({ v, idx }))
      .filter(({ v }) => {
        if (!q) return true;
        return (
          getVariantLabel(v).toLowerCase().includes(q) ||
          (v.sku || '').toLowerCase().includes(q) ||
          (v.barcode || '').toLowerCase().includes(q)
        );
      });
  }, [variants, variantSearch]);

  // Derived Option groups (Option1 & Option2)
  const option1Name = variants[0]?.option1Name || 'Size';
  const option1Values = useMemo(
    () => Array.from(new Set(variants.map((v) => v.option1Value).filter(Boolean) as string[])),
    [variants]
  );
  const option2Name = variants.find((v) => v.option2Name)?.option2Name || '';
  const option2Values = useMemo(
    () => Array.from(new Set(variants.map((v) => v.option2Value).filter(Boolean) as string[])),
    [variants]
  );

  // ==================== MEDIA HELPERS ====================
  const setGalleryList = (nextUrls: string[]) => {
    const dedup = Array.from(new Set(nextUrls.map((u) => u.trim()).filter(Boolean)));
    onChange({
      ...product,
      image: dedup[0] || '',
      secondaryImage: dedup[1] || undefined,
      galleryImages: dedup
    });
  };

  const uploadSingleFile = async (file: File): Promise<string | null> => {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      onShowMessage('err', `Unsupported file type: ${file.name}`);
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      onShowMessage('err', `${file.name} exceeds 5 MB limit.`);
      return null;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(file);
    });
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({ filename: file.name, dataUrl })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      onShowMessage('err', data.error || 'Image upload failed.');
      return null;
    }
    onFileUploaded(data as UploadedFileRecord);
    return String(data.url);
  };

  const handleMultiMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsUploadingMedia(true);
    try {
      const uploaded: string[] = [];
      for (const f of files) {
        const url = await uploadSingleFile(f);
        if (url) uploaded.push(url);
      }
      if (uploaded.length > 0) {
        setGalleryList([...allImages, ...uploaded]);
        onShowMessage('ok', `Uploaded ${uploaded.length} image${uploaded.length > 1 ? 's' : ''}.`);
      }
    } catch {
      onShowMessage('err', 'Failed to upload image(s).');
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleVariantImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingMedia(true);
    try {
      const url = await uploadSingleFile(file);
      if (url) {
        if (!allImages.includes(url)) {
          setGalleryList([...allImages, url]);
        }
        updateVariant(safeSelectedIdx, { imageUrl: url });
        setShowVariantImagePicker(false);
        onShowMessage('ok', 'Variant image updated.');
      }
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlDraft.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('/') && !/^https?:\/\//i.test(trimmed)) {
      onShowMessage('err', 'Enter a valid http(s):// URL or /uploads/... path.');
      return;
    }
    setGalleryList([...allImages, trimmed]);
    setImageUrlDraft('');
    setShowAddUrlBox(false);
  };

  const handleSetPrimaryImage = (url: string) => {
    const reordered = [url, ...allImages.filter((u) => u !== url)];
    setGalleryList(reordered);
  };

  const handleRemoveImage = (url: string) => {
    const next = allImages.filter((u) => u !== url);
    setGalleryList(next);
  };

  // ==================== RICH EDITOR HELPERS ====================
  const execFormat = (cmd: string, value?: string) => {
    if (htmlMode) return;
    richEditorRef.current?.focus();
    document.execCommand(cmd, false, value);
    if (richEditorRef.current) {
      onChange({ ...product, description: sanitizeRichHtml(richEditorRef.current.innerHTML) });
    }
  };

  const toggleHtmlMode = () => {
    if (!htmlMode) {
      const current = richEditorRef.current?.innerHTML ?? product.description ?? '';
      onChange({ ...product, description: sanitizeRichHtml(current) });
      setHtmlMode(true);
    } else {
      setHtmlMode(false);
      lastSyncedProductIdRef.current = undefined;
    }
  };

  // ==================== VARIANT HELPERS ====================
  const updateVariant = (idx: number, patch: Partial<ProductVariant>) => {
    const next = [...variants];
    next[idx] = { ...next[idx], ...patch };
    onChange(syncProductDerivedFromVariants(product, next));
  };

  const handleAddVariant = () => {
    const baseSku = (product.sku || product.handle || 'SKU')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 12);
    const newVar: ProductVariant = {
      id: `var-${Date.now()}-${variants.length + 1}`,
      sku: `${baseSku}-${variants.length + 1}`,
      option1Name: option1Name || 'Size',
      option1Value: `Option ${variants.length + 1}`,
      option2Name: option2Name || undefined,
      option2Value: option2Values[0] || undefined,
      price: activeVariant?.price ?? Number(product.price) ?? 299,
      originalPrice: activeVariant?.originalPrice,
      costPerItem: activeVariant?.costPerItem,
      stockCount: 0,
      trackQuantity: activeVariant?.trackQuantity ?? false,
      chargeTax: activeVariant?.chargeTax ?? (product.chargeTax !== false),
      requiresShipping: activeVariant?.requiresShipping ?? (product.requiresShipping !== false),
      weightGrams: activeVariant?.weightGrams,
      weightUnit: activeVariant?.weightUnit || product.weightUnit || 'kg'
    };
    const next = [...variants, newVar];
    onChange(syncProductDerivedFromVariants(product, next));
    setSelectedVariantIdx(next.length - 1);
  };

  const handleDuplicateVariant = (idx: number) => {
    const src = variants[idx];
    if (!src) return;
    const copy: ProductVariant = {
      ...src,
      id: `var-${Date.now()}-${variants.length + 1}`,
      sku: src.sku ? `${src.sku}-COPY` : undefined,
      option1Value: src.option1Value ? `${src.option1Value} Copy` : 'Copy'
    };
    const next = [...variants, copy];
    onChange(syncProductDerivedFromVariants(product, next));
    setSelectedVariantIdx(next.length - 1);
    setShowVariantMenu(false);
  };

  const handleDeleteVariant = (idx: number) => {
    if (variants.length <= 1) {
      onShowMessage('err', 'At least one variant is required.');
      return;
    }
    const next = variants.filter((_, i) => i !== idx);
    onChange(syncProductDerivedFromVariants(product, next));
    setSelectedVariantIdx(Math.max(0, Math.min(idx, next.length - 1)));
    setShowVariantMenu(false);
  };

  const handleApplyToAll = (field: 'price' | 'weight') => {
    if (!activeVariant) return;
    const next = variants.map((v) =>
      field === 'price'
        ? { ...v, price: activeVariant.price, originalPrice: activeVariant.originalPrice }
        : {
            ...v,
            weightGrams: activeVariant.weightGrams,
            weightUnit: activeVariant.weightUnit,
            packedLength: activeVariant.packedLength,
            packedWidth: activeVariant.packedWidth,
            packedHeight: activeVariant.packedHeight,
            packedDimensionUnit: activeVariant.packedDimensionUnit
          }
    );
    onChange(syncProductDerivedFromVariants(product, next));
    setShowVariantMenu(false);
    onShowMessage(
      'ok',
      field === 'price'
        ? `Applied ₹${activeVariant.price} to all ${variants.length} variants.`
        : `Applied weight to all ${variants.length} variants.`
    );
  };

  const handleAddOptionValue = (optIndex: 1 | 2) => {
    const val = inlineOptionValue.trim();
    if (!val) return;
    const existingList = optIndex === 1 ? option1Values : option2Values;
    if (existingList.some((x) => x.toLowerCase() === val.toLowerCase())) {
      setInlineOptionValue('');
      setAddingValueForOpt(null);
      return;
    }

    const baseSku = (product.sku || product.handle || 'VAR')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8);
    const added: ProductVariant[] = [];

    if (optIndex === 1) {
      if (option2Values.length > 0) {
        for (const o2 of option2Values) {
          added.push({
            id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sku: `${baseSku}-${val.replace(/\s+/g, '')}-${o2.replace(/\s+/g, '')}`.toUpperCase().slice(0, 24),
            option1Name,
            option1Value: val,
            option2Name: option2Name || 'Color',
            option2Value: o2,
            price: activeVariant?.price ?? Number(product.price) ?? 299,
            originalPrice: activeVariant?.originalPrice,
            stockCount: 0,
            trackQuantity: activeVariant?.trackQuantity ?? false,
            chargeTax: product.chargeTax !== false,
            requiresShipping: product.requiresShipping !== false,
            weightUnit: product.weightUnit || 'kg'
          });
        }
      } else {
        added.push({
          id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sku: `${baseSku}-${val.replace(/\s+/g, '')}`.toUpperCase().slice(0, 24),
          option1Name,
          option1Value: val,
          price: activeVariant?.price ?? Number(product.price) ?? 299,
          originalPrice: activeVariant?.originalPrice,
          stockCount: 0,
          trackQuantity: activeVariant?.trackQuantity ?? false,
          chargeTax: product.chargeTax !== false,
          requiresShipping: product.requiresShipping !== false,
          weightUnit: product.weightUnit || 'kg'
        });
      }
    } else {
      const bases = option1Values.length > 0 ? option1Values : ['Standard'];
      for (const o1 of bases) {
        added.push({
          id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sku: `${baseSku}-${o1.replace(/\s+/g, '')}-${val.replace(/\s+/g, '')}`.toUpperCase().slice(0, 24),
          option1Name,
          option1Value: o1,
          option2Name: option2Name || 'Color',
          option2Value: val,
          price: activeVariant?.price ?? Number(product.price) ?? 299,
          originalPrice: activeVariant?.originalPrice,
          stockCount: 0,
          trackQuantity: activeVariant?.trackQuantity ?? false,
          chargeTax: product.chargeTax !== false,
          requiresShipping: product.requiresShipping !== false,
          weightUnit: product.weightUnit || 'kg'
        });
      }
    }

    const next = [...variants, ...added];
    onChange(syncProductDerivedFromVariants(product, next));
    setSelectedVariantIdx(next.length - added.length);
    setInlineOptionValue('');
    setAddingValueForOpt(null);
  };

  const handleAddOptionGroup = () => {
    const gName = newOptionGroupName.trim();
    const gVal = newOptionGroupValue.trim();
    if (!gName || !gVal) return;
    const next = variants.map((v) => ({
      ...v,
      option2Name: gName,
      option2Value: v.option2Value || gVal
    }));
    onChange(syncProductDerivedFromVariants(product, next));
    setAddingOptionGroup(false);
    setNewOptionGroupValue('');
  };

  const handleRemoveOptionValue = (optIndex: 1 | 2, valToRemove: string) => {
    const remaining = variants.filter((v) =>
      optIndex === 1 ? v.option1Value !== valToRemove : v.option2Value !== valToRemove
    );
    if (remaining.length === 0) {
      onShowMessage('err', 'Cannot remove the last remaining variant.');
      return;
    }
    onChange(syncProductDerivedFromVariants(product, remaining));
    setSelectedVariantIdx(0);
  };

  const handleDeleteCheckedVariants = () => {
    const remaining = variants.filter((v) => !checkedVariantIds.includes(v.id));
    if (remaining.length === 0) {
      onShowMessage('err', 'Keep at least one variant on the product.');
      return;
    }
    onChange(syncProductDerivedFromVariants(product, remaining));
    setCheckedVariantIds([]);
    setSelectedVariantIdx(0);
  };

  const tags = product.tags || [];
  const handleAddTag = () => {
    const t = newTagInput.trim();
    if (!t) return;
    if (!tags.includes(t)) {
      onChange({ ...product, tags: [...tags, t] });
    }
    setNewTagInput('');
  };

  const statusValue = product.status || 'active';
  const statusDotColor =
    statusValue === 'active'
      ? 'bg-[#22c55e]'
      : statusValue === 'draft'
        ? 'bg-[#9ca3af]'
        : 'bg-[#f59e0b]';

  // Weight display helper (stored as grams internally)
  const displayWeightValue = (() => {
    const g = activeVariant?.weightGrams;
    if (!g) return 0;
    const unit = activeVariant?.weightUnit || product.weightUnit || 'kg';
    if (unit === 'kg') return Number((g / 1000).toFixed(3));
    if (unit === 'lb') return Number((g / 453.592).toFixed(2));
    if (unit === 'oz') return Number((g / 28.3495).toFixed(2));
    return g;
  })();

  const handleWeightInputChange = (rawVal: number, unit: string) => {
    const val = Math.max(0, Number(rawVal) || 0);
    let grams = val;
    if (unit === 'kg') grams = Math.round(val * 1000);
    else if (unit === 'lb') grams = Math.round(val * 453.592);
    else if (unit === 'oz') grams = Math.round(val * 28.3495);
    updateVariant(safeSelectedIdx, { weightGrams: grams > 0 ? grams : undefined, weightUnit: unit });
  };

  return (
    <form onSubmit={onSave} className="space-y-4 max-w-[1160px] mx-auto pb-12">
      {/* Top Shopify Header Bar */}
      <div className="sticky top-0 z-20 -mx-2 px-2 py-2.5 bg-[#f1f1f1]/95 backdrop-blur-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onDiscard}
            className="p-1.5 rounded-lg hover:bg-[#e3e3e3] text-[#303030] cursor-pointer shrink-0"
            title="Back to products"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-xs text-[#616161] shrink-0">Products</span>
          <span className="text-xs text-[#9ca3af] shrink-0">/</span>
          <span className="text-sm font-semibold text-[#1a1a1a] truncate">
            {isCreating ? 'Add product' : product.name || 'Untitled product'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isCreating && (
            <button
              type="button"
              onClick={() => window.open('/', '_self')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-medium text-[#303030] cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDiscard}
            className="px-3.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold text-[#303030] cursor-pointer"
          >
            Discard
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            {isSaving ? 'Saving...' : isCreating ? 'Publish' : 'Save'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
              : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Main 2-column Shopify Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-5 min-w-0">
          {/* 1. Top Horizontal Media Gallery Strip (matching screenshot) */}
          <div className="space-y-2.5">
            <input
              ref={mediaInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleMultiMediaUpload}
              className="hidden"
            />
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {allImages.map((imgUrl, idx) => {
                const isPrimary = idx === 0;
                return (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className={`group relative w-[92px] h-[92px] sm:w-[100px] sm:h-[100px] shrink-0 rounded-2xl bg-white overflow-hidden border transition-all ${
                      isPrimary
                        ? 'border-[#d4d4d4] shadow-sm'
                        : 'border-[#e3e3e3] hover:border-[#b5b5b5]'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name || 'Product'} image ${idx + 1}`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    {isPrimary && (
                      <span
                        title="Main product image"
                        className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-white/95 shadow-xs flex items-center justify-center"
                      >
                        <Star className="w-3 h-3 fill-[#e5e7eb] text-[#9ca3af]" />
                      </span>
                    )}
                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                      {!isPrimary && (
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryImage(imgUrl)}
                          title="Set as main image"
                          className="w-7 h-7 rounded-full bg-white/95 hover:bg-white text-[#1a1a1a] flex items-center justify-center cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(imgUrl)}
                        title="Remove image"
                        className="w-7 h-7 rounded-full bg-white/95 hover:bg-[#fee2e2] text-[#b91c1c] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* + Upload Tile */}
              <button
                type="button"
                disabled={isUploadingMedia}
                onClick={() => mediaInputRef.current?.click()}
                title="Upload one or more product images"
                className="w-[92px] h-[92px] sm:w-[100px] sm:h-[100px] shrink-0 rounded-2xl bg-[#f1f1f1] hover:bg-[#e7e7e7] border border-dashed border-[#c9c9c9] flex flex-col items-center justify-center text-[#616161] hover:text-[#1a1a1a] transition-colors cursor-pointer"
              >
                {isUploadingMedia ? (
                  <span className="text-[11px] font-medium">Uploading...</span>
                ) : (
                  <Plus className="w-5 h-5" />
                )}
              </button>
            </div>

            {/* Subtle helper actions for URL paste & recent uploads */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#616161]">
              <span>
                {allImages.length} {allImages.length === 1 ? 'image' : 'images'} (all shown on product slider)
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowAddUrlBox((v) => !v);
                  setShowRecentPicker(false);
                }}
                className="font-medium text-[#303030] hover:underline cursor-pointer"
              >
                + Add image URL
              </button>
              {uploadedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowRecentPicker((v) => !v);
                    setShowAddUrlBox(false);
                  }}
                  className="font-medium text-[#303030] hover:underline cursor-pointer"
                >
                  Pick from uploads ({uploadedFiles.length})
                </button>
              )}
            </div>

            {showAddUrlBox && (
              <div className="flex items-center gap-2 bg-white border border-[#e3e3e3] rounded-xl p-2.5">
                <input
                  type="text"
                  value={imageUrlDraft}
                  onChange={(e) => setImageUrlDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImageUrl();
                    }
                  }}
                  placeholder="https://cdn.shopify.com/... or /uploads/..."
                  className="flex-1 h-8 px-2.5 text-xs font-mono border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-3 h-8 rounded-lg bg-[#1a1a1a] text-white text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            )}

            {showRecentPicker && uploadedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 bg-white border border-[#e3e3e3] rounded-xl p-3">
                {uploadedFiles.slice(0, 12).map((f) => {
                  const included = allImages.includes(f.url);
                  return (
                    <button
                      key={f.filename}
                      type="button"
                      onClick={() =>
                        setGalleryList(
                          included ? allImages.filter((u) => u !== f.url) : [...allImages, f.url]
                        )
                      }
                      className={`relative w-12 h-12 rounded-lg overflow-hidden border-2 cursor-pointer ${
                        included ? 'border-[#1a1a1a]' : 'border-[#e3e3e3]'
                      }`}
                    >
                      <img src={f.url} alt={f.filename} className="w-full h-full object-cover" />
                      {included && (
                        <span className="absolute inset-0 bg-black/30 flex items-center justify-center">
                          <Check className="w-4 h-4 text-white" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Large Product Title Input */}
          <div>
            <label className="block text-xs font-medium text-[#616161] mb-1">Product title</label>
            <input
              type="text"
              required
              value={product.name || ''}
              onChange={(e) => onChange({ ...product, name: e.target.value })}
              placeholder="e.g., Youth Men Cows Vintage Winter Sweaters 2021"
              className="w-full bg-transparent text-2xl sm:text-[26px] font-bold text-[#1a1a1a] tracking-tight placeholder:text-[#a3a3a3] focus:outline-none border-b border-transparent focus:border-[#d4d4d4] pb-1"
            />
          </div>

          {/* 3. Rich Text Description Editor */}
          <div className="bg-white border border-[#e3e3e3] rounded-2xl overflow-hidden shadow-xs">
            {/* Formatting Toolbar */}
            <div className="px-3 py-2 bg-[#f9f9f9] border-b border-[#e8e8e8] flex flex-wrap items-center justify-between gap-1">
              <div className="flex flex-wrap items-center gap-0.5">
                <select
                  aria-label="Text block format"
                  disabled={htmlMode}
                  defaultValue="P"
                  onChange={(e) => execFormat('formatBlock', e.target.value)}
                  className="h-7 px-2 mr-1 text-xs font-medium text-[#303030] bg-transparent hover:bg-[#ededed] rounded border border-transparent hover:border-[#dcdcdc] cursor-pointer disabled:opacity-40"
                >
                  <option value="P">Paragraph</option>
                  <option value="H2">Heading 2</option>
                  <option value="H3">Heading 3</option>
                  <option value="H4">Heading 4</option>
                  <option value="BLOCKQUOTE">Quote</option>
                </select>
                <span className="w-px h-4 bg-[#dcdcdc] mx-1" />
                {[
                  { icon: Bold, title: 'Bold', cmd: 'bold' },
                  { icon: Italic, title: 'Italic', cmd: 'italic' },
                  { icon: Underline, title: 'Underline', cmd: 'underline' },
                  { icon: Strikethrough, title: 'Strikethrough', cmd: 'strikeThrough' }
                ].map((btn) => (
                  <button
                    key={btn.cmd}
                    type="button"
                    disabled={htmlMode}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      execFormat(btn.cmd);
                    }}
                    title={btn.title}
                    className="w-7 h-7 rounded hover:bg-[#e8e8e8] disabled:opacity-40 flex items-center justify-center text-[#303030] cursor-pointer"
                  >
                    <btn.icon className="w-3.5 h-3.5" />
                  </button>
                ))}
                <span className="w-px h-4 bg-[#dcdcdc] mx-1" />
                {[
                  { icon: AlignLeft, title: 'Align left', cmd: 'justifyLeft' },
                  { icon: AlignCenter, title: 'Align center', cmd: 'justifyCenter' },
                  { icon: AlignRight, title: 'Align right', cmd: 'justifyRight' }
                ].map((btn) => (
                  <button
                    key={btn.cmd}
                    type="button"
                    disabled={htmlMode}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      execFormat(btn.cmd);
                    }}
                    title={btn.title}
                    className="w-7 h-7 rounded hover:bg-[#e8e8e8] disabled:opacity-40 flex items-center justify-center text-[#303030] cursor-pointer"
                  >
                    <btn.icon className="w-3.5 h-3.5" />
                  </button>
                ))}
                <span className="w-px h-4 bg-[#dcdcdc] mx-1" />
                <button
                  type="button"
                  disabled={htmlMode}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setShowLinkInput((v) => !v);
                  }}
                  title="Insert link"
                  className="w-7 h-7 rounded hover:bg-[#e8e8e8] disabled:opacity-40 flex items-center justify-center text-[#303030] cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={htmlMode}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execFormat('insertUnorderedList');
                  }}
                  title="Bullet list"
                  className="w-7 h-7 rounded hover:bg-[#e8e8e8] disabled:opacity-40 flex items-center justify-center text-[#303030] cursor-pointer"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={htmlMode}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execFormat('insertOrderedList');
                  }}
                  title="Numbered list"
                  className="w-7 h-7 rounded hover:bg-[#e8e8e8] disabled:opacity-40 flex items-center justify-center text-[#303030] cursor-pointer"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={htmlMode}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execFormat('removeFormat');
                  }}
                  title="Clear formatting"
                  className="w-7 h-7 rounded hover:bg-[#e8e8e8] disabled:opacity-40 flex items-center justify-center text-[#303030] cursor-pointer"
                >
                  <RemoveFormatting className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={toggleHtmlMode}
                title={htmlMode ? 'Switch to visual editor' : 'Show HTML'}
                className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer transition-colors ${
                  htmlMode
                    ? 'bg-[#1a1a1a] text-white'
                    : 'hover:bg-[#e8e8e8] text-[#303030]'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {showLinkInput && !htmlMode && (
              <div className="px-3 py-2 bg-[#f5f5f5] border-b border-[#e8e8e8] flex items-center gap-2">
                <input
                  type="url"
                  value={linkUrlDraft}
                  onChange={(e) => setLinkUrlDraft(e.target.value)}
                  placeholder="https://example.com"
                  className="flex-1 h-7 px-2.5 text-xs border border-[#d4d4d4] rounded bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const url = linkUrlDraft.trim();
                    if (/^https?:\/\//i.test(url) || url.startsWith('/')) {
                      execFormat('createLink', url);
                    }
                    setShowLinkInput(false);
                    setLinkUrlDraft('https://');
                  }}
                  className="px-2.5 h-7 rounded bg-[#1a1a1a] text-white text-xs font-medium cursor-pointer"
                >
                  Insert
                </button>
                <button
                  type="button"
                  onClick={() => setShowLinkInput(false)}
                  className="p-1 text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {htmlMode ? (
              <textarea
                rows={10}
                value={product.description || ''}
                onChange={(e) => onChange({ ...product, description: e.target.value })}
                placeholder="<p>Enter formatted HTML description...</p>"
                className="w-full p-4 text-xs font-mono text-[#1a1a1a] bg-[#fcfcfc] focus:outline-none min-h-[200px]"
              />
            ) : (
              <div
                ref={richEditorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={() => {
                  if (richEditorRef.current) {
                    onChange({
                      ...product,
                      description: richEditorRef.current.innerHTML
                    });
                  }
                }}
                className="p-4 text-[13.5px] leading-relaxed text-[#222222] min-h-[190px] max-h-[340px] overflow-y-auto focus:outline-none [&_p]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_b]:font-semibold [&_strong]:font-semibold [&_h2]:text-lg [&_h2]:font-bold [&_h3]:text-base [&_h3]:font-semibold"
              />
            )}
          </div>

          {/* 4. Shopify Split-Pane Variants Editor (copy-to-copy matching screenshots) */}
          <div className="bg-white border border-[#e3e3e3] rounded-2xl overflow-hidden shadow-xs">
            {/* Top Option Chips Row: [Size | S | M | L | XL | XXL | XXXL] + */}
            <div className="px-4 py-3 border-b border-[#ececec] flex flex-wrap items-center gap-2">
              {/* Option 1 pill group */}
              <div className="inline-flex flex-wrap items-center gap-1 bg-[#f7f7f7] border border-[#e3e3e3] rounded-xl px-2.5 py-1.5">
                <span className="text-xs font-semibold text-[#1a1a1a] mr-1">{option1Name}</span>
                {option1Values.map((val) => (
                  <span
                    key={val}
                    className="group/chip inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#e0e0e0] text-xs font-medium text-[#303030]"
                  >
                    {val}
                    <button
                      type="button"
                      onClick={() => handleRemoveOptionValue(1, val)}
                      className="opacity-0 group-hover/chip:opacity-100 text-[#8a8a8a] hover:text-[#b91c1c] cursor-pointer -mr-0.5"
                      title={`Remove ${val}`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
                {addingValueForOpt === 1 ? (
                  <input
                    type="text"
                    autoFocus
                    value={inlineOptionValue}
                    onChange={(e) => setInlineOptionValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddOptionValue(1);
                      } else if (e.key === 'Escape') {
                        setAddingValueForOpt(null);
                        setInlineOptionValue('');
                      }
                    }}
                    onBlur={() => {
                      if (inlineOptionValue.trim()) handleAddOptionValue(1);
                      else setAddingValueForOpt(null);
                    }}
                    placeholder="Add..."
                    className="w-16 h-6 px-1.5 text-xs bg-white border border-[#1a1a1a] rounded-md focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingValueForOpt(1);
                      setInlineOptionValue('');
                    }}
                    title={`Add ${option1Name} value`}
                    className="w-6 h-6 rounded-md hover:bg-[#e5e5e5] flex items-center justify-center text-[#616161] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Option 2 pill group (if present) */}
              {option2Values.length > 0 && (
                <div className="inline-flex flex-wrap items-center gap-1 bg-[#f7f7f7] border border-[#e3e3e3] rounded-xl px-2.5 py-1.5">
                  <span className="text-xs font-semibold text-[#1a1a1a] mr-1">
                    {option2Name || 'Color'}
                  </span>
                  {option2Values.map((val) => (
                    <span
                      key={val}
                      className="group/chip inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#e0e0e0] text-xs font-medium text-[#303030]"
                    >
                      {val}
                      <button
                        type="button"
                        onClick={() => handleRemoveOptionValue(2, val)}
                        className="opacity-0 group-hover/chip:opacity-100 text-[#8a8a8a] hover:text-[#b91c1c] cursor-pointer -mr-0.5"
                        title={`Remove ${val}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                  {addingValueForOpt === 2 ? (
                    <input
                      type="text"
                      autoFocus
                      value={inlineOptionValue}
                      onChange={(e) => setInlineOptionValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddOptionValue(2);
                        } else if (e.key === 'Escape') {
                          setAddingValueForOpt(null);
                          setInlineOptionValue('');
                        }
                      }}
                      onBlur={() => {
                        if (inlineOptionValue.trim()) handleAddOptionValue(2);
                        else setAddingValueForOpt(null);
                      }}
                      placeholder="Add..."
                      className="w-16 h-6 px-1.5 text-xs bg-white border border-[#1a1a1a] rounded-md focus:outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingValueForOpt(2);
                        setInlineOptionValue('');
                      }}
                      title={`Add ${option2Name || 'Color'} value`}
                      className="w-6 h-6 rounded-md hover:bg-[#e5e5e5] flex items-center justify-center text-[#616161] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Add Option Group button */}
              {option2Values.length === 0 && !addingOptionGroup && (
                <button
                  type="button"
                  onClick={() => setAddingOptionGroup(true)}
                  title="Add another option (e.g., Color)"
                  className="w-8 h-8 rounded-lg hover:bg-[#f0f0f0] border border-transparent hover:border-[#e3e3e3] flex items-center justify-center text-[#616161] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}

              {addingOptionGroup && (
                <div className="inline-flex items-center gap-1.5 bg-[#f7f7f7] border border-[#d4d4d4] rounded-xl px-2 py-1">
                  <input
                    type="text"
                    value={newOptionGroupName}
                    onChange={(e) => setNewOptionGroupName(e.target.value)}
                    placeholder="Option (Color)"
                    className="w-24 h-6 px-2 text-xs bg-white border border-[#d4d4d4] rounded"
                  />
                  <input
                    type="text"
                    value={newOptionGroupValue}
                    onChange={(e) => setNewOptionGroupValue(e.target.value)}
                    placeholder="First value"
                    className="w-24 h-6 px-2 text-xs bg-white border border-[#d4d4d4] rounded"
                  />
                  <button
                    type="button"
                    onClick={handleAddOptionGroup}
                    className="px-2 h-6 rounded bg-[#1a1a1a] text-white text-[11px] font-medium cursor-pointer"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingOptionGroup(false)}
                    className="text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {variantViewMode === 'split' ? (
              /* SPLIT-PANE VARIANT EDITOR (exact match to screenshot 2) */
              <div className="grid grid-cols-1 md:grid-cols-[265px_1fr] min-h-[420px]">
                {/* Left Variant List Pane */}
                <div className="border-b md:border-b-0 md:border-r border-[#ececec] flex flex-col">
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center bg-[#f3f3f3] p-0.5 rounded-lg border border-[#e5e5e5]">
                      <button
                        type="button"
                        onClick={() => setVariantViewMode('split')}
                        className="p-1.5 rounded-md bg-white shadow-2xs text-[#1a1a1a] cursor-pointer"
                        title="Split view"
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setVariantViewMode('table')}
                        className="p-1.5 rounded-md text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
                        title="Table view"
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddVariant}
                      title="Add variant"
                      className="p-1.5 rounded-lg hover:bg-[#f0f0f0] text-[#303030] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Variant Search */}
                  <div className="px-3 pb-2.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={variantSearch}
                        onChange={(e) => setVariantSearch(e.target.value)}
                        placeholder="Search"
                        className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-[#dcdcdc] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                      />
                    </div>
                  </div>

                  {/* Count / Bulk delete header */}
                  <div className="px-3 py-1.5 flex items-center justify-between text-xs text-[#616161]">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={variants.length > 0 && checkedVariantIds.length === variants.length}
                        onChange={(e) =>
                          setCheckedVariantIds(
                            e.target.checked ? variants.map((v) => v.id) : []
                          )
                        }
                        className="accent-[#1a1a1a] cursor-pointer"
                      />
                      <span>
                        {checkedVariantIds.length > 0
                          ? `${checkedVariantIds.length} selected`
                          : `${variants.length} ${variants.length === 1 ? 'variant' : 'variants'}`}
                      </span>
                    </label>
                    {checkedVariantIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDeleteCheckedVariants}
                        className="text-[11px] font-medium text-[#b91c1c] hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>

                  {/* Variant Rows */}
                  <div className="flex-1 overflow-y-auto max-h-[380px] p-2 space-y-1">
                    {filteredVariantEntries.map(({ v, idx }) => {
                      const isActive = idx === safeSelectedIdx;
                      const label = getVariantLabel(v);
                      const trackText =
                        v.trackQuantity === false ? 'Not tracked' : `${v.stockCount} in stock`;
                      return (
                        <div
                          key={v.id || idx}
                          onClick={() => {
                            setSelectedVariantIdx(idx);
                            setShowVariantImagePicker(false);
                            setShowVariantMenu(false);
                          }}
                          className={`flex items-center gap-2.5 px-2 py-2 rounded-xl cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[#f1f1f1]'
                              : 'hover:bg-[#f7f7f7]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checkedVariantIds.includes(v.id)}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setCheckedVariantIds((prev) =>
                                e.target.checked
                                  ? [...prev, v.id]
                                  : prev.filter((id) => id !== v.id)
                              )
                            }
                            className="accent-[#1a1a1a] shrink-0 cursor-pointer"
                          />
                          <div className="w-9 h-9 rounded-lg border border-[#e3e3e3] bg-white overflow-hidden flex items-center justify-center shrink-0">
                            {v.imageUrl ? (
                              <img
                                src={v.imageUrl}
                                alt={label}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-[#a3a3a3]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-medium text-[#1a1a1a] truncate">
                              {label}
                            </div>
                            <div className="text-[11px] text-[#616161] font-mono tabular-nums truncate">
                              ₹{Number.isInteger(v.price) ? v.price : v.price.toFixed(2)} · {trackText}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {filteredVariantEntries.length === 0 && (
                      <p className="text-center text-xs text-[#8a8a8a] py-6">No variants match.</p>
                    )}
                  </div>
                </div>

                {/* Right Selected Variant Detail Pane */}
                {activeVariant && (
                  <div className="p-4 sm:p-5 space-y-5 relative">
                    <input
                      ref={variantImgInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleVariantImageUpload}
                      className="hidden"
                    />

                    {/* Variant Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setShowVariantImagePicker((v) => !v)}
                            title="Choose or upload variant image"
                            className="w-12 h-12 rounded-xl border border-dashed border-[#c9c9c9] bg-[#fafafa] hover:bg-[#f1f1f1] overflow-hidden flex items-center justify-center cursor-pointer shrink-0"
                          >
                            {activeVariant.imageUrl ? (
                              <img
                                src={activeVariant.imageUrl}
                                alt={getVariantLabel(activeVariant)}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <ImageIcon className="w-5 h-5 text-[#8a8a8a]" />
                            )}
                          </button>

                          {showVariantImagePicker && (
                            <div className="absolute left-0 top-14 z-30 w-64 bg-white border border-[#e3e3e3] rounded-xl shadow-xl p-3 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#1a1a1a]">
                                  Variant image
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setShowVariantImagePicker(false)}
                                  className="text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="grid grid-cols-4 gap-1.5 max-h-36 overflow-y-auto">
                                {allImages.map((imgUrl, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() => {
                                      updateVariant(safeSelectedIdx, { imageUrl: imgUrl });
                                      setShowVariantImagePicker(false);
                                    }}
                                    className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer ${
                                      activeVariant.imageUrl === imgUrl
                                        ? 'border-[#1a1a1a]'
                                        : 'border-[#e3e3e3]'
                                    }`}
                                  >
                                    <img
                                      src={imgUrl}
                                      alt=""
                                      className="w-full h-full object-cover"
                                      referrerPolicy="no-referrer"
                                    />
                                  </button>
                                ))}
                              </div>
                              <div className="flex items-center gap-2 pt-1 border-t border-[#efefef]">
                                <button
                                  type="button"
                                  onClick={() => variantImgInputRef.current?.click()}
                                  className="flex-1 inline-flex items-center justify-center gap-1 h-7 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f5f5f5] text-[11px] font-medium cursor-pointer"
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>Upload new</span>
                                </button>
                                {activeVariant.imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateVariant(safeSelectedIdx, { imageUrl: undefined });
                                      setShowVariantImagePicker(false);
                                    }}
                                    className="px-2.5 h-7 rounded-lg border border-[#fecaca] text-[#b91c1c] text-[11px] font-medium cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#1a1a1a] truncate">
                            {getVariantLabel(activeVariant)}
                          </div>
                          <div className="flex items-center gap-1 text-[11px] text-[#616161] mt-0.5">
                            <GitBranch className="w-3 h-3" />
                            <span>All channels</span>
                          </div>
                        </div>
                      </div>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowVariantMenu((v) => !v)}
                          className="p-1.5 rounded-lg hover:bg-[#f0f0f0] text-[#616161] cursor-pointer"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {showVariantMenu && (
                          <div className="absolute right-0 top-9 z-30 w-52 bg-white border border-[#e3e3e3] rounded-xl shadow-lg py-1 text-xs">
                            <button
                              type="button"
                              onClick={() => handleApplyToAll('price')}
                              className="w-full px-3 py-2 text-left hover:bg-[#f5f5f5] text-[#1a1a1a] cursor-pointer"
                            >
                              Apply price to all variants
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyToAll('weight')}
                              className="w-full px-3 py-2 text-left hover:bg-[#f5f5f5] text-[#1a1a1a] cursor-pointer"
                            >
                              Apply weight to all variants
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateVariant(safeSelectedIdx)}
                              className="w-full px-3 py-2 text-left hover:bg-[#f5f5f5] text-[#1a1a1a] flex items-center gap-1.5 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Duplicate variant
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteVariant(safeSelectedIdx)}
                              className="w-full px-3 py-2 text-left hover:bg-[#fef2f2] text-[#b91c1c] flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete variant
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Price Section */}
                    <div className="space-y-3 pb-4 border-b border-[#ececec]">
                      <div>
                        <label className="block text-xs font-medium text-[#303030] mb-1.5">
                          Price
                        </label>
                        <div className="relative w-44">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#616161]">
                            ₹
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min={0.01}
                            value={activeVariant.price}
                            onChange={(e) =>
                              updateVariant(safeSelectedIdx, {
                                price: Math.max(0.01, Number(e.target.value) || 0)
                              })
                            }
                            className="w-full h-9 pl-7 pr-3 text-sm font-mono border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                          />
                        </div>
                      </div>

                      {/* Pill chips: Compare-at & Cost per item */}
                      <div className="flex flex-wrap items-center gap-2">
                        {showCompareField || activeVariant.originalPrice ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5f5f5] border border-[#e3e3e3] text-xs">
                            <span className="text-[#616161]">Compare-at</span>
                            <span className="text-[#8a8a8a]">₹</span>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={activeVariant.originalPrice ?? ''}
                              placeholder="0.00"
                              onChange={(e) =>
                                updateVariant(safeSelectedIdx, {
                                  originalPrice: e.target.value
                                    ? Math.max(0, Number(e.target.value))
                                    : undefined
                                })
                              }
                              className="w-16 bg-transparent font-mono font-medium text-[#1a1a1a] focus:outline-none"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowCompareField(true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f5f5] hover:bg-[#ebebeb] border border-[#e3e3e3] text-xs font-medium text-[#303030] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Compare-at price
                          </button>
                        )}

                        {showCostField || (activeVariant.costPerItem ?? 0) > 0 ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5f5f5] border border-[#e3e3e3] text-xs">
                            <span className="text-[#616161]">Cost per item</span>
                            <span className="text-[#8a8a8a]">₹</span>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={activeVariant.costPerItem ?? ''}
                              placeholder="0.00"
                              onChange={(e) =>
                                updateVariant(safeSelectedIdx, {
                                  costPerItem: e.target.value
                                    ? Math.max(0, Number(e.target.value))
                                    : undefined
                                })
                              }
                              className="w-16 bg-transparent font-mono font-medium text-[#1a1a1a] focus:outline-none"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowCostField(true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f5f5] hover:bg-[#ebebeb] border border-[#e3e3e3] text-xs font-medium text-[#303030] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Cost per item
                          </button>
                        )}

                        {(activeVariant.costPerItem ?? 0) > 0 && activeVariant.price > 0 && (
                          <span className="text-[11px] font-mono text-[#047857]">
                            Margin:{' '}
                            {Math.round(
                              ((activeVariant.price - (activeVariant.costPerItem || 0)) /
                                activeVariant.price) *
                                100
                            )}
                            %
                          </span>
                        )}
                      </div>

                      {/* Charge tax toggle */}
                      <div className="flex items-center gap-2.5 pt-1">
                        <span className="text-xs font-medium text-[#303030]">Charge tax</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={activeVariant.chargeTax ?? product.chargeTax !== false}
                          onClick={() =>
                            updateVariant(safeSelectedIdx, {
                              chargeTax: !(activeVariant.chargeTax ?? product.chargeTax !== false)
                            })
                          }
                          className={`relative w-8 h-4.5 rounded-full transition-colors cursor-pointer ${
                            (activeVariant.chargeTax ?? product.chargeTax !== false)
                              ? 'bg-[#1a1a1a]'
                              : 'bg-[#d4d4d4]'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                              (activeVariant.chargeTax ?? product.chargeTax !== false)
                                ? 'left-4'
                                : 'left-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Inventory Section */}
                    <div className="space-y-3 pb-4 border-b border-[#ececec]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-[#1a1a1a]">
                          Inventory in store location
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={activeVariant.trackQuantity !== false}
                          onClick={() =>
                            updateVariant(safeSelectedIdx, {
                              trackQuantity: activeVariant.trackQuantity === false
                            })
                          }
                          className={`relative w-8 h-4.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                            activeVariant.trackQuantity !== false ? 'bg-[#1a1a1a]' : 'bg-[#d4d4d4]'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                              activeVariant.trackQuantity !== false ? 'left-4' : 'left-0.5'
                            }`}
                          />
                        </button>
                      </div>

                      {activeVariant.trackQuantity !== false && (
                        <div className="flex items-center gap-3">
                          <label className="text-xs text-[#616161]">Available quantity</label>
                          <input
                            type="number"
                            min={0}
                            value={activeVariant.stockCount}
                            onChange={(e) =>
                              updateVariant(safeSelectedIdx, {
                                stockCount: Math.max(0, Number(e.target.value) || 0)
                              })
                            }
                            className="w-24 h-8 px-2.5 text-xs font-mono border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5f5f5] border border-[#e3e3e3] text-xs">
                          <span className="text-[#616161]">SKU</span>
                          <input
                            type="text"
                            value={activeVariant.sku || ''}
                            placeholder="e.g. C44S-1"
                            onChange={(e) =>
                              updateVariant(safeSelectedIdx, { sku: e.target.value })
                            }
                            className="w-28 bg-transparent font-mono font-medium text-[#1a1a1a] focus:outline-none"
                          />
                        </div>

                        {showBarcodeField || activeVariant.barcode ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5f5f5] border border-[#e3e3e3] text-xs">
                            <span className="text-[#616161]">Barcode</span>
                            <input
                              type="text"
                              value={activeVariant.barcode || ''}
                              placeholder="EAN / UPC"
                              onChange={(e) =>
                                updateVariant(safeSelectedIdx, { barcode: e.target.value })
                              }
                              className="w-28 bg-transparent font-mono font-medium text-[#1a1a1a] focus:outline-none"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowBarcodeField(true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f5f5] hover:bg-[#ebebeb] border border-[#e3e3e3] text-xs font-medium text-[#303030] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Barcodes
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Shipping Section */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-[#1a1a1a]">Shipping</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={
                            activeVariant.requiresShipping ?? product.requiresShipping !== false
                          }
                          onClick={() =>
                            updateVariant(safeSelectedIdx, {
                              requiresShipping: !(
                                activeVariant.requiresShipping ?? product.requiresShipping !== false
                              )
                            })
                          }
                          className={`relative w-8 h-4.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                            (activeVariant.requiresShipping ?? product.requiresShipping !== false)
                              ? 'bg-[#1a1a1a]'
                              : 'bg-[#d4d4d4]'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                              (activeVariant.requiresShipping ?? product.requiresShipping !== false)
                                ? 'left-4'
                                : 'left-0.5'
                            }`}
                          />
                        </button>
                      </div>

                      {(activeVariant.requiresShipping ?? product.requiresShipping !== false) && (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-[#616161] mb-1">
                                Product weight
                              </label>
                              <div className="flex items-center border border-[#d4d4d4] rounded-lg overflow-hidden h-8">
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  value={displayWeightValue}
                                  onChange={(e) =>
                                    handleWeightInputChange(
                                      Number(e.target.value),
                                      activeVariant.weightUnit || product.weightUnit || 'kg'
                                    )
                                  }
                                  className="w-full px-2 text-xs font-mono focus:outline-none"
                                />
                                <select
                                  value={activeVariant.weightUnit || product.weightUnit || 'kg'}
                                  onChange={(e) =>
                                    handleWeightInputChange(displayWeightValue, e.target.value)
                                  }
                                  className="h-full px-1.5 text-xs bg-[#f7f7f7] border-l border-[#d4d4d4] focus:outline-none"
                                >
                                  <option value="kg">kg</option>
                                  <option value="g">g</option>
                                  <option value="lb">lb</option>
                                  <option value="oz">oz</option>
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[#616161] mb-1">
                                Packed dimensions
                              </label>
                              <div className="flex items-center gap-1 border border-[#d4d4d4] rounded-lg px-2 h-8 text-xs font-mono">
                                <span className="text-[#8a8a8a]">L</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={activeVariant.packedLength ?? 0}
                                  onChange={(e) =>
                                    updateVariant(safeSelectedIdx, {
                                      packedLength: Math.max(0, Number(e.target.value) || 0)
                                    })
                                  }
                                  className="w-10 focus:outline-none"
                                />
                                <span className="text-[#a3a3a3]">×</span>
                                <span className="text-[#8a8a8a]">W</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={activeVariant.packedWidth ?? 0}
                                  onChange={(e) =>
                                    updateVariant(safeSelectedIdx, {
                                      packedWidth: Math.max(0, Number(e.target.value) || 0)
                                    })
                                  }
                                  className="w-10 focus:outline-none"
                                />
                                <span className="text-[#a3a3a3]">×</span>
                                <span className="text-[#8a8a8a]">H</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={activeVariant.packedHeight ?? 0}
                                  onChange={(e) =>
                                    updateVariant(safeSelectedIdx, {
                                      packedHeight: Math.max(0, Number(e.target.value) || 0)
                                    })
                                  }
                                  className="w-10 focus:outline-none"
                                />
                                <select
                                  value={activeVariant.packedDimensionUnit || 'cm'}
                                  onChange={(e) =>
                                    updateVariant(safeSelectedIdx, {
                                      packedDimensionUnit: e.target.value
                                    })
                                  }
                                  className="ml-auto text-xs bg-transparent focus:outline-none text-[#303030]"
                                >
                                  <option value="cm">cm</option>
                                  <option value="in">in</option>
                                </select>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5f5f5] border border-[#e3e3e3] text-xs text-[#616161]">
                              Ships to <strong className="text-[#1a1a1a] font-medium">India</strong>
                            </span>
                            {showOriginField || activeVariant.originCountry ? (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5f5f5] border border-[#e3e3e3] text-xs">
                                <span className="text-[#616161]">Origin</span>
                                <input
                                  type="text"
                                  value={activeVariant.originCountry || ''}
                                  placeholder="India"
                                  onChange={(e) =>
                                    updateVariant(safeSelectedIdx, {
                                      originCountry: e.target.value
                                    })
                                  }
                                  className="w-20 bg-transparent text-[#1a1a1a] focus:outline-none"
                                />
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setShowOriginField(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f5f5] hover:bg-[#ebebeb] border border-[#e3e3e3] text-xs font-medium text-[#303030] cursor-pointer"
                              >
                                <Plus className="w-3 h-3" /> Origin
                              </button>
                            )}
                            {showHsField || activeVariant.hsCode ? (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5f5f5] border border-[#e3e3e3] text-xs">
                                <span className="text-[#616161]">HS Code</span>
                                <input
                                  type="text"
                                  value={activeVariant.hsCode || ''}
                                  placeholder="610910"
                                  onChange={(e) =>
                                    updateVariant(safeSelectedIdx, { hsCode: e.target.value })
                                  }
                                  className="w-20 bg-transparent font-mono text-[#1a1a1a] focus:outline-none"
                                />
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setShowHsField(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f5f5] hover:bg-[#ebebeb] border border-[#e3e3e3] text-xs font-medium text-[#303030] cursor-pointer"
                              >
                                <Plus className="w-3 h-3" /> HS Code
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Compact Table View Toggle */
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center bg-[#f3f3f3] p-0.5 rounded-lg border border-[#e5e5e5]">
                    <button
                      type="button"
                      onClick={() => setVariantViewMode('split')}
                      className="p-1.5 rounded-md text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
                    >
                      <Columns2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setVariantViewMode('table')}
                      className="p-1.5 rounded-md bg-white shadow-2xs text-[#1a1a1a] cursor-pointer"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVariant}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#d4d4d4] text-xs font-medium hover:bg-[#f5f5f5] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add variant
                  </button>
                </div>
                <div className="overflow-x-auto border border-[#e3e3e3] rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f7f7f7] border-b border-[#e3e3e3] text-[#616161]">
                        <th className="py-2 px-3">Variant</th>
                        <th className="py-2 px-3">SKU</th>
                        <th className="py-2 px-3">Price (₹)</th>
                        <th className="py-2 px-3">Compare-at</th>
                        <th className="py-2 px-3">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efefef]">
                      {variants.map((v, idx) => (
                        <tr key={v.id || idx}>
                          <td className="py-1.5 px-3 font-medium text-[#1a1a1a]">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedVariantIdx(idx);
                                setVariantViewMode('split');
                              }}
                              className="flex items-center gap-2 hover:underline cursor-pointer"
                            >
                              {v.imageUrl ? (
                                <img
                                  src={v.imageUrl}
                                  alt=""
                                  className="w-7 h-7 rounded object-cover border border-[#e3e3e3]"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <span className="w-7 h-7 rounded bg-[#f5f5f5] border border-[#e3e3e3] flex items-center justify-center">
                                  <ImageIcon className="w-3.5 h-3.5 text-[#a3a3a3]" />
                                </span>
                              )}
                              <span>{getVariantLabel(v)}</span>
                            </button>
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="text"
                              value={v.sku || ''}
                              onChange={(e) => updateVariant(idx, { sku: e.target.value })}
                              className="w-28 h-7 px-2 font-mono border border-[#d4d4d4] rounded"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="number"
                              step="0.01"
                              min={0.01}
                              value={v.price}
                              onChange={(e) =>
                                updateVariant(idx, {
                                  price: Math.max(0.01, Number(e.target.value) || 0)
                                })
                              }
                              className="w-24 h-7 px-2 font-mono border border-[#d4d4d4] rounded"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={v.originalPrice ?? ''}
                              onChange={(e) =>
                                updateVariant(idx, {
                                  originalPrice: e.target.value
                                    ? Number(e.target.value)
                                    : undefined
                                })
                              }
                              className="w-24 h-7 px-2 font-mono border border-[#d4d4d4] rounded"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="number"
                              min={0}
                              value={v.stockCount}
                              onChange={(e) =>
                                updateVariant(idx, {
                                  stockCount: Math.max(0, Number(e.target.value) || 0),
                                  trackQuantity: true
                                })
                              }
                              className="w-20 h-7 px-2 font-mono border border-[#d4d4d4] rounded"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* 5. Collapsible Fabric, Fit & Care Card */}
          <div className="bg-white border border-[#e3e3e3] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowFabricCard((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-[#1a1a1a] hover:bg-[#fafafa] cursor-pointer"
            >
              <span>Product details (Fabric, Fit, Care &amp; Highlights)</span>
              {showFabricCard ? (
                <ChevronUp className="w-4 h-4 text-[#616161]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#616161]" />
              )}
            </button>
            {showFabricCard && (
              <div className="p-4 pt-1 border-t border-[#efefef] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#616161] mb-1">
                      Fabric
                    </label>
                    <input
                      type="text"
                      value={product.fabric || ''}
                      onChange={(e) => onChange({ ...product, fabric: e.target.value })}
                      className="w-full h-8 px-2.5 text-xs border border-[#d4d4d4] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#616161] mb-1">Fit</label>
                    <input
                      type="text"
                      value={product.fit || ''}
                      onChange={(e) => onChange({ ...product, fit: e.target.value })}
                      className="w-full h-8 px-2.5 text-xs border border-[#d4d4d4] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#616161] mb-1">
                    Care Instructions
                  </label>
                  <input
                    type="text"
                    value={product.careInstructions || ''}
                    onChange={(e) => onChange({ ...product, careInstructions: e.target.value })}
                    className="w-full h-8 px-2.5 text-xs border border-[#d4d4d4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#616161] mb-1">
                    Highlights
                  </label>
                  <div className="space-y-1.5 mb-2">
                    {(product.features || []).map((feat, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 text-xs bg-[#f9f9f9] px-2.5 py-1.5 rounded-lg border border-[#ebebeb]"
                      >
                        <span>{feat}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...product,
                              features: (product.features || []).filter((_, i) => i !== idx)
                            })
                          }
                          className="text-[#616161] hover:text-[#b91c1c] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newFeatureInput}
                      onChange={(e) => setNewFeatureInput(e.target.value)}
                      placeholder="Add highlight..."
                      className="flex-1 h-8 px-2.5 text-xs border border-[#d4d4d4] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = newFeatureInput.trim();
                        if (!val) return;
                        onChange({
                          ...product,
                          features: [...(product.features || []), val]
                        });
                        setNewFeatureInput('');
                      }}
                      className="px-3 h-8 rounded-lg border border-[#d4d4d4] text-xs font-medium hover:bg-[#f5f5f5] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 6. Collapsible SEO Card */}
          <div className="bg-white border border-[#e3e3e3] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSeoCard((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-[#1a1a1a] hover:bg-[#fafafa] cursor-pointer"
            >
              <span>Search engine listing (SEO)</span>
              {showSeoCard ? (
                <ChevronUp className="w-4 h-4 text-[#616161]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#616161]" />
              )}
            </button>
            {showSeoCard && (
              <div className="p-4 pt-1 border-t border-[#efefef] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#616161] mb-1">
                      URL handle
                    </label>
                    <input
                      type="text"
                      value={product.handle || ''}
                      onChange={(e) => onChange({ ...product, handle: e.target.value })}
                      className="w-full h-8 px-2.5 text-xs font-mono border border-[#d4d4d4] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#616161] mb-1">
                      SEO title
                    </label>
                    <input
                      type="text"
                      value={product.seoTitle || ''}
                      onChange={(e) => onChange({ ...product, seoTitle: e.target.value })}
                      className="w-full h-8 px-2.5 text-xs border border-[#d4d4d4] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#616161] mb-1">
                    SEO description
                  </label>
                  <textarea
                    rows={2}
                    value={product.seoDescription || ''}
                    onChange={(e) => onChange({ ...product, seoDescription: e.target.value })}
                    className="w-full p-2.5 text-xs border border-[#d4d4d4] rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDEBAR (Exact clean Shopify rail matching screenshot 1) */}
        <aside className="space-y-5 lg:sticky lg:top-16">
          {/* Status + Channels */}
          <div className="space-y-2.5 pb-4 border-b border-[#e3e3e3]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${statusDotColor}`} />
                <select
                  aria-label="Product status"
                  value={statusValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    const nextStatus: ProductStatus =
                      val === 'draft' ? 'draft' : val === 'archived' ? 'archived' : 'active';
                    onChange({ ...product, status: nextStatus });
                  }}
                  className="text-sm font-medium text-[#1a1a1a] bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#303030] cursor-pointer">
              <input
                type="checkbox"
                checked={product.publishedOnOnlineStore !== false}
                onChange={(e) =>
                  onChange({ ...product, publishedOnOnlineStore: e.target.checked })
                }
                className="accent-[#1a1a1a]"
              />
              <GitBranch className="w-3.5 h-3.5 text-[#616161]" />
              <span>All channels (Online Store)</span>
            </label>

            <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs text-[#4a4a4a]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(product.isNew)}
                  onChange={(e) => onChange({ ...product, isNew: e.target.checked })}
                  className="accent-[#1a1a1a]"
                />
                <span>New drop</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(product.isBestSeller)}
                  onChange={(e) => onChange({ ...product, isBestSeller: e.target.checked })}
                  className="accent-[#1a1a1a]"
                />
                <span>Best seller</span>
              </label>
            </div>
          </div>

          {/* Organization Key/Value Rows */}
          <div className="space-y-3 pb-4 border-b border-[#e3e3e3] text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#616161] font-medium shrink-0">Category</span>
              <select
                value={product.category || 'sets'}
                onChange={(e) => {
                  const cat = e.target.value as Product['category'];
                  onChange({
                    ...product,
                    category: cat,
                    categoryLabel: STORE_CATEGORY_LABELS[cat]
                  });
                }}
                className="h-7 px-2.5 text-xs font-medium text-[#1a1a1a] bg-white border border-[#d4d4d4] rounded-full max-w-[165px]"
              >
                <option value="sets">Co-ords &amp; Sets</option>
                <option value="tees">Tees</option>
                <option value="rompers">Baby Rompers</option>
                <option value="dresses">Girls Dresses</option>
                <option value="overalls">Dungarees</option>
                <option value="knitwear">Knitwear</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#616161] font-medium shrink-0">Type</span>
              <input
                type="text"
                value={product.productType || ''}
                onChange={(e) => onChange({ ...product, productType: e.target.value })}
                placeholder="None"
                className="h-7 px-2 text-right text-xs font-medium text-[#1a1a1a] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#d4d4d4] rounded-md w-36 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#616161] font-medium shrink-0">Vendor</span>
              <input
                type="text"
                value={product.vendor || ''}
                onChange={(e) => onChange({ ...product, vendor: e.target.value })}
                placeholder="Kidzzone"
                className="h-7 px-2 text-right text-xs font-medium text-[#1a1a1a] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#d4d4d4] rounded-md w-36 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#616161] font-medium shrink-0">Gender</span>
              <select
                value={product.gender || 'unisex'}
                onChange={(e) =>
                  onChange({ ...product, gender: e.target.value as Product['gender'] })
                }
                className="h-7 px-2 text-right text-xs font-medium text-[#1a1a1a] bg-transparent hover:bg-white border border-transparent rounded-md cursor-pointer focus:outline-none"
              >
                <option value="unisex">Unisex</option>
                <option value="boys">Boys</option>
                <option value="girls">Girls</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#616161] font-medium shrink-0">Age group</span>
              <select
                value={product.ageGroup || '2-4Y'}
                onChange={(e) =>
                  onChange({ ...product, ageGroup: e.target.value as Product['ageGroup'] })
                }
                className="h-7 px-2 text-right text-xs font-medium text-[#1a1a1a] bg-transparent hover:bg-white border border-transparent rounded-md cursor-pointer focus:outline-none"
              >
                <option value="0-24M">0–24M</option>
                <option value="2-4Y">2–4Y</option>
                <option value="4-8Y">4–8Y</option>
                <option value="all">All ages</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#616161] font-medium shrink-0">Shopify cat.</span>
              <input
                type="text"
                value={product.shopifyCategory || ''}
                onChange={(e) => onChange({ ...product, shopifyCategory: e.target.value })}
                placeholder="Uncategorized"
                className="h-7 px-2 text-right text-xs text-[#303030] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#d4d4d4] rounded-md w-40 focus:outline-none truncate"
              />
            </div>
          </div>

          {/* Tags Chips */}
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#1a1a1a]">Tags</span>
              <button
                type="button"
                onClick={() => setShowAddTag((v) => !v)}
                className="p-1 rounded hover:bg-[#e5e5e5] text-[#616161] cursor-pointer"
                title="Add tag"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {showAddTag && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="Add tag..."
                  className="flex-1 h-7 px-2.5 text-xs bg-white border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="px-2.5 h-7 rounded-lg bg-[#1a1a1a] text-white text-[11px] font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {tags.length > 0 ? (
                tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#e7e7e7] text-[#303030] text-xs font-medium"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...product, tags: tags.filter((t) => t !== tag) })
                      }
                      className="text-[#616161] hover:text-[#b91c1c] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-[#8a8a8a]">No tags added</span>
              )}
            </div>
          </div>
        </aside>
      </div>
    </form>
  );
};
