import React, { useState, useRef } from 'react';
import {
  Plus,
  Search,
  Trash2,
  ArrowLeft,
  Upload,
  Copy,
  Check,
  ChevronUp,
  ChevronDown,
  Menu as MenuIcon
} from 'lucide-react';
import type { StoreMenu, MenuLinkItem, UploadedFileRecord } from '../../types';

interface AdminContentViewProps {
  menus: StoreMenu[];
  uploadedFiles: UploadedFileRecord[];
  initialTab?: 'menus' | 'files';
  authToken: string;
  onMenusChanged: (menus: StoreMenu[]) => void;
  onFilesChanged: (files: UploadedFileRecord[]) => void;
}

export const AdminContentView: React.FC<AdminContentViewProps> = ({
  menus,
  uploadedFiles,
  initialTab = 'menus',
  authToken,
  onMenusChanged,
  onFilesChanged
}) => {
  const [tab, setTab] = useState<'menus' | 'files'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [draftMenus, setDraftMenus] = useState<StoreMenu[]>(menus);
  const [newMenuTitle, setNewMenuTitle] = useState('');
  const [showNewMenuBox, setShowNewMenuBox] = useState(false);

  // New link inputs
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemType, setNewItemType] = useState<MenuLinkItem['type']>('section');
  const [newItemTarget, setNewItemTarget] = useState('catalog');

  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  React.useEffect(() => {
    setDraftMenus(menus);
  }, [menus]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3000);
  };

  const persistMenus = async (nextMenus: StoreMenu[]) => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/menus', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ menus: nextMenus })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.menus)) {
        onMenusChanged(data.menus);
        showToast('Navigation menus saved and updated on storefront.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const activeEditingMenu = draftMenus.find((m) => m.id === editingMenuId) || null;

  const updateEditingMenuItems = (nextItems: MenuLinkItem[]) => {
    setDraftMenus((prev) =>
      prev.map((m) => (m.id === editingMenuId ? { ...m, items: nextItems } : m))
    );
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Only PNG, JPG, or WEBP images are allowed.');
      return;
    }
    setIsUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read error'));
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
        onFilesChanged([data as UploadedFileRecord, ...uploadedFiles]);
        showToast('Image uploaded to store Files library.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteFile = async (filename: string) => {
    const res = await fetch(`/api/admin/files/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` }
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.uploadedFiles)) {
      onFilesChanged(data.uploadedFiles);
      showToast('File deleted.');
    }
  };

  if (tab === 'menus' && activeEditingMenu) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setEditingMenuId(null)}
              className="p-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg font-semibold text-[#1a1a1a]">{activeEditingMenu.title}</h1>
              <p className="text-xs text-[#616161]">
                Customize links shown in the store header, categories, or footer.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => persistMenus(draftMenus)}
            className="px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
          >
            {isSaving ? 'Saving...' : 'Save menu'}
          </button>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
            {feedback}
          </div>
        )}

        <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#303030] mb-1">Menu title</label>
            <input
              type="text"
              value={activeEditingMenu.title}
              onChange={(e) =>
                setDraftMenus((prev) =>
                  prev.map((m) => (m.id === editingMenuId ? { ...m, title: e.target.value } : m))
                )
              }
              className="w-full max-w-md h-9 px-3 text-sm border border-[#d4d4d4] rounded-lg"
            />
          </div>

          <div className="pt-2">
            <h3 className="text-xs font-semibold text-[#303030] mb-2.5">Menu items</h3>
            <div className="divide-y divide-[#efefef] border border-[#e3e3e3] rounded-lg overflow-hidden">
              {activeEditingMenu.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => {
                        const next = activeEditingMenu.items.map((it) =>
                          it.id === item.id ? { ...it, label: e.target.value } : it
                        );
                        updateEditingMenuItems(next);
                      }}
                      className="h-8 px-2.5 border border-[#d4d4d4] rounded font-medium text-[#1a1a1a] w-44"
                    />
                    <select
                      value={item.type}
                      onChange={(e) => {
                        const next = activeEditingMenu.items.map((it) =>
                          it.id === item.id
                            ? { ...it, type: e.target.value as MenuLinkItem['type'] }
                            : it
                        );
                        updateEditingMenuItems(next);
                      }}
                      className="h-8 px-2 border border-[#d4d4d4] rounded bg-white text-[#4a4a4a]"
                    >
                      <option value="section">Store Section</option>
                      <option value="category">Product Category</option>
                      <option value="modal">Store Action / Modal</option>
                      <option value="url">Custom Link</option>
                    </select>
                    <input
                      type="text"
                      value={item.target}
                      onChange={(e) => {
                        const next = activeEditingMenu.items.map((it) =>
                          it.id === item.id ? { ...it, target: e.target.value } : it
                        );
                        updateEditingMenuItems(next);
                      }}
                      placeholder="Target (e.g. baby, boys, rompers)"
                      className="h-8 px-2.5 border border-[#d4d4d4] rounded font-mono text-[#616161] flex-1 min-w-[140px]"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...activeEditingMenu.items];
                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                        updateEditingMenuItems(next);
                      }}
                      className="p-1.5 rounded hover:bg-[#f3f3f3] disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === activeEditingMenu.items.length - 1}
                      onClick={() => {
                        const next = [...activeEditingMenu.items];
                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                        updateEditingMenuItems(next);
                      }}
                      className="p-1.5 rounded hover:bg-[#f3f3f3] disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateEditingMenuItems(
                          activeEditingMenu.items.filter((it) => it.id !== item.id)
                        )
                      }
                      className="p-1.5 rounded hover:bg-[#fef2f2] text-[#b91c1c] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add Link Row */}
            <div className="mt-3 p-3 bg-[#fafafa] border border-[#e3e3e3] rounded-lg flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={newItemLabel}
                onChange={(e) => setNewItemLabel(e.target.value)}
                placeholder="New link label"
                className="h-8 px-2.5 border border-[#d4d4d4] rounded bg-white w-44"
              />
              <select
                value={newItemType}
                onChange={(e) => setNewItemType(e.target.value as MenuLinkItem['type'])}
                className="h-8 px-2 border border-[#d4d4d4] rounded bg-white"
              >
                <option value="section">Store Section</option>
                <option value="category">Product Category</option>
                <option value="modal">Modal (track / wishlist)</option>
                <option value="url">URL</option>
              </select>
              <input
                type="text"
                value={newItemTarget}
                onChange={(e) => setNewItemTarget(e.target.value)}
                placeholder="Target (catalog, baby, girls, boys, rompers...)"
                className="h-8 px-2.5 border border-[#d4d4d4] rounded bg-white font-mono flex-1 min-w-[160px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newItemLabel.trim() || !newItemTarget.trim()) return;
                  updateEditingMenuItems([
                    ...activeEditingMenu.items,
                    {
                      id: `mi-${Date.now()}`,
                      label: newItemLabel.trim(),
                      type: newItemType,
                      target: newItemTarget.trim()
                    }
                  ]);
                  setNewItemLabel('');
                }}
                className="px-3 h-8 rounded bg-[#1a1a1a] text-white font-semibold cursor-pointer"
              >
                + Add menu item
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MenuIcon className="w-5 h-5 text-[#1a1a1a]" />
          <h1 className="text-xl font-semibold text-[#1a1a1a]">
            {tab === 'menus' ? 'Menus' : 'Files'}
          </h1>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#e3e3e3]/70">
            <button
              type="button"
              onClick={() => setTab('menus')}
              className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                tab === 'menus' ? 'bg-white text-[#1a1a1a] shadow-2xs' : 'text-[#616161]'
              }`}
            >
              Menus
            </button>
            <button
              type="button"
              onClick={() => setTab('files')}
              className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                tab === 'files' ? 'bg-white text-[#1a1a1a] shadow-2xs' : 'text-[#616161]'
              }`}
            >
              Files ({uploadedFiles.length})
            </button>
          </div>
        </div>

        {tab === 'menus' ? (
          <button
            type="button"
            onClick={() => setShowNewMenuBox(!showNewMenuBox)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create menu</span>
          </button>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleUploadFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isUploading ? 'Uploading...' : 'Upload files'}</span>
            </button>
          </>
        )}
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
          {feedback}
        </div>
      )}

      {tab === 'menus' ? (
        <div className="space-y-3">
          {showNewMenuBox && (
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-4 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newMenuTitle}
                onChange={(e) => setNewMenuTitle(e.target.value)}
                placeholder="Menu name (e.g. Summer Deals Menu)"
                className="h-9 px-3 text-xs border border-[#d4d4d4] rounded-lg flex-1 max-w-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newMenuTitle.trim()) return;
                  const next: StoreMenu[] = [
                    ...draftMenus,
                    {
                      id: `menu-${Date.now()}`,
                      title: newMenuTitle.trim(),
                      items: [{ id: `mi-${Date.now()}`, label: 'Shop All', target: 'catalog', type: 'section' }]
                    }
                  ];
                  setDraftMenus(next);
                  setNewMenuTitle('');
                  setShowNewMenuBox(false);
                  await persistMenus(next);
                }}
                className="px-3.5 h-9 rounded-lg bg-[#1a1a1a] text-white text-xs font-semibold cursor-pointer"
              >
                Save new menu
              </button>
            </div>
          )}

          {/* Menus Table matching Shopify screenshot */}
          <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
            <div className="p-3 border-b border-[#e3e3e3]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search menus"
                  className="w-full h-8 pl-8 pr-3 text-xs border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e3e3e3] bg-[#fafafa] text-[12px] font-medium text-[#616161]">
                  <th className="py-2.5 px-4 w-1/3">Menu</th>
                  <th className="py-2.5 px-4">Menu items</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efefef] text-[13px]">
                {draftMenus
                  .filter((m) =>
                    searchQuery.trim()
                      ? m.title.toLowerCase().includes(searchQuery.toLowerCase())
                      : true
                  )
                  .map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => setEditingMenuId(m.id)}
                      className="hover:bg-[#fafafa] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-semibold text-[#1a1a1a]">{m.title}</td>
                      <td className="py-3 px-4 text-[#4a4a4a]">
                        {m.items.map((i) => i.label).join(', ')}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#e3e3e3] rounded-xl p-5">
          {uploadedFiles.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-medium text-[#1a1a1a]">No uploaded media files yet</p>
              <p className="text-xs text-[#616161]">
                Upload product photos or banner creatives (PNG, JPG, WEBP) to reuse them across your store.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload first image</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-4">
              {uploadedFiles.map((f) => (
                <div
                  key={f.filename}
                  className="border border-[#e3e3e3] rounded-xl overflow-hidden bg-[#fafafa] flex flex-col"
                >
                  <div className="aspect-square bg-white overflow-hidden">
                    <img
                      src={f.url}
                      alt={f.filename}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="p-2.5 flex items-center justify-between gap-1 text-[11px]">
                    <span className="truncate font-mono text-[#4a4a4a]">{f.filename}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Copy URL"
                        onClick={() => {
                          navigator.clipboard?.writeText(f.url);
                          setCopiedUrl(f.url);
                          window.setTimeout(() => setCopiedUrl(null), 1500);
                        }}
                        className="p-1 rounded hover:bg-[#e3e3e3] cursor-pointer"
                      >
                        {copiedUrl === f.url ? (
                          <Check className="w-3.5 h-3.5 text-[#15803d]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#4a4a4a]" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => handleDeleteFile(f.filename)}
                        className="p-1 rounded hover:bg-[#fef2f2] text-[#b91c1c] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
