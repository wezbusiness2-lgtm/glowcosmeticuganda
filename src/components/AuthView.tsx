import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { GLOW_FUNDING_RULES, GLOW_UGANDA_POSTER } from '../data/glowPlans';
import { glowApi } from '../lib/api';
import type { UserDashboardState } from '../types/glow';
import { UgandaFlag } from './UgandaFlag';
import { WelcomeView } from './WelcomeView';

interface AuthViewProps {
  onAuthenticated: (state: UserDashboardState) => void;
}

const UGANDA_CODE = '+256';

function stripUgandaPrefix(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+256')) return digits.slice(4);
  if (digits.startsWith('256') && digits.length >= 12) return digits.slice(3);
  return trimmed;
}

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticated }) => {
  const [showWelcome, setShowWelcome] = useState(true);
  const [mode, setMode] = useState<'register' | 'signin'>('register');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase() || '';
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posterError, setPosterError] = useState(false);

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
              fullName,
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete request.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const state = await glowApi.loginDemo();
      onAuthenticated(state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  if (showWelcome) {
    return (
      <WelcomeView
        referralCode={referralCode || undefined}
        onContinueToRegister={() => {
          setError(null);
          setMode('register');
          setShowWelcome(false);
        }}
        onContinueToSignIn={() => {
          setError(null);
          setMode('signin');
          setShowWelcome(false);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen glow-site-bg text-[#1A1111] flex flex-col">
      <header className="w-full border-b border-[#F2DADA] bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setShowWelcome(true)}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
          >
            <ArrowLeft className="w-4 h-4 text-[#991B1B] shrink-0" />
            <span className="w-8 h-8 rounded-xl overflow-hidden bg-[#FCE8E8] border border-[#F2DADA] shrink-0">
              <img
                src="/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg"
                alt="GLOW UGANDA"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </span>
            <span className="font-display text-base sm:text-lg tracking-[0.12em] text-[#991B1B]">
              GLOW UGANDA
            </span>
          </button>
          <span className="hidden sm:inline text-xs text-[#6E5656] whitespace-nowrap shrink-0">
            Premium Beauty &amp; Skincare
          </span>
          <button
            type="button"
            onClick={handleDemoSignIn}
            disabled={loading}
            className="text-xs text-[#991B1B] hover:underline whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] flex items-center"
          >
            Demo Access
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Desktop Poster & Core Rules Column */}
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-between h-full min-h-[580px] rounded-3xl overflow-hidden border border-[#F2DADA] bg-[#FFF8F8] relative shadow-sm">
          {!posterError && (
            <img
              src={GLOW_UGANDA_POSTER}
              alt="GLOW UGANDA Premium Beauty and Skincare Product Line"
              referrerPolicy="no-referrer"
              onError={() => setPosterError(true)}
              className="absolute inset-0 w-full h-full object-cover object-top"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1A0D0D]/90 via-[#1A0D0D]/55 to-transparent" />

          <div className="relative z-10 p-9 flex flex-col justify-end h-full">
            <p className="text-xs tracking-[0.18em] text-[#FECACA] uppercase">
              GLOW UGANDA · Premium Beauty &amp; Skincare
            </p>
            <h2 className="font-display text-3xl text-white tracking-tight mt-2 leading-tight text-balance">
              Radiant Skin. Greater Returns.
            </h2>
            <p className="mt-2.5 text-sm text-rose-50/90 leading-relaxed max-w-md">
              Register for a {GLOW_FUNDING_RULES.welcomeBonus.toLocaleString('en-US')} UGX Welcome
              Bonus, collect 200 UGX daily check-ins, and earn across 60-day GLOW UGANDA skincare
              product plans.
            </p>

            <div className="mt-6 grid grid-cols-3 gap-4 pt-5 border-t border-white/20 text-xs">
              <div>
                <p className="text-rose-200">Welcome Bonus</p>
                <p className="tabular-nums text-base text-white mt-0.5">
                  {GLOW_FUNDING_RULES.welcomeBonus.toLocaleString('en-US')} UGX
                </p>
              </div>
              <div>
                <p className="text-rose-200">Min Deposit</p>
                <p className="tabular-nums text-base text-emerald-300 mt-0.5">
                  {GLOW_FUNDING_RULES.minDeposit.toLocaleString('en-US')} UGX
                </p>
              </div>
              <div>
                <p className="text-rose-200">Min Withdraw</p>
                <p className="tabular-nums text-base text-white mt-0.5">
                  {GLOW_FUNDING_RULES.minWithdrawal.toLocaleString('en-US')} UGX
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Auth Card */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="rounded-3xl bg-white border border-[#F2DADA] p-6 sm:p-8 shadow-sm">
            <div className="text-center mb-6">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl overflow-hidden bg-[#FCE8E8] border border-[#F2DADA] mb-3 lg:hidden">
                <img
                  src="/src/assets/images/glow_facial_kit_1797240584047.jpg"
                  alt="GLOW UGANDA"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <h1 className="font-display text-2xl sm:text-3xl text-[#1A1111] tracking-tight">
                {mode === 'register' ? 'Join GLOW UGANDA' : 'Sign in to GLOW UGANDA'}
              </h1>
              <p className="text-sm text-[#6E5656] mt-1.5">
                {mode === 'register'
                  ? `Create your account to receive a ${GLOW_FUNDING_RULES.welcomeBonus.toLocaleString('en-US')} UGX Welcome Bonus.`
                  : 'Access your GLOW UGANDA wallet and active 60-day plans.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="block text-xs text-[#5A4747] mb-1.5"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Samuel Okello"
                    className="w-full h-12 px-4 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm text-[#1A1111] placeholder:text-[#9A8181] focus:outline-none focus:border-[#991B1B] transition-colors"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-phone" className="block text-xs text-[#5A4747] mb-1.5">
                  Phone number
                </label>
                <div className="w-full h-12 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] focus-within:border-[#991B1B] flex items-center overflow-hidden transition-colors">
                  <div className="h-full px-3.5 bg-[#FDF2F2] border-r border-[#F2DADA] flex items-center gap-2 shrink-0 select-none">
                    <UgandaFlag className="w-6 h-4" />
                    <span className="text-sm text-[#1A1111] tabular-nums">+256</span>
                  </div>
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="772 104 820"
                    className="flex-1 h-full px-3.5 bg-transparent text-sm text-[#1A1111] placeholder:text-[#9A8181] tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs text-[#5A4747] mb-1.5">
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
                    placeholder="At least 6 characters"
                    className="w-full h-12 pl-4 pr-12 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm text-[#1A1111] placeholder:text-[#9A8181] focus:outline-none focus:border-[#991B1B] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-[#6E5656] hover:text-[#991B1B] cursor-pointer"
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
                      className="block text-xs text-[#5A4747] mb-1.5"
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
                        placeholder="Re-enter your password"
                        className="w-full h-12 pl-4 pr-12 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm text-[#1A1111] placeholder:text-[#9A8181] focus:outline-none focus:border-[#991B1B] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-[#6E5656] hover:text-[#991B1B] cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="auth-referral" className="block text-xs text-[#5A4747] mb-1.5">
                      Referral code
                    </label>
                    <input
                      id="auth-referral"
                      type="text"
                      value={referralCode}
                      maxLength={16}
                      onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                      placeholder="Optional referral code (e.g. GLW842)"
                      className="w-full h-12 px-4 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm tabular-nums tracking-wide text-[#1A1111] placeholder:text-[#9A8181] focus:outline-none focus:border-[#991B1B] transition-colors"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl glow-primary-gradient hover:brightness-110 active:scale-[0.99] text-white text-sm transition-all duration-150 cursor-pointer disabled:opacity-60 mt-2"
              >
                {loading
                  ? 'Processing...'
                  : mode === 'register'
                    ? 'Create account'
                    : 'Sign in'}
              </button>
            </form>

            <div className="mt-4 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setConfirmPassword('');
                  setMode((prev) => (prev === 'register' ? 'signin' : 'register'));
                }}
                className="px-5 min-h-[44px] rounded-xl border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] transition-colors cursor-pointer"
              >
                {mode === 'register' ? 'Back to sign in' : 'Create new account'}
              </button>

              <button
                type="button"
                onClick={handleDemoSignIn}
                disabled={loading}
                className="text-xs text-[#6E5656] hover:text-[#991B1B] transition-colors py-1.5 cursor-pointer"
              >
                Preview instant demo account (+256 772 104 820)
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
