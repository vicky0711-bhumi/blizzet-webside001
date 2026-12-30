import React, { useState } from 'react';
import {
  Globe,
  Plus,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RefreshCw,
  ShieldCheck,
  ArrowRight,
  ExternalLink,
  HelpCircle
} from 'lucide-react';
import type { StoreDomainConfig } from '../../types';

interface AdminDomainsViewProps {
  domains: StoreDomainConfig[];
  authToken: string;
  onDomainsChanged: (next: StoreDomainConfig[]) => void;
}

export const AdminDomainsView: React.FC<AdminDomainsViewProps> = ({
  domains,
  authToken,
  onDomainsChanged
}) => {
  const [newDomainInput, setNewDomainInput] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [redirectModalDomain, setRedirectModalDomain] = useState<StoreDomainConfig | null>(null);
  const [redirectTargetInput, setRedirectTargetInput] = useState('');

  const primaryDomain = domains.find((d) => d.isPrimary) || domains[0];

  const showToast = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newDomainInput.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!clean) return;

    setIsAdding(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/domains', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ domain: clean })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(false, data.error || 'Could not add domain.');
        return;
      }
      onDomainsChanged(data.domains || []);
      setNewDomainInput('');
      setShowAddModal(false);
      showToast(true, `Domain "${clean}" added successfully.`);
    } finally {
      setIsAdding(false);
    }
  };

  const handleMakePrimary = async (dom: StoreDomainConfig) => {
    if (dom.isPrimary) return;
    setBusyId(dom.id);
    try {
      const res = await fetch(`/api/admin/domains/${encodeURIComponent(dom.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ isPrimary: true })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.domains) {
        onDomainsChanged(data.domains);
        showToast(true, `"${dom.domain}" is now your primary store domain.`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyDns = async (dom: StoreDomainConfig) => {
    setBusyId(dom.id);
    try {
      const res = await fetch(`/api/admin/domains/${encodeURIComponent(dom.id)}/verify`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.domains) {
        onDomainsChanged(data.domains);
        showToast(true, data.message || `Domain ${dom.domain} verified!`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDomain = async (dom: StoreDomainConfig) => {
    if (dom.isPrimary && domains.length > 1) {
      showToast(false, 'Cannot remove primary domain. Set another domain as primary first.');
      return;
    }
    setBusyId(dom.id);
    try {
      const res = await fetch(`/api/admin/domains/${encodeURIComponent(dom.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.domains) {
        onDomainsChanged(data.domains);
        showToast(true, `Removed domain "${dom.domain}".`);
      } else {
        showToast(false, data.error || 'Could not remove domain.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redirectModalDomain) return;
    setBusyId(redirectModalDomain.id);
    try {
      const res = await fetch(`/api/admin/domains/${encodeURIComponent(redirectModalDomain.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ redirectTarget: redirectTargetInput.trim() || primaryDomain?.domain })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.domains) {
        onDomainsChanged(data.domains);
        setRedirectModalDomain(null);
        showToast(true, 'Domain redirection updated.');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#1a1a1a]" />
            <h1 className="text-xl font-bold text-[#1a1a1a]">Domains</h1>
          </div>
          <p className="text-xs text-[#616161] mt-0.5">
            Manage your custom storefront domains, configure redirects, and verify DNS settings.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add custom domain</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between ${
            feedback.ok
              ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
              : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {feedback.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Primary Domain Hero Card */}
      {primaryDomain && (
        <div className="bg-white border border-[#e3e3e3] rounded-2xl p-6 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#616161]">
                  Primary Domain
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#166534] text-[10.5px] font-semibold">
                  Active &amp; Secure SSL
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-bold font-mono text-[#1a1a1a]">
                https://{primaryDomain.domain}
              </div>
            </div>

            <a
              href={`https://${primaryDomain.domain}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold text-[#1a1a1a]"
            >
              <span>Visit store</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="pt-4 border-t border-[#efefef] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-[#616161]">SSL Certificate</div>
              <div className="font-semibold text-[#166534] mt-0.5 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" />
                <span>Active (Let&apos;s Encrypt)</span>
              </div>
            </div>
            <div>
              <div className="text-[#616161]">DNS Target</div>
              <div className="font-mono font-semibold text-[#1a1a1a] mt-0.5">
                76.76.21.21 (A Record)
              </div>
            </div>
            <div>
              <div className="text-[#616161]">CNAME Record</div>
              <div className="font-mono font-semibold text-[#1a1a1a] mt-0.5">
                cname.vercel-dns.com
              </div>
            </div>
          </div>
        </div>
      )}

      {/* All Domains List Table */}
      <div className="bg-white border border-[#e3e3e3] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#efefef] font-semibold text-xs text-[#1a1a1a]">
          All Connected Domains ({domains.length})
        </div>

        {domains.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#616161]">
            No domains connected yet. Click &quot;Add custom domain&quot; to get started.
          </div>
        ) : (
          <div className="divide-y divide-[#efefef]">
            {domains.map((dom) => (
              <div
                key={dom.id}
                className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-[#fafafa]"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold font-mono text-[#1a1a1a]">
                      {dom.domain}
                    </span>
                    {dom.isPrimary ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#1a1a1a] text-white text-[10.5px] font-semibold">
                        Primary
                      </span>
                    ) : dom.status === 'redirecting' ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#eff6ff] text-[#2563eb] text-[10.5px] font-semibold">
                        Redirects to {dom.redirectTarget || primaryDomain?.domain}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e] text-[10.5px] font-semibold">
                        Pending DNS
                      </span>
                    )}
                  </div>
                  <div className="text-[11.5px] text-[#616161] flex flex-wrap items-center gap-3">
                    <span>Added {new Date(dom.createdAt).toLocaleDateString()}</span>
                    <span>·</span>
                    <span className="text-[#166534] font-medium">SSL: {dom.sslStatus}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!dom.isPrimary && dom.status === 'connected' && (
                    <button
                      type="button"
                      onClick={() => handleMakePrimary(dom)}
                      disabled={busyId === dom.id}
                      className="px-3 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
                    >
                      Make primary
                    </button>
                  )}

                  {dom.status === 'pending_dns' && (
                    <button
                      type="button"
                      onClick={() => handleVerifyDns(dom)}
                      disabled={busyId === dom.id}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busyId === dom.id ? 'animate-spin' : ''}`} />
                      <span>Verify DNS</span>
                    </button>
                  )}

                  {!dom.isPrimary && (
                    <button
                      type="button"
                      onClick={() => {
                        setRedirectModalDomain(dom);
                        setRedirectTargetInput(dom.redirectTarget || primaryDomain?.domain || '');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
                    >
                      {dom.status === 'redirecting' ? 'Edit redirect' : 'Redirect to...'}
                    </button>
                  )}

                  {!dom.isPrimary && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDomain(dom)}
                      disabled={busyId === dom.id}
                      className="p-1.5 rounded-lg border border-[#fecaca] bg-white hover:bg-[#fef2f2] text-[#dc2626] cursor-pointer"
                      title="Remove domain"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Domain Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1a1a1a]">Add Custom Domain</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-xs text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleAddDomain} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                  Domain Name
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#616161] font-mono">
                    https://
                  </span>
                  <input
                    type="text"
                    required
                    value={newDomainInput}
                    onChange={(e) => setNewDomainInput(e.target.value)}
                    placeholder="e.g. kidzzone.com or store.mybrand.in"
                    className="w-full h-10 pl-20 pr-3 rounded-lg border border-[#d4d4d4] text-xs font-mono focus:outline-none focus:border-[#1a1a1a]"
                  />
                </div>
                <p className="text-[11px] text-[#616161] mt-1">
                  Do not include https:// or trailing slashes.
                </p>
              </div>

              <div className="p-3 bg-[#fafafa] rounded-xl border border-[#e5e5e5] text-xs space-y-1.5">
                <span className="font-semibold text-[#1a1a1a] block">Required DNS Settings:</span>
                <p className="text-[#616161]">
                  Point your domain&apos;s <code className="font-mono">A record</code> to <code className="font-mono">76.76.21.21</code> and <code className="font-mono">CNAME</code> to <code className="font-mono">cname.vercel-dns.com</code>.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAdding || !newDomainInput.trim()}
                  className="px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isAdding ? 'Adding...' : 'Add domain'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Redirect Config Modal */}
      {redirectModalDomain && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1a1a1a]">
                Configure Redirect for {redirectModalDomain.domain}
              </h3>
              <button
                type="button"
                onClick={() => setRedirectModalDomain(null)}
                className="text-xs text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleSaveRedirect} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                  Redirect Visitors To:
                </label>
                <input
                  type="text"
                  required
                  value={redirectTargetInput}
                  onChange={(e) => setRedirectTargetInput(e.target.value)}
                  placeholder="e.g. kidzzone.in"
                  className="w-full h-10 px-3 rounded-lg border border-[#d4d4d4] text-xs font-mono focus:outline-none focus:border-[#1a1a1a]"
                />
                <p className="text-[11px] text-[#616161] mt-1">
                  Visitors entering <code className="font-mono">{redirectModalDomain.domain}</code> will be 301 redirected to this target.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRedirectModalDomain(null)}
                  className="px-4 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === redirectModalDomain.id}
                  className="px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Redirect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
