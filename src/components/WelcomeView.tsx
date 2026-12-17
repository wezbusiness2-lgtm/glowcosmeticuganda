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
    <div className="min-h-screen glow-site-bg text-[#1A1111] flex flex-col">
      {/* Top Bar: 3 clean zones */}
      <header className="w-full border-b border-[#CFE0F5] bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="w-9 h-9 rounded-xl overflow-hidden bg-[#DCEBFF] border border-[#CFE0F5] shrink-0">
              <img
                src="/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg"
                alt="GLOW UGANDA"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </span>
            <span className="font-display text-base sm:text-lg tracking-[0.12em] text-[#991B1B] whitespace-nowrap shrink-0">
              GLOW UGANDA
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm text-[#5A4747]">
            <button
              type="button"
              onClick={onContinueToSignIn}
              className="hover:text-[#991B1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onContinueToRegister}
              className="hover:text-[#991B1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create account
            </button>
          </nav>

          <button
            type="button"
            onClick={onContinueToRegister}
            className="min-h-[40px] px-4 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150"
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
            <div className="w-full max-w-md lg:max-w-none rounded-3xl overflow-hidden border border-[#CFE0F5] bg-[#F3F8FF] shadow-sm relative aspect-[4/5]">
              {!posterError ? (
                <img
                  src={GLOW_WELCOME_POSTER}
                  alt="Glow Cosmetic Products — Mind, Body, Glow Merry Christmas and Happy New Year Showcase"
                  referrerPolicy="no-referrer"
                  onError={() => setPosterError(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full glow-rose-surface flex flex-col items-center justify-center p-8 text-center space-y-3">
                  <p className="font-display text-2xl text-[#991B1B]">GLOW Cosmetic Products</p>
                  <p className="text-sm text-[#5A4747]">
                    Mind, Body, Glow — Wishing You Glowing Beauty All Season Long
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Editorial Welcome & Registration Entry */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="rounded-3xl bg-white border border-[#CFE0F5] p-6 sm:p-9 space-y-6 shadow-xs">
              <div className="space-y-3">
                <p className="text-xs sm:text-sm text-[#991B1B]">
                  Glow Cosmetic Products · Mind, Body, Glow
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] text-[#1A1111] tracking-tight leading-[1.15] text-balance">
                  Wishing You Glowing Beauty &amp; Daily Returns
                </h1>
                <p className="text-sm sm:text-base text-[#5A4747] leading-relaxed">
                  Welcome to GLOW UGANDA. Create your member account to receive a{' '}
                  {GLOW_FUNDING_RULES.welcomeBonus.toLocaleString('en-US')} UGX Welcome Bonus, claim
                  200 UGX daily check-ins, and explore 60-day skincare product plans across Uganda.
                </p>
              </div>

              {referralCode && (
                <p className="text-xs sm:text-sm text-[#15803D] border-t border-[#CFE0F5] pt-4 tabular-nums">
                  Invitation code <span className="tracking-wider">{referralCode}</span> will be
                  applied automatically on registration.
                </p>
              )}

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={onContinueToRegister}
                  className="w-full min-h-[52px] px-6 rounded-2xl glow-primary-gradient hover:brightness-110 active:scale-[0.99] text-white text-sm sm:text-base inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all duration-150"
                >
                  <span>Continue to Registration</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onContinueToSignIn}
                  className="w-full min-h-[48px] px-6 rounded-2xl border border-[#CFE0F5] bg-[#F3F8FF] hover:bg-[#DCEBFF] text-[#991B1B] text-sm inline-flex items-center justify-center whitespace-nowrap cursor-pointer transition-colors duration-150"
                >
                  Already have an account? Sign in
                </button>
              </div>

              <div className="pt-4 border-t border-[#CFE0F5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5656]">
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
