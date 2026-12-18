import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { GLOW_FUNDING_RULES, GLOW_WELCOME_POSTER } from '../data/glowPlans';

interface WelcomeViewProps {
  referralCode?: string;
  onContinueToRegister: () => void;
  onContinueToSignIn: () => void;
}

export const WelcomeView: React.FC<WelcomeViewProps> = ({
  referralCode,
  onContinueToRegister,
  onContinueToSignIn,
}) => {
  const [posterError, setPosterError] = useState(false);

  return (
    <div className="min-h-screen glow-auth-bg text-[#0F172A] flex flex-col">
      {/* Top Bar: 3 clean zones */}
      <header className="w-full border-b border-[#D6E4F0] bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="w-9 h-9 rounded-xl overflow-hidden bg-[#E0EEFF] border border-[#D6E4F0] shrink-0">
              <img
                src="/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg"
                alt="GLOW UGANDA"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </span>
            <span className="font-display font-bold text-base sm:text-lg tracking-[0.06em] text-[#0D3B73] whitespace-nowrap shrink-0">
              GLOW UGANDA
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <button
              type="button"
              onClick={onContinueToSignIn}
              className="hover:text-[#0D3B73] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onContinueToRegister}
              className="hover:text-[#0D3B73] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create account
            </button>
          </nav>

          <button
            type="button"
            onClick={onContinueToRegister}
            className="min-h-[40px] px-4 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150 shadow-xs"
          >
            Register now
          </button>
        </div>
      </header>

      {/* Main Welcome Showcase Window */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-10 flex flex-col justify-center space-y-6 sm:space-y-8">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 items-stretch">
          {/* Attached Glow Cosmetic Products Seasonal Poster */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <div className="w-full max-w-md lg:max-w-none rounded-[28px] overflow-hidden border border-white/40 bg-[#F0F7FF] shadow-lg relative aspect-[4/5]">
              {!posterError ? (
                <img
                  src={GLOW_WELCOME_POSTER}
                  alt="Glow Cosmetic Products — Mind, Body, Glow Showcase"
                  referrerPolicy="no-referrer"
                  onError={() => setPosterError(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full glow-rose-surface flex flex-col items-center justify-center p-8 text-center space-y-3">
                  <p className="font-display font-bold text-2xl text-[#0D3B73]">
                    GLOW Cosmetic Products
                  </p>
                  <p className="text-sm text-[#64748B]">
                    Mind, Body, Glow — Wishing You Glowing Beauty All Season Long
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Editorial Welcome & Registration Entry */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="rounded-[28px] bg-white border border-white/70 p-6 sm:p-9 space-y-6 shadow-[0_20px_50px_rgba(9,55,115,0.18)]">
              <div className="space-y-3">
                <p className="text-xs sm:text-sm font-semibold text-[#1267DC]">
                  Glow Cosmetic Products · Mind, Body, Glow
                </p>
                <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.65rem] text-[#0D3B73] tracking-tight leading-[1.15] text-balance">
                  Wishing You Glowing Beauty &amp; Daily Returns
                </h1>
                <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
                  Welcome to GLOW UGANDA. Create your member account to receive a{' '}
                  {GLOW_FUNDING_RULES.welcomeBonus.toLocaleString('en-US')} UGX Welcome Bonus, claim
                  200 UGX daily check-ins, and explore 60-day skincare product plans across Uganda.
                </p>
              </div>

              {referralCode && (
                <p className="text-xs sm:text-sm font-medium text-[#15803D] border-t border-[#E2ECF7] pt-4 tabular-nums">
                  Invitation code <span className="tracking-wider font-semibold">{referralCode}</span> will be
                  applied automatically on registration.
                </p>
              )}

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={onContinueToRegister}
                  className="w-full min-h-[52px] px-6 rounded-2xl glow-green-gradient hover:brightness-105 active:scale-[0.99] text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all duration-150 shadow-[0_6px_16px_rgba(22,163,74,0.28)]"
                >
                  <span>Continue to Registration</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onContinueToSignIn}
                  className="w-full min-h-[48px] px-6 rounded-2xl border border-[#CBD5E1] bg-[#F8FBFF] hover:bg-[#E0EEFF] text-[#0D3B73] font-semibold text-sm inline-flex items-center justify-center whitespace-nowrap cursor-pointer transition-colors duration-150"
                >
                  Already have an account? Sign in
                </button>
              </div>

              <div className="pt-4 border-t border-[#E2ECF7] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                <span>GLOW UGANDA</span>
                <span>Kampala, Uganda</span>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
