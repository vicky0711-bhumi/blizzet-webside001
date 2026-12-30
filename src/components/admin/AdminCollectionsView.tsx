import React, { useState, useRef } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Edit3,
  ArrowLeft,
  Image as ImageIcon,
  Upload,
  X,
  Check
} from 'lucide-react';
import type {
  CollectionCondition,
  Product,
  StoreCollection,
  UploadedFileRecord
} from '../../types';
import { getCollectionMatchingProducts } from '../../data/products';
import {
  batchDeleteCollectionsInCloud,
  deleteCollectionInCloud,
  toSafeDocId,
  upsertCollectionInCloud
} from '../../lib/cloudSync';

interface AdminCollectionsViewProps {
  collections: StoreCollection[];
  products: Product[];
  authToken: string;
  cloudAdminActive?: boolean;
  onCollectionsChanged: (nextCollections: StoreCollection[]) => void;
  onFileUploaded: (file: UploadedFileRecord) => void;
}

const CONDITION_FIELD_LABELS: Record<CollectionCondition['field'], string> = {
  category: 'Store category',
  gender: 'Gender',
  ageGroup: 'Age group',
  tag: 'Product tag',
  type: 'Product type',
  best_seller: 'Best seller (true/false)',
  new_arrival: 'New arrival (true/false)',
  price_lt: 'Price less than (₹)',
  price_gt: 'Price greater than (₹)'
};

function summarizeConditions(col: StoreCollection): string {
  if (col.type === 'manual') {
    const count = col.productIds?.length || 0;
    return count > 0 ? `Manual · ${count} selected` : 'Manual selection';
  }
  if (!col.conditions || col.conditions.length === 0) return '';
  return col.conditions
    .map((c) => `${CONDITION_FIELD_LABELS[c.field] || c.field} = ${c.value}`)
    .join(' · ');
}

export const AdminCollectionsView: React.FC<AdminCollectionsViewProps> = ({
  collections,
  products,
  authToken,
  cloudAdminActive = false,
  onCollectionsChanged,
  onFileUploaded
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<Partial<StoreCollection> | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [productPickerQuery, setProductPickerQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);

  const showMessage = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const filtered = collections.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.title.toLowerCase().includes(q) ||
      c.handle.toLowerCase().includes(q) ||
      (c.description || '').toLowerCase().includes(q)
    );
  });

  const openNewCollection = () => {
    setIsCreating(true);
    setProductPickerQuery('');
    setEditing({
      title: '',
      handle: '',
      description: '',
      image: '',
      type: 'smart',
      conditions: [{ field: 'tag', value: '' }],
      productIds: [],
      publishedOnOnlineStore: true,
      salesChannels: 2
    });
  };

  const openEditCollection = (col: StoreCollection) => {
    setIsCreating(false);
    setProductPickerQuery('');
    setEditing(JSON.parse(JSON.stringify(col)));
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showMessage('err', 'Please choose a PNG, JPG, or WEBP image.');
      return;
    }
    setIsUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read failed'));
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
      if (res.ok && data.url) {
        onFileUploaded(data as UploadedFileRecord);
        setEditing((prev) => (prev ? { ...prev, image: data.url } : prev));
        showMessage('ok', 'Collection image uploaded.');
      } else {
        showMessage('err', data.error || 'Image upload failed.');
      }
    } catch {
      showMessage('err', 'Image upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title?.trim()) {
      showMessage('err', 'Collection title is required.');
      return;
    }

    setIsSaving(true);
    try {
      if (cloudAdminActive) {
        const id = toSafeDocId(
          isCreating ? editing.handle || editing.title || `col_${Date.now().toString(36)}` : String(editing.id)
        );
        const normalized: StoreCollection = {
          id,
          title: editing.title.trim(),
          handle: (editing.handle || id).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
          description: editing.description || '',
          image: editing.image || '',
          type: editing.type === 'manual' ? 'manual' : 'smart',
          conditions: Array.isArray(editing.conditions) ? editing.conditions : [],
          productIds: Array.isArray(editing.productIds) ? editing.productIds : [],
          salesChannels: editing.salesChannels ?? 2,
          publishedOnOnlineStore: editing.publishedOnOnlineStore !== false,
          categoryKey: editing.categoryKey,
          createdAt: editing.createdAt || new Date().toISOString()
        };
        await upsertCollectionInCloud(normalized);
        const nextList = isCreating
          ? [...collections, normalized]
          : collections.map((c) => (c.id === normalized.id ? normalized : c));
        onCollectionsChanged(nextList);
        void fetch(
          isCreating
            ? '/api/admin/collections'
            : `/api/admin/collections/${encodeURIComponent(normalized.id)}`,
          {
            method: isCreating ? 'POST' : 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`
            },
            body: JSON.stringify(normalized)
          }
        ).catch(() => undefined);
        setEditing(null);
        showMessage('ok', isCreating ? 'Collection created live across all platforms!' : 'Collection updated live!');
        return;
      }

      const url = isCreating
        ? '/api/admin/collections'
        : `/api/admin/collections/${encodeURIComponent(String(editing.id))}`;
      const method = isCreating ? 'POST' : 'PUT';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify(editing)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.collections)) {
        showMessage('err', data.error || 'Could not save collection.');
        return;
      }
      onCollectionsChanged(data.collections);
      setEditing(null);
      showMessage('ok', isCreating ? 'Collection created.' : 'Collection updated.');
    } catch {
      showMessage('err', 'Could not save collection.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteOne = async (id: string) => {
    try {
      if (cloudAdminActive) {
        await deleteCollectionInCloud(id);
        const nextList = collections.filter((c) => c.id !== id);
        onCollectionsChanged(nextList);
        setSelectedIds((prev) => prev.filter((x) => x !== id));
        if (editing?.id === id) setEditing(null);
        void fetch(`/api/admin/collections/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` }
        }).catch(() => undefined);
        showMessage('ok', 'Collection deleted live across all platforms.');
        return;
      }

      const res = await fetch(`/api/admin/collections/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.collections)) {
        onCollectionsChanged(data.collections);
        setSelectedIds((prev) => prev.filter((x) => x !== id));
        if (editing?.id === id) setEditing(null);
        showMessage('ok', 'Collection deleted.');
      }
    } catch {
      showMessage('err', 'Could not delete collection.');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    try {
      if (cloudAdminActive) {
        const idSet = new Set(selectedIds);
        await batchDeleteCollectionsInCloud(selectedIds);
        onCollectionsChanged(collections.filter((c) => !idSet.has(c.id)));
        void fetch('/api/admin/collections/bulk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({ action: 'delete', ids: selectedIds })
        }).catch(() => undefined);
        setSelectedIds([]);
        showMessage('ok', 'Collections deleted live across all platforms.');
        return;
      }

      const res = await fetch('/api/admin/collections/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ action: 'delete', ids: selectedIds })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.collections)) {
        onCollectionsChanged(data.collections);
        setSelectedIds([]);
        showMessage('ok', 'Selected collections deleted.');
      }
    } catch {
      showMessage('err', 'Bulk delete failed.');
    }
  };

  // ==================== CREATE / EDIT COLLECTION PAGE ====================
  if (editing) {
    const manualPickedSet = new Set(editing.productIds || []);
    const pickerMatches = products.filter((p) => {
      if (!productPickerQuery.trim()) return true;
      const q = productPickerQuery.toLowerCase();
      return p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q);
    });

    const previewCount =
      editing.type === 'manual'
        ? manualPickedSet.size
        : getCollectionMatchingProducts(
            {
              id: editing.id || 'preview',
              title: editing.title || 'Preview',
              handle: editing.handle || 'preview',
              type: 'smart',
              conditions: editing.conditions || [],
              productIds: []
            },
            products
          ).length;

    return (
      <form onSubmit={handleSave} className="space-y-5 max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-[#303030] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg font-semibold text-[#1a1a1a]">
                {isCreating ? 'Create collection' : editing.title || 'Edit collection'}
              </h1>
              <p className="text-xs text-[#616161]">
                {previewCount} matching product{previewCount === 1 ? '' : 's'} in catalog
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isCreating && editing.id && (
              <button
                type="button"
                onClick={() => handleDeleteOne(String(editing.id))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] hover:bg-[#fee2e2] text-xs font-semibold text-[#b91c1c] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete collection</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3.5 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold text-[#303030] cursor-pointer"
            >
              Discard
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {isSaving ? 'Saving...' : 'Save'}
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1.5">Title</label>
                <input
                  type="text"
                  required
                  value={editing.title || ''}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="e.g., Boys-sets, Jackets, Best Selling, Hoodie Set"
                  className="w-full h-9 px-3 text-sm border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                  URL Handle
                </label>
                <input
                  type="text"
                  value={editing.handle || ''}
                  onChange={(e) => setEditing({ ...editing, handle: e.target.value })}
                  placeholder="auto-generated from title if blank"
                  className="w-full h-9 px-3 text-xs font-mono border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                  Description (optional)
                </label>
                <textarea
                  rows={3}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  placeholder="Short collection summary..."
                  className="w-full p-3 text-sm border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>
            </div>

            {/* Collection Type: Smart vs Manual */}
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#1a1a1a]">Collection type</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 ${
                    editing.type === 'manual'
                      ? 'border-[#1a1a1a] bg-[#f7f7f7]'
                      : 'border-[#e3e3e3] bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="colType"
                    checked={editing.type === 'manual'}
                    onChange={() => setEditing({ ...editing, type: 'manual' })}
                    className="mt-0.5 accent-[#1a1a1a]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#1a1a1a]">Manual</div>
                    <div className="text-[11px] text-[#616161] mt-0.5">
                      Pick specific products one by one.
                    </div>
                  </div>
                </label>

                <label
                  className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 ${
                    editing.type !== 'manual'
                      ? 'border-[#1a1a1a] bg-[#f7f7f7]'
                      : 'border-[#e3e3e3] bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="colType"
                    checked={editing.type !== 'manual'}
                    onChange={() =>
                      setEditing({
                        ...editing,
                        type: 'smart',
                        conditions:
                          editing.conditions && editing.conditions.length > 0
                            ? editing.conditions
                            : [{ field: 'category', value: 'sets' }]
                      })
                    }
                    className="mt-0.5 accent-[#1a1a1a]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#1a1a1a]">Smart (Automated)</div>
                    <div className="text-[11px] text-[#616161] mt-0.5">
                      Auto-include products matching rules below.
                    </div>
                  </div>
                </label>
              </div>

              {editing.type !== 'manual' ? (
                <div className="space-y-3 pt-2 border-t border-[#efefef]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#303030]">Conditions</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          conditions: [
                            ...(editing.conditions || []),
                            { field: 'tag', value: '' }
                          ]
                        })
                      }
                      className="text-xs font-semibold text-[#1a1a1a] hover:underline cursor-pointer"
                    >
                      + Add condition
                    </button>
                  </div>

                  {(editing.conditions || []).map((cond, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-2">
                      <select
                        value={cond.field}
                        onChange={(e) => {
                          const next = [...(editing.conditions || [])];
                          next[idx] = {
                            ...next[idx],
                            field: e.target.value as CollectionCondition['field']
                          };
                          setEditing({ ...editing, conditions: next });
                        }}
                        className="h-9 px-2.5 text-xs border border-[#d4d4d4] rounded-lg bg-white"
                      >
                        {Object.entries(CONDITION_FIELD_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={cond.value}
                        onChange={(e) => {
                          const next = [...(editing.conditions || [])];
                          next[idx] = { ...next[idx], value: e.target.value };
                          setEditing({ ...editing, conditions: next });
                        }}
                        placeholder={
                          cond.field === 'category'
                            ? 'tees, rompers, dresses, overalls, knitwear, sets'
                            : cond.field === 'gender'
                              ? 'boys, girls, or unisex'
                              : cond.field === 'ageGroup'
                                ? '0-24M, 2-4Y, 4-8Y'
                                : 'Value...'
                        }
                        className="h-9 px-3 text-xs border border-[#d4d4d4] rounded-lg flex-1 min-w-[160px]"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            conditions: (editing.conditions || []).filter((_, i) => i !== idx)
                          })
                        }
                        className="p-2 text-[#616161] hover:text-[#b91c1c] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3 pt-2 border-t border-[#efefef]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#303030]">
                      Select products ({manualPickedSet.size})
                    </span>
                    <div className="relative w-60">
                      <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={productPickerQuery}
                        onChange={(e) => setProductPickerQuery(e.target.value)}
                        placeholder="Search products..."
                        className="w-full h-8 pl-8 pr-2.5 text-xs border border-[#d4d4d4] rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-[#efefef] border border-[#e3e3e3] rounded-xl">
                    {pickerMatches.map((prod) => {
                      const checked = manualPickedSet.has(prod.id);
                      return (
                        <label
                          key={prod.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#fafafa] cursor-pointer text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const current = new Set(editing.productIds || []);
                                if (e.target.checked) current.add(prod.id);
                                else current.delete(prod.id);
                                setEditing({ ...editing, productIds: Array.from(current) });
                              }}
                              className="accent-[#1a1a1a]"
                            />
                            <img
                              src={prod.image}
                              alt={prod.name}
                              className="w-8 h-8 rounded object-cover border border-[#e3e3e3] shrink-0"
                              referrerPolicy="no-referrer"
                            />
                            <span className="font-medium text-[#1a1a1a] truncate">
                              {prod.name}
                            </span>
                          </div>
                          <span className="font-mono text-[#616161] shrink-0">₹{prod.price}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar Column */}
          <div className="space-y-5">
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#1a1a1a]">Publishing</h3>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.publishedOnOnlineStore !== false}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      publishedOnOnlineStore: e.target.checked,
                      salesChannels: e.target.checked ? 2 : 0
                    })
                  }
                  className="accent-[#1a1a1a]"
                />
                <span>Show on Online Store filter bar</span>
              </label>

              <div>
                <label className="block text-xs font-medium text-[#616161] mb-1">
                  Sales channels count
                </label>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={editing.salesChannels ?? 2}
                  onChange={(e) =>
                    setEditing({ ...editing, salesChannels: Number(e.target.value) })
                  }
                  className="w-full h-9 px-3 text-xs font-mono border border-[#d4d4d4] rounded-lg"
                />
              </div>
            </div>

            <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1a1a1a]">Collection image</h3>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#d4d4d4] text-xs font-medium hover:bg-[#f7f7f7] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploading ? 'Uploading...' : 'Upload'}</span>
                </button>
              </div>

              <div className="aspect-video rounded-xl border border-[#e3e3e3] bg-[#f7f7f7] overflow-hidden flex items-center justify-center">
                {editing.image ? (
                  <img
                    src={editing.image}
                    alt={editing.title || 'Collection'}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <ImageIcon className="w-7 h-7 text-[#9e9e9e]" />
                )}
              </div>

              <input
                type="text"
                value={editing.image || ''}
                onChange={(e) => setEditing({ ...editing, image: e.target.value })}
                placeholder="/uploads/... or https://..."
                className="w-full h-8 px-2.5 text-xs font-mono border border-[#d4d4d4] rounded-lg"
              />
            </div>
          </div>
        </div>
      </form>
    );
  }

  // ==================== SHOPIFY COLLECTIONS TABLE ====================
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold text-[#1a1a1a]">Collections</h1>
          <span className="text-xs font-mono text-[#616161]">({collections.length})</span>
        </div>

        <button
          type="button"
          onClick={openNewCollection}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Collection</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg text-xs font-medium border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
              : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
          }`}
        >
          {feedback.type === 'ok' && <Check className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
        {/* Toolbar matching screenshot: All tab + Search and filter */}
        <div className="p-3 border-b border-[#e3e3e3] flex flex-wrap items-center gap-3">
          <span className="px-2.5 py-1 rounded-lg bg-[#e3e3e3]/80 text-xs font-semibold text-[#1a1a1a]">
            All
          </span>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search and filter"
              className="w-full h-8 pl-8 pr-3 text-xs border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
            />
          </div>
        </div>

        {/* Bulk Delete Bar */}
        {selectedIds.length > 0 && (
          <div className="px-4 py-2 bg-[#f7f7f7] border-b border-[#e3e3e3] flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#1a1a1a]">{selectedIds.length} selected</span>
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-[#fecaca] bg-[#fef2f2] hover:bg-[#fee2e2] text-[#b91c1c] font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete selected</span>
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e3e3e3] bg-[#fafafa] text-[12px] font-medium text-[#616161]">
                <th className="py-2.5 px-3.5 w-10">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedIds.length === filtered.length}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filtered.map((c) => c.id) : [])
                    }
                    className="accent-[#1a1a1a] cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3 text-right">Products</th>
                <th className="py-2.5 px-3">Conditions</th>
                <th className="py-2.5 px-3 text-right">Sales channels</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efefef] text-[13px]">
              {filtered.map((col) => {
                const matchCount = getCollectionMatchingProducts(col, products).length;
                const condSummary = summarizeConditions(col);
                return (
                  <tr key={col.id} className="hover:bg-[#fafafa] transition-colors">
                    <td className="py-2.5 px-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(col.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked
                              ? [...prev, col.id]
                              : prev.filter((id) => id !== col.id)
                          )
                        }
                        className="accent-[#1a1a1a] cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => openEditCollection(col)}
                        className="flex items-center gap-3 text-left group cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-lg border border-[#e3e3e3] bg-[#f7f7f7] flex items-center justify-center overflow-hidden shrink-0">
                          {col.image ? (
                            <img
                              src={col.image}
                              alt={col.title}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-[#9e9e9e]" />
                          )}
                        </div>
                        <div>
                          <div className="font-medium text-[#1a1a1a] group-hover:underline">
                            {col.title}
                          </div>
                          {col.publishedOnOnlineStore === false && (
                            <span className="text-[10px] text-[#8a8a8a]">Hidden from store</span>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#303030]">
                      {matchCount}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#616161] max-w-xs truncate">
                      {condSummary}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#303030]">
                      {col.salesChannels ?? (col.publishedOnOnlineStore === false ? 0 : 2)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditCollection(col)}
                          title="Edit collection"
                          className="p-1.5 rounded hover:bg-[#efefef] text-[#4a4a4a] hover:text-[#1a1a1a] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOne(col.id)}
                          title="Delete collection"
                          className="p-1.5 rounded hover:bg-[#fef2f2] text-[#616161] hover:text-[#b91c1c] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-[#616161]">
                    No collections found.{' '}
                    <button
                      type="button"
                      onClick={openNewCollection}
                      className="text-[#1a1a1a] font-semibold underline cursor-pointer"
                    >
                      Create your first collection
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
