import React, { useState } from 'react';
import { FileText, CheckCircle2, AlertCircle, Check } from 'lucide-react';
import type { StorePolicies } from '../../types';

interface AdminPoliciesViewProps {
  policies: StorePolicies;
  authToken: string;
  onPoliciesChanged: (next: StorePolicies) => void;
}

export const AdminPoliciesView: React.FC<AdminPoliciesViewProps> = ({
  policies,
  authToken,
  onPoliciesChanged
}) => {
  const [draft, setDraft] = useState<StorePolicies>(policies);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    setDraft(policies);
  }, [policies]);

  const showToast = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/policies', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify(draft)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(false, data.error || 'Could not save store policies.');
        return;
      }
      onPoliciesChanged(data.policies as StorePolicies);
      showToast(true, 'Store policies updated successfully and published to checkout & footer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#1a1a1a]" />
            <h1 className="text-xl font-bold text-[#1a1a1a]">Policies</h1>
          </div>
          <p className="text-xs text-[#616161] mt-0.5">
            Manage your store&apos;s written legal, return, shipping, and privacy policies displayed in checkout and footer.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <Check className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save policies'}</span>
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

      <form onSubmit={handleSave} className="space-y-6">
        {/* Return Rules Card matching screenshot */}
        <div className="bg-white border border-[#e3e3e3] rounded-2xl p-6 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1a1a1a]">Return and cancellation rules</h2>
            <span className="px-2.5 py-1 rounded-full bg-[#f4f4f4] text-[#303030] text-[11px] font-semibold">
              Active rules
            </span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
              Set conditions and fees for return and cancellation requests
            </label>
            <textarea
              rows={3}
              value={draft.returnRules}
              onChange={(e) => setDraft({ ...draft, returnRules: e.target.value })}
              placeholder="e.g. 7-day hassle-free return window for unused items in original packaging."
              className="w-full p-3 rounded-xl border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
            />
          </div>
        </div>

        {/* Written Policies Grid */}
        <div className="bg-white border border-[#e3e3e3] rounded-2xl p-6 space-y-6 shadow-2xs">
          <div>
            <h2 className="text-sm font-bold text-[#1a1a1a]">Written Policies</h2>
            <p className="text-xs text-[#616161]">
              By default, these policies appear in the footer of your online store and checkout.
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#1a1a1a]">Return and refund policy</label>
                <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#166534] text-[10px] font-semibold">
                  Published
                </span>
              </div>
              <textarea
                rows={4}
                value={draft.returnPolicy}
                onChange={(e) => setDraft({ ...draft, returnPolicy: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#1a1a1a]">Privacy policy</label>
                <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#166534] text-[10px] font-semibold">
                  Published
                </span>
              </div>
              <textarea
                rows={4}
                value={draft.privacyPolicy}
                onChange={(e) => setDraft({ ...draft, privacyPolicy: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#1a1a1a]">Terms of service</label>
                <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#166534] text-[10px] font-semibold">
                  Published
                </span>
              </div>
              <textarea
                rows={4}
                value={draft.termsOfService}
                onChange={(e) => setDraft({ ...draft, termsOfService: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#1a1a1a]">Shipping policy</label>
                <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#166534] text-[10px] font-semibold">
                  Published
                </span>
              </div>
              <textarea
                rows={4}
                value={draft.shippingPolicy}
                onChange={(e) => setDraft({ ...draft, shippingPolicy: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#1a1a1a]">Contact information</label>
                <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#166534] text-[10px] font-semibold">
                  Published
                </span>
              </div>
              <textarea
                rows={3}
                value={draft.contactInfo}
                onChange={(e) => setDraft({ ...draft, contactInfo: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#1a1a1a]">Legal notice</label>
                <span className="px-2 py-0.5 rounded bg-[#f3f4f6] text-[#4b5563] text-[10px] font-semibold">
                  Optional
                </span>
              </div>
              <textarea
                rows={3}
                value={draft.legalNotice}
                onChange={(e) => setDraft({ ...draft, legalNotice: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#d4d4d4] text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
