import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Landmark,
  Link2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { GLOW_PRODUCT_PLANS, formatUGX } from '../data/glowPlans';
import { glowApi } from '../lib/api';
import type {
  ActiveProductPlan,
  GlowUserProfile,
  UserDashboardState,
  WithdrawPayoutMethod,
} from '../types/glow';
import { InvestorLiveChat } from './InvestorLiveChat';
import { UgandaFlag } from './UgandaFlag';

interface ProfileViewProps {
  user: GlowUserProfile;
  activePlans: ActiveProductPlan[];
  onExploreProducts: () => void;
  onUpdated: (state: UserDashboardState, message: string) => void;
  onLoggedOut: () => void;
}

const FAQS = [
  {
    q: 'What are GLOW UGANDA’s Welcome Bonus & Daily Check-in Rules?',
    a: 'New registration awards 3,000 UGX and Daily Check-in awards 200 UGX once a day (resetting every 24 hours). Welcome bonus and daily check-in credits cannot buy VIP plans or generate referral bonuses, and unlock for withdrawal after you complete a successful deposit (min 10,000 UGX) and have a VIP product plan.',
  },
  {
    q: 'How does daily product income reflect and how do withdrawals work?',
    a: 'Manual claiming is disabled. All daily income from active 60-day GLOW UGANDA skincare products reflects automatically in your Main Wallet at midnight (00:00 EAT). Withdrawals activate after having a VIP product plan and bonding your withdrawal account (3,000 UGX minimum daily from 9am - 9pm), and you receive the exact net payout after the 15% withdrawal fee.',
  },
  {
    q: 'How does the 20-2-1 Referral System work?',
    a: 'When someone registers with your referral code and activates a VIP product using deposited/earned funds, you earn 20% on Level 1, 2% on Level 2, and 1% on Level 3 directly into your Main Wallet.',
  },
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  activePlans,
  onExploreProducts,
  onUpdated,
  onLoggedOut,
}) => {
  const bonded = user.boundWithdrawAccount ?? null;
  const [method, setMethod] = useState<WithdrawPayoutMethod>(
    bonded?.method ?? 'MTN Mobile Money'
  );
  const [accountNumber, setAccountNumber] = useState(
    bonded?.accountNumber ?? `0${user.phone.replace(/^0+/, '')}`
  );
  const [accountName, setAccountName] = useState(bonded?.accountName ?? user.fullName);
  const [savingBond, setSavingBond] = useState(false);
  const [bondError, setBondError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [copiedReferral, setCopiedReferral] = useState(false);

  const handleCopyReferralCode = async () => {
    try {
      await navigator.clipboard.writeText(user.referralCode);
      setCopiedReferral(true);
      setTimeout(() => setCopiedReferral(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  const totalInvested = activePlans.reduce((acc, p) => acc + p.investAmount, 0);
  const totalEarned = activePlans.reduce((acc, p) => acc + p.totalEarned, 0);
  const activeCount = activePlans.filter((p) => p.status === 'Active').length;

  const getNextMidnightLabel = (plan: ActiveProductPlan): string => {
    if (plan.status !== 'Active' || plan.daysClaimed >= plan.cycleDays) {
      return 'Cycle Completed';
    }
    const dayMs = 24 * 60 * 60 * 1000;
    const ugandaOffsetMs = 3 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const lastMs = new Date(plan.lastClaimedAt).getTime();
    const nowDayIdx = Math.floor((nowMs + ugandaOffsetMs) / dayMs);
    const lastDayIdx = Number.isFinite(lastMs)
      ? Math.floor((lastMs + ugandaOffsetMs) / dayMs)
      : nowDayIdx;
    if (nowDayIdx > lastDayIdx) {
      return 'Settling midnight credit';
    }
    const nextMidnightMs = (nowDayIdx + 1) * dayMs - ugandaOffsetMs;
    const remainingMs = Math.max(0, nextMidnightMs - nowMs);
    const hrs = Math.floor(remainingMs / (60 * 60 * 1000));
    const mins = Math.floor((remainingMs % (60 * 60 * 1000)) / (60 * 1000));
    if (hrs > 0) {
      return `Midnight credit in ${hrs}h ${mins}m`;
    }
    return `Midnight credit in ${Math.max(1, mins)}m`;
  };

  const handleBindAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBondError(null);
    setSavingBond(true);
    try {
      const nextState = await glowApi.bindWithdrawAccount({
        method,
        accountNumber,
        accountName,
      });
      onUpdated(nextState, 'Withdrawal account bonded to your GLOW UGANDA profile.');
    } catch (err) {
      setBondError(
        err instanceof Error ? err.message : 'Unable to bond withdrawal account.'
      );
    } finally {
      setSavingBond(false);
    }
  };

  const handleSignOut = async () => {
    await glowApi.logout();
    onLoggedOut();
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold tracking-[0.14em] text-[#1267DC] uppercase">
          Mine &amp; Security
        </p>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0D3B73] tracking-tight mt-1">
          Account Bonding, Plans &amp; Support
        </h1>
      </div>

      {/* Row 1: Account Bonding for Withdraw + Account Security */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 rounded-2xl bg-white border border-[#D6E4F0] p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#E0EEFF] flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4 text-[#1267DC]" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-base text-[#0D3B73] truncate">
                  Account Bonding for Withdraw
                </h2>
                <p className="text-[11px] text-[#64748B] truncate">
                  {bonded
                    ? 'Bonded once & locked for payouts'
                    : 'Bind your payout account once'}
                </p>
              </div>
            </div>

            <span
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium border shrink-0 ${
                bonded
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                  : 'bg-[#F0F7FF] border-[#D6E4F0] text-[#1267DC]'
              }`}
            >
              {bonded ? 'Bonded & Locked' : 'Not Bonded'}
            </span>
          </div>

          {bonded ? (
            <div className="rounded-xl glow-rose-surface border border-[#D6E4F0] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D]">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Locked Once</span>
                </span>
                <span className="text-[11px] text-[#64748B] tabular-nums">
                  {new Date(bonded.boundAt).toLocaleDateString()}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#D6E4F0]">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64748B]">Channel</p>
                  <p className="font-medium text-[#0F172A] truncate mt-0.5">{bonded.method}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64748B]">Number</p>
                  <p className="font-semibold text-[#1267DC] tabular-nums truncate mt-0.5">
                    {bonded.accountNumber}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64748B]">Name</p>
                  <p className="font-medium text-[#0F172A] truncate mt-0.5">{bonded.accountName}</p>
                </div>
              </div>
            </div>
          ) : (
            <>
              {bondError && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
                  {bondError}
                </div>
              )}

              <form onSubmit={handleBindAccount} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="bond-method"
                      className="block text-[11px] font-semibold text-[#0F172A] mb-1"
                    >
                      Payout Channel
                    </label>
                    <select
                      id="bond-method"
                      value={method}
                      onChange={(e) => setMethod(e.target.value as WithdrawPayoutMethod)}
                      className="w-full h-10 px-3 rounded-lg bg-[#F8FBFF] border border-[#CBD5E1] text-xs text-[#0F172A] focus:outline-none focus:border-[#2589F5]"
                    >
                      <option value="MTN Mobile Money">MTN Mobile Money</option>
                      <option value="Airtel Money">Airtel Money</option>
                      <option value="Bank Account">Bank Account</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="bond-holder"
                      className="block text-[11px] font-semibold text-[#0F172A] mb-1"
                    >
                      Account Holder Name
                    </label>
                    <input
                      id="bond-holder"
                      type="text"
                      required
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="Registered name"
                      className="w-full h-10 px-3 rounded-lg bg-[#F8FBFF] border border-[#CBD5E1] text-xs text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="bond-number"
                    className="block text-[11px] font-semibold text-[#0F172A] mb-1"
                  >
                    {method === 'Bank Account'
                      ? 'Bank Account Number'
                      : 'Mobile Money Number (Uganda)'}
                  </label>
                  <div className="flex items-stretch rounded-lg bg-[#F8FBFF] border border-[#CBD5E1] focus-within:border-[#2589F5] overflow-hidden">
                    <div className="h-10 px-3 bg-[#E8F2FF] border-r border-[#D6E4F0] flex items-center gap-1.5 shrink-0">
                      {method === 'Bank Account' ? (
                        <Landmark className="w-3.5 h-3.5 text-[#1267DC]" />
                      ) : (
                        <>
                          <UgandaFlag className="w-4 h-3" />
                          <span className="text-[11px] font-medium text-[#0D3B73] tabular-nums">
                            +256
                          </span>
                        </>
                      )}
                    </div>
                    <input
                      id="bond-number"
                      type={method === 'Bank Account' ? 'text' : 'tel'}
                      required
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder={
                        method === 'Bank Account' ? 'Enter account number' : '0772104820'
                      }
                      className="flex-1 min-w-0 h-10 px-3 bg-transparent text-xs text-[#0F172A] tabular-nums placeholder:text-[#7A869A] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingBond}
                  className="min-h-[40px] px-5 rounded-lg glow-green-gradient hover:brightness-105 text-white font-semibold text-xs transition-all duration-150 cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  {savingBond ? 'Bonding...' : 'Bond Withdraw Account'}
                </button>
              </form>
            </>
          )}
        </section>

        <section className="lg:col-span-7 rounded-3xl bg-white border border-[#D6E4F0] p-6 flex flex-col justify-between gap-6 shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E0EEFF] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[#1267DC]" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#0D3B73]">Account Security</h2>
                <p className="text-xs text-[#64748B]">GLOW UGANDA encrypted session active</p>
              </div>
            </div>

            <dl className="pt-4 border-t border-[#D6E4F0] space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#64748B]">Username</dt>
                <dd className="font-medium text-[#0F172A]">{user.fullName}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#64748B]">Registered Phone</dt>
                <dd className="font-medium text-[#0F172A] inline-flex items-center gap-2 tabular-nums">
                  <UgandaFlag className="w-5 h-3.5" />
                  <span>
                    {user.countryCode} {user.phone}
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#64748B]">Referral Code</dt>
                <dd className="inline-flex items-center gap-2">
                  <span className="tabular-nums font-semibold text-[#1267DC]">
                    {user.referralCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyReferralCode}
                    className="px-2 py-0.5 rounded-lg border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-[11px] font-medium text-[#1267DC] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedReferral ? (
                      <>
                        <Check className="w-3 h-3 text-[#15803D]" />
                        <span className="text-[#15803D]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B]">Member Since</dt>
                <dd className="text-[#0F172A] tabular-nums">
                  {new Date(user.createdAt).toLocaleDateString()}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B]">Bonded Withdraw</dt>
                <dd className={`font-medium ${bonded ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                  {bonded ? bonded.method : 'Not Bonded Yet'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B]">Withdrawal Status</dt>
                <dd
                  className={`font-medium ${
                    user.withdrawRestricted
                      ? 'text-[#DC2626]'
                      : user.hasVipPlan
                        ? 'text-[#15803D]'
                        : 'text-[#B45309]'
                  }`}
                >
                  {user.withdrawRestricted
                    ? 'Restricted'
                    : user.hasVipPlan
                      ? 'Active (VIP Holder)'
                      : 'Inactive (VIP Plan Required)'}
                </dd>
              </div>
            </dl>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[48px] px-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </section>
      </div>

      {/* Row 2: My Plans (Moved from Product Page) */}
      <section aria-label="My active products" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#1267DC] uppercase">
              My Plans
            </p>
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#0D3B73] tracking-tight mt-0.5">
              Active GLOW UGANDA Products
            </h2>
          </div>
          <button
            type="button"
            onClick={onExploreProducts}
            className="min-h-[38px] px-4 rounded-xl border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-[#0D3B73] font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Browse Products
          </button>
        </div>

        {/* Compact Summary Ledger */}
        <div className="rounded-2xl bg-white border border-[#D6E4F0] grid grid-cols-3 divide-x divide-[#D6E4F0] shadow-xs">
          <div className="p-3 sm:p-3.5">
            <p className="text-[11px] text-[#64748B] truncate">Active Plans</p>
            <p className="mt-0.5 font-display font-bold text-base sm:text-xl text-[#0D3B73] tabular-nums">
              {activeCount}
            </p>
          </div>
          <div className="p-3 sm:p-3.5">
            <p className="text-[11px] text-[#64748B] truncate">Total Invested</p>
            <p className="mt-0.5 font-display font-bold text-sm sm:text-xl text-[#0F172A] tabular-nums truncate">
              {formatUGX(totalInvested)}
            </p>
          </div>
          <div className="p-3 sm:p-3.5">
            <p className="text-[11px] text-[#64748B] truncate">Income Reflected</p>
            <p className="mt-0.5 font-display font-bold text-sm sm:text-xl text-[#15803D] tabular-nums truncate">
              +{formatUGX(totalEarned)}
            </p>
          </div>
        </div>

        {/* Automatic Midnight Income Notice */}
        <div className="rounded-xl glow-rose-surface border border-[#D6E4F0] px-3.5 py-2.5 flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[#E0EEFF] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1267DC]" />
          </div>
          <p className="text-[11px] sm:text-xs text-[#475569] leading-snug">
            Daily product income reflects automatically in your{' '}
            <span className="font-semibold text-[#0D3B73]">Withdrawable Wallet</span> at midnight (00:00 EAT).
          </p>
        </div>

        {activePlans.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#D6E4F0] p-5 text-center space-y-2.5 shadow-xs">
            <p className="font-display font-bold text-base text-[#0D3B73]">No active products yet</p>
            <p className="text-xs text-[#64748B] max-w-md mx-auto">
              Visit the Product page to activate any GLOW UGANDA skincare product and start
              earning daily UGX income.
            </p>
            <div>
              <button
                type="button"
                onClick={onExploreProducts}
                className="min-h-[38px] px-4 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs cursor-pointer"
              >
                Explore Products
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activePlans.map((plan) => {
              const nextMidnightLabel = getNextMidnightLabel(plan);
              const progressPct = Math.min(
                100,
                Math.round((plan.daysClaimed / plan.cycleDays) * 100)
              );
              const catalogPlan = GLOW_PRODUCT_PLANS.find((p) => p.id === plan.planId);

              return (
                <article
                  key={plan.id}
                  className="rounded-2xl bg-white border border-[#D6E4F0] p-4 flex flex-col justify-between gap-3 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {catalogPlan?.image && (
                          <img
                            src={catalogPlan.image}
                            alt={plan.productName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-cover border border-[#D6E4F0] shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B] truncate">
                            {plan.cycleDays}d · {plan.status}
                          </p>
                          <h3 className="font-display font-bold text-sm sm:text-base text-[#0D3B73] truncate">
                            {plan.productName}
                          </h3>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[10px] text-[#64748B]">Daily</p>
                        <p className="text-xs font-semibold text-[#15803D] tabular-nums">
                          +{formatUGX(plan.dailyIncome)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#64748B]">Progress</span>
                        <span className="font-medium text-[#0F172A] tabular-nums">
                          Day {plan.daysClaimed}/{plan.cycleDays} ({progressPct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#E8F2FF] overflow-hidden border border-[#D6E4F0]">
                        <div
                          className="h-full glow-primary-gradient rounded-full transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    <dl className="mt-3 pt-2.5 border-t border-[#E2ECF7] grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <dt className="text-[#64748B]">Price</dt>
                        <dd className="text-xs font-medium text-[#0F172A] tabular-nums">
                          {formatUGX(plan.investAmount)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Credited</dt>
                        <dd className="text-xs font-semibold text-[#1267DC] tabular-nums">
                          {formatUGX(plan.totalEarned)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {plan.status === 'Completed' ? (
                    <div className="min-h-[34px] px-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center text-[11px] font-medium text-[#15803D]">
                      60-Day Cycle Completed
                    </div>
                  ) : (
                    <div className="min-h-[34px] px-3 rounded-lg bg-[#F0F7FF] border border-[#D6E4F0] flex items-center justify-center gap-1.5 text-[11px] text-[#475569]">
                      <Clock className="w-3.5 h-3.5 text-[#1267DC] shrink-0" />
                      <span className="tabular-nums truncate">{nextMidnightLabel}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Row 3: Official Groups & Channels */}
      <section aria-label="Official community groups" className="space-y-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#1267DC] uppercase">
            Groups
          </p>
          <h2 className="font-display font-bold text-lg sm:text-xl text-[#0D3B73] tracking-tight mt-0.5">
            GLOW COSMETICS Channels &amp; Groups
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <a
            href="https://whatsapp.com/channel/0029VbE8F4w2ZjCmOfuMbk2Q"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl bg-white border border-[#D6E4F0] hover:border-[#16A34A]/50 p-4 flex items-center justify-between gap-3 shadow-xs transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#ECFDF3] border border-[#BBF7D0] flex items-center justify-center shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="w-5 h-5 fill-[#16A34A]"
                >
                  <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.59 5.95L0 24l6.33-1.66a11.87 11.87 0 0 0 5.73 1.46h.01c6.57 0 11.9-5.33 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.06 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.84 9.84 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.9-9.88 9.9Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-[#0D3B73] truncate">
                  WhatsApp Channel
                </p>
                <p className="text-[11px] text-[#64748B] truncate">
                  Follow GLOW COSMETICS on WhatsApp
                </p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-lg bg-[#ECFDF3] text-[#15803D] font-semibold text-xs inline-flex items-center gap-1 shrink-0">
              <span>Join</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </span>
          </a>

          <a
            href="https://t.me/+cykem4y79LlhZTU0"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl bg-white border border-[#D6E4F0] hover:border-[#2589F5]/50 p-4 flex items-center justify-between gap-3 shadow-xs transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#E0EEFF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="w-5 h-5 fill-[#1267DC]"
                >
                  <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42Z" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-[#0D3B73] truncate">
                  Telegram Group
                </p>
                <p className="text-[11px] text-[#64748B] truncate">
                  Join official GLOW community group
                </p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-lg bg-[#E0EEFF] text-[#1267DC] font-semibold text-xs inline-flex items-center gap-1 shrink-0">
              <span>Join</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </span>
          </a>
        </div>
      </section>

      {/* Row 4: Live Chat with Admin (Moved from Help Page) */}
      <InvestorLiveChat user={user} />

      {/* Row 4: Frequently Asked (Moved from Help Page) */}
      <section aria-label="Frequently Asked Questions" className="space-y-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-[#1267DC] uppercase">
            Quick Answers
          </p>
          <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0D3B73] mt-1">
            Frequently Asked
          </h2>
        </div>
        <div className="space-y-2.5">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl bg-white border border-[#D6E4F0] overflow-hidden shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between gap-4 text-left text-sm font-medium text-[#0D3B73] cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#1267DC] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-[#475569] leading-relaxed border-t border-[#E2ECF7] pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
