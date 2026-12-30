import React, { useState, useRef } from 'react';
import {
  Plus,
  Search,
  Download,
  Upload,
  Trash2,
  Edit3,
  Copy,
  Check,
  X,
  FileSpreadsheet
} from 'lucide-react';
import type { Product, ProductStatus, UploadedFileRecord } from '../../types';
import {
  parseShopifyProductsCsv,
  exportShopifyProductsCsv,
  type ParsedCsvImportResult
} from '../../utils/shopifyCsv';
import { ShopifyProductEditor } from './ShopifyProductEditor';
import {
  batchDeleteProductsInCloud,
  batchUpsertProductsInCloud,
  deleteProductInCloud,
  formatFirestoreErrorMessage,
  toSafeDocId,
  upsertProductInCloud
} from '../../lib/cloudSync';

interface AdminProductsViewProps {
  products: Product[];
  uploadedFiles: UploadedFileRecord[];
  mode?: 'products' | 'inventory';
  authToken: string;
  cloudAdminActive?: boolean;
  onProductsChanged: (nextProducts: Product[]) => void;
  onFileUploaded: (file: UploadedFileRecord) => void;
}

const EMPTY_PRODUCT: Omit<Product, 'id'> = {
  name: '',
  category: 'sets',
  categoryLabel: 'Jacket',
  gender: 'unisex',
  ageGroup: 'all',
  price: 399,
  originalPrice: 1999,
  discountPercent: 80,
  image: '/assets/aistudio/ChatGPT_Image_Sep_11_2026_02_52_36_PM__1__60422034.webp',
  secondaryImage: '',
  rating: 4.9,
  reviewsCount: 24,
  description: '',
  fabric: 'Breathable Premium Cotton & Knit Blend',
  fit: 'Relaxed everyday fit',
  sizes: ['S', 'M', 'L', 'XL', '2XL'],
  colors: [{ name: 'Charcoal', hex: '#292524' }],
  status: 'active',
  publishedOnOnlineStore: true,
  vendor: 'Blizzet',
  handle: '',
  shopifyCategory: '',
  productType: '',
  tags: [],
  sku: '',
  barcode: '',
  chargeTax: true,
  taxCode: '',
  weightGrams: 350,
  weightUnit: 'g',
  requiresShipping: true,
  fulfillmentService: 'manual',
  continueSellingOutOfStock: false,
  seoTitle: '',
  seoDescription: '',
  isNew: true,
  isBestSeller: false,
  isSale: true,
  inStock: true,
  stockCount: 25,
  features: ['Soft breathable everyday fabric', 'Pre-shrunk and machine washable'],
  careInstructions: 'Machine wash cold with gentle detergent.'
};

export const AdminProductsView: React.FC<AdminProductsViewProps> = ({
  products,
  uploadedFiles,
  mode = 'products',
  authToken,
  cloudAdminActive = false,
  onProductsChanged,
  onFileUploaded
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Import modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [parsedImport, setParsedImport] = useState<ParsedCsvImportResult | null>(null);
  const [overwriteByHandle, setOverwriteByHandle] = useState(true);
  const [isImporting, setIsImporting] = useState(false);

  // Editor helper state
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [inventoryDrafts, setInventoryDrafts] = useState<Record<string, number>>({});

  const importInputRef = useRef<HTMLInputElement>(null);

  const showMessage = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const filteredProducts = products.filter((p) => {
    const status = p.status || 'active';
    if (statusFilter !== 'all' && status !== statusFilter) return false;
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.handle || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.productType || '').toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const activeCount = products.filter((p) => (p.status || 'active') === 'active').length;
  const draftCount = products.filter((p) => p.status === 'draft').length;
  const archivedCount = products.filter((p) => p.status === 'archived').length;
  const lowStockCount = products.filter((p) => p.stockCount <= 10).length;
  const outOfStockCount = products.filter((p) => !p.inStock || p.stockCount === 0).length;

  const openNewProduct = () => {
    setIsCreating(true);
    setEditingProduct({ ...EMPTY_PRODUCT, galleryImages: [EMPTY_PRODUCT.image] });
  };

  const openEditProduct = (product: Product) => {
    setIsCreating(false);
    setEditingProduct(JSON.parse(JSON.stringify(product)));
  };

  const normalizeProductForSave = (raw: Partial<Product>, existingId?: string): Product => {
    const id = toSafeDocId(existingId || raw.id || `prod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
    const basePrice = Math.max(0, Number(raw.price ?? 0) || 0);
    const baseOriginal = Math.max(basePrice, Number(raw.originalPrice ?? basePrice) || basePrice);
    const discountPercent =
      baseOriginal > basePrice && baseOriginal > 0
        ? Math.round(((baseOriginal - basePrice) / baseOriginal) * 100)
        : 0;
    const variants = Array.isArray(raw.variants) ? raw.variants : undefined;
    const totalStock =
      variants && variants.length > 0
        ? variants.reduce((sum, v) => sum + Math.max(0, Math.round(Number(v.stockCount) || 0)), 0)
        : Math.max(0, Math.round(Number(raw.stockCount ?? 0) || 0));
    const hasUntracked = Boolean(variants && variants.some((v) => v.trackQuantity === false));
    const gallery = Array.isArray(raw.galleryImages)
      ? Array.from(new Set(raw.galleryImages.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)))
      : [];
    const mainImg = raw.image || gallery[0] || '';
    return {
      ...EMPTY_PRODUCT,
      ...raw,
      id,
      name: (raw.name || 'Untitled Product').trim(),
      price: basePrice,
      originalPrice: baseOriginal,
      discountPercent,
      image: mainImg,
      secondaryImage: raw.secondaryImage || gallery.find((u) => u !== mainImg) || '',
      galleryImages: gallery.length > 0 ? gallery : mainImg ? [mainImg] : [],
      stockCount: totalStock,
      inStock: hasUntracked || totalStock > 0 || Boolean(raw.continueSellingOutOfStock),
      tags: Array.isArray(raw.tags) ? raw.tags : [],
      sizes: Array.isArray(raw.sizes) && raw.sizes.length > 0 ? raw.sizes : ['Standard'],
      colors:
        Array.isArray(raw.colors) && raw.colors.length > 0
          ? raw.colors
          : [{ name: 'Default', hex: '#111111' }],
      features: Array.isArray(raw.features) ? raw.features : []
    } as Product;
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (!editingProduct.name?.trim()) {
      showMessage('err', 'Product title is required.');
      return;
    }

    const payload: Partial<Product> = {
      ...editingProduct,
      tags: editingProduct.tags || []
    };

    setIsSaving(true);
    try {
      if (cloudAdminActive) {
        const normalized = normalizeProductForSave(payload, isCreating ? undefined : String(editingProduct.id));
        const nextList = isCreating
          ? [normalized, ...products]
          : products.map((p) => (p.id === normalized.id ? normalized : p));
        await upsertProductInCloud(normalized, nextList.length);
        onProductsChanged(nextList);
        // Best-effort mirror to local container API
        void fetch(
          isCreating
            ? '/api/admin/products'
            : `/api/admin/products/${encodeURIComponent(normalized.id)}`,
          {
            method: isCreating ? 'POST' : 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`
            },
            body: JSON.stringify(normalized)
          }
        ).catch(() => undefined);
        setEditingProduct(null);
        showMessage('ok', isCreating ? 'Published live across all platforms!' : 'Updated live across all platforms!');
        return;
      }

      const url = isCreating
        ? '/api/admin/products'
        : `/api/admin/products/${encodeURIComponent(String(editingProduct.id))}`;
      const method = isCreating ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.products)) {
        showMessage('err', data.error || 'Failed to save product.');
        return;
      }
      onProductsChanged(data.products);
      setEditingProduct(null);
      showMessage('ok', isCreating ? 'New product published to store.' : 'Product updated.');
    } catch (err) {
      showMessage('err', formatFirestoreErrorMessage(err, 'Could not save product. Check connection.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicate = async (product: Product) => {
    const clone = {
      ...product,
      name: `${product.name} (Copy)`,
      status: 'draft' as const
    };
    delete (clone as Partial<Product>).id;
    try {
      if (cloudAdminActive) {
        const normalized = normalizeProductForSave(clone);
        const nextList = [normalized, ...products];
        await upsertProductInCloud(normalized, nextList.length);
        onProductsChanged(nextList);
        void fetch('/api/admin/products', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify(normalized)
        }).catch(() => undefined);
        showMessage('ok', 'Product duplicated as Draft (live synced).');
        return;
      }

      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify(clone)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.products)) {
        onProductsChanged(data.products);
        showMessage('ok', 'Product duplicated as Draft.');
      }
    } catch {
      showMessage('err', 'Could not duplicate product.');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      if (cloudAdminActive) {
        const nextList = products.filter((p) => p.id !== id);
        await deleteProductInCloud(id, nextList.length);
        onProductsChanged(nextList);
        setSelectedIds((prev) => prev.filter((x) => x !== id));
        void fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` }
        }).catch(() => undefined);
        showMessage('ok', 'Product deleted live across all platforms.');
        return;
      }

      const res = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.products)) {
        onProductsChanged(data.products);
        setSelectedIds((prev) => prev.filter((x) => x !== id));
        showMessage('ok', 'Product removed.');
      }
    } catch {
      showMessage('err', 'Delete failed.');
    }
  };

  const handleBulkAction = async (
    action: 'set_status' | 'delete',
    status?: ProductStatus
  ) => {
    if (selectedIds.length === 0) return;
    try {
      if (cloudAdminActive) {
        const idSet = new Set(selectedIds);
        if (action === 'delete') {
          const nextList = products.filter((p) => !idSet.has(p.id));
          await batchDeleteProductsInCloud(selectedIds, nextList.length);
          onProductsChanged(nextList);
        } else if (status) {
          const updated = products
            .filter((p) => idSet.has(p.id))
            .map((p) => ({
              ...p,
              status,
              publishedOnOnlineStore: status === 'active'
            }));
          const nextList = products.map((p) =>
            idSet.has(p.id)
              ? { ...p, status, publishedOnOnlineStore: status === 'active' }
              : p
          );
          await batchUpsertProductsInCloud(updated, nextList.length);
          onProductsChanged(nextList);
        }
        void fetch('/api/admin/products/bulk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({ action, ids: selectedIds, status })
        }).catch(() => undefined);
        setSelectedIds([]);
        showMessage('ok', 'Bulk update synced live across all platforms.');
        return;
      }

      const res = await fetch('/api/admin/products/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ action, ids: selectedIds, status })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.products)) {
        onProductsChanged(data.products);
        setSelectedIds([]);
        showMessage('ok', 'Bulk update completed.');
      }
    } catch {
      showMessage('err', 'Bulk update failed.');
    }
  };

  const handleSaveInventory = async () => {
    const updates = Object.entries(inventoryDrafts).map(([id, stockCount]) => ({
      id,
      stockCount
    }));
    if (updates.length === 0) return;
    setIsSaving(true);
    try {
      if (cloudAdminActive) {
        const updateMap = new Map(updates.map((u) => [u.id, Math.max(0, Math.round(u.stockCount))]));
        const changedProducts: Product[] = [];
        const nextList = products.map((p) => {
          if (!updateMap.has(p.id)) return p;
          const nextStock = updateMap.get(p.id)!;
          const updated = { ...p, stockCount: nextStock, inStock: nextStock > 0 };
          changedProducts.push(updated);
          return updated;
        });
        await batchUpsertProductsInCloud(changedProducts, nextList.length);
        onProductsChanged(nextList);
        void fetch('/api/admin/products/bulk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({ action: 'update_stock', updates })
        }).catch(() => undefined);
        setInventoryDrafts({});
        showMessage('ok', 'Inventory synced live across all platforms.');
        return;
      }

      const res = await fetch('/api/admin/products/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ action: 'update_stock', updates })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.products)) {
        onProductsChanged(data.products);
        setInventoryDrafts({});
        showMessage('ok', 'Inventory stock updated across catalog.');
      }
    } catch {
      showMessage('err', 'Could not update inventory.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportShopifyProductsCsv(products);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kidzzone-shopify-products-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setImportFileName(file.name);

      if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{')) {
        const parsed = JSON.parse(text);
        const list = (Array.isArray(parsed) ? parsed : [parsed]) as Partial<Product>[];
        setParsedImport({
          products: list,
          totalRows: list.length,
          totalVariants: list.reduce((s, p) => s + (p.variants?.length || 1), 0),
          totalImages: list.reduce(
            (s, p) => s + (p.galleryImages?.length || (p.image ? 1 : 0)),
            0
          ),
          skippedRows: 0,
          format: 'simple'
        });
      } else {
        const result = parseShopifyProductsCsv(text);
        if (result.products.length === 0) {
          showMessage('err', 'No valid products found inside the CSV file.');
          return;
        }
        setParsedImport(result);
      }
      setImportModalOpen(true);
    } catch {
      showMessage('err', 'Could not parse file. Upload a valid Shopify CSV or JSON file.');
    }
  };

  const handleConfirmImport = async () => {
    if (!parsedImport || parsedImport.products.length === 0) return;
    setIsImporting(true);
    try {
      if (cloudAdminActive) {
        const nextList = [...products];
        const upserted: Product[] = [];
        let importedCount = 0;
        let updatedCount = 0;
        for (const raw of parsedImport.products) {
          const handleKey = (raw.handle || '').trim().toLowerCase();
          const matchIdx =
            overwriteByHandle && handleKey
              ? nextList.findIndex((p) => (p.handle || '').trim().toLowerCase() === handleKey)
              : -1;
          if (matchIdx >= 0) {
            const merged = normalizeProductForSave({ ...nextList[matchIdx], ...raw }, nextList[matchIdx].id);
            nextList[matchIdx] = merged;
            upserted.push(merged);
            updatedCount++;
          } else {
            const created = normalizeProductForSave(raw, handleKey ? toSafeDocId(handleKey) : undefined);
            nextList.unshift(created);
            upserted.push(created);
            importedCount++;
          }
        }
        await batchUpsertProductsInCloud(upserted, nextList.length);
        onProductsChanged(nextList);
        void fetch('/api/admin/products/bulk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({
            action: 'import',
            overwriteByHandle,
            products: parsedImport.products
          })
        }).catch(() => undefined);
        setImportModalOpen(false);
        setParsedImport(null);
        showMessage(
          'ok',
          `Synced ${importedCount} new${updatedCount ? `, ${updatedCount} updated` : ''} products live across all platforms!`
        );
        return;
      }

      const res = await fetch('/api/admin/products/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          action: 'import',
          overwriteByHandle,
          products: parsedImport.products
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.products)) {
        onProductsChanged(data.products);
        setImportModalOpen(false);
        setParsedImport(null);
        showMessage(
          'ok',
          `Imported ${data.imported || 0} products${
            data.updated ? ` (${data.updated} updated)` : ''
          }${data.totalImages ? ` · ${data.totalImages} images` : ''}.`
        );
      } else {
        showMessage('err', data.error || 'Import failed.');
      }
    } catch (err) {
      showMessage('err', formatFirestoreErrorMessage(err, 'Error while importing CSV.'));
    } finally {
      setIsImporting(false);
    }
  };

  // ==================== PRODUCT CREATE / EDIT VIEW (SHOPIFY COPY) ====================
  if (editingProduct) {
    return (
      <ShopifyProductEditor
        product={editingProduct}
        isCreating={isCreating}
        uploadedFiles={uploadedFiles}
        authToken={authToken}
        isSaving={isSaving}
        feedback={feedback}
        onChange={setEditingProduct}
        onSave={handleSaveProduct}
        onDiscard={() => setEditingProduct(null)}
        onFileUploaded={onFileUploaded}
        onShowMessage={showMessage}
      />
    );
  }

  // ==================== INVENTORY QUICK-EDIT VIEW ====================
  if (mode === 'inventory') {
    const dirtyCount = Object.keys(inventoryDrafts).length;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-[#1a1a1a]">Inventory</h1>
            <p className="text-xs text-[#616161]">
              Update stock counts quickly across all Kidzzone products.
            </p>
          </div>
          {dirtyCount > 0 && (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveInventory}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : `Save ${dirtyCount} stock updates`}</span>
            </button>
          )}
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
            {feedback.text}
          </div>
        )}

        <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e3e3e3] bg-[#f7f7f7] text-[12px] font-medium text-[#616161]">
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Availability</th>
                  <th className="py-2.5 px-4 text-right">Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efefef] text-[13px]">
                {filteredProducts.map((p) => {
                  const val = inventoryDrafts[p.id] ?? p.stockCount;
                  return (
                    <tr key={p.id} className="hover:bg-[#fafafa]">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.image}
                            alt={p.name}
                            className="w-9 h-9 rounded-lg object-cover border border-[#e3e3e3] shrink-0"
                            referrerPolicy="no-referrer"
                          />
                          <span className="font-medium text-[#1a1a1a]">{p.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-[#616161]">{p.categoryLabel}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-xs font-medium ${
                            val > 0
                              ? 'bg-[#dcfce7] text-[#15803d]'
                              : 'bg-[#fee2e2] text-[#b91c1c]'
                          }`}
                        >
                          {val > 0 ? 'In stock' : 'Out of stock'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          min={0}
                          value={val}
                          onChange={(e) =>
                            setInventoryDrafts((prev) => ({
                              ...prev,
                              [p.id]: Math.max(0, Number(e.target.value))
                            }))
                          }
                          className="w-24 h-8 px-2.5 text-right font-mono tabular-nums text-xs border border-[#d4d4d4] rounded-lg"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==================== MAIN SHOPIFY PRODUCTS TABLE ====================
  return (
    <div className="space-y-4">
      {/* Top Bar matching Shopify screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold text-[#1a1a1a]">Products</h1>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".csv,text/csv,application/json,.json"
            onChange={handleSelectImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e3e3e3]/60 hover:bg-[#e3e3e3] text-xs font-semibold text-[#1a1a1a] whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e3e3e3]/60 hover:bg-[#e3e3e3] text-xs font-semibold text-[#1a1a1a] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openNewProduct}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add product</span>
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

      {/* Shopify Summary Metric Strip */}
      <div className="bg-white border border-[#e3e3e3] rounded-xl grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#e3e3e3]">
        <div className="p-3.5 sm:px-5">
          <div className="text-xs text-[#616161] font-medium">Total catalog</div>
          <div className="text-lg font-semibold text-[#1a1a1a] font-mono tabular-nums mt-0.5">
            {products.length}
          </div>
        </div>
        <div className="p-3.5 sm:px-5">
          <div className="text-xs text-[#616161] font-medium">Active on store</div>
          <div className="text-lg font-semibold text-[#15803d] font-mono tabular-nums mt-0.5">
            {activeCount}
          </div>
        </div>
        <div className="p-3.5 sm:px-5">
          <div className="text-xs text-[#616161] font-medium">Draft / Archived</div>
          <div className="text-lg font-semibold text-[#b45309] font-mono tabular-nums mt-0.5">
            {draftCount} / {archivedCount}
          </div>
        </div>
        <div className="p-3.5 sm:px-5">
          <div className="text-xs text-[#616161] font-medium">Low / Out of stock</div>
          <div className="text-lg font-semibold text-[#b91c1c] font-mono tabular-nums mt-0.5">
            {lowStockCount} / {outOfStockCount}
          </div>
        </div>
      </div>

      {/* Main Product Table Card */}
      <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
        {/* Filter & Search Toolbar */}
        <div className="p-3 border-b border-[#e3e3e3] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { key: 'all', label: 'All', count: products.length },
                { key: 'active', label: 'Active', count: activeCount },
                { key: 'draft', label: 'Draft', count: draftCount },
                { key: 'archived', label: 'Archived', count: archivedCount }
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  statusFilter === tab.key
                    ? 'bg-[#e3e3e3]/80 text-[#1a1a1a] font-semibold'
                    : 'text-[#616161] hover:bg-[#f5f5f5]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] font-mono text-[#616161]">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8 px-2.5 text-xs border border-[#d4d4d4] rounded-lg bg-white text-[#303030]"
            >
              <option value="all">All categories</option>
              <option value="sets">Sets & Co-ords</option>
              <option value="tees">Tees</option>
              <option value="rompers">Baby Rompers</option>
              <option value="dresses">Girls Dresses</option>
              <option value="overalls">Dungarees</option>
              <option value="knitwear">Knitwear</option>
            </select>

            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, SKU, tag, or handle"
                className="w-full h-8 pl-8 pr-3 text-xs border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>
          </div>
        </div>

        {/* Bulk Selection Actions */}
        {selectedIds.length > 0 && (
          <div className="px-4 py-2 bg-[#f7f7f7] border-b border-[#e3e3e3] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#1a1a1a]">
              {selectedIds.length} selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkAction('set_status', 'active')}
                className="px-2.5 py-1 rounded border border-[#d4d4d4] bg-white hover:bg-[#f0f0f0] font-medium cursor-pointer"
              >
                Set Active
              </button>
              <button
                type="button"
                onClick={() => handleBulkAction('set_status', 'draft')}
                className="px-2.5 py-1 rounded border border-[#d4d4d4] bg-white hover:bg-[#f0f0f0] font-medium cursor-pointer"
              >
                Set Draft
              </button>
              <button
                type="button"
                onClick={() => handleBulkAction('set_status', 'archived')}
                className="px-2.5 py-1 rounded border border-[#d4d4d4] bg-white hover:bg-[#f0f0f0] font-medium cursor-pointer"
              >
                Archive
              </button>
              <button
                type="button"
                onClick={() => handleBulkAction('delete')}
                className="px-2.5 py-1 rounded border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] font-medium cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e3e3e3] bg-[#fafafa] text-[12px] font-medium text-[#616161]">
                <th className="py-2.5 px-3.5 w-10">
                  <input
                    type="checkbox"
                    checked={
                      filteredProducts.length > 0 &&
                      selectedIds.length === filteredProducts.length
                    }
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked ? filteredProducts.map((p) => p.id) : []
                      )
                    }
                    className="accent-[#1a1a1a] cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Inventory</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">Price</th>
                <th className="py-2.5 px-3">Vendor</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efefef] text-[13px]">
              {filteredProducts.map((p) => {
                const status = p.status || 'active';
                const variantCount = p.variants?.length || 0;
                const priceText = Number.isInteger(p.price) ? String(p.price) : p.price.toFixed(2);
                return (
                  <tr key={p.id} className="hover:bg-[#fafafa] transition-colors">
                    <td className="py-2.5 px-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                          )
                        }
                        className="accent-[#1a1a1a] cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => openEditProduct(p)}
                        className="flex items-center gap-3 text-left group cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <img
                            src={p.image}
                            alt={p.name}
                            className="w-10 h-10 rounded-lg object-cover border border-[#e3e3e3] bg-[#f5f5f5]"
                            referrerPolicy="no-referrer"
                          />
                          {(p.galleryImages?.length || 0) > 1 && (
                            <span className="absolute -bottom-1 -right-1 px-1 py-0 rounded bg-[#1a1a1a] text-white text-[9px] font-mono leading-tight">
                              {p.galleryImages!.length}
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="font-medium text-[#1a1a1a] group-hover:underline">
                            {p.name}
                          </div>
                          {(p.sku || p.productType) && (
                            <div className="text-[11px] text-[#616161] font-mono">
                              {[p.sku, p.productType].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-xs font-medium capitalize ${
                            status === 'active'
                              ? 'bg-[#b4fed2] text-[#0c5132]'
                              : status === 'draft'
                                ? 'bg-[#e3e3e3] text-[#4a4a4a]'
                                : 'bg-[#fef3c7] text-[#92400e]'
                          }`}
                        >
                          {status}
                        </span>
                        {p.publishedOnOnlineStore === false && (
                          <span className="text-[10px] text-[#8a8a8a]">Unpublished</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs tabular-nums">
                      <span className={p.stockCount <= 5 ? 'text-[#b91c1c] font-medium' : 'text-[#4a4a4a]'}>
                        {p.stockCount} in stock
                        {variantCount > 1 ? ` for ${variantCount} variants` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#616161]">{p.categoryLabel}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#1a1a1a]">
                      ₹{priceText}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#616161]">{p.vendor || 'Kidzzone'}</td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          title="Edit product"
                          className="p-1.5 rounded hover:bg-[#efefef] text-[#4a4a4a] hover:text-[#1a1a1a] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(p)}
                          title="Duplicate"
                          className="p-1.5 rounded hover:bg-[#efefef] text-[#4a4a4a] hover:text-[#1a1a1a] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          title="Delete product"
                          className="p-1.5 rounded hover:bg-[#fef2f2] text-[#616161] hover:text-[#b91c1c] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-[#616161]">
                    No products match your search or filter.{' '}
                    <button
                      type="button"
                      onClick={openNewProduct}
                      className="text-[#1a1a1a] font-semibold underline cursor-pointer"
                    >
                      Add your first product
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Shopify CSV / JSON Import Preview Modal */}
      {importModalOpen && parsedImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setImportModalOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
          />
          <div className="relative z-10 w-full max-w-xl bg-white border border-[#e3e3e3] rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#efefef] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-[#047857]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#1a1a1a]">
                    Import Shopify Products CSV
                  </h3>
                  <p className="text-[11px] text-[#616161] truncate max-w-xs">{importFileName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="p-1.5 rounded-lg text-[#616161] hover:bg-[#f3f3f3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-4 gap-2.5 bg-[#f7f7f7] p-3.5 rounded-xl border border-[#e3e3e3]">
                <div>
                  <div className="text-[#616161]">Products</div>
                  <div className="text-base font-bold font-mono text-[#1a1a1a] mt-0.5">
                    {parsedImport.products.length}
                  </div>
                </div>
                <div>
                  <div className="text-[#616161]">Variants</div>
                  <div className="text-base font-bold font-mono text-[#1a1a1a] mt-0.5">
                    {parsedImport.totalVariants}
                  </div>
                </div>
                <div>
                  <div className="text-[#616161]">Images</div>
                  <div className="text-base font-bold font-mono text-[#1a1a1a] mt-0.5">
                    {parsedImport.totalImages}
                  </div>
                </div>
                <div>
                  <div className="text-[#616161]">CSV rows</div>
                  <div className="text-base font-bold font-mono text-[#1a1a1a] mt-0.5">
                    {parsedImport.totalRows}
                  </div>
                </div>
              </div>

              {/* Status summary inside file */}
              <div className="flex flex-wrap gap-2">
                <span className="px-2.5 py-1 rounded-md bg-[#b4fed2] text-[#0c5132] font-medium">
                  Active:{' '}
                  {parsedImport.products.filter((p) => (p.status || 'active') === 'active').length}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#e3e3e3] text-[#4a4a4a] font-medium">
                  Draft: {parsedImport.products.filter((p) => p.status === 'draft').length}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#fef3c7] text-[#92400e] font-medium">
                  Archived: {parsedImport.products.filter((p) => p.status === 'archived').length}
                </span>
              </div>

              {/* ALL product previews (scrollable, never truncated at 12) */}
              <div className="max-h-56 overflow-y-auto divide-y divide-[#efefef] border border-[#e3e3e3] rounded-xl">
                {parsedImport.products.map((item, i) => (
                  <div key={i} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.image && (
                        <img
                          src={item.image}
                          alt=""
                          className="w-8 h-8 rounded object-cover border border-[#e3e3e3] shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-[#1a1a1a] truncate">{item.name}</div>
                        <div className="text-[11px] text-[#616161] font-mono truncate">
                          {item.handle || item.sku || 'product'} · {item.variants?.length || 1} var ·{' '}
                          {item.galleryImages?.length || (item.image ? 1 : 0)} img
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded bg-[#f3f3f3] capitalize text-[11px]">
                        {item.status || 'active'}
                      </span>
                      <span className="font-mono font-semibold">₹{item.price}</span>
                    </div>
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#303030]">
                <input
                  type="checkbox"
                  checked={overwriteByHandle}
                  onChange={(e) => setOverwriteByHandle(e.target.checked)}
                  className="accent-[#1a1a1a]"
                />
                <span>
                  Overwrite products with matching URL handle (updates existing Shopify items)
                </span>
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-[#efefef] bg-[#fafafa] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isImporting}
                onClick={handleConfirmImport}
                className="px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {isImporting
                  ? 'Importing...'
                  : `Import ${parsedImport.products.length} products`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
