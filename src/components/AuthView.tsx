import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { glowApi } from '../lib/api';
import type { UserDashboardState } from '../types/glow';
import { UgandaFlag } from './UgandaFlag';

interface AuthViewProps {
  onAuthenticated: (state: UserDashboardState) => void;
}

const UGANDA_CODE = '+256';
const REF_STORAGE_KEY = 'glow_uganda_ref_code';

function stripUgandaPrefix(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+256')) return digits.slice(4);
  if (digits.startsWith('256') && digits.length >= 12) return digits.slice(3);
  return trimmed;
}

function readInitialReferralCode(): { code: string; fromInviteLink: boolean } {
  if (typeof window === 'undefined') return { code: '', fromInviteLink: false };
  const params = new URLSearchParams(window.location.search);
  const rawUrlCode =
    params.get('ref') || params.get('referralCode') || params.get('invite') || params.get('code');
  const cleanedUrl = rawUrlCode ? rawUrlCode.trim().toUpperCase().slice(0, 16) : '';
  if (cleanedUrl) {
    try {
      localStorage.setItem(REF_STORAGE_KEY, cleanedUrl);
    } catch {
      // Ignore storage failures
    }
    return { code: cleanedUrl, fromInviteLink: true };
  }
  try {
    const saved = localStorage.getItem(REF_STORAGE_KEY)?.trim().toUpperCase().slice(0, 16) || '';
    if (saved) return { code: saved, fromInviteLink: true };
  } catch {
    // Ignore storage failures
  }
  return { code: '', fromInviteLink: false };
}

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticated }) => {
  const initialRef = readInitialReferralCode();
  const [mode, setMode] = useState<'register' | 'signin'>('register');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState(initialRef.code);
  const [autoFilledSource, setAutoFilledSource] = useState<'link' | 'default' | null>(
    initialRef.fromInviteLink ? 'link' : null
  );
  const userEditedRef = useRef(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialRef.code) return;
    let active = true;
    glowApi
      .getDefaultReferralCode()
      .then((res) => {
        if (!active || userEditedRef.current) return;
        const code = res.defaultReferralCode?.trim().toUpperCase();
        if (code) {
          setReferralCode(code);
          setAutoFilledSource('default');
        }
      })
      .catch(() => {
        // Optional field remains blank if default lookup fails
      });
    return () => {
      active = false;
    };
  }, [initialRef.code]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match. Please enter the same password.');
      return;
    }
    setLoading(true);
    const localPhone = stripUgandaPrefix(phone);
    try {
      const state =
        mode === 'register'
          ? await glowApi.register({
              username,
              countryCode: UGANDA_CODE,
              phone: localPhone,
              password,
              confirmPassword,
              referralCode,
            })
          : await glowApi.login({
              countryCode: UGANDA_CODE,
              phone: localPhone,
              password,
            });
      onAuthenticated(state);
      if (mode === 'register') {
        try {
          localStorage.removeItem(REF_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full glow-auth-bg flex items-center justify-center p-4 sm:p-6">
      <main className="w-full max-w-[420px] rounded-[28px] bg-white px-6 py-8 sm:px-8 sm:py-9 shadow-[0_22px_54px_rgba(9,63,142,0.24)]">
        <div className="text-center">
          <h1 className="font-display text-[26px] sm:text-[28px] leading-tight font-bold text-[#0D3B73] tracking-tight">
            Welcome to GLOW UGANDA
          </h1>
          <p className="mt-2 text-sm font-normal text-[#64748B] leading-snug max-w-[270px] mx-auto">
            Create an account or sign in to access your dashboard.
          </p>
        </div>

        {/* Login / Register Pill Toggle */}
        <div className="mt-6 grid grid-cols-2 gap-3" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => {
              setError(null);
              setMode('signin');
            }}
            className={`h-11 rounded-full text-sm font-semibold transition-all duration-150 cursor-pointer ${
              mode === 'signin'
                ? 'glow-primary-gradient text-white shadow-[0_4px_12px_rgba(9,87,202,0.28)]'
                : 'bg-white border border-[#D6E2EE] text-[#0D3B73] hover:bg-[#F8FBFF]'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setError(null);
              setMode('register');
            }}
            className={`h-11 rounded-full text-sm font-semibold transition-all duration-150 cursor-pointer ${
              mode === 'register'
                ? 'glow-primary-gradient text-white shadow-[0_4px_12px_rgba(9,87,202,0.28)]'
                : 'bg-white border border-[#D6E2EE] text-[#0D3B73] hover:bg-[#F8FBFF]'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-username"
                className="block text-sm font-semibold text-[#0D3B73] mb-1.5"
              >
                Username
              </label>
              <input
                id="auth-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Choose a username"
                className="w-full h-12 px-4 rounded-xl bg-white border border-[#CBD5E1] text-[15px] font-normal text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5] transition-colors"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-phone"
              className="block text-sm font-semibold text-[#0D3B73] mb-1.5"
            >
              Phone number
            </label>
            <div className="flex items-stretch rounded-xl bg-white border border-[#CBD5E1] focus-within:border-[#2589F5] overflow-hidden transition-colors">
              <div className="h-12 px-3.5 bg-[#F0F7FF] border-r border-[#D6E4F0] flex items-center gap-2 shrink-0">
                <UgandaFlag className="w-5 h-3.5" />
                <span className="text-sm font-semibold text-[#0D3B73] tabular-nums">+256</span>
              </div>
              <input
                id="auth-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 07XXXXXXXX"
                className="flex-1 min-w-0 h-12 px-3.5 bg-transparent text-[15px] font-normal text-[#0F172A] placeholder:text-[#7A869A] tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-semibold text-[#0D3B73] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                className="w-full h-12 pl-4 pr-11 rounded-xl bg-white border border-[#CBD5E1] text-[15px] font-normal text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-[#64748B] hover:text-[#0D3B73] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-sm font-semibold text-[#0D3B73] mb-1.5"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full h-12 pl-4 pr-11 rounded-xl bg-white border border-[#CBD5E1] text-[15px] font-normal text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                    }
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-[#64748B] hover:text-[#0D3B73] cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-referral"
                  className="block text-sm font-semibold text-[#0D3B73] mb-1.5"
                >
                  Referral code{' '}
                  <span className="font-normal text-[#64748B]">(optional)</span>
                </label>
                <input
                  id="auth-referral"
                  type="text"
                  value={referralCode}
                  maxLength={16}
                  onChange={(e) => {
                    userEditedRef.current = true;
                    setAutoFilledSource(null);
                    setReferralCode(e.target.value.toUpperCase());
                  }}
                  placeholder="Enter referral code (optional)"
                  className="w-full h-12 px-4 rounded-xl bg-white border border-[#CBD5E1] text-[15px] font-normal text-[#0F172A] placeholder:text-[#7A869A] tabular-nums tracking-wide focus:outline-none focus:border-[#2589F5] transition-colors"
                />
                {autoFilledSource && referralCode.trim() && (
                  <p className="mt-1.5 text-xs font-medium text-[#15803D]">
                    {autoFilledSource === 'link'
                      ? 'Invitation code filled automatically from your referral link.'
                      : 'Referral code filled automatically — you can change or clear it anytime.'}
                  </p>
                )}
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl glow-green-gradient hover:brightness-105 active:scale-[0.99] text-white text-[15px] font-semibold shadow-[0_6px_16px_rgba(13,140,6,0.28)] transition-all duration-150 cursor-pointer disabled:opacity-60 mt-2"
          >
            {loading
              ? 'Processing...'
              : mode === 'register'
                ? 'Create Account'
                : 'Sign In'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs font-normal text-[#64748B] leading-relaxed">
          No email or SMS code is required. Use a username and password you can safely remember.
        </p>
      </main>
    </div>
  );
};
