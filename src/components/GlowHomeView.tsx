import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Receipt,
  Users,
  Wallet,
} from 'lucide-react';
import { GLOW_FUNDING_RULES, formatUGX } from '../data/glowPlans';
import { glowApi } from '../lib/api';
import type {
  GlowUserProfile,
  UserDashboardState,
  WalletTransaction,
} from '../types/glow';

interface GlowHomeViewProps {
  user: GlowUserProfile;
  transactions: WalletTransaction[];
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onOpenHistory: () => void;
  onGoToProducts: () => void;
  onGoToTeam: () => void;
  onDashboardUpdated: (state: UserDashboardState, message: string) => void;
}

const DEPOSIT_EXPIRY_MS = 5 * 60 * 1000;

function getDepositRemainingSeconds(tx: WalletTransaction, nowMs: number): number {
  const expiresMs = tx.expiresAt
    ? new Date(tx.expiresAt).getTime()
    : new Date(tx.createdAt).getTime() + DEPOSIT_EXPIRY_MS;
  if (!Number.isFinite(expiresMs)) return 0;
  return Math.max(0, Math.ceil((expiresMs - nowMs) / 1000));
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const GlowHomeView: React.FC<GlowHomeViewProps> = ({
  user,
  transactions,
  onOpenDeposit,
  onOpenWithdraw,
  onOpenHistory,
  onGoToProducts,
  onGoToTeam,
  onDashboardUpdated,
}) => {
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingTxId, setCheckingTxId] = useState<string | null>(null);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const syncedExpiredRef = useRef<Set<string>>(new Set());

  const getKampalaDay = (dateOrMs: string | number) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Kampala',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(typeof dateOrMs === 'number' ? new Date(dateOrMs) : new Date(dateOrMs));

  const checkInStatus = (() => {
    if (!user.lastCheckInAt) return { ready: true, hoursLeft: 0 };
    const lastMs = new Date(user.lastCheckInAt).getTime();
    const currentMs = Date.now();
    const elapsed = currentMs - lastMs;
    const cycleMs = 24 * 60 * 60 * 1000;
    const sameDay = getKampalaDay(lastMs) === getKampalaDay(currentMs);
    if (elapsed >= cycleMs && !sameDay) return { ready: true, hoursLeft: 0 };
    return {
      ready: false,
      hoursLeft: Math.max(1, Math.ceil((cycleMs - elapsed) / (60 * 60 * 1000))),
    };
  })();

  const handleDailyCheckIn = async () => {
    setCheckInError(null);
    setCheckingIn(true);
    try {
      const nextState = await glowApi.claimDailyCheckIn();
      onDashboardUpdated(
        nextState,
        'Daily Check-in (+200 UGX) added to Bonus Wallet (withdrawable after deposit & VIP).'
      );
    } catch (err) {
      setCheckInError(err instanceof Error ? err.message : 'Unable to claim daily check-in.');
    } finally {
      setCheckingIn(false);
    }
  };

  const handleCheckDeposit = async (txId: string) => {
    setCheckInError(null);
    setCheckingTxId(txId);
    try {
      const nextState = await glowApi.checkDeposit(txId);
      onDashboardUpdated(
        nextState,
        nextState.statusMessage ||
          (nextState.confirmed
            ? 'Deposit approved and added to your wallet.'
            : 'Deposit request is awaiting verification.')
      );
    } catch (err) {
      setCheckInError(err instanceof Error ? err.message : 'Unable to check deposit.');
    } finally {
      setCheckingTxId(null);
    }
  };

  const handleCheckWithdraw = async (txId: string) => {
    setCheckInError(null);
    setCheckingTxId(txId);
    try {
      const nextState = await glowApi.checkWithdraw(txId);
      onDashboardUpdated(
        nextState,
        nextState.statusMessage ||
          (nextState.confirmed
            ? 'Withdrawal payout completed.'
            : 'Withdrawal is processing.')
      );
    } catch (err) {
      setCheckInError(err instanceof Error ? err.message : 'Unable to check withdrawal status.');
    } finally {
      setCheckingTxId(null);
    }
  };

  const activePendingDeposit = transactions.find(
    (t) => t.type === 'Deposit' && t.status === 'Pending'
  );
  const activeProcessingWithdraw = transactions.find(
    (t) => t.type === 'Withdrawal' && t.status === 'Processing'
  );
  const pendingRemainingSeconds = activePendingDeposit
    ? getDepositRemainingSeconds(activePendingDeposit, nowMs)
    : 0;
  const homePollRef = useRef(false);

  useEffect(() => {
    if (!activePendingDeposit) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activePendingDeposit?.id]);

  useEffect(() => {
    if (!activePendingDeposit && !activeProcessingWithdraw) return;
    const pollTimer = window.setInterval(async () => {
      if (homePollRef.current) return;
      homePollRef.current = true;
      try {
        if (activePendingDeposit) {
          const nextState = await glowApi.checkDeposit(activePendingDeposit.id);
          const updated = nextState.transactions.find((t) => t.id === activePendingDeposit.id);
          if (nextState.confirmed || (updated && updated.status !== 'Pending')) {
            onDashboardUpdated(
              nextState,
              nextState.statusMessage ||
                (nextState.confirmed ? 'Deposit confirmed and added to your wallet.' : 'Deposit status updated.')
            );
          }
        } else if (activeProcessingWithdraw) {
          const nextState = await glowApi.checkWithdraw(activeProcessingWithdraw.id);
          const updated = nextState.transactions.find((t) => t.id === activeProcessingWithdraw.id);
          if (nextState.confirmed || (updated && updated.status !== 'Processing')) {
            onDashboardUpdated(
              nextState,
              nextState.statusMessage ||
                (nextState.confirmed ? 'Withdrawal payout completed.' : 'Withdrawal status updated.')
            );
          }
        }
      } catch {
        // Ignore transient background poll errors
      } finally {
        homePollRef.current = false;
      }
    }, 6000);
    return () => window.clearInterval(pollTimer);
  }, [activePendingDeposit?.id, activeProcessingWithdraw?.id, onDashboardUpdated]);

  useEffect(() => {
    if (!activePendingDeposit) return;
    if (pendingRemainingSeconds > 0) return;
    if (syncedExpiredRef.current.has(activePendingDeposit.id)) return;
    syncedExpiredRef.current.add(activePendingDeposit.id);
    glowApi
      .checkDeposit(activePendingDeposit.id)
      .then((nextState) => {
        onDashboardUpdated(
          nextState,
          nextState.statusMessage || 'Deposit request expired after 5 minutes.'
        );
      })
      .catch(() => {
        // Ignore transient sync errors
      });
  }, [activePendingDeposit, pendingRemainingSeconds, onDashboardUpdated]);

  const recentRequests = transactions
    .filter((t) => t.type === 'Deposit' || t.type === 'Withdrawal')
    .slice(0, 3);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Row 1: Two Large Action Cards (Deposit + Withdraw) */}
      <section aria-label="Wallet actions" className="grid grid-cols-2 gap-3.5 sm:gap-5">
        <button
          type="button"
          onClick={onOpenDeposit}
          className="min-h-[96px] sm:min-h-[108px] p-4 sm:p-6 rounded-2xl bg-white border border-[#D6E4F0] hover:border-[#2589F5] shadow-xs flex items-center gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer"
        >
          <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#DCFCE7] flex items-center justify-center shrink-0">
            <ArrowDownCircle className="w-6 h-6 text-[#15803D]" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-base sm:text-xl font-bold text-[#0D3B73] truncate">
              Deposit
            </p>
            <p className="text-xs sm:text-sm font-normal text-[#64748B] mt-0.5 truncate">
              Add funds (Min 15k)
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenWithdraw}
          className="min-h-[96px] sm:min-h-[108px] p-4 sm:p-6 rounded-2xl bg-white border border-[#D6E4F0] hover:border-[#2589F5] shadow-xs flex items-center gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer"
        >
          <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#E0EEFF] flex items-center justify-center shrink-0">
            <ArrowUpCircle className="w-6 h-6 text-[#1267DC]" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-base sm:text-xl font-bold text-[#0D3B73] truncate">
              Withdraw
            </p>
            <p className="text-xs sm:text-sm font-normal text-[#64748B] mt-0.5 truncate">
              {user.withdrawRestricted
                ? 'Restricted'
                : user.hasVipPlan
                  ? 'Request payout'
                  : 'After having VIP'}
            </p>
          </div>
        </button>
      </section>

      {/* Row 2: Available Wallet Balance Card */}
      <section
        aria-label="Wallet balance summary"
        className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="w-14 h-14 rounded-2xl glow-primary-gradient flex items-center justify-center shrink-0 shadow-xs">
              <Wallet className="w-7 h-7 text-white" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-[0.1em] text-[#64748B] uppercase">
                AVAILABLE WALLET BALANCE
              </p>
              <p className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#0D3B73] tabular-nums tracking-tight">
                UGX {user.withdrawableWallet.toLocaleString('en-US')}
              </p>
            </div>
          </div>

          <div className="text-right hidden sm:block shrink-0">
            <p className="text-xs font-normal text-[#64748B]">Withdrawal Status</p>
            <p
              className={`text-sm font-semibold mt-0.5 ${
                user.withdrawRestricted
                  ? 'text-[#DC2626]'
                  : user.hasVipPlan
                    ? 'text-[#15803D]'
                    : 'text-[#1267DC]'
              }`}
            >
              {user.withdrawRestricted
                ? 'Restricted'
                : user.hasVipPlan
                  ? 'Withdraw Active'
                  : 'Activates after VIP'}
            </p>
          </div>
        </div>

        {/* Bonus Wallet & Daily Check-in Card */}
        <div className="rounded-2xl bg-[#F4F9FF] border border-[#D6E4F0] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium tracking-[0.08em] text-[#64748B] uppercase">
              Bonus &amp; Daily Check-in
            </p>
            <p className="font-display text-lg sm:text-xl font-bold text-[#0D3B73] tabular-nums">
              UGX {user.bonusWallet.toLocaleString('en-US')}
            </p>
            <p className="text-xs font-normal text-[#64748B]">
              {user.hasVipPlan && user.hasSuccessfulDeposit
                ? 'Unlocked for withdrawal'
                : 'Unlocks after deposit & VIP'}
            </p>
          </div>

          {checkInStatus.ready ? (
            <button
              type="button"
              disabled={checkingIn}
              onClick={handleDailyCheckIn}
              className="w-full sm:w-auto min-h-[52px] sm:min-h-[56px] px-6 sm:px-8 py-3 rounded-2xl glow-green-gradient hover:brightness-105 text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center cursor-pointer disabled:opacity-60 shadow-xs transition-all duration-150"
            >
              <span>{checkingIn ? 'Claiming...' : 'Daily Check-in (+200 UGX)'}</span>
            </button>
          ) : (
            <div className="w-full sm:w-auto min-h-[52px] sm:min-h-[56px] px-5 sm:px-7 py-3 rounded-2xl bg-white border border-[#BBF7D0] inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-[#15803D]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Checked in today · Resets in {checkInStatus.hoursLeft}h</span>
            </div>
          )}
        </div>

        {checkInError && <p className="text-xs font-medium text-[#DC2626]">{checkInError}</p>}
      </section>

      {/* Row 3: Ledger Caption & Quick History Link */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-sm font-normal text-[#475569]">
          Live balance from your secure GLOW UGANDA wallet ledger.
        </p>
        <button
          type="button"
          onClick={onOpenHistory}
          className="text-sm font-semibold text-[#1267DC] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Receipt className="w-4 h-4" />
          <span>Transaction history</span>
        </button>
      </div>

      {/* Pending Deposit Request & Recent Requests */}
      {(activePendingDeposit || recentRequests.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {activePendingDeposit && (
            <section className="lg:col-span-5 rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 text-center space-y-3.5 shadow-xs">
              <div className="w-11 h-11 rounded-2xl bg-[#E0EEFF] flex items-center justify-center mx-auto">
                <Clock
                  className={`w-5 h-5 ${
                    pendingRemainingSeconds <= 0 ? 'text-[#DC2626]' : 'text-[#1267DC]'
                  }`}
                />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[#0D3B73]">
                  {pendingRemainingSeconds <= 0 ? 'Deposit expired' : 'Deposit pending'}
                </h2>
                <p className="text-xs sm:text-sm font-normal text-[#64748B] leading-relaxed">
                  {pendingRemainingSeconds <= 0 ? (
                    <>
                      Your {formatUGX(activePendingDeposit.amount)} deposit request expired after 5
                      minutes.
                    </>
                  ) : (
                    <>
                      Your{' '}
                      <span className="font-semibold text-[#0D3B73]">
                        {activePendingDeposit.method}
                      </span>{' '}
                      request for{' '}
                      <span className="font-semibold text-[#1267DC] tabular-nums">
                        {formatUGX(activePendingDeposit.amount)}
                      </span>{' '}
                      is awaiting verification.
                    </>
                  )}
                </p>
              </div>
              {pendingRemainingSeconds > 0 ? (
                <>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0F7FF] border border-[#D6E4F0] text-xs font-medium text-[#1267DC] tabular-nums">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Expires in {formatCountdown(pendingRemainingSeconds)}</span>
                  </div>
                  <button
                    type="button"
                    disabled={checkingTxId === activePendingDeposit.id}
                    onClick={() => handleCheckDeposit(activePendingDeposit.id)}
                    className="w-full min-h-[44px] px-5 rounded-xl glow-primary-gradient hover:brightness-105 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {checkingTxId === activePendingDeposit.id ? 'Checking...' : 'Check status'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenDeposit}
                  className="w-full min-h-[44px] px-5 rounded-xl glow-green-gradient hover:brightness-105 text-white text-sm font-semibold cursor-pointer"
                >
                  Start new deposit
                </button>
              )}
            </section>
          )}

          {recentRequests.length > 0 && (
            <section
              className={`${
                activePendingDeposit ? 'lg:col-span-7' : 'lg:col-span-12'
              } rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 shadow-xs`}
            >
              <div className="flex items-center justify-between gap-4 mb-3">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0D3B73]">
                  My requests
                </h2>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="text-xs font-semibold text-[#1267DC] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>

              <div className="divide-y divide-[#E2ECF5]">
                {recentRequests.map((req) => {
                  const isPending = req.status === 'Pending' || req.status === 'Processing';
                  const isFailed = req.status === 'Failed' || req.status === 'Expired';
                  const formattedDate = new Date(req.createdAt).toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });
                  return (
                    <div
                      key={req.id}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {req.type === 'Daily Check-in' ? 'Checkin' : req.type}
                        </p>
                        <p className="text-xs font-normal text-[#64748B] tabular-nums">
                          {formattedDate} · {req.method}
                        </p>
                        {req.status === 'Pending' && req.type === 'Deposit' && (
                          <button
                            type="button"
                            disabled={checkingTxId === req.id}
                            onClick={() => handleCheckDeposit(req.id)}
                            className="mt-1 min-h-[34px] px-3.5 rounded-lg border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#1267DC] cursor-pointer disabled:opacity-60"
                          >
                            {checkingTxId === req.id ? 'Checking...' : 'Check status'}
                          </button>
                        )}
                        {req.status === 'Processing' && req.type === 'Withdrawal' && (
                          <button
                            type="button"
                            disabled={checkingTxId === req.id}
                            onClick={() => handleCheckWithdraw(req.id)}
                            className="mt-1 min-h-[34px] px-3.5 rounded-lg border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#1267DC] cursor-pointer disabled:opacity-60"
                          >
                            {checkingTxId === req.id ? 'Checking...' : 'Check payout'}
                          </button>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold text-[#0F172A] tabular-nums">
                          {formatUGX(Math.abs(req.amount))}
                        </p>
                        {req.type === 'Withdrawal' && typeof req.netAmount === 'number' && (
                          <p className="text-[11px] font-medium text-[#15803D] tabular-nums">
                            Net: {formatUGX(req.netAmount)}
                          </p>
                        )}
                        <p
                          className={`text-xs font-medium mt-0.5 ${
                            isFailed
                              ? 'text-[#DC2626]'
                              : isPending
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                          }`}
                        >
                          {req.status === 'Completed' ? 'Approved' : req.status}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Row 4: DISCOVER / Explore Glow */}
      <section aria-label="Discover GLOW UGANDA" className="space-y-3.5">
        <div className="flex items-end justify-between gap-4 px-1">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[#1267DC] uppercase">
              DISCOVER
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0D3B73] tracking-tight mt-0.5">
              Explore Glow
            </h2>
          </div>
          <span className="w-10 h-10 rounded-xl overflow-hidden border border-[#D6E4F0] bg-[#E0EEFF] shrink-0">
            <img
              src="/src/assets/images/glow_royal_elixir_1797240539327.jpg"
              alt="GLOW UGANDA Beauty Line"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </span>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onGoToProducts}
            className="w-full rounded-2xl bg-white border border-[#D6E4F0] hover:border-[#2589F5] p-4 sm:p-5 flex items-center justify-between gap-4 text-left shadow-xs transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-14 h-14 rounded-2xl overflow-hidden bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0">
                <img
                  src="/src/assets/images/glow_facial_kit_1797240584047.jpg"
                  alt="GLOW UGANDA Skincare Products"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </span>
              <div className="min-w-0">
                <p className="font-display text-base sm:text-lg font-bold text-[#0D3B73]">
                  GLOW UGANDA products
                </p>
                <p className="text-xs sm:text-sm font-normal text-[#64748B] mt-0.5">
                  Open Product page for skincare plans (10k - 2M UGX) &amp; midnight daily returns.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#1267DC] shrink-0" />
          </button>

          <button
            type="button"
            onClick={onGoToTeam}
            className="w-full rounded-2xl bg-white border border-[#D6E4F0] hover:border-[#2589F5] p-4 sm:p-5 flex items-center justify-between gap-4 text-left shadow-xs transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-12 h-12 rounded-2xl bg-[#E0EEFF] flex items-center justify-center shrink-0">
                <Users className="w-6 h-6 text-[#1267DC]" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-base sm:text-lg font-bold text-[#0D3B73]">
                  Grow with your community
                </p>
                <p className="text-xs sm:text-sm font-normal text-[#64748B] mt-0.5">
                  Your team and 20%, 2%, 1% referral rewards appear here.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#1267DC] shrink-0" />
          </button>
        </div>
      </section>

      {/* Funding Rules Summary Strip */}
      <section
        aria-label="Platform funding rules"
        className="rounded-2xl bg-white border border-[#D6E4F0] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#E2ECF5] shadow-xs"
      >
        <div className="p-4">
          <p className="text-xs font-normal text-[#64748B]">Welcome Bonus</p>
          <p className="mt-1 font-display text-base sm:text-lg font-bold text-[#1267DC] tabular-nums">
            {GLOW_FUNDING_RULES.welcomeBonus.toLocaleString('en-US')} UGX
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-normal text-[#64748B]">Daily Check-in</p>
          <p className="mt-1 font-display text-base sm:text-lg font-bold text-[#15803D] tabular-nums">
            200 UGX
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-normal text-[#64748B]">Minimum Deposit</p>
          <p className="mt-1 font-display text-base sm:text-lg font-bold text-[#0D3B73] tabular-nums">
            {GLOW_FUNDING_RULES.minDeposit.toLocaleString('en-US')} UGX
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-normal text-[#64748B]">Minimum Withdraw</p>
          <p className="mt-1 font-display text-base sm:text-lg font-bold text-[#0D3B73] tabular-nums">
            3,000 UGX
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-normal text-[#64748B]">Withdraw Fee</p>
          <p className="mt-1 font-display text-base sm:text-lg font-bold text-[#0D3B73] tabular-nums">
            {GLOW_FUNDING_RULES.withdrawalFeePercent}%
          </p>
        </div>
      </section>
    </div>
  );
};
