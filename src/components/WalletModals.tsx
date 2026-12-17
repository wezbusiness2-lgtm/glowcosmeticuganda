import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Bell, CheckCircle2, Clock, ShieldAlert, Smartphone, X } from 'lucide-react';
import { GLOW_FUNDING_RULES, formatUGX } from '../data/glowPlans';
import { glowApi } from '../lib/api';
import type {
  GlowProductPlan,
  GlowUserProfile,
  UserDashboardState,
  WalletTransaction,
} from '../types/glow';

interface ModalContainerProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalContainer: React.FC<ModalContainerProps> = ({ title, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1A1111]/45 backdrop-blur-xs p-0 sm:p-4"
    onClick={onClose}
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => e.stopPropagation()}
      className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl bg-white border border-[#F2DADA] max-h-[90vh] flex flex-col shadow-2xl"
    >
      <div className="sm:hidden w-12 h-1.5 bg-[#E5CECE] rounded-full mx-auto mt-3" />
      <div className="flex items-center justify-between px-6 sm:px-7 py-5 border-b border-[#F2DADA]">
        <h3 className="font-display text-xl sm:text-2xl text-[#1A1111]">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="w-11 h-11 flex items-center justify-center rounded-xl text-[#6E5656] hover:text-[#1A1111] hover:bg-[#FDF2F2] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="p-6 sm:p-7 overflow-y-auto">{children}</div>
    </div>
  </div>
);

function detectUgandaNetwork(raw: string): 'MTN MoMo' | 'Airtel Money' | null {
  const digits = raw.replace(/\D/g, '');
  const local = digits.startsWith('256') ? `0${digits.slice(3)}` : digits;
  if (/^0(77|78|76|39)/.test(local)) return 'MTN MoMo';
  if (/^0(70|75|74|20)/.test(local)) return 'Airtel Money';
  return null;
}

function toLocalPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('256')) return `0${digits.slice(3)}`;
  if (digits.startsWith('0')) return digits;
  return `0${digits}`;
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

export const DepositModal: React.FC<{
  user: GlowUserProfile;
  initialPendingTx?: WalletTransaction | null;
  onClose: () => void;
  onRequestCreated: (state: UserDashboardState) => void;
  onConfirmed: (state: UserDashboardState) => void;
  onStatusSync?: (state: UserDashboardState) => void;
}> = ({
  user,
  initialPendingTx = null,
  onClose,
  onRequestCreated,
  onConfirmed,
  onStatusSync,
}) => {
  const initialLocalPhone = toLocalPhone(user.phone);
  const [amount, setAmount] = useState('20000');
  const [method, setMethod] = useState<'MTN MoMo' | 'Airtel Money'>(
    detectUgandaNetwork(initialLocalPhone) || 'MTN MoMo'
  );
  const [phoneNumber, setPhoneNumber] = useState(initialLocalPhone);
  const [fullName, setFullName] = useState(user.fullName);
  const [collectionEmail, setCollectionEmail] = useState(user.email || '');
  const [pendingTx, setPendingTx] = useState<WalletTransaction | null>(initialPendingTx);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const syncedExpiredRef = useRef<string | null>(null);
  const autoPollingDepositRef = useRef(false);

  useEffect(() => {
    if (!pendingTx || pendingTx.status !== 'Pending') return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pendingTx?.id, pendingTx?.status]);

  useEffect(() => {
    if (!pendingTx || pendingTx.status !== 'Pending') return;
    const secs = getDepositRemainingSeconds(pendingTx, nowMs);
    if (secs > 0 || syncedExpiredRef.current === pendingTx.id) return;
    syncedExpiredRef.current = pendingTx.id;
    glowApi
      .checkDeposit(pendingTx.id)
      .then((nextState) => {
        onStatusSync?.(nextState);
        const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || null;
        if (updatedTx) {
          setPendingTx(updatedTx);
        }
        if (nextState.gatewayConfirmed) {
          onConfirmed(nextState);
          onClose();
        } else {
          setError(
            nextState.gatewayMessage ||
              'This deposit request expired after 5 minutes without approval.'
          );
        }
      })
      .catch(() => {
        // UI still shows Expired immediately from timestamp
      });
  }, [pendingTx, nowMs, onConfirmed, onClose, onStatusSync]);

  useEffect(() => {
    if (!pendingTx || pendingTx.status !== 'Pending') return;
    if (getDepositRemainingSeconds(pendingTx, Date.now()) <= 0) return;

    const poller = window.setInterval(() => {
      if (autoPollingDepositRef.current) return;
      if (getDepositRemainingSeconds(pendingTx, Date.now()) <= 0) return;
      autoPollingDepositRef.current = true;
      glowApi
        .checkDeposit(pendingTx.id)
        .then((nextState) => {
          if (nextState.gatewayConfirmed) {
            onConfirmed(nextState);
            onClose();
            return;
          }
          onStatusSync?.(nextState);
          const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || null;
          if (updatedTx && updatedTx.status !== pendingTx.status) {
            setPendingTx(updatedTx);
            if (updatedTx.status === 'Failed' || updatedTx.status === 'Expired') {
              setError(
                nextState.gatewayMessage || 'Mobile money PIN confirmation failed or expired.'
              );
            }
          }
        })
        .catch(() => {
          // Retry quietly on next interval
        })
        .finally(() => {
          autoPollingDepositRef.current = false;
        });
    }, 4000);

    return () => {
      window.clearInterval(poller);
      autoPollingDepositRef.current = false;
    };
  }, [pendingTx, onConfirmed, onClose, onStatusSync]);

  const presets = [15000, 20000, 50000, 100000, 200000, 500000];
  const numericDeposit = Math.max(0, Math.round(Number(amount) || 0));
  const depositServiceFee = Math.round(
    numericDeposit * (GLOW_FUNDING_RULES.depositFeePercent / 100)
  );
  const totalDepositCharge = numericDeposit + depositServiceFee;

  const handlePhoneChange = (value: string) => {
    setPhoneNumber(value);
    const detected = detectUgandaNetwork(value);
    if (detected) {
      setMethod(detected);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await glowApi.deposit({
        amount: Number(amount),
        method,
        phoneNumber,
        fullName,
        collectionEmail: collectionEmail.trim() || undefined,
      });
      if (res.gatewayConfirmed) {
        onConfirmed(res);
        onClose();
        return;
      }
      onRequestCreated(res);
      const created =
        res.transactions.find((t) => t.id === res.pendingRequestId) ||
        res.transactions.find((t) => t.type === 'Deposit' && t.status === 'Pending') ||
        null;
      if (created) {
        setPendingTx(created);
        setNowMs(Date.now());
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send mobile money prompt.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckPayment = async () => {
    if (!pendingTx) return;
    setError(null);
    setLoading(true);
    try {
      const nextState = await glowApi.checkDeposit(pendingTx.id);
      if (nextState.gatewayConfirmed) {
        onConfirmed(nextState);
        onClose();
        return;
      }
      onStatusSync?.(nextState);
      const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || pendingTx;
      setPendingTx(updatedTx);
      setError(
        nextState.gatewayMessage ||
          'Waiting for customer PIN confirmation on phone...'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify payment status.');
    } finally {
      setLoading(false);
    }
  };

  if (pendingTx) {
    const networkShort = pendingTx.method.includes('Airtel') ? 'Airtel Money' : 'MTN';
    const remainingSeconds =
      pendingTx.status === 'Pending' ? getDepositRemainingSeconds(pendingTx, nowMs) : 0;
    const isExpired =
      pendingTx.status === 'Expired' ||
      (pendingTx.status === 'Pending' && remainingSeconds <= 0);
    const isFailed = pendingTx.status === 'Failed';
    const isApproved = pendingTx.status === 'Approved' || pendingTx.status === 'Completed';
    const isTerminalBad = isFailed || isExpired;

    return (
      <ModalContainer
        title={
          isExpired
            ? 'Deposit expired'
            : isFailed
              ? 'Deposit not confirmed'
              : 'Approve on your phone'
        }
        onClose={onClose}
      >
        <div className="space-y-5 text-center py-2">
          <div className="w-12 h-12 rounded-2xl bg-[#FCE8E8] border border-[#F2DADA] flex items-center justify-center mx-auto">
            {isExpired ? (
              <Clock className="w-6 h-6 text-[#DC2626]" />
            ) : (
              <Smartphone className="w-6 h-6 text-[#991B1B]" />
            )}
          </div>

          <div className="space-y-2">
            <h4 className="font-display text-xl text-[#1A1111]">
              {isExpired
                ? 'Deposit request expired'
                : isFailed
                  ? 'PIN confirmation failed'
                  : 'Approve on your phone'}
            </h4>
            <p className="text-sm text-[#5A4747] leading-relaxed max-w-sm mx-auto">
              {isExpired ? (
                <>
                  This deposit request for{' '}
                  <span className="text-[#991B1B] tabular-nums">
                    {formatUGX(pendingTx.amount)}
                  </span>{' '}
                  was not approved within 5 minutes and has expired. Please start a new deposit.
                </>
              ) : (
                <>
                  A <span className="text-[#1A1111]">{networkShort}</span> prompt for{' '}
                  <span className="text-[#991B1B] tabular-nums">
                    {formatUGX(pendingTx.chargedAmount ?? pendingTx.amount)}
                  </span>{' '}
                  {pendingTx.fee
                    ? `(includes ${formatUGX(pendingTx.fee)} service fee) `
                    : ''}
                  was sent to{' '}
                  <span className="text-[#1A1111] tabular-nums">
                    {pendingTx.phoneNumber || phoneNumber}
                  </span>
                  . Enter your PIN within 5 minutes. Your wallet is credited{' '}
                  <span className="text-[#15803D] tabular-nums">
                    {formatUGX(pendingTx.amount)}
                  </span>{' '}
                  automatically after confirmation.
                </>
              )}
            </p>
          </div>

          {!isTerminalBad && !isApproved && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-xs text-[#991B1B] tabular-nums">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Expires in {formatCountdown(remainingSeconds)}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C] text-left">
              {error}
            </div>
          )}

          <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-4 space-y-2 text-xs text-left">
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Reference</span>
              <span className="text-[#1A1111] tabular-nums">{pendingTx.reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Wallet Credit</span>
              <span className="text-[#15803D] tabular-nums">{formatUGX(pendingTx.amount)}</span>
            </div>
            {typeof pendingTx.fee === 'number' && pendingTx.fee > 0 && (
              <div className="flex justify-between">
                <span className="text-[#6E5656]">
                  Service Fee ({GLOW_FUNDING_RULES.depositFeePercent}%)
                </span>
                <span className="text-[#1A1111] tabular-nums">{formatUGX(pendingTx.fee)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Total Charged</span>
              <span className="text-[#991B1B] tabular-nums">
                {formatUGX(pendingTx.chargedAmount ?? pendingTx.amount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Network</span>
              <span className="text-[#1A1111]">{pendingTx.method}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Gateway</span>
              <span className="text-[#1A1111]">{pendingTx.gatewayProvider || 'MarzPay'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Approval Window</span>
              <span className="text-[#1A1111] tabular-nums">
                {isExpired ? 'Expired (5 min limit)' : `${formatCountdown(remainingSeconds)} left`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Status</span>
              <span
                className={
                  isTerminalBad
                    ? 'text-[#DC2626]'
                    : isApproved
                      ? 'text-[#15803D]'
                      : 'text-[#B45309]'
                }
              >
                {isExpired
                  ? 'Expired'
                  : isFailed
                    ? 'Failed'
                    : isApproved
                      ? 'Approved'
                      : 'Pending PIN'}
              </span>
            </div>
          </div>

          {!isTerminalBad && (
            <div className="space-y-2">
              <p className="text-xs text-[#6E5656]">
                Automatically checking {pendingTx.gatewayProvider || 'MarzPay'} confirmation every
                few seconds...
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={handleCheckPayment}
                className="w-full min-h-[48px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm transition-all duration-150 cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Verifying with gateway...' : 'Check confirmation now'}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setError(null);
              setPendingTx(null);
            }}
            className={`w-full min-h-[44px] rounded-xl text-xs transition-colors cursor-pointer ${
              isTerminalBad
                ? 'glow-primary-gradient text-white hover:brightness-110'
                : 'text-[#6E5656] hover:text-[#991B1B] py-1'
            }`}
          >
            Start another deposit request
          </button>
        </div>
      </ModalContainer>
    );
  }

  return (
    <ModalContainer title="Mode of Deposit" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        )}

        <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-5 space-y-3">
          <label htmlFor="deposit-amount" className="block text-sm text-[#1A1111]">
            Payment amount (UGX · Min 15,000)
          </label>
          <input
            id="deposit-amount"
            type="number"
            min={GLOW_FUNDING_RULES.minDeposit}
            max={50000000}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full h-14 px-4 rounded-xl bg-white border border-[#E5CECE] text-xl tabular-nums text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
          />

          <div className="grid grid-cols-3 gap-2.5">
            {presets.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmount(String(val))}
                className={`min-h-[46px] px-3 rounded-xl border text-sm tabular-nums transition-colors cursor-pointer ${
                  Number(amount) === val
                    ? 'bg-[#FCE8E8] border-[#991B1B] text-[#991B1B]'
                    : 'bg-white border-[#F2DADA] text-[#5A4747] hover:border-[#991B1B]/40'
                }`}
              >
                {val.toLocaleString('en-US')}
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-[#F2DADA] space-y-1.5 text-xs sm:text-sm">
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Exact Wallet Credit</span>
              <span className="tabular-nums text-[#15803D]">{formatUGX(numericDeposit)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">
                Deposit Service Fee ({GLOW_FUNDING_RULES.depositFeePercent}% · Paid by investor)
              </span>
              <span className="tabular-nums text-[#1A1111]">+{formatUGX(depositServiceFee)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-[#F2DADA] text-sm sm:text-base">
              <span className="text-[#1A1111]">Total Mobile Money Charge</span>
              <span className="tabular-nums text-[#991B1B]">{formatUGX(totalDepositCharge)}</span>
            </div>
          </div>
        </div>

        <div>
          <span className="block text-sm text-[#1A1111] mb-2">Mobile Money Network</span>
          <div className="grid grid-cols-2 gap-3">
            {(['MTN MoMo', 'Airtel Money'] as const).map((network) => {
              const selected = method === network;
              return (
                <button
                  key={network}
                  type="button"
                  onClick={() => setMethod(network)}
                  className={`min-h-[50px] px-4 rounded-xl border text-base transition-all duration-150 cursor-pointer ${
                    selected
                      ? 'glow-primary-gradient border-transparent text-white'
                      : 'bg-[#FFF8F8] border-[#F2DADA] text-[#3F2E2E] hover:border-[#991B1B]/40'
                  }`}
                >
                  {network}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="deposit-phone" className="block text-sm text-[#3F2E2E] mb-1.5">
            Mobile money number
          </label>
          <input
            id="deposit-phone"
            type="tel"
            required
            value={phoneNumber}
            onChange={(e) => handlePhoneChange(e.target.value)}
            placeholder="07XXXXXXXX"
            className="w-full h-13 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-base tabular-nums text-[#1A1111] placeholder:text-[#9E8484] focus:outline-none focus:border-[#991B1B]"
          />
          <p className="mt-1.5 text-xs text-[#6E5656]">
            GLOW UGANDA detects MTN MoMo or Airtel Money automatically from your phone number.
          </p>
        </div>

        <div>
          <label htmlFor="deposit-name" className="block text-sm text-[#3F2E2E] mb-1.5">
            Your full name
          </label>
          <input
            id="deposit-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Name registered with mobile money"
            className="w-full h-13 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-base text-[#1A1111] placeholder:text-[#9E8484] focus:outline-none focus:border-[#991B1B]"
          />
        </div>

        <div>
          <label htmlFor="deposit-email" className="block text-sm text-[#3F2E2E] mb-1.5">
            Collection email (optional)
          </label>
          <input
            id="deposit-email"
            type="email"
            value={collectionEmail}
            onChange={(e) => setCollectionEmail(e.target.value)}
            placeholder="Your real email"
            className="w-full h-13 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-base text-[#1A1111] placeholder:text-[#9E8484] focus:outline-none focus:border-[#991B1B]"
          />
          <p className="mt-1.5 text-xs text-[#6E5656] leading-relaxed">
            Leave blank to use your saved recovery email, if any. Never enter your mobile-money PIN
            here.
          </p>
        </div>

        <p className="text-xs text-[#6E5656] text-center">
          Payment prompt stays active for 5 minutes and expires automatically if not approved.
        </p>

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[54px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-base inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer disabled:opacity-60"
        >
          <span>{loading ? 'Sending prompt...' : `Pay ${formatUGX(totalDepositCharge)} now`}</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </form>
    </ModalContainer>
  );
};

export const WithdrawModal: React.FC<{
  user: GlowUserProfile;
  initialPendingTx?: WalletTransaction | null;
  onClose: () => void;
  onGoToDeposit?: () => void;
  onGoToPlans?: () => void;
  onGoToMine?: () => void;
  onRequestCreated?: (state: UserDashboardState) => void;
  onSuccess: (state: UserDashboardState) => void;
}> = ({
  user,
  initialPendingTx = null,
  onClose,
  onGoToDeposit,
  onGoToPlans,
  onGoToMine,
  onRequestCreated,
  onSuccess,
}) => {
  const bonded = user.boundWithdrawAccount ?? null;
  const [amount, setAmount] = useState('5000');
  const [pendingTx, setPendingTx] = useState<WalletTransaction | null>(initialPendingTx);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoPollingWithdrawRef = useRef(false);

  const numericAmount = Math.max(0, Math.round(Number(amount) || 0));
  const feeAmount = Math.round(numericAmount * (GLOW_FUNDING_RULES.withdrawalFeePercent / 100));
  const netPayout = Math.max(0, numericAmount - feeAmount);

  useEffect(() => {
    if (!pendingTx || pendingTx.status !== 'Processing') return;

    const poller = window.setInterval(() => {
      if (autoPollingWithdrawRef.current) return;
      autoPollingWithdrawRef.current = true;
      glowApi
        .checkWithdraw(pendingTx.id)
        .then((nextState) => {
          if (nextState.gatewayConfirmed) {
            onSuccess(nextState);
            onClose();
            return;
          }
          const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || null;
          if (updatedTx && updatedTx.status !== pendingTx.status) {
            setPendingTx(updatedTx);
            if (updatedTx.status === 'Failed') {
              onRequestCreated?.(nextState);
              setError(
                nextState.gatewayMessage ||
                  'Payment gateway reported this payout failed. Held funds were returned to your wallet.'
              );
            }
          }
        })
        .catch(() => {
          // Retry quietly on next interval
        })
        .finally(() => {
          autoPollingWithdrawRef.current = false;
        });
    }, 4000);

    return () => {
      window.clearInterval(poller);
      autoPollingWithdrawRef.current = false;
    };
  }, [pendingTx, onRequestCreated, onSuccess, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bonded) {
      setError('Please bond a withdrawal account on the Mine page before withdrawing.');
      return;
    }
    setError(null);
    setStatusMessage(null);
    setLoading(true);
    try {
      const nextState = await glowApi.withdraw({
        amount: numericAmount,
        method: bonded.method,
        destination: bonded.accountNumber,
      });
      if (nextState.gatewayConfirmed) {
        onSuccess(nextState);
        onClose();
        return;
      }
      const created =
        nextState.transactions.find((t) => t.id === nextState.pendingRequestId) ||
        nextState.transactions.find((t) => t.type === 'Withdrawal' && t.status === 'Processing') ||
        null;
      if (created && created.status !== 'Completed') {
        onRequestCreated?.(nextState);
        setPendingTx(created);
        setStatusMessage(
          nextState.gatewayMessage ||
            'Withdrawal submitted and awaiting payment gateway confirmation.'
        );
      } else {
        onSuccess(nextState);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdrawal failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckWithdraw = async () => {
    if (!pendingTx) return;
    setError(null);
    setLoading(true);
    try {
      const nextState = await glowApi.checkWithdraw(pendingTx.id);
      if (nextState.gatewayConfirmed) {
        onSuccess(nextState);
        onClose();
        return;
      }
      const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || pendingTx;
      setPendingTx(updatedTx);
      if (updatedTx.status === 'Failed') {
        onRequestCreated?.(nextState);
        setError(
          nextState.gatewayMessage ||
            'Payment gateway reported this payout failed. Held funds were returned to your wallet.'
        );
      } else {
        setStatusMessage(
          nextState.gatewayMessage ||
            'Withdrawal is still processing with the payment gateway.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify withdrawal status.');
    } finally {
      setLoading(false);
    }
  };

  if (pendingTx) {
    const isFailed = pendingTx.status === 'Failed';
    const isCompleted = pendingTx.status === 'Completed' || pendingTx.status === 'Approved';
    const gross = Math.abs(pendingTx.amount);
    const payoutNet = pendingTx.netAmount ?? gross;
    return (
      <ModalContainer
        title={isFailed ? 'Withdrawal Failed' : 'Awaiting Gateway Confirmation'}
        onClose={onClose}
      >
        <div className="space-y-5 text-center py-2">
          <div className="w-12 h-12 rounded-2xl bg-[#FCE8E8] border border-[#F2DADA] flex items-center justify-center mx-auto">
            <ArrowUpRight className="w-6 h-6 text-[#991B1B]" />
          </div>

          <div className="space-y-2">
            <h4 className="font-display text-xl text-[#1A1111]">
              {isFailed ? 'Gateway Payout Failed' : 'Payout Sent to Payment Gateway'}
            </h4>
            <p className="text-sm text-[#5A4747] leading-relaxed max-w-sm mx-auto">
              Your net payout of{' '}
              <span className="text-[#15803D] tabular-nums">{formatUGX(payoutNet)}</span>{' '}
              to <span className="text-[#1A1111]">{pendingTx.method}</span> is finalized only
              after confirmation by the payment gateway.
            </p>
          </div>

          {error ? (
            <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C] text-left">
              {error}
            </div>
          ) : statusMessage ? (
            <div className="rounded-xl border border-[#F2DADA] bg-[#FFF8F8] px-4 py-3 text-xs text-[#991B1B] text-left">
              {statusMessage}
            </div>
          ) : null}

          <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-4 space-y-2 text-xs text-left">
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Reference</span>
              <span className="text-[#1A1111] tabular-nums">{pendingTx.reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Channel</span>
              <span className="text-[#1A1111]">{pendingTx.method}</span>
            </div>
            {bonded && (
              <div className="flex justify-between">
                <span className="text-[#6E5656]">Account</span>
                <span className="text-[#1A1111] tabular-nums">{bonded.accountNumber}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Requested Amount</span>
              <span className="text-[#1A1111] tabular-nums">{formatUGX(gross)}</span>
            </div>
            {typeof pendingTx.fee === 'number' && pendingTx.fee > 0 && (
              <div className="flex justify-between">
                <span className="text-[#6E5656]">
                  Withdraw Fee ({GLOW_FUNDING_RULES.withdrawalFeePercent}%)
                </span>
                <span className="text-[#DC2626] tabular-nums">-{formatUGX(pendingTx.fee)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Exact Payout Sent</span>
              <span className="text-[#15803D] tabular-nums">{formatUGX(payoutNet)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Gateway</span>
              <span className="text-[#1A1111]">{pendingTx.gatewayProvider || 'Payment Gateway'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Status</span>
              <span
                className={
                  isFailed
                    ? 'text-[#DC2626]'
                    : isCompleted
                      ? 'text-[#15803D]'
                      : 'text-[#B45309]'
                }
              >
                {pendingTx.status}
              </span>
            </div>
          </div>

          {!isFailed && (
            <div className="space-y-2">
              <p className="text-xs text-[#6E5656]">
                Automatically checking {pendingTx.gatewayProvider || 'MarzPay'} payout completion
                every few seconds...
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={handleCheckWithdraw}
                className="w-full min-h-[48px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm transition-all duration-150 cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Verifying with gateway...' : 'Check payout status now'}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[#6E5656] hover:text-[#991B1B] transition-colors py-1 cursor-pointer"
          >
            Close
          </button>
        </div>
      </ModalContainer>
    );
  }

  const hasVip = Boolean(user.hasVipPlan);
  const bonusUnlocked = hasVip && Boolean(user.hasSuccessfulDeposit);
  const unlockedBonus = bonusUnlocked ? user.bonusWallet : 0;
  const totalAvailableToWithdraw = user.withdrawableWallet + unlockedBonus;

  return (
    <ModalContainer title="Withdraw UGX" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-2xl glow-rose-surface border border-[#F2DADA] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs sm:text-sm text-[#6E5656]">Available to Withdraw</p>
              <p className="mt-1 font-display text-2xl sm:text-3xl text-[#1A1111] tabular-nums">
                {formatUGX(totalAvailableToWithdraw)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#6E5656]">Min · Fee · Hours</p>
              <p className="text-xs sm:text-sm text-[#1A1111] tabular-nums mt-0.5">
                3,000 UGX · 15% · 9am-9pm
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#F2DADA] grid grid-cols-2 gap-4 text-xs sm:text-sm">
            <div>
              <p className="text-[#6E5656]">Main Wallet</p>
              <p className="text-[#1A1111] tabular-nums mt-0.5 text-base">
                {formatUGX(user.withdrawableWallet)}
              </p>
            </div>
            <div>
              <p className="text-[#6E5656]">Bonus &amp; Check-in</p>
              <p
                className={`tabular-nums mt-0.5 text-base ${
                  bonusUnlocked ? 'text-[#15803D]' : 'text-[#991B1B]'
                }`}
              >
                {formatUGX(user.bonusWallet)}{' '}
                <span className="text-xs">
                  ({bonusUnlocked ? 'Unlocked' : 'Locked'})
                </span>
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-[#5A4747] leading-relaxed">
          {bonusUnlocked
            ? 'Your VIP plan is active and your Welcome Bonus and Daily Check-in rewards are unlocked for withdrawal.'
            : hasVip
              ? 'Your VIP plan is active for withdrawals. Welcome bonus and daily check-in credits unlock after a successful deposit.'
              : 'Withdrawals activate after having a VIP product plan. Welcome bonus and daily check-in credits cannot buy VIP plans and unlock after deposit and VIP activation.'}
        </p>

        {user.withdrawRestricted ? (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3.5 text-sm text-[#B91C1C] flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <span>
              Withdrawals are currently restricted on your account. Please contact GLOW UGANDA
              Support Desk for assistance.
            </span>
          </div>
        ) : !hasVip ? (
          <div className="rounded-xl border border-[#F2DADA] bg-[#FFF8F8] px-4 py-3.5 text-sm text-[#991B1B] space-y-3">
            <p className="leading-relaxed">
              Withdraw is inactive on this account. Have at least one active VIP product plan
              (starting from 10,000 UGX) to unlock withdrawals.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {user.withdrawableWallet >= GLOW_FUNDING_RULES.minDeposit && onGoToPlans ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToPlans();
                  }}
                  className="min-h-[44px] px-5 rounded-xl glow-primary-gradient text-white text-sm cursor-pointer"
                >
                  Buy VIP Plan to Activate Withdraw
                </button>
              ) : (
                onGoToDeposit && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToDeposit();
                    }}
                    className="min-h-[44px] px-5 rounded-xl glow-primary-gradient text-white text-sm cursor-pointer"
                  >
                    Deposit &amp; Buy VIP Plan
                  </button>
                )
              )}
            </div>
          </div>
        ) : null}

        {error && (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="withdraw-amount" className="block text-sm text-[#3F2E2E] mb-1.5">
            Withdrawal Amount (Min 3,000 UGX)
          </label>
          <input
            id="withdraw-amount"
            type="number"
            min={GLOW_FUNDING_RULES.minWithdrawal}
            max={10000000}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full h-14 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-lg tabular-nums text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
          />
        </div>

        <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-5 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-[#6E5656]">Requested Amount</span>
            <span className="tabular-nums text-[#1A1111]">{formatUGX(numericAmount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6E5656]">Withdraw Fee (15%)</span>
            <span className="tabular-nums text-[#DC2626]">-{formatUGX(feeAmount)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-[#F2DADA] text-base">
            <span className="text-[#1A1111]">Exact Payout Received</span>
            <span className="tabular-nums text-[#15803D]">{formatUGX(netPayout)}</span>
          </div>
        </div>

        {bonded ? (
          <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-4 space-y-2 text-xs sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#15803D]">Bonded Payout Account</span>
              <span className="text-xs text-[#6E5656]">Locked (Bonded Once)</span>
            </div>
            <div className="flex justify-between gap-2 pt-1">
              <span className="text-[#6E5656]">Channel</span>
              <span className="text-[#1A1111]">{bonded.method}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#6E5656]">Account / Number</span>
              <span className="text-[#991B1B] tabular-nums">{bonded.accountNumber}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#6E5656]">Account Name</span>
              <span className="text-[#1A1111]">{bonded.accountName}</span>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#F2DADA] bg-[#FFF8F8] p-4 space-y-3 text-xs sm:text-sm text-[#991B1B]">
            <p className="leading-relaxed">
              No withdrawal account bonded yet. Bind your MTN Mobile Money, Airtel Money, or Bank
              Account on the Mine page before withdrawing.
            </p>
            {onGoToMine && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToMine();
                }}
                className="min-h-[44px] px-5 rounded-xl glow-primary-gradient text-white text-xs sm:text-sm cursor-pointer"
              >
                Bond Withdraw Account in Mine
              </button>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || Boolean(user.withdrawRestricted) || !hasVip || !bonded}
          className="w-full min-h-[54px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-base transition-all cursor-pointer disabled:opacity-50"
        >
          {user.withdrawRestricted
            ? 'Withdrawals Restricted'
            : !hasVip
              ? 'VIP Plan Required to Activate Withdraw'
              : !bonded
                ? 'Bond Withdraw Account in Mine First'
                : loading
                  ? 'Submitting Withdrawal...'
                  : `Confirm Withdrawal (Receive ${formatUGX(netPayout)})`}
        </button>
      </form>
    </ModalContainer>
  );
};

export const PaymentHistoryModal: React.FC<{
  transactions: WalletTransaction[];
  onClose: () => void;
  onUpdated?: (state: UserDashboardState, message: string) => void;
}> = ({ transactions, onClose, onUpdated }) => {
  const [filter, setFilter] = useState<'All' | 'Deposit' | 'Withdrawal'>('All');
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const depositWithdrawOnly = transactions.filter(
    (tx) => tx.type === 'Deposit' || tx.type === 'Withdrawal'
  );
  const filtered = depositWithdrawOnly.filter((tx) => {
    if (filter === 'All') return true;
    return tx.type === filter;
  });

  const handleCheckDeposit = async (txId: string) => {
    setError(null);
    setCheckingId(txId);
    try {
      const nextState = await glowApi.checkDeposit(txId);
      onUpdated?.(
        nextState,
        nextState.gatewayMessage ||
          (nextState.gatewayConfirmed
            ? 'Deposit confirmed by payment gateway.'
            : 'Waiting for customer PIN confirmation on phone.')
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify deposit status.');
    } finally {
      setCheckingId(null);
    }
  };

  const handleCheckWithdraw = async (txId: string) => {
    setError(null);
    setCheckingId(txId);
    try {
      const nextState = await glowApi.checkWithdraw(txId);
      onUpdated?.(
        nextState,
        nextState.gatewayMessage ||
          (nextState.gatewayConfirmed
            ? 'Withdrawal confirmed by payment gateway.'
            : 'Withdrawal is awaiting payment gateway confirmation.')
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify payout status.');
    } finally {
      setCheckingId(null);
    }
  };

  return (
    <ModalContainer title="Transaction History" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['All', 'Deposit', 'Withdrawal'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[40px] px-4 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === tab
                  ? 'bg-[#FCE8E8] text-[#991B1B] border border-[#991B1B]/30'
                  : 'bg-[#FFF8F8] text-[#6E5656] border border-[#F2DADA] hover:text-[#1A1111]'
              }`}
            >
              {tab === 'All' ? 'All (Deposit & Withdraw)' : tab}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#6E5656]">
            No deposit or withdrawal records yet.
          </p>
        ) : (
          <div className="divide-y divide-[#F5E5E5]">
            {filtered.map((tx) => {
              const positive = tx.amount >= 0;
              const isPending = tx.status === 'Pending' || tx.status === 'Processing';
              const isFailed = tx.status === 'Failed' || tx.status === 'Expired';
              return (
                <div key={tx.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FDF2F2] border border-[#F2DADA] flex items-center justify-center shrink-0 mt-0.5">
                      {positive ? (
                        <ArrowDownLeft className="w-4 h-4 text-[#15803D]" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4 text-[#991B1B]" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm text-[#1A1111]">{tx.type}</p>
                      <p className="text-xs text-[#6E5656] mt-0.5">
                        {tx.method} · {tx.reference} ·{' '}
                        <span
                          className={
                            isFailed
                              ? 'text-[#DC2626]'
                              : isPending
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                          }
                        >
                          {tx.status === 'Completed' ? 'Approved' : tx.status}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#6E5656] mt-0.5">{tx.note}</p>
                      {tx.status === 'Pending' && tx.type === 'Deposit' && (
                        <button
                          type="button"
                          disabled={checkingId === tx.id}
                          onClick={() => handleCheckDeposit(tx.id)}
                          className="mt-2 min-h-[34px] px-3 rounded-lg border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] cursor-pointer disabled:opacity-60"
                        >
                          {checkingId === tx.id ? 'Checking...' : 'Check payment'}
                        </button>
                      )}
                      {tx.status === 'Processing' && tx.type === 'Withdrawal' && (
                        <button
                          type="button"
                          disabled={checkingId === tx.id}
                          onClick={() => handleCheckWithdraw(tx.id)}
                          className="mt-2 min-h-[34px] px-3 rounded-lg border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] cursor-pointer disabled:opacity-60"
                        >
                          {checkingId === tx.id ? 'Checking...' : 'Check payout'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`tabular-nums text-sm ${
                        isFailed
                          ? 'text-[#DC2626]'
                          : isPending
                            ? 'text-[#B45309]'
                            : positive
                              ? 'text-[#15803D]'
                              : 'text-[#1A1111]'
                      }`}
                    >
                      {positive ? '+' : '-'}
                      {formatUGX(Math.abs(tx.amount))}
                    </p>
                    {tx.type === 'Withdrawal' && typeof tx.netAmount === 'number' && (
                      <p className="text-[11px] text-[#15803D] mt-0.5 tabular-nums">
                        Net sent: {formatUGX(tx.netAmount)}
                      </p>
                    )}
                    {tx.type === 'Deposit' &&
                      typeof tx.chargedAmount === 'number' &&
                      tx.chargedAmount > tx.amount && (
                        <p className="text-[11px] text-[#6E5656] mt-0.5 tabular-nums">
                          Paid: {formatUGX(tx.chargedAmount)}
                        </p>
                      )}
                    <p className="text-[11px] text-[#6E5656] mt-0.5 tabular-nums">
                      {new Date(tx.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalContainer>
  );
};

export const NotificationsModal: React.FC<{
  transactions: WalletTransaction[];
  onClose: () => void;
  onUpdated?: (state: UserDashboardState, message: string) => void;
}> = ({ transactions, onClose, onUpdated }) => {
  const [filter, setFilter] = useState<'All' | 'Income' | 'Transfers' | 'Rewards & Admin'>('All');
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = transactions.filter((tx) => {
    if (filter === 'All') return true;
    if (filter === 'Income') return tx.type === 'Daily Income' || tx.type === 'Product Activation';
    if (filter === 'Transfers') return tx.type === 'Deposit' || tx.type === 'Withdrawal';
    return (
      tx.type === 'Daily Check-in' ||
      tx.type === 'Referral Bonus' ||
      tx.type === 'Welcome Bonus' ||
      tx.type === 'Admin Grant' ||
      tx.type === 'Admin Adjustment'
    );
  });

  const handleCheckDeposit = async (txId: string) => {
    setError(null);
    setCheckingId(txId);
    try {
      const nextState = await glowApi.checkDeposit(txId);
      onUpdated?.(
        nextState,
        nextState.gatewayMessage ||
          (nextState.gatewayConfirmed
            ? 'Deposit confirmed by payment gateway.'
            : 'Waiting for customer PIN confirmation on phone.')
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify deposit status.');
    } finally {
      setCheckingId(null);
    }
  };

  const handleCheckWithdraw = async (txId: string) => {
    setError(null);
    setCheckingId(txId);
    try {
      const nextState = await glowApi.checkWithdraw(txId);
      onUpdated?.(
        nextState,
        nextState.gatewayMessage ||
          (nextState.gatewayConfirmed
            ? 'Withdrawal confirmed by payment gateway.'
            : 'Withdrawal is awaiting payment gateway confirmation.')
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify payout status.');
    } finally {
      setCheckingId(null);
    }
  };

  return (
    <ModalContainer title="Account Notifications & Activities" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['All', 'Income', 'Transfers', 'Rewards & Admin'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === tab
                  ? 'bg-[#FCE8E8] text-[#991B1B] border border-[#991B1B]/30'
                  : 'bg-[#FFF8F8] text-[#6E5656] border border-[#F2DADA] hover:text-[#1A1111]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Bell className="w-6 h-6 text-[#991B1B] mx-auto" />
            <p className="text-sm text-[#6E5656]">No account activities recorded yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#F5E5E5]">
            {filtered.map((tx) => {
              const positive = tx.amount > 0;
              const negative = tx.amount < 0;
              const isPending = tx.status === 'Pending' || tx.status === 'Processing';
              const isFailed = tx.status === 'Failed' || tx.status === 'Expired';
              return (
                <div key={tx.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FDF2F2] border border-[#F2DADA] flex items-center justify-center shrink-0 mt-0.5">
                      {positive ? (
                        <ArrowDownLeft className="w-4 h-4 text-[#15803D]" />
                      ) : negative ? (
                        <ArrowUpRight className="w-4 h-4 text-[#991B1B]" />
                      ) : (
                        <Bell className="w-4 h-4 text-[#991B1B]" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm text-[#1A1111]">{tx.type}</p>
                      <p className="text-xs text-[#6E5656] mt-0.5">
                        {tx.method} · {tx.reference} ·{' '}
                        <span
                          className={
                            isFailed
                              ? 'text-[#DC2626]'
                              : isPending
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                          }
                        >
                          {tx.status}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#5A4747] mt-0.5 leading-relaxed">{tx.note}</p>
                      {tx.status === 'Pending' && tx.type === 'Deposit' && (
                        <button
                          type="button"
                          disabled={checkingId === tx.id}
                          onClick={() => handleCheckDeposit(tx.id)}
                          className="mt-2 min-h-[34px] px-3 rounded-lg border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] cursor-pointer disabled:opacity-60"
                        >
                          {checkingId === tx.id ? 'Checking...' : 'Check payment'}
                        </button>
                      )}
                      {tx.status === 'Processing' && tx.type === 'Withdrawal' && (
                        <button
                          type="button"
                          disabled={checkingId === tx.id}
                          onClick={() => handleCheckWithdraw(tx.id)}
                          className="mt-2 min-h-[34px] px-3 rounded-lg border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] cursor-pointer disabled:opacity-60"
                        >
                          {checkingId === tx.id ? 'Checking...' : 'Check payout'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`tabular-nums text-sm ${
                        isFailed
                          ? 'text-[#DC2626]'
                          : isPending
                            ? 'text-[#B45309]'
                            : positive
                              ? 'text-[#15803D]'
                              : negative
                                ? 'text-[#1A1111]'
                                : 'text-[#6E5656]'
                      }`}
                    >
                      {tx.amount === 0
                        ? 'Notice'
                        : `${positive ? '+' : '-'}${formatUGX(Math.abs(tx.amount))}`}
                    </p>
                    <p className="text-[11px] text-[#6E5656] mt-0.5 tabular-nums">
                      {new Date(tx.createdAt).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalContainer>
  );
};

export const ActivatePlanModal: React.FC<{
  plan: GlowProductPlan;
  user: GlowUserProfile;
  onClose: () => void;
  onGoToDeposit: () => void;
  onViewMyPlans?: () => void;
  onSuccess: (state: UserDashboardState) => void;
}> = ({ plan, user, onClose, onGoToDeposit, onViewMyPlans, onSuccess }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [purchased, setPurchased] = useState(false);

  const shortfall = Math.max(0, plan.investAmount - user.withdrawableWallet);

  const handleConfirm = async () => {
    setError(null);
    setLoading(true);
    try {
      const nextState = await glowApi.activatePlan(plan.id);
      onSuccess(nextState);
      setPurchased(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (purchased) {
    return (
      <ModalContainer title="GLOW PRODUCT PURCHASED" onClose={onClose}>
        <div className="py-3 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#ECFDF3] border border-[#BBF7D0] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-[#15803D]" />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs tracking-[0.18em] text-[#991B1B] uppercase">
              Purchase Confirmed
            </p>
            <h4 className="font-display text-2xl text-[#1A1111] tracking-tight">
              GLOW PRODUCT PURCHASED
            </h4>
            <p className="text-sm text-[#5A4747] leading-relaxed max-w-sm mx-auto">
              <span className="text-[#1A1111]">{plan.productName}</span> is now active on
              your account. Automatic payout of{' '}
              <span className="text-[#15803D] tabular-nums">
                +{formatUGX(plan.dailyIncome)}
              </span>{' '}
              will reflect automatically at midnight (00:00 EAT) across {plan.cycleDays} days.
            </p>
          </div>

          <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-4 space-y-2 text-xs text-left">
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Product</span>
              <span className="text-[#1A1111]">{plan.productName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Amount Paid</span>
              <span className="text-[#991B1B] tabular-nums">
                {formatUGX(plan.investAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E5656]">Total Return ({plan.cycleDays} Days)</span>
              <span className="text-[#15803D] tabular-nums">
                {formatUGX(plan.totalIncome)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#3F2E2E] cursor-pointer"
            >
              Done
            </button>
            <button
              type="button"
              onClick={() => {
                if (onViewMyPlans) {
                  onViewMyPlans();
                } else {
                  onClose();
                }
              }}
              className="flex-1 min-h-[46px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-xs cursor-pointer"
            >
              View My Plans
            </button>
          </div>
        </div>
      </ModalContainer>
    );
  }

  return (
    <ModalContainer title={`Activate ${plan.productName}`} onClose={onClose}>
      <div className="space-y-5">
        {plan.image && (
          <div className="rounded-2xl overflow-hidden border border-[#F2DADA] aspect-[16/9] bg-[#FDF2F2]">
            <img
              src={plan.image}
              alt={plan.productName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-4 space-y-2.5">
          <div className="flex justify-between text-xs">
            <span className="text-[#6E5656]">Product</span>
            <span className="text-[#1A1111]">{plan.productName}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-[#6E5656]">Category</span>
            <span className="text-[#3F2E2E]">{plan.productCategory}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-[#6E5656]">Cycle Duration</span>
            <span className="text-[#1A1111] tabular-nums">{plan.cycleDays} Days</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-[#6E5656]">Daily Income (Midnight)</span>
            <span className="text-[#15803D] tabular-nums">
              +{formatUGX(plan.dailyIncome)} / day
            </span>
          </div>
          <div className="flex justify-between text-xs pt-2 border-t border-[#F2DADA]">
            <span className="text-[#3F2E2E]">Total Return (60 Days)</span>
            <span className="text-[#991B1B] tabular-nums">
              {formatUGX(plan.totalIncome)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-4 space-y-2">
          <p className="text-xs text-[#1A1111]">Funding Source</p>
          <div className="flex justify-between text-xs">
            <span className="text-[#6E5656]">Main Wallet (Deposits &amp; Income)</span>
            <span className="text-[#1A1111] tabular-nums">
              {formatUGX(user.withdrawableWallet)}
            </span>
          </div>
          <p className="text-[11px] text-[#6E5656] leading-relaxed pt-1">
            Welcome bonus and daily check-in credits ({formatUGX(user.bonusWallet)}) cannot buy VIP
            plans or generate referral bonuses; they unlock for withdrawal after a successful deposit.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {shortfall > 0 ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-[#F2DADA] bg-[#FFF8F8] px-4 py-3 text-xs text-[#991B1B]">
              Deposit <span className="tabular-nums">{formatUGX(shortfall)}</span> more
              to activate {plan.productName}.
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToDeposit();
              }}
              className="w-full min-h-[48px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm cursor-pointer"
            >
              Deposit Funds Now
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirm}
            className="w-full min-h-[48px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {loading ? 'Activating...' : `Confirm ${formatUGX(plan.investAmount)}`}
            </span>
          </button>
        )}
      </div>
    </ModalContainer>
  );
};
