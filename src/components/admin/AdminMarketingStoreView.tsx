import React, { useState, useRef } from 'react';
import {
  Tag,
  Timer,
  Store,
  Plus,
  Trash2,
  Upload,
  Check,
  ExternalLink,
  Download,
  Search,
  User,
  Rocket,
  Truck,
  Percent,
  Globe,
  Languages,
  Image as ImageIcon,
  Lock
} from 'lucide-react';
import type {
  BannerSlide,
  PromoCodeConfig,
  AutoBundleOffer,
  PromoBarItem,
  StoreSettings,
  StorePreferences,
  UploadedFileRecord
} from '../../types';

interface AdminMarketingStoreViewProps {
  mode: 'discounts' | 'countdown' | 'online_store' | 'preferences';
  banners: BannerSlide[];
  promos: PromoCodeConfig[];
  autoBundles: AutoBundleOffer[];
  promoBarItems: PromoBarItem[];
  settings: StoreSettings;
  preferences: StorePreferences;
  authToken: string;
  cloudAdminActive?: boolean;
  onMarketingUpdated: (payload: {
    promos: PromoCodeConfig[];
    autoBundles: AutoBundleOffer[];
    promoBarItems: PromoBarItem[];
    settings: StoreSettings;
  }) => void;
  onPreferencesUpdated: (preferences: StorePreferences) => void;
  onBannersUpdated: (banners: BannerSlide[]) => void;
  onFileUploaded: (file: UploadedFileRecord) => void;
  onViewStore: () => void;
}

export const AdminMarketingStoreView: React.FC<AdminMarketingStoreViewProps> = ({
  mode,
  banners,
  promos,
  autoBundles,
  promoBarItems,
  settings,
  preferences,
  authToken,
  cloudAdminActive = false,
  onMarketingUpdated,
  onPreferencesUpdated,
  onBannersUpdated,
  onFileUploaded,
  onViewStore
}) => {
  const [draftPromos, setDraftPromos] = useState<PromoCodeConfig[]>(promos);
  const [draftBundles, setDraftBundles] = useState<AutoBundleOffer[]>(autoBundles);
  const [draftPromoBar, setDraftPromoBar] = useState<PromoBarItem[]>(promoBarItems);
  const [draftCountdown, setDraftCountdown] = useState(settings.countdown);
  const [announcementEnabled, setAnnouncementEnabled] = useState(settings.announcementEnabled);
  const [draftBanners, setDraftBanners] = useState<BannerSlide[]>(banners);
  const [draftPrefs, setDraftPrefs] = useState<StorePreferences>(preferences);
  const [storePasswordInput, setStorePasswordInput] = useState('');

  // Discount creator & filter state
  const [discountSearch, setDiscountSearch] = useState('');
  const [showCreateDiscount, setShowCreateDiscount] = useState(false);
  const [createDiscountKind, setCreateDiscountKind] = useState<'auto_bundle' | 'code'>('auto_bundle');
  const [newBundleTitle, setNewBundleTitle] = useState('');
  const [newBundleBuy, setNewBundleBuy] = useState(2);
  const [newBundleFree, setNewBundleFree] = useState(1);
  const [newCode, setNewCode] = useState('');
  const [newPercent, setNewPercent] = useState(15);
  const [newDesc, setNewDesc] = useState('');
  const [newFreeShip, setNewFreeShip] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const uploadTargetRef = useRef<{ index: number; field: 'image' | 'mobileImage' } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const socialFileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setDraftPromos(promos);
    setDraftBundles(autoBundles);
    setDraftPromoBar(promoBarItems);
    setDraftCountdown(settings.countdown);
    setAnnouncementEnabled(settings.announcementEnabled);
    setDraftBanners(banners);
  }, [promos, autoBundles, promoBarItems, settings, banners]);

  React.useEffect(() => {
    setDraftPrefs(preferences);
  }, [preferences]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3000);
  };

  const saveMarketing = async (overrides?: {
    promos?: PromoCodeConfig[];
    autoBundles?: AutoBundleOffer[];
    promoBarItems?: PromoBarItem[];
    countdown?: StoreSettings['countdown'];
    announcementEnabled?: boolean;
  }) => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/marketing', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          promos: overrides?.promos ?? draftPromos,
          autoBundles: overrides?.autoBundles ?? draftBundles,
          promoBarItems: overrides?.promoBarItems ?? draftPromoBar,
          countdown: overrides?.countdown ?? draftCountdown,
          announcementEnabled: overrides?.announcementEnabled ?? announcementEnabled
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.settings) {
        onMarketingUpdated(data);
        showToast('Saved and synced live to storefront.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const saveBanners = async () => {
    setIsSaving(true);
    try {
      let savedBanners: BannerSlide[] = draftBanners;
      let localOk = false;
      try {
        const res = await fetch('/api/admin/banners', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({ banners: draftBanners })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(data.banners)) {
          savedBanners = data.banners;
          localOk = true;
        }
      } catch {
        // Fall through to cloud-first sync when local endpoint is unavailable
      }
      if (localOk || cloudAdminActive) {
        onBannersUpdated(savedBanners);
        showToast(
          cloudAdminActive
            ? 'Hero banners published live across all platforms.'
            : 'Hero banners updated on storefront.'
        );
      } else {
        showToast('Could not save banners. Please connect Google Cloud and try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = uploadTargetRef.current;
    if (!file || !target) return;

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
      onFileUploaded(data as UploadedFileRecord);
      setDraftBanners((prev) =>
        prev.map((b, i) => (i === target.index ? { ...b, [target.field]: data.url } : b))
      );
      showToast('Banner image uploaded. Click Save banners to publish.');
    }
  };

  const savePreferences = async (overrides?: Partial<StorePreferences> & { clearStorePassword?: boolean }) => {
    setIsSaving(true);
    try {
      const payload: Record<string, unknown> = {
        ...draftPrefs,
        ...overrides
      };
      if (storePasswordInput.trim().length > 0) {
        payload.storePassword = storePasswordInput.trim();
      }
      const res = await fetch('/api/admin/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.preferences) {
        onPreferencesUpdated(data.preferences);
        setDraftPrefs(data.preferences);
        setStorePasswordInput('');
        showToast('Preferences saved and applied live.');
      } else {
        showToast(data.error || 'Unable to save preferences.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSocialImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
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
      onFileUploaded(data as UploadedFileRecord);
      setDraftPrefs((prev) => ({ ...prev, socialImage: data.url }));
      showToast('Social image uploaded. Click Save to publish.');
    }
  };

  const handleExportDiscountsCsv = () => {
    const headers = ['Title', 'Description', 'Status', 'Method', 'Eligibility', 'Type', 'Used'];
    const rows = [
      ...draftBundles.map((b) =>
        [
          `"${b.title.replace(/"/g, '""')}"`,
          `"${b.rule.replace(/"/g, '""')}"`,
          b.active !== false ? 'Active' : 'Inactive',
          'Automatic',
          'All customers',
          'Buy X get Y',
          b.usedCount || 0
        ].join(',')
      ),
      ...draftPromos.map((p) =>
        [
          `"${p.code.replace(/"/g, '""')}"`,
          `"${p.description.replace(/"/g, '""')}"`,
          p.active !== false ? 'Active' : 'Inactive',
          'Code',
          'All customers',
          p.freeShipping && !p.discountPercent ? 'Free shipping' : 'Percentage',
          p.usedCount || 0
        ].join(',')
      )
    ];
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kidzzone-discounts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ==================== PREFERENCES VIEW (Matches Shopify Online Store -> Preferences) ====================
  if (mode === 'preferences') {
    const primaryDomain =
      settings.domains?.find((d) => d.isPrimary)?.domain ||
      settings.domains?.[0]?.domain ||
      'kidsszonee.shop';

    const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string }> = ({
      checked,
      onChange,
      label
    }) => (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
          checked ? 'bg-[#1a1a1a]' : 'bg-[#cbd5e1]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    );

    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        <input
          ref={socialFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleSocialImageUpload}
          className="hidden"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-[#1a1a1a]">Preferences</h1>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => savePreferences()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save'}</span>
          </button>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
            {feedback}
          </div>
        )}

        {/* Store access */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-[#1a1a1a]">Store access</h2>
          <div className="bg-white border border-[#e3e3e3] rounded-xl divide-y divide-[#efefef]">
            <div className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[13px] font-semibold text-[#1a1a1a] flex items-center gap-1.5">
                    <span>Private mode</span>
                    {draftPrefs.privateMode && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#fef3c7] text-[#92400e] text-[10.5px] font-semibold">
                        <Lock className="w-2.5 h-2.5" />
                        Locked
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#616161] mt-0.5">
                    Displays a landing page that requires a password to enter your store
                  </p>
                </div>
                <Toggle
                  checked={draftPrefs.privateMode}
                  label="Private mode"
                  onChange={(val) => setDraftPrefs((prev) => ({ ...prev, privateMode: val }))}
                />
              </div>

              {draftPrefs.privateMode && (
                <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="password"
                    value={storePasswordInput}
                    onChange={(e) => setStorePasswordInput(e.target.value)}
                    placeholder={
                      draftPrefs.hasStorePassword
                        ? 'Password configured (enter new to change)'
                        : 'Set storefront password (min 4 chars)'
                    }
                    className="h-9 px-3 border border-[#d4d4d4] rounded-lg flex-1 min-w-[240px]"
                  />
                  {draftPrefs.hasStorePassword && (
                    <button
                      type="button"
                      onClick={() => savePreferences({ clearStorePassword: true })}
                      className="h-9 px-3 rounded-lg border border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2] font-semibold cursor-pointer"
                    >
                      Remove password
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 flex items-start justify-between gap-4">
              <div>
                <div className="text-[13px] font-semibold text-[#1a1a1a]">
                  Restrict access to B2B customers only
                </div>
                <p className="text-xs text-[#616161] mt-0.5">
                  B2B customers will need to log in and verify their account to access your store.
                </p>
              </div>
              <Toggle
                checked={draftPrefs.b2bOnly}
                label="Restrict access to B2B customers only"
                onChange={(val) => setDraftPrefs((prev) => ({ ...prev, b2bOnly: val }))}
              />
            </div>
          </div>
        </section>

        {/* Social sharing image and SEO */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-[#1a1a1a]">Social sharing image and SEO</h2>
          <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
            <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Preview Card */}
              <div className="md:col-span-5">
                <div className="border border-[#e3e3e3] rounded-xl overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => socialFileRef.current?.click()}
                    className="w-full aspect-[1200/628] bg-[#f3f4f6] hover:bg-[#e5e7eb] transition-colors flex flex-col items-center justify-center relative overflow-hidden cursor-pointer"
                  >
                    {draftPrefs.socialImage ? (
                      <img
                        src={draftPrefs.socialImage}
                        alt="Social preview"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="text-center px-3 space-y-1">
                        <ImageIcon className="w-5 h-5 text-[#616161] mx-auto" />
                        <div className="text-xs font-semibold text-[#1a1a1a]">Add image</div>
                        <div className="text-[11px] text-[#616161]">Recommended: 1200 × 628 px</div>
                      </div>
                    )}
                  </button>
                  <div className="p-3 border-t border-[#efefef]">
                    <div className="text-[10px] uppercase tracking-wider text-[#616161]">
                      {primaryDomain}
                    </div>
                    <div className="text-xs font-semibold text-[#1a1a1a] truncate mt-0.5">
                      {draftPrefs.seoTitle || primaryDomain}
                    </div>
                    <div className="text-[11px] text-[#616161] truncate">
                      {settings.storeName || 'Blizzet'}
                    </div>
                  </div>
                </div>
              </div>

              {/* SEO Form */}
              <div className="md:col-span-7 space-y-4 text-xs">
                <div>
                  <label className="block font-medium text-[#1a1a1a] mb-1">Home page title</label>
                  <input
                    type="text"
                    maxLength={70}
                    value={draftPrefs.seoTitle || ''}
                    onChange={(e) => setDraftPrefs((prev) => ({ ...prev, seoTitle: e.target.value }))}
                    placeholder={primaryDomain}
                    className="w-full h-9 px-3 border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a]"
                  />
                  <div className="text-[11px] text-[#616161] mt-1">
                    {(draftPrefs.seoTitle || '').length} of 70 characters used
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-[#1a1a1a] mb-1">Meta description</label>
                  <textarea
                    rows={4}
                    maxLength={320}
                    value={draftPrefs.seoDescription || ''}
                    onChange={(e) =>
                      setDraftPrefs((prev) => ({ ...prev, seoDescription: e.target.value }))
                    }
                    placeholder="Enter a description to be shown on search engines like Google"
                    className="w-full p-3 border border-[#d4d4d4] rounded-lg resize-none focus:outline-none focus:border-[#1a1a1a]"
                  />
                  <div className="text-[11px] text-[#616161] mt-1">
                    {(draftPrefs.seoDescription || '').length} of 320 characters used
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[#efefef] flex items-center justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-[#4a4a4a] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[13px] font-semibold text-[#1a1a1a]">
                    Automatic hreflang tags
                  </div>
                  <p className="text-xs text-[#616161]">
                    Adds hreflang tags to your store HTML so search engines can show buyers the right region or language version
                  </p>
                </div>
              </div>
              <Toggle
                checked={draftPrefs.autoHreflang}
                label="Automatic hreflang tags"
                onChange={(val) => setDraftPrefs((prev) => ({ ...prev, autoHreflang: val }))}
              />
            </div>
          </div>
        </section>

        {/* Automatic redirection */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-[#1a1a1a]">Automatic redirection</h2>
          <div className="bg-white border border-[#e3e3e3] rounded-xl divide-y divide-[#efefef]">
            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-[#4a4a4a] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[13px] font-semibold text-[#1a1a1a]">Country/region</div>
                  <p className="text-xs text-[#616161]">
                    Displays the storefront that matches a visitor's location
                  </p>
                </div>
              </div>
              <Toggle
                checked={draftPrefs.autoRedirectRegion}
                label="Country/region redirection"
                onChange={(val) => setDraftPrefs((prev) => ({ ...prev, autoRedirectRegion: val }))}
              />
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <Languages className="w-4 h-4 text-[#4a4a4a] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[13px] font-semibold text-[#1a1a1a]">Language</div>
                  <p className="text-xs text-[#616161]">
                    Displays the language that matches a visitor's browser preferences
                  </p>
                </div>
              </div>
              <Toggle
                checked={draftPrefs.autoRedirectLanguage}
                label="Language redirection"
                onChange={(val) =>
                  setDraftPrefs((prev) => ({ ...prev, autoRedirectLanguage: val }))
                }
              />
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ==================== DISCOUNTS TABLE (Matches Shopify Discounts Screenshot) ====================
  if (mode === 'discounts') {
    const q = discountSearch.trim().toLowerCase();
    const combinedRows = [
      ...draftBundles.map((b, idx) => ({
        kind: 'bundle' as const,
        idx,
        key: b.id,
        title: b.title,
        subtitle: b.rule || `Buy ${b.buyQty} items, get ${b.freeQty} items free`,
        active: b.active !== false,
        method: 'Automatic',
        eligibility: 'All customers',
        type: 'Buy X get Y',
        used: b.usedCount || 0
      })),
      ...draftPromos.map((p, idx) => ({
        kind: 'promo' as const,
        idx,
        key: `${p.code}-${idx}`,
        title: p.code,
        subtitle: p.description || `${p.discountPercent || 0}% off`,
        active: p.active !== false,
        method: 'Code',
        eligibility: 'All customers',
        type: p.freeShipping && !p.discountPercent ? 'Free shipping' : 'Percentage',
        used: p.usedCount || 0
      }))
    ].filter((r) => (q ? `${r.title} ${r.subtitle} ${r.method} ${r.type}`.toLowerCase().includes(q) : true));

    const handleToggleDiscount = (row: (typeof combinedRows)[number]) => {
      if (row.kind === 'bundle') {
        const nextBundles = draftBundles.map((x, i) =>
          i === row.idx ? { ...x, active: !(x.active !== false) } : x
        );
        setDraftBundles(nextBundles);
        void saveMarketing({ autoBundles: nextBundles });
      } else {
        const nextPromos = draftPromos.map((x, i) =>
          i === row.idx ? { ...x, active: !(x.active !== false) } : x
        );
        setDraftPromos(nextPromos);
        void saveMarketing({ promos: nextPromos });
      }
    };

    const handleDeleteDiscount = (row: (typeof combinedRows)[number]) => {
      if (row.kind === 'bundle') {
        const nextBundles = draftBundles.filter((_, i) => i !== row.idx);
        setDraftBundles(nextBundles);
        void saveMarketing({ autoBundles: nextBundles });
      } else {
        const nextPromos = draftPromos.filter((_, i) => i !== row.idx);
        setDraftPromos(nextPromos);
        void saveMarketing({ promos: nextPromos });
      }
    };

    const handleAddDiscount = () => {
      if (createDiscountKind === 'auto_bundle') {
        const title =
          newBundleTitle.trim().toUpperCase() || `BUY ${newBundleBuy} GET ${newBundleFree} FREE`;
        const nextBundles: AutoBundleOffer[] = [
          ...draftBundles,
          {
            id: `bundle-${Date.now()}`,
            title,
            rule: `Buy ${newBundleBuy} items, get ${newBundleFree} item${newBundleFree === 1 ? '' : 's'} free`,
            buyQty: newBundleBuy,
            freeQty: newBundleFree,
            active: true,
            usedCount: 0
          }
        ];
        setDraftBundles(nextBundles);
        setNewBundleTitle('');
        setShowCreateDiscount(false);
        void saveMarketing({ autoBundles: nextBundles });
      } else {
        if (newCode.trim().length < 3) return;
        const nextPromos: PromoCodeConfig[] = [
          ...draftPromos,
          {
            code: newCode.trim().toUpperCase(),
            discountPercent: newPercent,
            freeShipping: newFreeShip,
            description: newDesc.trim() || `${newPercent}% off order`,
            active: true,
            usedCount: 0
          }
        ];
        setDraftPromos(nextPromos);
        setNewCode('');
        setNewDesc('');
        setShowCreateDiscount(false);
        void saveMarketing({ promos: nextPromos });
      }
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-[#1a1a1a]">Discounts</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportDiscountsCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d4d4d4] hover:bg-[#f5f5f5] text-xs font-semibold text-[#1a1a1a] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateDiscount((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Discount</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
            {feedback}
          </div>
        )}

        {showCreateDiscount && (
          <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreateDiscountKind('auto_bundle')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  createDiscountKind === 'auto_bundle'
                    ? 'bg-[#1a1a1a] text-white'
                    : 'bg-[#f3f4f6] text-[#4a4a4a]'
                }`}
              >
                Automatic (Buy X get Y)
              </button>
              <button
                type="button"
                onClick={() => setCreateDiscountKind('code')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  createDiscountKind === 'code'
                    ? 'bg-[#1a1a1a] text-white'
                    : 'bg-[#f3f4f6] text-[#4a4a4a]'
                }`}
              >
                Promo Code
              </button>
            </div>

            {createDiscountKind === 'auto_bundle' ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newBundleTitle}
                  onChange={(e) => setNewBundleTitle(e.target.value)}
                  placeholder="Title (e.g. BUY 2 GET 1 FREE)"
                  className="h-9 px-3 border border-[#d4d4d4] rounded-lg flex-1 min-w-[200px]"
                />
                <label className="flex items-center gap-1.5">
                  Buy
                  <input
                    type="number"
                    min={1}
                    value={newBundleBuy}
                    onChange={(e) => setNewBundleBuy(Math.max(1, Number(e.target.value)))}
                    className="w-14 h-9 px-2 border border-[#d4d4d4] rounded-lg font-mono text-center"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  Free
                  <input
                    type="number"
                    min={1}
                    value={newBundleFree}
                    onChange={(e) => setNewBundleFree(Math.max(1, Number(e.target.value)))}
                    className="w-14 h-9 px-2 border border-[#d4d4d4] rounded-lg font-mono text-center"
                  />
                </label>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                  placeholder="CODE (e.g. KIDS25)"
                  className="h-9 px-3 border border-[#d4d4d4] rounded-lg font-mono w-40"
                />
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={newPercent}
                  onChange={(e) => setNewPercent(Number(e.target.value))}
                  className="h-9 px-2 border border-[#d4d4d4] rounded-lg font-mono w-16"
                />
                <span className="text-[#616161]">% off</span>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Description"
                  className="h-9 px-3 border border-[#d4d4d4] rounded-lg flex-1 min-w-[160px]"
                />
                <label className="flex items-center gap-1.5 px-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newFreeShip}
                    onChange={(e) => setNewFreeShip(e.target.checked)}
                    className="accent-[#1a1a1a]"
                  />
                  <span>Free Shipping</span>
                </label>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={handleAddDiscount}
                className="px-4 py-2 rounded-lg bg-[#1a1a1a] text-white font-semibold cursor-pointer"
              >
                {isSaving ? 'Saving...' : 'Create & activate'}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateDiscount(false)}
                className="px-3.5 py-2 rounded-lg border border-[#d4d4d4] font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
          <div className="p-2.5 border-b border-[#e3e3e3] flex items-center gap-2">
            <span className="px-2 py-1 text-xs font-semibold text-[#1a1a1a]">All</span>
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={discountSearch}
                onChange={(e) => setDiscountSearch(e.target.value)}
                placeholder="Search and filter"
                className="w-full h-8 pl-8 pr-3 text-xs border border-transparent rounded-lg bg-[#f6f6f7] focus:bg-white focus:border-[#d4d4d4] focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e3e3e3] bg-[#fafafa] text-[12px] font-medium text-[#616161]">
                  <th className="py-2.5 px-4 w-8"><input type="checkbox" disabled className="rounded" /></th>
                  <th className="py-2.5 px-3">Title</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Eligibility</th>
                  <th className="py-2.5 px-3">Rollouts</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Combinations</th>
                  <th className="py-2.5 px-3 text-right">Used</th>
                  <th className="py-2.5 px-3 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efefef] text-[12.5px]">
                {combinedRows.map((row) => (
                  <tr key={row.key} className="hover:bg-[#fafafa] transition-colors">
                    <td className="py-3 px-4"><input type="checkbox" className="rounded border-[#d4d4d4]" /></td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#1a1a1a]">{row.title}</div>
                      <div className="text-[11.5px] text-[#616161] mt-0.5">{row.subtitle}</div>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => handleToggleDiscount(row)}
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                          row.active
                            ? 'bg-[#bbf7d0] text-[#14532d]'
                            : 'bg-[#e5e7eb] text-[#4b5563]'
                        }`}
                        title="Click to toggle Active / Inactive"
                      >
                        {row.active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-[#303030]">{row.method}</td>
                    <td className="py-3 px-3 text-[#303030]">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#616161]" />
                        {row.eligibility}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#616161]">
                      <Rocket className="w-3.5 h-3.5" />
                    </td>
                    <td className="py-3 px-3 text-[#303030]">
                      <span className="inline-flex items-center gap-1.5">
                        {row.type === 'Buy X get Y' ? (
                          <Tag className="w-3.5 h-3.5 text-[#616161]" />
                        ) : row.type === 'Free shipping' ? (
                          <Truck className="w-3.5 h-3.5 text-[#616161]" />
                        ) : (
                          <Percent className="w-3.5 h-3.5 text-[#616161]" />
                        )}
                        {row.type}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1.5 text-[#9ca3af]">
                        <Tag className="w-3.5 h-3.5" />
                        <Percent className="w-3.5 h-3.5" />
                        <Truck className="w-3.5 h-3.5" />
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#1a1a1a]">
                      {row.used}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteDiscount(row)}
                        className="p-1.5 rounded hover:bg-[#fef2f2] text-[#b91c1c] cursor-pointer"
                        title="Delete discount"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {combinedRows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-xs text-[#616161]">
                      No discounts match your search. Click "+ Discount" to create a bundle or promo code.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==================== ESSENTIAL COUNTDOWN APP & ANNOUNCEMENT BAR ====================
  if (mode === 'countdown') {
    return (
      <div className="space-y-5 max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Timer className="w-5 h-5 text-[#1a1a1a]" />
            <h1 className="text-xl font-semibold text-[#1a1a1a]">
              Essential Countdown & Top Promo Bar
            </h1>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => saveMarketing()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save countdown & promo bar'}</span>
          </button>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
            {feedback}
          </div>
        )}

        <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#1a1a1a]">Summer Sale Countdown Bar</h3>
              <p className="text-xs text-[#616161]">
                Synced timer displayed below the Hero Banner and on Product Detail Pages.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={draftCountdown.enabled}
                onChange={(e) =>
                  setDraftCountdown({ ...draftCountdown, enabled: e.target.checked })
                }
                className="accent-[#1a1a1a] w-4 h-4"
              />
              <span>Enabled</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-medium text-[#616161] mb-1">Sale Title</label>
              <input
                type="text"
                value={draftCountdown.title}
                onChange={(e) =>
                  setDraftCountdown({ ...draftCountdown, title: e.target.value })
                }
                className="w-full h-9 px-3 border border-[#d4d4d4] rounded-lg font-semibold"
              />
            </div>
            <div>
              <label className="block font-medium text-[#616161] mb-1">Loop Duration (Minutes)</label>
              <input
                type="number"
                min={1}
                max={180}
                value={draftCountdown.durationMinutes}
                onChange={(e) =>
                  setDraftCountdown({
                    ...draftCountdown,
                    durationMinutes: Math.max(1, Number(e.target.value))
                  })
                }
                className="w-full h-9 px-3 border border-[#d4d4d4] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#616161] mb-1">Desktop Offers Line</label>
              <input
                type="text"
                value={draftCountdown.badgeText}
                onChange={(e) =>
                  setDraftCountdown({ ...draftCountdown, badgeText: e.target.value })
                }
                className="w-full h-9 px-3 border border-[#d4d4d4] rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Announcement Bar Ticker Editor */}
        <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#1a1a1a]">Top Announcement Marquee Bar</h3>
              <p className="text-xs text-[#616161]">
                Scrolling bar shown above the store header.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                className="accent-[#1a1a1a] w-4 h-4"
              />
              <span>Show Top Bar</span>
            </label>
          </div>

          <div className="space-y-2">
            {draftPromoBar.map((item, idx) => (
              <div key={item.id} className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={item.active !== false}
                  onChange={(e) =>
                    setDraftPromoBar((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, active: e.target.checked } : x))
                    )
                  }
                  className="accent-[#1a1a1a]"
                />
                <input
                  type="text"
                  value={item.icon}
                  onChange={(e) =>
                    setDraftPromoBar((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, icon: e.target.value } : x))
                    )
                  }
                  className="w-12 h-8 px-2 text-center border border-[#d4d4d4] rounded"
                />
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) =>
                    setDraftPromoBar((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x))
                    )
                  }
                  className="flex-1 min-w-[200px] h-8 px-2.5 border border-[#d4d4d4] rounded"
                />
                <label className="flex items-center gap-1 text-[#616161]">
                  <input
                    type="checkbox"
                    checked={item.highlight}
                    onChange={(e) =>
                      setDraftPromoBar((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, highlight: e.target.checked } : x))
                      )
                    }
                    className="accent-[#1a1a1a]"
                  />
                  <span>Highlight</span>
                </label>
                <button
                  type="button"
                  onClick={() => setDraftPromoBar((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1.5 rounded hover:bg-[#fef2f2] text-[#b91c1c] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setDraftPromoBar([
                ...draftPromoBar,
                { id: `pb-${Date.now()}`, icon: '✨', text: 'New Store Offer', highlight: true, active: true }
              ])
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d4d4d4] text-xs font-semibold hover:bg-[#f7f7f7] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add ticker item</span>
          </button>
        </div>
      </div>
    );
  }

  // ==================== ONLINE STORE (BANNERS & THEME) ====================
  return (
    <div className="space-y-5 max-w-5xl">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleBannerUpload}
        className="hidden"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Store className="w-5 h-5 text-[#1a1a1a]" />
          <h1 className="text-xl font-semibold text-[#1a1a1a]">Online Store · Hero Banners</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onViewStore}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View your store</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setDraftBanners([
                ...draftBanners,
                {
                  id: `banner-${Date.now()}`,
                  image: '/assets/aistudio/ChatGPT_Image_Sep_11_2026_02_52_36_PM__1__60422034.webp',
                  mobileImage: '/assets/aistudio/ChatGPT_Image_Sep_11_2026_02_52_36_PM__1__60422034.webp',
                  title: 'Blizzet Winter Wear',
                  subtitle: 'Jackets, Thermals & Zero Degree Clothing',
                  tag: 'Winter Wear',
                  actionText: 'Shop For Men',
                  enabled: true
                }
              ])
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d4d4d4] bg-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add banner</span>
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={saveBanners}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Publishing...' : 'Publish banners'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
          {feedback}
        </div>
      )}

      <div className="space-y-4">
        {draftBanners.map((banner, idx) => (
          <div
            key={banner.id}
            className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono font-bold text-[#616161]">
                  Slide #{idx + 1}
                </span>
                <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={banner.enabled !== false}
                    onChange={(e) =>
                      setDraftBanners((prev) =>
                        prev.map((b, i) => (i === idx ? { ...b, enabled: e.target.checked } : b))
                      )
                    }
                    className="accent-[#1a1a1a]"
                  />
                  <span>Visible</span>
                </label>
              </div>
              {draftBanners.length > 1 && (
                <button
                  type="button"
                  onClick={() => setDraftBanners((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-xs text-[#b91c1c] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove slide</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Desktop 1433x672 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-[#303030]">
                  <span>Desktop Banner (16:9 / 1433×672)</span>
                  <button
                    type="button"
                    onClick={() => {
                      uploadTargetRef.current = { index: idx, field: 'image' };
                      fileInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1 text-[#1a1a1a] underline cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload</span>
                  </button>
                </div>
                <div className="aspect-[1433/672] rounded-lg overflow-hidden border border-[#e3e3e3] bg-[#f5f5f5]">
                  <img
                    src={banner.image}
                    alt={banner.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <input
                  type="text"
                  value={banner.image}
                  onChange={(e) =>
                    setDraftBanners((prev) =>
                      prev.map((b, i) => (i === idx ? { ...b, image: e.target.value } : b))
                    )
                  }
                  className="w-full h-8 px-2.5 text-xs font-mono border border-[#d4d4d4] rounded-lg"
                />
              </div>

              {/* Mobile 500x600 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-[#303030]">
                  <span>Mobile Banner (500×600)</span>
                  <button
                    type="button"
                    onClick={() => {
                      uploadTargetRef.current = { index: idx, field: 'mobileImage' };
                      fileInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1 text-[#1a1a1a] underline cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload</span>
                  </button>
                </div>
                <div className="aspect-[5/6] max-h-44 rounded-lg overflow-hidden border border-[#e3e3e3] bg-[#f5f5f5] mx-auto">
                  <img
                    src={banner.mobileImage || banner.image}
                    alt={`${banner.title} mobile`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <input
                  type="text"
                  value={banner.mobileImage || ''}
                  onChange={(e) =>
                    setDraftBanners((prev) =>
                      prev.map((b, i) => (i === idx ? { ...b, mobileImage: e.target.value } : b))
                    )
                  }
                  placeholder="Optional 500×600 mobile image path"
                  className="w-full h-8 px-2.5 text-xs font-mono border border-[#d4d4d4] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-[#efefef]">
              <div>
                <label className="block font-medium text-[#616161] mb-1">Banner Alt Title</label>
                <input
                  type="text"
                  value={banner.title}
                  onChange={(e) =>
                    setDraftBanners((prev) =>
                      prev.map((b, i) => (i === idx ? { ...b, title: e.target.value } : b))
                    )
                  }
                  className="w-full h-8 px-2.5 border border-[#d4d4d4] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#616161] mb-1">Target Category</label>
                <select
                  value={banner.categoryTarget || ''}
                  onChange={(e) =>
                    setDraftBanners((prev) =>
                      prev.map((b, i) =>
                        i === idx ? { ...b, categoryTarget: e.target.value || undefined } : b
                      )
                    )
                  }
                  className="w-full h-8 px-2.5 border border-[#d4d4d4] rounded-lg bg-white"
                >
                  <option value="">All Categories</option>
                  <option value="sets">Sets & Co-ords</option>
                  <option value="tees">Tees</option>
                  <option value="rompers">Baby Rompers</option>
                  <option value="dresses">Girls Dresses</option>
                  <option value="overalls">Dungarees</option>
                  <option value="knitwear">Knitwear</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#616161] mb-1">Target Gender</label>
                <select
                  value={banner.genderTarget || ''}
                  onChange={(e) =>
                    setDraftBanners((prev) =>
                      prev.map((b, i) =>
                        i === idx ? { ...b, genderTarget: e.target.value || undefined } : b
                      )
                    )
                  }
                  className="w-full h-8 px-2.5 border border-[#d4d4d4] rounded-lg bg-white"
                >
                  <option value="">All</option>
                  <option value="boys">Boys</option>
                  <option value="girls">Girls</option>
                  <option value="unisex">Unisex</option>
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
