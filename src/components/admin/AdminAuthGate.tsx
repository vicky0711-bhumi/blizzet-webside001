import React, { useState } from 'react';
import { Lock, ArrowLeft, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { BRAND_LOGO } from '../../data/products';

interface AdminAuthGateProps {
  initialized: boolean;
  envPasswordConfigured: boolean;
  onAuthenticated: (token: string) => void;
  onExitToStore: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  initialized,
  envPasswordConfigured,
  onAuthenticated,
  onExitToStore
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (!initialized && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const action = initialized ? 'auth/login' : 'auth/bootstrap';
      const primaryUrl = `/api/admin/${action}`;
      const phpFallbackUrl = `/api/admin/index.php?route=${action}`;

      const attemptLogin = async (url: string) => {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password })
        });
        const contentType = response.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');
        const parsed = isJson ? await response.json().catch(() => ({})) : null;
        return { response, isJson, parsed };
      };

      let result = await attemptLogin(primaryUrl);
      if (
        !result.isJson ||
        result.response.status === 404 ||
        result.response.status === 405 ||
        result.response.status === 502 ||
        result.response.status === 503
      ) {
        result = await attemptLogin(phpFallbackUrl);
      }

      if (!result.isJson) {
        setError(
          `Admin login server responded with HTTP ${result.response.status} instead of JSON. Please upload the latest Hostinger package (with api/admin/index.php or Node.js server.js active).`
        );
        return;
      }

      const data = result.parsed || {};
      if (!result.response.ok || !data.token) {
        setError(data.error || 'Incorrect password. Please try again.');
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('Network error while connecting to server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f1f1f1] text-[#1a1a1a] flex flex-col items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md bg-white border border-[#e3e3e3] rounded-2xl shadow-sm p-7 sm:p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <img src={BRAND_LOGO} alt="Blizzet" className="h-10 w-auto object-contain bg-transparent shrink-0" />
            <div>
              <h1 className="text-base font-bold text-[#1a1a1a] leading-tight">Blizzet Admin</h1>
              <p className="text-xs text-[#616161]">Store Management Console</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitToStore}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>View store</span>
          </button>
        </div>

        <div className="mb-5">
          <h2 className="text-lg font-semibold text-[#1a1a1a]">
            {initialized ? 'Sign in to your store dashboard' : 'Set up your Admin password'}
          </h2>
          <p className="text-xs text-[#616161] mt-1 leading-relaxed">
            {initialized
              ? envPasswordConfigured
                ? 'Enter the ADMIN_PASSWORD value from your AI Studio Settings → Secrets (or remove ADMIN_PASSWORD from Secrets to set a new password right here).'
                : 'Enter your administrator password to manage products, orders, Cashfree payments, and store settings.'
              : 'Create an administrator password to claim and protect your store control panel. You can change it later in Settings.'}
          </p>
        </div>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-xs font-medium text-[#b91c1c]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#303030] mb-1.5">
              {initialized ? 'Admin Password' : 'Create Admin Password'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                autoFocus
                className="w-full h-10 pl-9 pr-10 text-sm bg-white border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a] focus:ring-1 focus:ring-[#1a1a1a]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#616161] hover:text-[#1a1a1a] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {!initialized && (
            <div>
              <label className="block text-xs font-medium text-[#303030] mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-[#d4d4d4] rounded-lg focus:outline-none focus:border-[#1a1a1a] focus:ring-1 focus:ring-[#1a1a1a]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-10 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {isSubmitting
              ? 'Verifying...'
              : initialized
                ? 'Sign in to Admin'
                : 'Claim Admin & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
};
