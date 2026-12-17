import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Receipt,
  Smartphone,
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
    const nowMs = Date.now();
    const elapsed = nowMs - lastMs;
    const cycleMs = 24 * 60 * 60 * 1000;
    const sameDay = getKampalaDay(lastMs) === getKampalaDay(nowMs);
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
      if (nextState.gatewayConfirmed) {
        onDashboardUpdated(
          nextState,
          nextState.gatewayMessage || 'Deposit confirmed by payment gateway and added to your wallet.'
        );
      } else {
        onDashboardUpdated(
          nextState,
          nextState.gatewayMessage || 'Waiting for mobile money PIN confirmation on your phone.'
        );
      }
    } catch (err) {
      setCheckInError(err instanceof Error ? err.message : 'Unable to verify deposit.');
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
        nextState.gatewayMessage ||
          (nextState.gatewayConfirmed
            ? 'Withdrawal confirmed by payment gateway.'
            : 'Withdrawal is still processing with payment gateway.')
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

  useEffect(() => {
    if (!activePendingDeposit) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activePendingDeposit?.id]);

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
          nextState.gatewayMessage ||
            'Deposit request expired after 5 minutes without approval.'
        );
      })
      .catch(() => {
        // Ignore transient network errors; card displays expired state
      });
  }, [activePendingDeposit, pendingRemainingSeconds, onDashboardUpdated]);

  useEffect(() => {
    const depId =
      activePendingDeposit && getDepositRemainingSeconds(activePendingDeposit, Date.now()) > 0
        ? activePendingDeposit.id
        : null;
    const wdrId = activeProcessingWithdraw?.id || null;
    if (!depId && !wdrId) return;

    let inFlight = false;
    const poller = window.setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        if (depId) {
          const nextState = await glowApi.checkDeposit(depId);
          const updated = nextState.transactions.find((t) => t.id === depId);
          if (nextState.gatewayConfirmed || (updated && updated.status !== 'Pending')) {
            onDashboardUpdated(
              nextState,
              nextState.gatewayMessage ||
                (nextState.gatewayConfirmed
                  ? 'Deposit confirmed automatically and added to your wallet.'
                  : 'Deposit status updated.')
            );
            return;
          }
        }
        if (wdrId) {
          const nextState = await glowApi.checkWithdraw(wdrId);
          const updated = nextState.transactions.find((t) => t.id === wdrId);
          if (nextState.gatewayConfirmed || (updated && updated.status !== 'Processing')) {
            onDashboardUpdated(
              nextState,
              nextState.gatewayMessage ||
                (nextState.gatewayConfirmed
                  ? 'Withdrawal payout confirmed automatically.'
                  : 'Withdrawal status updated.')
            );
          }
        }
      } catch {
        // Ignore transient polling failures
      } finally {
        inFlight = false;
      }
    }, 6000);

    return () => window.clearInterval(poller);
  }, [activePendingDeposit?.id, activeProcessingWithdraw?.id, onDashboardUpdated]);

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
          className="min-h-[96px] sm:min-h-[108px] p-4 sm:p-6 rounded-2xl glow-rose-surface border border-[#F2DADA] hover:border-[#991B1B]/40 shadow-xs flex items-center gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer"
        >
          <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#FCE8E8] flex items-center justify-center shrink-0">
            <ArrowDownCircle className="w-6 h-6 text-[#991B1B]" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-base sm:text-xl text-[#1A1111] truncate">
              Deposit
            </p>
            <p className="text-xs sm:text-sm text-[#6E5656] mt-0.5 truncate">
              Add funds (Min 15k)
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenWithdraw}
          className="min-h-[96px] sm:min-h-[108px] p-4 sm:p-6 rounded-2xl glow-rose-surface border border-[#F2DADA] hover:border-[#991B1B]/40 shadow-xs flex items-center gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer"
        >
          <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#FCE8E8] flex items-center justify-center shrink-0">
            <ArrowUpCircle className="w-6 h-6 text-[#991B1B]" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-base sm:text-xl text-[#1A1111] truncate">
              Withdraw
            </p>
            <p className="text-xs sm:text-sm text-[#6E5656] mt-0.5 truncate">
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
        className="rounded-2xl glow-rose-surface border border-[#F2DADA] p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="w-14 h-14 rounded-2xl bg-[#FCE8E8] flex items-center justify-center shrink-0">
              <Wallet className="w-7 h-7 text-[#991B1B]" />
            </span>
            <div className="min-w-0">
              <p className="text-xs tracking-[0.12em] text-[#6E5656] uppercase">
                AVAILABLE WALLET BALANCE
              </p>
              <p className="mt-1 font-display text-2xl sm:text-4xl text-[#1A1111] tabular-nums tracking-tight">
                UGX {user.withdrawableWallet.toLocaleString('en-US')}
              </p>
            </div>
          </div>

          <div className="text-right hidden sm:block shrink-0">
            <p className="text-xs text-[#6E5656]">Withdrawal Status</p>
            <p
              className={`text-sm mt-0.5 ${
                user.withdrawRestricted
                  ? 'text-[#DC2626]'
                  : user.hasVipPlan
                    ? 'text-[#15803D]'
                    : 'text-[#991B1B]'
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
        <div className="rounded-2xl bg-white border border-[#F2DADA] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
          <div className="space-y-1">
            <p className="text-xs tracking-[0.1em] text-[#6E5656] uppercase">
              Bonus &amp; Daily Check-in
            </p>
            <p className="font-display text-lg sm:text-xl text-[#991B1B] tabular-nums">
              UGX {user.bonusWallet.toLocaleString('en-US')}
            </p>
            <p className="text-xs text-[#6E5656]">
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
              className="w-full sm:w-auto min-h-[54px] sm:min-h-[58px] px-6 sm:px-8 py-3 rounded-2xl glow-primary-gradient hover:brightness-110 text-white text-sm sm:text-base font-medium inline-flex items-center justify-center cursor-pointer disabled:opacity-60 shadow-xs transition-all duration-150"
            >
              <span>{checkingIn ? 'Claiming...' : 'Daily Check-in (+200 UGX)'}</span>
            </button>
          ) : (
            <div className="w-full sm:w-auto min-h-[54px] sm:min-h-[58px] px-5 sm:px-7 py-3 rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] inline-flex items-center justify-center gap-2 text-xs sm:text-sm text-[#15803D]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Checked in today · Resets in {checkInStatus.hoursLeft}h</span>
            </div>
          )}
        </div>

        {checkInError && <p className="text-xs text-[#DC2626]">{checkInError}</p>}
      </section>

      {/* Row 3: Ledger Caption & Quick History Link */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-sm text-[#6E5656]">
          Live balance from your secure GLOW UGANDA wallet ledger.
        </p>
        <button
          type="button"
          onClick={onOpenHistory}
          className="text-sm text-[#991B1B] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Receipt className="w-4 h-4" />
          <span>Transaction history</span>
        </button>
      </div>

      {/* Pending Mobile Money Prompt & My Requests (if active) */}
      {(activePendingDeposit || recentRequests.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {activePendingDeposit && (
            <section className="lg:col-span-5 rounded-2xl bg-[#FFF8F8] border border-[#991B1B]/30 p-5 sm:p-6 text-center space-y-3.5 shadow-xs">
              <div className="w-11 h-11 rounded-2xl bg-[#FCE8E8] flex items-center justify-center mx-auto">
                {pendingRemainingSeconds <= 0 ? (
                  <Clock className="w-5 h-5 text-[#DC2626]" />
                ) : (
                  <Smartphone className="w-5 h-5 text-[#991B1B]" />
                )}
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg text-[#1A1111]">
                  {pendingRemainingSeconds <= 0 ? 'Deposit expired' : 'Approve on your phone'}
                </h2>
                <p className="text-xs sm:text-sm text-[#5A4747] leading-relaxed">
                  {pendingRemainingSeconds <= 0 ? (
                    <>
                      Your {formatUGX(activePendingDeposit.amount)} deposit request expired after 5
                      minutes without PIN approval.
                    </>
                  ) : (
                    <>
                      A{' '}
                      <span className="text-[#1A1111]">
                        {activePendingDeposit.method.includes('Airtel') ? 'Airtel Money' : 'MTN'}
                      </span>{' '}
                      prompt for{' '}
                      <span className="text-[#991B1B] tabular-nums">
                        {formatUGX(activePendingDeposit.chargedAmount ?? activePendingDeposit.amount)}
                      </span>{' '}
                      {activePendingDeposit.fee
                        ? `(credits ${formatUGX(activePendingDeposit.amount)} to wallet) `
                        : ''}
                      was sent
                      {activePendingDeposit.phoneNumber
                        ? ` to ${activePendingDeposit.phoneNumber}`
                        : ''}
                      . Enter your PIN on your phone within 5 minutes.
                    </>
                  )}
                </p>
              </div>
              {pendingRemainingSeconds > 0 ? (
                <>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#F2DADA] text-xs text-[#991B1B] tabular-nums">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Expires in {formatCountdown(pendingRemainingSeconds)}</span>
                  </div>
                  <button
                    type="button"
                    disabled={checkingTxId === activePendingDeposit.id}
                    onClick={() => handleCheckDeposit(activePendingDeposit.id)}
                    className="w-full min-h-[44px] px-5 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm cursor-pointer disabled:opacity-60"
                  >
                    {checkingTxId === activePendingDeposit.id ? 'Checking payment...' : 'Check now'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenDeposit}
                  className="w-full min-h-[44px] px-5 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm cursor-pointer"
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
              } rounded-2xl bg-white border border-[#F2DADA] p-5 sm:p-6 shadow-xs`}
            >
              <div className="flex items-center justify-between gap-4 mb-3">
                <h2 className="font-display text-base sm:text-lg text-[#1A1111]">My requests</h2>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="text-xs text-[#991B1B] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>

              <div className="divide-y divide-[#F5E5E5]">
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
                        <p className="text-sm text-[#1A1111]">
                          {req.type === 'Daily Check-in' ? 'Checkin' : req.type}
                        </p>
                        <p className="text-xs text-[#6E5656] tabular-nums">
                          {formattedDate} · {req.method}
                        </p>
                        {req.status === 'Pending' && req.type === 'Deposit' && (
                          <button
                            type="button"
                            disabled={checkingTxId === req.id}
                            onClick={() => handleCheckDeposit(req.id)}
                            className="mt-1 min-h-[34px] px-3.5 rounded-lg border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] cursor-pointer disabled:opacity-60"
                          >
                            {checkingTxId === req.id ? 'Checking...' : 'Check payment'}
                          </button>
                        )}
                        {req.status === 'Processing' && req.type === 'Withdrawal' && (
                          <button
                            type="button"
                            disabled={checkingTxId === req.id}
                            onClick={() => handleCheckWithdraw(req.id)}
                            className="mt-1 min-h-[34px] px-3.5 rounded-lg border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] cursor-pointer disabled:opacity-60"
                          >
                            {checkingTxId === req.id ? 'Checking...' : 'Check payout'}
                          </button>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm text-[#1A1111] tabular-nums">
                          {formatUGX(Math.abs(req.amount))}
                        </p>
                        {req.type === 'Withdrawal' && typeof req.netAmount === 'number' && (
                          <p className="text-[11px] text-[#15803D] tabular-nums">
                            Net: {formatUGX(req.netAmount)}
                          </p>
                        )}
                        {req.type === 'Deposit' &&
                          typeof req.chargedAmount === 'number' &&
                          req.chargedAmount > req.amount && (
                            <p className="text-[11px] text-[#6E5656] tabular-nums">
                              Paid: {formatUGX(req.chargedAmount)}
                            </p>
                          )}
                        <p
                          className={`text-xs mt-0.5 ${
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
            <p className="text-xs tracking-[0.16em] text-[#991B1B] uppercase">DISCOVER</p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#1A1111] tracking-tight mt-0.5">
              Explore Glow
            </h2>
          </div>
          <span className="w-10 h-10 rounded-xl overflow-hidden border border-[#F2DADA] bg-[#FCE8E8] shrink-0">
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
            className="w-full rounded-2xl bg-white border border-[#F2DADA] hover:border-[#991B1B]/40 p-4 sm:p-5 flex items-center justify-between gap-4 text-left shadow-xs transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-14 h-14 rounded-2xl overflow-hidden bg-[#FCE8E8] border border-[#F2DADA] flex items-center justify-center shrink-0">
                <img
                  src="/src/assets/images/glow_facial_kit_1797240584047.jpg"
                  alt="GLOW UGANDA Skincare Products"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </span>
              <div className="min-w-0">
                <p className="font-display text-base sm:text-lg text-[#1A1111]">
                  GLOW UGANDA products
                </p>
                <p className="text-xs sm:text-sm text-[#6E5656] mt-0.5">
                  Open Product page for skincare plans (10k - 2M UGX) &amp; midnight daily returns.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#991B1B] shrink-0" />
          </button>

          <button
            type="button"
            onClick={onGoToTeam}
            className="w-full rounded-2xl bg-white border border-[#F2DADA] hover:border-[#991B1B]/40 p-4 sm:p-5 flex items-center justify-between gap-4 text-left shadow-xs transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-12 h-12 rounded-2xl bg-[#FCE8E8] flex items-center justify-center shrink-0">
                <Users className="w-6 h-6 text-[#991B1B]" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-base sm:text-lg text-[#1A1111]">
                  Grow with your community
                </p>
                <p className="text-xs sm:text-sm text-[#6E5656] mt-0.5">
                  Your team and 20%, 2%, 1% referral rewards appear here.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#991B1B] shrink-0" />
          </button>
        </div>
      </section>

      {/* Funding Rules Summary Strip */}
      <section
        aria-label="Platform funding rules"
        className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#F2DADA]"
      >
        <div className="p-4">
          <p className="text-xs text-[#6E5656]">Welcome Bonus</p>
          <p className="mt-1 font-display text-base sm:text-lg text-[#991B1B] tabular-nums">
            {GLOW_FUNDING_RULES.welcomeBonus.toLocaleString('en-US')} UGX
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E5656]">Daily Check-in</p>
          <p className="mt-1 font-display text-base sm:text-lg text-[#15803D] tabular-nums">
            200 UGX
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E5656]">Minimum Deposit</p>
          <p className="mt-1 font-display text-base sm:text-lg text-[#1A1111] tabular-nums">
            15,000 UGX
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E5656]">Deposit Fee</p>
          <p className="mt-1 font-display text-base sm:text-lg text-[#1A1111] tabular-nums">
            {GLOW_FUNDING_RULES.depositFeePercent}%
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E5656]">Minimum Withdraw</p>
          <p className="mt-1 font-display text-base sm:text-lg text-[#1A1111] tabular-nums">
            3,000 UGX
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#6E5656]">Withdraw Fee</p>
          <p className="mt-1 font-display text-base sm:text-lg text-[#1A1111] tabular-nums">
            {GLOW_FUNDING_RULES.withdrawalFeePercent}%
          </p>
        </div>
      </section>
    </div>
  );
};
