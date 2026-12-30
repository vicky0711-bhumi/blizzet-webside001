import React, { useState } from 'react';
import {
  Activity,
  Plus,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  Send,
  RefreshCw,
  ShieldCheck,
  Globe,
  HelpCircle
} from 'lucide-react';
import type {
  FacebookPixelConfig,
  GooglePixelConfig,
  PixelEventLogEntry,
  PixelPageMode,
  StorePageType
} from '../../types';

interface PixelsPayload {
  facebook: FacebookPixelConfig[];
  google: GooglePixelConfig[];
  logs: PixelEventLogEntry[];
}

interface AdminPixelsViewProps {
  pixels: PixelsPayload;
  authToken: string;
  onPixelsChanged: (next: PixelsPayload) => void;
}

const STORE_PAGE_OPTIONS: Array<{ id: StorePageType; label: string; hint: string }> = [
  { id: 'home', label: 'Home & Catalog', hint: 'Homepage, collections & search' },
  { id: 'product', label: 'Product Page', hint: 'Product detail & ViewContent' },
  { id: 'cart', label: 'Cart Drawer', hint: 'Shopping bag & AddToCart' },
  { id: 'checkout', label: 'Checkout Page', hint: 'Address, shipping & Cashfree pay' },
  { id: 'thank_you', label: 'Thank You Page', hint: 'Order confirmed & Purchase' }
];

const PAGE_LABELS: Record<StorePageType, string> = {
  home: 'Home',
  product: 'Product',
  cart: 'Cart',
  checkout: 'Checkout',
  thank_you: 'Thank You'
};

export const AdminPixelsView: React.FC<AdminPixelsViewProps> = ({
  pixels,
  authToken,
  onPixelsChanged
}) => {
  const [activeTab, setActiveTab] = useState<'facebook' | 'google' | 'logs'>('facebook');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshingLogs, setRefreshingLogs] = useState(false);

  // Facebook Pixel Form State
  const [fbFormOpen, setFbFormOpen] = useState(false);
  const [editingFbId, setEditingFbId] = useState<string | null>(null);
  const [fbPixelId, setFbPixelId] = useState('');
  const [fbName, setFbName] = useState('');
  const [fbEnabled, setFbEnabled] = useState(true);
  const [fbTrackingPages, setFbTrackingPages] = useState<PixelPageMode>('all');
  const [fbSelectedPages, setFbSelectedPages] = useState<StorePageType[]>(['home', 'product', 'checkout', 'thank_you']);
  const [fbExcludedPages, setFbExcludedPages] = useState<StorePageType[]>([]);
  const [fbCapiEnabled, setFbCapiEnabled] = useState(true);
  const [fbAccessToken, setFbAccessToken] = useState('');
  const [fbHasSavedToken, setFbHasSavedToken] = useState(false);
  const [fbSavedTokenMask, setFbSavedTokenMask] = useState('');
  const [fbTestEventCode, setFbTestEventCode] = useState('');
  const [savingFb, setSavingFb] = useState(false);

  // Google Pixel Form State
  const [googleFormOpen, setGoogleFormOpen] = useState(false);
  const [editingGoogleId, setEditingGoogleId] = useState<string | null>(null);
  const [googleType, setGoogleType] = useState<'ga4' | 'google_ads'>('ga4');
  const [googleName, setGoogleName] = useState('');
  const [googleMeasurementId, setGoogleMeasurementId] = useState('');
  const [googleConversionLabel, setGoogleConversionLabel] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState(true);
  const [googleTrackingPages, setGoogleTrackingPages] = useState<PixelPageMode>('all');
  const [googleSelectedPages, setGoogleSelectedPages] = useState<StorePageType[]>(['home', 'product', 'checkout', 'thank_you']);
  const [googleExcludedPages, setGoogleExcludedPages] = useState<StorePageType[]>([]);
  const [googleEnhancedConversions, setGoogleEnhancedConversions] = useState(true);
  const [googleServerTracking, setGoogleServerTracking] = useState(false);
  const [googleApiSecret, setGoogleApiSecret] = useState('');
  const [googleHasSavedSecret, setGoogleHasSavedSecret] = useState(false);
  const [googleSavedSecretMask, setGoogleSavedSecretMask] = useState('');
  const [savingGoogle, setSavingGoogle] = useState(false);

  const fbList = pixels.facebook || [];
  const googleList = pixels.google || [];
  const logs = pixels.logs || [];

  const resetFbForm = () => {
    setEditingFbId(null);
    setFbPixelId('');
    setFbName('');
    setFbEnabled(true);
    setFbTrackingPages('all');
    setFbSelectedPages(['home', 'product', 'checkout', 'thank_you']);
    setFbExcludedPages([]);
    setFbCapiEnabled(true);
    setFbAccessToken('');
    setFbHasSavedToken(false);
    setFbSavedTokenMask('');
    setFbTestEventCode('');
  };

  const openAddFbForm = () => {
    resetFbForm();
    setFbFormOpen(true);
    setStatusMsg(null);
  };

  const openEditFbForm = (px: FacebookPixelConfig) => {
    setEditingFbId(px.id);
    setFbPixelId(px.pixelId);
    setFbName(px.name);
    setFbEnabled(px.enabled);
    setFbTrackingPages(px.trackingPages);
    setFbSelectedPages(px.selectedPages || []);
    setFbExcludedPages(px.excludedPages || []);
    setFbCapiEnabled(px.capiEnabled);
    setFbAccessToken('');
    setFbHasSavedToken(Boolean(px.hasAccessToken));
    setFbSavedTokenMask(px.capiAccessTokenMasked || '');
    setFbTestEventCode(px.testEventCode || '');
    setFbFormOpen(true);
    setStatusMsg(null);
  };

  const resetGoogleForm = () => {
    setEditingGoogleId(null);
    setGoogleType('ga4');
    setGoogleName('');
    setGoogleMeasurementId('');
    setGoogleConversionLabel('');
    setGoogleEnabled(true);
    setGoogleTrackingPages('all');
    setGoogleSelectedPages(['home', 'product', 'checkout', 'thank_you']);
    setGoogleExcludedPages([]);
    setGoogleEnhancedConversions(true);
    setGoogleServerTracking(false);
    setGoogleApiSecret('');
    setGoogleHasSavedSecret(false);
    setGoogleSavedSecretMask('');
  };

  const openAddGoogleForm = () => {
    resetGoogleForm();
    setGoogleFormOpen(true);
    setStatusMsg(null);
  };

  const openEditGoogleForm = (gpx: GooglePixelConfig) => {
    setEditingGoogleId(gpx.id);
    setGoogleType(gpx.pixelType);
    setGoogleName(gpx.name);
    setGoogleMeasurementId(gpx.measurementId);
    setGoogleConversionLabel(gpx.conversionLabel || '');
    setGoogleEnabled(gpx.enabled);
    setGoogleTrackingPages(gpx.trackingPages);
    setGoogleSelectedPages(gpx.selectedPages || []);
    setGoogleExcludedPages(gpx.excludedPages || []);
    setGoogleEnhancedConversions(gpx.enhancedConversions);
    setGoogleServerTracking(gpx.serverTrackingEnabled);
    setGoogleApiSecret('');
    setGoogleHasSavedSecret(Boolean(gpx.hasApiSecret));
    setGoogleSavedSecretMask(gpx.ga4ApiSecretMasked || '');
    setGoogleFormOpen(true);
    setStatusMsg(null);
  };

  const togglePageInList = (
    list: StorePageType[],
    setList: React.Dispatch<React.SetStateAction<StorePageType[]>>,
    page: StorePageType
  ) => {
    if (list.includes(page)) {
      setList(list.filter((p) => p !== page));
    } else {
      setList([...list, page]);
    }
  };

  const handleSaveFb = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const cleanId = fbPixelId.replace(/\s+/g, '');
    if (!/^\d{5,24}$/.test(cleanId)) {
      setStatusMsg({ type: 'err', text: 'Enter a valid numeric Facebook Pixel ID (5–24 digits).' });
      return;
    }
    if (!fbName.trim()) {
      setStatusMsg({ type: 'err', text: 'Pixel name is required.' });
      return;
    }

    setSavingFb(true);
    try {
      const url = editingFbId
        ? `/api/admin/pixels/facebook/${encodeURIComponent(editingFbId)}`
        : '/api/admin/pixels/facebook';
      const method = editingFbId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          pixelId: cleanId,
          name: fbName.trim(),
          enabled: fbEnabled,
          trackingPages: fbTrackingPages,
          selectedPages: fbSelectedPages,
          excludedPages: fbExcludedPages,
          capiEnabled: fbCapiEnabled,
          capiAccessToken: fbAccessToken.trim() || undefined,
          testEventCode: fbTestEventCode.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'Could not save Facebook pixel.' });
        return;
      }
      onPixelsChanged(data as PixelsPayload);
      setFbFormOpen(false);
      resetFbForm();
      setStatusMsg({
        type: 'ok',
        text: editingFbId
          ? 'Facebook Pixel & CAPI settings updated.'
          : 'Facebook Pixel added and synced live to storefront.'
      });
    } finally {
      setSavingFb(false);
    }
  };

  const handleToggleFbEnabled = async (px: FacebookPixelConfig) => {
    setBusyId(px.id);
    try {
      const res = await fetch(`/api/admin/pixels/facebook/${encodeURIComponent(px.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ enabled: !px.enabled })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onPixelsChanged(data as PixelsPayload);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFb = async (px: FacebookPixelConfig) => {
    setBusyId(px.id);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/pixels/facebook/${encodeURIComponent(px.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onPixelsChanged(data as PixelsPayload);
        setStatusMsg({ type: 'ok', text: `Removed Facebook Pixel "${px.name}".` });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const cleanId = googleMeasurementId.trim().toUpperCase();
    if (!/^(G-[A-Z0-9]{6,20}|AW-\d{6,20})$/.test(cleanId)) {
      setStatusMsg({
        type: 'err',
        text: 'Enter a valid Google ID (e.g., G-XXXXXXXXXX for GA4 or AW-123456789 for Google Ads).'
      });
      return;
    }
    if (!googleName.trim()) {
      setStatusMsg({ type: 'err', text: 'Google Pixel name is required.' });
      return;
    }

    setSavingGoogle(true);
    try {
      const url = editingGoogleId
        ? `/api/admin/pixels/google/${encodeURIComponent(editingGoogleId)}`
        : '/api/admin/pixels/google';
      const method = editingGoogleId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          pixelType: cleanId.startsWith('AW-') ? 'google_ads' : googleType,
          name: googleName.trim(),
          measurementId: cleanId,
          conversionLabel: googleConversionLabel.trim(),
          enabled: googleEnabled,
          trackingPages: googleTrackingPages,
          selectedPages: googleSelectedPages,
          excludedPages: googleExcludedPages,
          enhancedConversions: googleEnhancedConversions,
          serverTrackingEnabled: googleServerTracking,
          ga4ApiSecret: googleApiSecret.trim() || undefined
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'Could not save Google pixel.' });
        return;
      }
      onPixelsChanged(data as PixelsPayload);
      setGoogleFormOpen(false);
      resetGoogleForm();
      setStatusMsg({
        type: 'ok',
        text: editingGoogleId
          ? 'Google Pixel settings updated.'
          : 'Google Pixel added and synced live to storefront.'
      });
    } finally {
      setSavingGoogle(false);
    }
  };

  const handleToggleGoogleEnabled = async (gpx: GooglePixelConfig) => {
    setBusyId(gpx.id);
    try {
      const res = await fetch(`/api/admin/pixels/google/${encodeURIComponent(gpx.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ enabled: !gpx.enabled })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onPixelsChanged(data as PixelsPayload);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteGoogle = async (gpx: GooglePixelConfig) => {
    setBusyId(gpx.id);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/pixels/google/${encodeURIComponent(gpx.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onPixelsChanged(data as PixelsPayload);
        setStatusMsg({ type: 'ok', text: `Removed Google Pixel "${gpx.name}".` });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSendTestEvent = async (platform: 'facebook' | 'google', id: string) => {
    setBusyId(`test_${id}`);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/pixels/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ platform, id })
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.logs)) {
        onPixelsChanged({ ...pixels, logs: data.logs });
      }
      if (!res.ok || !data.ok) {
        setStatusMsg({
          type: 'err',
          text: data.error || data.message || 'Server-side test event failed.'
        });
        return;
      }
      setStatusMsg({
        type: 'ok',
        text: `Test event delivered (${data.message || 'OK'}). Check Event Logs tab or Meta Events Manager.`
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRefreshLogs = async () => {
    setRefreshingLogs(true);
    try {
      const res = await fetch('/api/admin/pixels', {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        onPixelsChanged(data as PixelsPayload);
      }
    } finally {
      setRefreshingLogs(false);
    }
  };

  const describePageRule = (
    mode: PixelPageMode,
    selected: StorePageType[],
    excluded: StorePageType[]
  ) => {
    if (mode === 'all') return 'All pages';
    if (mode === 'selected') {
      return selected.length > 0
        ? `Only: ${selected.map((p) => PAGE_LABELS[p] || p).join(', ')}`
        : 'Selected pages (none)';
    }
    return excluded.length > 0
      ? `Exclude: ${excluded.map((p) => PAGE_LABELS[p] || p).join(', ')}`
      : 'All pages (0 excluded)';
  };

  const totalEnabled =
    fbList.filter((p) => p.enabled).length + googleList.filter((g) => g.enabled).length;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-[#1a1a1a]">
              Facebook Pixel &amp; CAPI + Google Pixel
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#166534] text-[11px] font-semibold">
              {totalEnabled} active
            </span>
          </div>
          <p className="text-xs text-[#616161] mt-0.5">
            Add unlimited Meta &amp; Google pixels with shared event_id deduplication and Cashfree server-verified Purchase tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'facebook' && !fbFormOpen && (
            <button
              type="button"
              onClick={openAddFbForm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Facebook pixel</span>
            </button>
          )}
          {activeTab === 'google' && !googleFormOpen && (
            <button
              type="button"
              onClick={openAddGoogleForm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Google pixel</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[#e3e3e3]">
        <button
          type="button"
          onClick={() => {
            setActiveTab('facebook');
            setGoogleFormOpen(false);
          }}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'facebook'
              ? 'border-[#1a1a1a] text-[#1a1a1a]'
              : 'border-transparent text-[#616161] hover:text-[#1a1a1a]'
          }`}
        >
          Facebook Pixel &amp; CAPI ({fbList.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('google');
            setFbFormOpen(false);
          }}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'google'
              ? 'border-[#1a1a1a] text-[#1a1a1a]'
              : 'border-transparent text-[#616161] hover:text-[#1a1a1a]'
          }`}
        >
          Google Pixels · GA4 &amp; Ads ({googleList.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('logs');
            setFbFormOpen(false);
            setGoogleFormOpen(false);
          }}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'logs'
              ? 'border-[#1a1a1a] text-[#1a1a1a]'
              : 'border-transparent text-[#616161] hover:text-[#1a1a1a]'
          }`}
        >
          Server Event Logs ({logs.length})
        </button>
      </div>

      {/* Feedback Banner */}
      {statusMsg && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            statusMsg.type === 'ok'
              ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
              : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {statusMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-[11px] font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ==================== TAB 1: FACEBOOK PIXEL & CAPI ==================== */}
      {activeTab === 'facebook' && (
        <>
          {fbFormOpen ? (
            <form onSubmit={handleSaveFb} className="max-w-3xl mx-auto space-y-4">
              {/* Top Form Bar matching Shopify Screenshot */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setFbFormOpen(false);
                    resetFbForm();
                  }}
                  className="inline-flex items-center gap-2 text-base font-bold text-[#1a1a1a] hover:text-[#404040] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{editingFbId ? 'Edit Facebook pixel' : 'Add Facebook pixel'}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFbFormOpen(false);
                      resetFbForm();
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#303030] hover:bg-[#454545] text-white text-xs font-semibold cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="submit"
                    disabled={savingFb}
                    className="px-4 py-1.5 rounded-lg bg-white border border-[#d4d4d4] hover:bg-[#f7f7f7] text-[#1a1a1a] text-xs font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    {savingFb ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>

              {/* Card 1: Pixel Identity & Page Targeting */}
              <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 space-y-4 shadow-2xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                      Pixel ID <span className="text-[#dc2626]">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={fbPixelId}
                      onChange={(e) => setFbPixelId(e.target.value.replace(/[^\d]/g, '').slice(0, 24))}
                      placeholder="e.g. 123456789012345"
                      className="w-full h-9 px-3 rounded-lg border border-[#d4d4d4] text-xs font-mono focus:outline-none focus:border-[#1a1a1a]"
                    />
                    <p className="text-[11px] text-[#616161] mt-1">
                      Numeric Dataset / Pixel ID from Meta Events Manager.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                      Active status
                    </label>
                    <label className="h-9 px-3 rounded-lg border border-[#d4d4d4] flex items-center justify-between cursor-pointer">
                      <span className="text-xs font-medium text-[#1a1a1a]">
                        {fbEnabled ? 'Tracking enabled' : 'Paused'}
                      </span>
                      <input
                        type="checkbox"
                        checked={fbEnabled}
                        onChange={(e) => setFbEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#16a34a] cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                    Pixel name <span className="text-[#dc2626]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={255}
                      value={fbName}
                      onChange={(e) => setFbName(e.target.value)}
                      placeholder="Any name will do. This is just so you can manage different pixels easily."
                      className="w-full h-9 pl-3 pr-14 rounded-lg border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#8a8a8a] font-mono">
                      {fbName.length}/255
                    </span>
                  </div>
                </div>

                {/* Tracking on pages */}
                <div className="pt-2 border-t border-[#efefef] space-y-2.5">
                  <div className="text-xs font-semibold text-[#1a1a1a]">Tracking on pages</div>
                  <div className="space-y-2">
                    <label className="flex items-center gap-2.5 text-xs text-[#1a1a1a] cursor-pointer">
                      <input
                        type="radio"
                        name="fb_tracking_pages"
                        checked={fbTrackingPages === 'all'}
                        onChange={() => setFbTrackingPages('all')}
                        className="w-4 h-4 accent-[#1a1a1a] cursor-pointer"
                      />
                      <span>All pages</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-xs text-[#1a1a1a] cursor-pointer">
                      <input
                        type="radio"
                        name="fb_tracking_pages"
                        checked={fbTrackingPages === 'selected'}
                        onChange={() => setFbTrackingPages('selected')}
                        className="w-4 h-4 accent-[#1a1a1a] cursor-pointer"
                      />
                      <span>Selected page</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-xs text-[#1a1a1a] cursor-pointer">
                      <input
                        type="radio"
                        name="fb_tracking_pages"
                        checked={fbTrackingPages === 'excluded'}
                        onChange={() => setFbTrackingPages('excluded')}
                        className="w-4 h-4 accent-[#1a1a1a] cursor-pointer"
                      />
                      <span>Excluded page</span>
                    </label>
                  </div>

                  {fbTrackingPages === 'selected' && (
                    <div className="mt-2 p-3 rounded-xl bg-[#fafafa] border border-[#e5e5e5] grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {STORE_PAGE_OPTIONS.map((pg) => (
                        <label
                          key={pg.id}
                          className="flex items-start gap-2 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={fbSelectedPages.includes(pg.id)}
                            onChange={() =>
                              togglePageInList(fbSelectedPages, setFbSelectedPages, pg.id)
                            }
                            className="mt-0.5 w-3.5 h-3.5 accent-[#1a1a1a]"
                          />
                          <span>
                            <span className="font-semibold text-[#1a1a1a] block">{pg.label}</span>
                            <span className="text-[11px] text-[#616161]">{pg.hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}

                  {fbTrackingPages === 'excluded' && (
                    <div className="mt-2 p-3 rounded-xl bg-[#fafafa] border border-[#e5e5e5] grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {STORE_PAGE_OPTIONS.map((pg) => (
                        <label
                          key={pg.id}
                          className="flex items-start gap-2 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={fbExcludedPages.includes(pg.id)}
                            onChange={() =>
                              togglePageInList(fbExcludedPages, setFbExcludedPages, pg.id)
                            }
                            className="mt-0.5 w-3.5 h-3.5 accent-[#1a1a1a]"
                          />
                          <span>
                            <span className="font-semibold text-[#1a1a1a] block">
                              Exclude {pg.label}
                            </span>
                            <span className="text-[11px] text-[#616161]">{pg.hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Conversions API (solution for iOS 14.5) */}
              <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 space-y-4 shadow-2xs">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={fbCapiEnabled}
                    onClick={() => setFbCapiEnabled(!fbCapiEnabled)}
                    className={`mt-0.5 w-9 h-5 rounded-full transition-colors p-0.5 flex items-center shrink-0 cursor-pointer ${
                      fbCapiEnabled ? 'bg-[#1a1a1a] justify-end' : 'bg-[#d4d4d4] justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
                  </button>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#1a1a1a]">
                        Conversions API (solution for iOS 14.5)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#e0f2fe] text-[#0369a1] text-[10.5px] font-semibold">
                        Recommended
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#616161] mt-1">
                      Enable server-side API to track all customer behavior events bypassing the browser&apos;s limitation, or ad-blockers.
                    </p>
                  </div>
                </div>

                {fbCapiEnabled && (
                  <div className="space-y-4 pt-1">
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1a1a1a] mb-1.5">
                        <span>Access token</span>
                        <span title="Generate in Meta Events Manager -> Settings -> Conversions API -> Generate access token">
                          <HelpCircle className="w-3.5 h-3.5 text-[#8a8a8a]" />
                        </span>
                      </label>
                      <input
                        type="password"
                        value={fbAccessToken}
                        onChange={(e) => setFbAccessToken(e.target.value)}
                        placeholder={
                          fbHasSavedToken
                            ? `Saved: ${fbSavedTokenMask} (leave blank to keep existing)`
                            : 'Paste Conversions API Access Token (EAA...)'
                        }
                        className="w-full h-9 px-3 rounded-lg border border-[#d4d4d4] text-xs font-mono focus:outline-none focus:border-[#1a1a1a]"
                      />
                    </div>

                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1a1a1a] mb-1.5">
                        <span>Test event code</span>
                        <span title="Optional code from Meta Events Manager -> Test Events tab (e.g. TEST12345)">
                          <HelpCircle className="w-3.5 h-3.5 text-[#8a8a8a]" />
                        </span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          maxLength={20}
                          value={fbTestEventCode}
                          onChange={(e) => setFbTestEventCode(e.target.value)}
                          placeholder="e.g. TEST12345"
                          className="w-full h-9 pl-3 pr-12 rounded-lg border border-[#d4d4d4] text-xs font-mono focus:outline-none focus:border-[#1a1a1a]"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#8a8a8a] font-mono">
                          {fbTestEventCode.length}/20
                        </span>
                      </div>
                      <p className="text-[11px] text-[#616161] mt-1">
                        Use this if you need to test the server-side event. Remove it after testing.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Info banner explaining 100% accuracy */}
              <div className="bg-white border border-[#e3e3e3] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#eff6ff] border border-[#bfdbfe] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-[#2563eb]" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#1a1a1a]">
                      100% Accurate Deduplicated Tracking + Multi-Pixel Support
                    </div>
                    <p className="text-[11.5px] text-[#616161] mt-0.5">
                      Every browser <code className="font-mono">fbq(&apos;trackSingle&apos;)</code> event shares the exact <code className="font-mono">event_id</code> with Meta Conversions API. Purchases fire server-side inside Cashfree verification with SHA-256 customer PII, <code className="font-mono">_fbp</code>, and <code className="font-mono">_fbc</code>.
                    </p>
                  </div>
                </div>
              </div>

              {fbList.length === 0 ? (
                <div className="bg-white border border-dashed border-[#d4d4d4] rounded-2xl p-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-full bg-[#f4f4f4] mx-auto flex items-center justify-center">
                    <Activity className="w-5 h-5 text-[#616161]" />
                  </div>
                  <div className="text-sm font-semibold text-[#1a1a1a]">
                    No Facebook Pixels connected yet
                  </div>
                  <p className="text-xs text-[#616161] max-w-md mx-auto">
                    Add one or multiple Meta Pixel IDs and optionally enable Conversions API (CAPI) for iOS 14.5 &amp; ad-blocker proof conversion accuracy.
                  </p>
                  <button
                    type="button"
                    onClick={openAddFbForm}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add your first Facebook pixel</span>
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-[#e3e3e3] rounded-2xl overflow-hidden divide-y divide-[#efefef]">
                  {fbList.map((px) => (
                    <div
                      key={px.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#fafafa]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#1a1a1a]">{px.name}</span>
                          <span className="px-2 py-0.5 rounded bg-[#f4f4f4] text-[#303030] text-[11px] font-mono">
                            ID: {px.pixelId}
                          </span>
                          {px.capiEnabled && px.hasAccessToken ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#166534] text-[10.5px] font-semibold">
                              Browser + CAPI Active
                            </span>
                          ) : px.capiEnabled ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e] text-[10.5px] font-semibold">
                              CAPI Needs Token
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[#f3f4f6] text-[#4b5563] text-[10.5px] font-semibold">
                              Browser Pixel Only
                            </span>
                          )}
                          {px.testEventCode && (
                            <span className="px-2 py-0.5 rounded bg-[#e0f2fe] text-[#0369a1] text-[10.5px] font-mono">
                              Test: {px.testEventCode}
                            </span>
                          )}
                        </div>
                        <div className="text-[11.5px] text-[#616161] flex flex-wrap items-center gap-3">
                          <span>
                            Pages: {describePageRule(px.trackingPages, px.selectedPages, px.excludedPages)}
                          </span>
                          {px.hasAccessToken && (
                            <span className="font-mono text-[11px]">
                              Token: {px.capiAccessTokenMasked}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleFbEnabled(px)}
                          disabled={busyId === px.id}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            px.enabled
                              ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                              : 'bg-[#f4f4f4] border-[#d4d4d4] text-[#616161]'
                          }`}
                        >
                          {px.enabled ? 'Active' : 'Paused'}
                        </button>

                        {px.capiEnabled && px.hasAccessToken && (
                          <button
                            type="button"
                            onClick={() => handleSendTestEvent('facebook', px.id)}
                            disabled={busyId === `test_${px.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f4f4f4] text-[11px] font-semibold text-[#1a1a1a] cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" />
                            <span>{busyId === `test_${px.id}` ? 'Sending...' : 'Test CAPI'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openEditFbForm(px)}
                          className="p-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f4f4f4] text-[#303030] cursor-pointer"
                          title="Edit pixel"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteFb(px)}
                          disabled={busyId === px.id}
                          className="p-1.5 rounded-lg border border-[#fecaca] bg-white hover:bg-[#fef2f2] text-[#dc2626] cursor-pointer"
                          title="Delete pixel"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ==================== TAB 2: GOOGLE PIXELS (GA4 & ADS) ==================== */}
      {activeTab === 'google' && (
        <>
          {googleFormOpen ? (
            <form onSubmit={handleSaveGoogle} className="max-w-3xl mx-auto space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setGoogleFormOpen(false);
                    resetGoogleForm();
                  }}
                  className="inline-flex items-center gap-2 text-base font-bold text-[#1a1a1a] hover:text-[#404040] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{editingGoogleId ? 'Edit Google pixel' : 'Add Google pixel'}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setGoogleFormOpen(false);
                      resetGoogleForm();
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#303030] hover:bg-[#454545] text-white text-xs font-semibold cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="submit"
                    disabled={savingGoogle}
                    className="px-4 py-1.5 rounded-lg bg-white border border-[#d4d4d4] hover:bg-[#f7f7f7] text-[#1a1a1a] text-xs font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    {savingGoogle ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 space-y-4 shadow-2xs">
                {/* Platform Type Selector */}
                <div>
                  <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                    Google Tracking Type
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setGoogleType('ga4')}
                      className={`p-3 rounded-xl border text-left cursor-pointer ${
                        googleType === 'ga4'
                          ? 'border-[#1a1a1a] bg-[#fafafa]'
                          : 'border-[#e3e3e3] bg-white hover:bg-[#fafafa]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#1a1a1a]">
                        Google Analytics 4 (GA4)
                      </div>
                      <div className="text-[11px] text-[#616161] mt-0.5">
                        Measurement ID starting with G-XXXXXXXXXX
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGoogleType('google_ads')}
                      className={`p-3 rounded-xl border text-left cursor-pointer ${
                        googleType === 'google_ads'
                          ? 'border-[#1a1a1a] bg-[#fafafa]'
                          : 'border-[#e3e3e3] bg-white hover:bg-[#fafafa]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#1a1a1a]">
                        Google Ads Conversion Tag
                      </div>
                      <div className="text-[11px] text-[#616161] mt-0.5">
                        Conversion ID starting with AW-123456789
                      </div>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                      {googleType === 'google_ads' ? 'Google Ads ID (AW-)' : 'GA4 Measurement ID (G-)'}{' '}
                      <span className="text-[#dc2626]">*</span>
                    </label>
                    <input
                      type="text"
                      value={googleMeasurementId}
                      onChange={(e) => setGoogleMeasurementId(e.target.value.toUpperCase())}
                      placeholder={googleType === 'google_ads' ? 'AW-123456789' : 'G-XXXXXXXXXX'}
                      className="w-full h-9 px-3 rounded-lg border border-[#d4d4d4] text-xs font-mono focus:outline-none focus:border-[#1a1a1a]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                      Active status
                    </label>
                    <label className="h-9 px-3 rounded-lg border border-[#d4d4d4] flex items-center justify-between cursor-pointer">
                      <span className="text-xs font-medium text-[#1a1a1a]">
                        {googleEnabled ? 'Tracking enabled' : 'Paused'}
                      </span>
                      <input
                        type="checkbox"
                        checked={googleEnabled}
                        onChange={(e) => setGoogleEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#16a34a] cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                {googleType === 'google_ads' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                      Purchase Conversion Label (Optional)
                    </label>
                    <input
                      type="text"
                      value={googleConversionLabel}
                      onChange={(e) => setGoogleConversionLabel(e.target.value)}
                      placeholder="e.g. xYzAbC123DeF456 (fires AW-ID/Label on verified Purchase)"
                      className="w-full h-9 px-3 rounded-lg border border-[#d4d4d4] text-xs font-mono focus:outline-none focus:border-[#1a1a1a]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                    Pixel name <span className="text-[#dc2626]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={255}
                      value={googleName}
                      onChange={(e) => setGoogleName(e.target.value)}
                      placeholder="e.g. Main Store GA4 or Kids Summer Ads Campaign"
                      className="w-full h-9 pl-3 pr-14 rounded-lg border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#8a8a8a] font-mono">
                      {googleName.length}/255
                    </span>
                  </div>
                </div>

                {/* Page targeting */}
                <div className="pt-2 border-t border-[#efefef] space-y-2.5">
                  <div className="text-xs font-semibold text-[#1a1a1a]">Tracking on pages</div>
                  <div className="flex flex-wrap gap-5">
                    {(['all', 'selected', 'excluded'] as PixelPageMode[]).map((mode) => (
                      <label key={mode} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="radio"
                          name="google_tracking_pages"
                          checked={googleTrackingPages === mode}
                          onChange={() => setGoogleTrackingPages(mode)}
                          className="w-4 h-4 accent-[#1a1a1a]"
                        />
                        <span>
                          {mode === 'all'
                            ? 'All pages'
                            : mode === 'selected'
                              ? 'Selected page'
                              : 'Excluded page'}
                        </span>
                      </label>
                    ))}
                  </div>

                  {googleTrackingPages === 'selected' && (
                    <div className="mt-2 p-3 rounded-xl bg-[#fafafa] border border-[#e5e5e5] grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {STORE_PAGE_OPTIONS.map((pg) => (
                        <label key={pg.id} className="flex items-start gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={googleSelectedPages.includes(pg.id)}
                            onChange={() =>
                              togglePageInList(googleSelectedPages, setGoogleSelectedPages, pg.id)
                            }
                            className="mt-0.5 w-3.5 h-3.5 accent-[#1a1a1a]"
                          />
                          <span>
                            <span className="font-semibold text-[#1a1a1a] block">{pg.label}</span>
                            <span className="text-[11px] text-[#616161]">{pg.hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}

                  {googleTrackingPages === 'excluded' && (
                    <div className="mt-2 p-3 rounded-xl bg-[#fafafa] border border-[#e5e5e5] grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {STORE_PAGE_OPTIONS.map((pg) => (
                        <label key={pg.id} className="flex items-start gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={googleExcludedPages.includes(pg.id)}
                            onChange={() =>
                              togglePageInList(googleExcludedPages, setGoogleExcludedPages, pg.id)
                            }
                            className="mt-0.5 w-3.5 h-3.5 accent-[#1a1a1a]"
                          />
                          <span>
                            <span className="font-semibold text-[#1a1a1a] block">
                              Exclude {pg.label}
                            </span>
                            <span className="text-[11px] text-[#616161]">{pg.hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Enhanced Conversions & GA4 Server Measurement Protocol */}
              <div className="bg-white border border-[#e3e3e3] rounded-2xl p-5 space-y-4 shadow-2xs">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={googleEnhancedConversions}
                    onClick={() => setGoogleEnhancedConversions(!googleEnhancedConversions)}
                    className={`mt-0.5 w-9 h-5 rounded-full transition-colors p-0.5 flex items-center shrink-0 cursor-pointer ${
                      googleEnhancedConversions
                        ? 'bg-[#1a1a1a] justify-end'
                        : 'bg-[#d4d4d4] justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
                  </button>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#1a1a1a]">
                        Google Enhanced Conversions
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#e0f2fe] text-[#0369a1] text-[10.5px] font-semibold">
                        Recommended
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#616161] mt-1">
                      Passes customer email, phone, and shipping address to gtag user_data on Checkout &amp; Purchase for accurate attribution.
                    </p>
                  </div>
                </div>

                {googleType === 'ga4' && (
                  <div className="pt-3 border-t border-[#efefef] space-y-3">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={googleServerTracking}
                        onClick={() => setGoogleServerTracking(!googleServerTracking)}
                        className={`mt-0.5 w-9 h-5 rounded-full transition-colors p-0.5 flex items-center shrink-0 cursor-pointer ${
                          googleServerTracking
                            ? 'bg-[#1a1a1a] justify-end'
                            : 'bg-[#d4d4d4] justify-start'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
                      </button>
                      <div>
                        <div className="text-xs font-bold text-[#1a1a1a]">
                          Server-Side GA4 Measurement Protocol
                        </div>
                        <p className="text-[11.5px] text-[#616161] mt-0.5">
                          Sends verified <code className="font-mono">purchase</code> events directly from your server when Cashfree confirms payment.
                        </p>
                      </div>
                    </div>

                    {googleServerTracking && (
                      <div>
                        <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                          GA4 Measurement Protocol API Secret
                        </label>
                        <input
                          type="password"
                          value={googleApiSecret}
                          onChange={(e) => setGoogleApiSecret(e.target.value)}
                          placeholder={
                            googleHasSavedSecret
                              ? `Saved: ${googleSavedSecretMask} (leave blank to keep existing)`
                              : 'Paste GA4 Admin -> Data Streams -> Measurement Protocol API Secret'
                          }
                          className="w-full h-9 px-3 rounded-lg border border-[#d4d4d4] text-xs font-mono focus:outline-none focus:border-[#1a1a1a]"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {googleList.length === 0 ? (
                <div className="bg-white border border-dashed border-[#d4d4d4] rounded-2xl p-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-full bg-[#f4f4f4] mx-auto flex items-center justify-center">
                    <Globe className="w-5 h-5 text-[#616161]" />
                  </div>
                  <div className="text-sm font-semibold text-[#1a1a1a]">
                    No Google Pixels connected yet
                  </div>
                  <p className="text-xs text-[#616161] max-w-md mx-auto">
                    Add multiple Google Analytics 4 (<code className="font-mono">G-...</code>) or Google Ads Conversion (<code className="font-mono">AW-...</code>) tags with Enhanced Conversions and server Purchase tracking.
                  </p>
                  <button
                    type="button"
                    onClick={openAddGoogleForm}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add your first Google pixel</span>
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-[#e3e3e3] rounded-2xl overflow-hidden divide-y divide-[#efefef]">
                  {googleList.map((gpx) => (
                    <div
                      key={gpx.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#fafafa]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#1a1a1a]">{gpx.name}</span>
                          <span className="px-2 py-0.5 rounded bg-[#f4f4f4] text-[#303030] text-[11px] font-mono">
                            {gpx.measurementId}
                            {gpx.conversionLabel ? ` / ${gpx.conversionLabel}` : ''}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#e0f2fe] text-[#0369a1] text-[10.5px] font-semibold">
                            {gpx.pixelType === 'google_ads' ? 'Google Ads' : 'GA4'}
                          </span>
                          {gpx.enhancedConversions && (
                            <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#166534] text-[10.5px] font-semibold">
                              Enhanced Conversions
                            </span>
                          )}
                          {gpx.serverTrackingEnabled && gpx.hasApiSecret && (
                            <span className="px-2 py-0.5 rounded-full bg-[#f3e8ff] text-[#6b21a8] text-[10.5px] font-semibold">
                              Server MP Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11.5px] text-[#616161]">
                          Pages:{' '}
                          {describePageRule(
                            gpx.trackingPages,
                            gpx.selectedPages,
                            gpx.excludedPages
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleGoogleEnabled(gpx)}
                          disabled={busyId === gpx.id}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            gpx.enabled
                              ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                              : 'bg-[#f4f4f4] border-[#d4d4d4] text-[#616161]'
                          }`}
                        >
                          {gpx.enabled ? 'Active' : 'Paused'}
                        </button>

                        {gpx.pixelType === 'ga4' && gpx.serverTrackingEnabled && gpx.hasApiSecret && (
                          <button
                            type="button"
                            onClick={() => handleSendTestEvent('google', gpx.id)}
                            disabled={busyId === `test_${gpx.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f4f4f4] text-[11px] font-semibold text-[#1a1a1a] cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" />
                            <span>{busyId === `test_${gpx.id}` ? 'Sending...' : 'Test MP'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openEditGoogleForm(gpx)}
                          className="p-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f4f4f4] text-[#303030] cursor-pointer"
                          title="Edit pixel"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteGoogle(gpx)}
                          disabled={busyId === gpx.id}
                          className="p-1.5 rounded-lg border border-[#fecaca] bg-white hover:bg-[#fef2f2] text-[#dc2626] cursor-pointer"
                          title="Delete pixel"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ==================== TAB 3: LIVE SERVER EVENT LOGS ==================== */}
      {activeTab === 'logs' && (
        <div className="bg-white border border-[#e3e3e3] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#efefef] flex items-center justify-between gap-2">
            <div className="text-xs text-[#616161]">
              Real-time server Conversions API (Meta) &amp; Measurement Protocol (GA4) dispatch history.
            </div>
            <button
              type="button"
              onClick={handleRefreshLogs}
              disabled={refreshingLogs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingLogs ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {logs.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#616161]">
              No server-side events logged yet. Configure a CAPI Access Token or GA4 API Secret and click Test or browse your store.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fafafa] border-b border-[#efefef] text-[#616161]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Time</th>
                    <th className="py-2.5 px-4 font-semibold">Platform</th>
                    <th className="py-2.5 px-4 font-semibold">Pixel</th>
                    <th className="py-2.5 px-4 font-semibold">Event</th>
                    <th className="py-2.5 px-4 font-semibold">Dedupe ID</th>
                    <th className="py-2.5 px-4 font-semibold">Value</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefef]">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#fafafa]">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#616161] whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleTimeString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                        {log.platform === 'facebook_capi' ? 'Meta CAPI' : 'Google MP'}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#1a1a1a]">{log.pixelName}</div>
                        <div className="text-[10.5px] font-mono text-[#616161]">
                          {log.pixelTargetId}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#1a1a1a]">{log.eventName}</td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#616161]">
                        {log.eventId}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">
                        {typeof log.value === 'number' && log.value > 0 ? `₹${log.value}` : '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                            log.status === 'sent'
                              ? 'bg-[#dcfce7] text-[#166534]'
                              : 'bg-[#fef2f2] text-[#991b1b]'
                          }`}
                        >
                          {log.message}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
