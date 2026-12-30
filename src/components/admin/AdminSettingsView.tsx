import React, { useState, useRef } from 'react';
import {
  CreditCard,
  Truck,
  Settings as SettingsIcon,
  Check,
  ShieldCheck,
  Plus,
  Trash2,
  Upload,
  RefreshCw
} from 'lucide-react';
import type {
  CashfreeAdminStatus,
  StoreSettings,
  ShippingMethodConfig,
  UploadedFileRecord
} from '../../types';

interface AdminSettingsViewProps {
  cashfree: CashfreeAdminStatus;
  settings: StoreSettings;
  authToken: string;
  onCashfreeUpdated: (status: CashfreeAdminStatus) => void;
  onSettingsUpdated: (settings: StoreSettings) => void;
  onFileUploaded: (file: UploadedFileRecord) => void;
}

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({
  cashfree,
  settings,
  authToken,
  onCashfreeUpdated,
  onSettingsUpdated,
  onFileUploaded
}) => {
  const [tab, setTab] = useState<'payments' | 'shipping' | 'general'>('payments');

  // Cashfree form state (secrets never prefilled in plaintext)
  const [appId, setAppId] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [cfMode, setCfMode] = useState<'sandbox' | 'production'>(cashfree.mode);
  const [cfTestResult, setCfTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [isTestingCf, setIsTestingCf] = useState(false);

  // Store & Shipping state
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);

  // Change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  React.useEffect(() => {
    setCfMode(cashfree.mode);
  }, [cashfree.mode]);

  const showToast = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleSaveCashfree = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setCfTestResult(null);
    try {
      const res = await fetch('/api/admin/settings/cashfree', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ appId, secretKey, mode: cfMode })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(false, data.error || 'Could not save Cashfree settings.');
        return;
      }
      onCashfreeUpdated(data as CashfreeAdminStatus);
      setAppId('');
      setSecretKey('');
      showToast(true, `Cashfree updated (${String(data.mode).toUpperCase()} mode active).`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetCashfreeToEnv = async () => {
    setIsSaving(true);
    setCfTestResult(null);
    try {
      const res = await fetch('/api/admin/settings/cashfree', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ resetToEnv: true })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onCashfreeUpdated(data as CashfreeAdminStatus);
        showToast(true, 'Reverted Cashfree credentials to Environment Secrets.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestCashfree = async () => {
    setIsTestingCf(true);
    setCfTestResult(null);
    try {
      const res = await fetch('/api/admin/settings/cashfree/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => ({}));
      setCfTestResult({
        ok: Boolean(res.ok && data.ok),
        text: data.message || data.error || 'Test completed.'
      });
    } finally {
      setIsTestingCf(false);
    }
  };

  const handleSaveStoreSettings = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/settings/store', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          storeName: draftSettings.storeName,
          supportEmail: draftSettings.supportEmail,
          logoUrl: draftSettings.logoUrl,
          shippingMethods: draftSettings.shippingMethods
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.settings) {
        onSettingsUpdated(data.settings);
        showToast(true, 'Store & shipping settings saved and synced live.');
      } else {
        showToast(false, data.error || 'Failed to save settings.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      setDraftSettings((prev) => ({ ...prev, logoUrl: data.url }));
      showToast(true, 'Logo uploaded. Click Save general settings to publish.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(false, data.error || 'Could not change password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      showToast(true, 'Admin password updated.');
    } finally {
      setIsSaving(false);
    }
  };

  const updateShippingMethod = (
    idx: number,
    patch: Partial<ShippingMethodConfig>
  ) => {
    setDraftSettings((prev) => ({
      ...prev,
      shippingMethods: prev.shippingMethods.map((m, i) => (i === idx ? { ...m, ...patch } : m))
    }));
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SettingsIcon className="w-5 h-5 text-[#1a1a1a]" />
          <h1 className="text-xl font-semibold text-[#1a1a1a]">Settings</h1>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#e3e3e3] pb-3">
        <button
          type="button"
          onClick={() => setTab('payments')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'payments'
              ? 'bg-[#1a1a1a] text-white'
              : 'bg-white border border-[#e3e3e3] text-[#4a4a4a] hover:bg-[#f7f7f7]'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payments (Cashfree)</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('shipping')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'shipping'
              ? 'bg-[#1a1a1a] text-white'
              : 'bg-white border border-[#e3e3e3] text-[#4a4a4a] hover:bg-[#f7f7f7]'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          <span>Shipping & Delivery</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('general')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'general'
              ? 'bg-[#1a1a1a] text-white'
              : 'bg-white border border-[#e3e3e3] text-[#4a4a4a] hover:bg-[#f7f7f7]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Store & Security</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg text-xs font-medium border ${
            feedback.ok
              ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
              : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ==================== CASHFREE PAYMENTS ==================== */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#1a1a1a]">
                  Cashfree Payment Gateway
                </h2>
                <p className="text-xs text-[#616161] mt-0.5">
                  Accept UPI, Cards, Wallets & NetBanking directly at checkout. Credentials stay strictly on the server.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                  cashfree.configured
                    ? 'bg-[#b4fed2] text-[#0c5132]'
                    : 'bg-[#fee2e2] text-[#b91c1c]'
                }`}
              >
                {cashfree.configured
                  ? `Connected · ${cashfree.mode.toUpperCase()}`
                  : 'Not configured'}
              </span>
            </div>

            {cashfree.configured && (
              <div className="p-3.5 rounded-lg bg-[#f7f7f7] border border-[#e5e5e5] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <div className="text-[#616161]">Current Source</div>
                  <div className="font-semibold text-[#1a1a1a] mt-0.5 capitalize">
                    {cashfree.source === 'admin' ? 'Admin Dashboard' : 'Environment Secrets'}
                  </div>
                </div>
                <div>
                  <div className="text-[#616161]">App ID</div>
                  <div className="font-mono font-semibold text-[#1a1a1a] mt-0.5">
                    {cashfree.appIdMasked}
                  </div>
                </div>
                <div>
                  <div className="text-[#616161]">Secret Key</div>
                  <div className="font-mono font-semibold text-[#1a1a1a] mt-0.5">
                    {cashfree.secretKeyMasked}
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveCashfree} className="space-y-4 pt-2 border-t border-[#efefef]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-[#303030] mb-1">
                    Cashfree App ID {cashfree.configured ? '(leave blank to keep current)' : ''}
                  </label>
                  <input
                    type="text"
                    value={appId}
                    onChange={(e) => setAppId(e.target.value)}
                    placeholder={cashfree.configured ? cashfree.appIdMasked : 'Enter Cashfree App ID'}
                    className="w-full h-9 px-3 border border-[#d4d4d4] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#303030] mb-1">
                    Cashfree Secret Key {cashfree.configured ? '(leave blank to keep current)' : ''}
                  </label>
                  <input
                    type="password"
                    value={secretKey}
                    onChange={(e) => setSecretKey(e.target.value)}
                    placeholder={
                      cashfree.configured ? cashfree.secretKeyMasked : 'Enter Cashfree Secret Key'
                    }
                    className="w-full h-9 px-3 border border-[#d4d4d4] rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block font-medium text-[#303030] mb-1.5">Environment Mode</label>
                <div className="inline-flex p-1 rounded-lg bg-[#f1f1f1] border border-[#e3e3e3]">
                  <button
                    type="button"
                    onClick={() => setCfMode('sandbox')}
                    className={`px-3.5 py-1.5 rounded-md font-semibold cursor-pointer ${
                      cfMode === 'sandbox' ? 'bg-white text-[#1a1a1a] shadow-2xs' : 'text-[#616161]'
                    }`}
                  >
                    Sandbox (Test)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCfMode('production')}
                    className={`px-3.5 py-1.5 rounded-md font-semibold cursor-pointer ${
                      cfMode === 'production'
                        ? 'bg-[#1a1a1a] text-white shadow-2xs'
                        : 'text-[#616161]'
                    }`}
                  >
                    Production (Live)
                  </button>
                </div>
              </div>

              {cfTestResult && (
                <div
                  className={`px-3.5 py-2.5 rounded-lg text-xs font-medium border ${
                    cfTestResult.ok
                      ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
                      : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
                  }`}
                >
                  {cfTestResult.text}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save Cashfree credentials'}</span>
                </button>
                <button
                  type="button"
                  disabled={isTestingCf || !cashfree.configured}
                  onClick={handleTestCashfree}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] disabled:opacity-50 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isTestingCf ? 'animate-spin' : ''}`} />
                  <span>{isTestingCf ? 'Testing...' : 'Test connection'}</span>
                </button>
                {cashfree.source === 'admin' && (
                  <button
                    type="button"
                    onClick={handleResetCashfreeToEnv}
                    className="px-3 py-2 text-xs text-[#616161] hover:text-[#1a1a1a] underline cursor-pointer"
                  >
                    Revert to Environment Secrets
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== SHIPPING & DELIVERY ==================== */}
      {tab === 'shipping' && (
        <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#1a1a1a]">
                Checkout Shipping Methods
              </h2>
              <p className="text-xs text-[#616161] mt-0.5">
                Customize shipping option names, delivery timelines, and fees charged at checkout.
              </p>
            </div>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveStoreSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save shipping rates'}</span>
            </button>
          </div>

          <div className="divide-y divide-[#efefef] border border-[#e3e3e3] rounded-xl overflow-hidden">
            {draftSettings.shippingMethods.map((m, idx) => (
              <div
                key={m.id}
                className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <input
                    type="checkbox"
                    checked={m.enabled}
                    onChange={(e) => updateShippingMethod(idx, { enabled: e.target.checked })}
                    className="accent-[#1a1a1a] w-4 h-4 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={m.name}
                    onChange={(e) => updateShippingMethod(idx, { name: e.target.value })}
                    placeholder="Method name"
                    className="h-8 px-2.5 border border-[#d4d4d4] rounded font-semibold w-36"
                  />
                  <input
                    type="text"
                    value={m.eta}
                    onChange={(e) => updateShippingMethod(idx, { eta: e.target.value })}
                    placeholder="3 to 5 business days"
                    className="h-8 px-2.5 border border-[#d4d4d4] rounded text-[#4a4a4a] flex-1 min-w-[160px]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#616161]">₹</span>
                  <input
                    type="number"
                    min={0}
                    value={m.price}
                    onChange={(e) =>
                      updateShippingMethod(idx, { price: Math.max(0, Number(e.target.value)) })
                    }
                    className="w-20 h-8 px-2 border border-[#d4d4d4] rounded font-mono text-right"
                  />
                  {draftSettings.shippingMethods.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          shippingMethods: prev.shippingMethods.filter((_, i) => i !== idx)
                        }))
                      }
                      className="p-1.5 rounded hover:bg-[#fef2f2] text-[#b91c1c] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setDraftSettings((prev) => ({
                ...prev,
                shippingMethods: [
                  ...prev.shippingMethods,
                  {
                    id: `ship-${Date.now()}`,
                    name: 'Same Day Priority',
                    eta: 'Delivered within 24 hours',
                    price: 120,
                    enabled: true
                  }
                ]
              }))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d4d4d4] text-xs font-semibold hover:bg-[#f7f7f7] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add shipping method</span>
          </button>
        </div>
      )}

      {/* ==================== GENERAL & ADMIN SECURITY ==================== */}
      {tab === 'general' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#1a1a1a]">Store Details & Logo</h2>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveStoreSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save general settings'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-[#303030] mb-1">Store Name</label>
                <input
                  type="text"
                  value={draftSettings.storeName}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, storeName: e.target.value })
                  }
                  className="w-full h-9 px-3 border border-[#d4d4d4] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#303030] mb-1">Support Email</label>
                <input
                  type="email"
                  value={draftSettings.supportEmail}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, supportEmail: e.target.value })
                  }
                  className="w-full h-9 px-3 border border-[#d4d4d4] rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#efefef]">
              <img
                src={draftSettings.logoUrl}
                alt={draftSettings.storeName}
                className="h-12 w-auto object-contain rounded border border-[#e3e3e3] p-1 bg-white"
              />
              <div className="flex-1 min-w-[200px] space-y-1.5">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftSettings.logoUrl}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, logoUrl: e.target.value })
                    }
                    className="flex-1 h-8 px-2.5 text-xs font-mono border border-[#d4d4d4] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-3 h-8 rounded-lg border border-[#d4d4d4] text-xs font-semibold hover:bg-[#f7f7f7] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload logo</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Change Admin Password */}
          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#1a1a1a]">Admin Security</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="h-9 px-3 border border-[#d4d4d4] rounded-lg"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 chars)"
                className="h-9 px-3 border border-[#d4d4d4] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
            >
              Update Admin Password
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
