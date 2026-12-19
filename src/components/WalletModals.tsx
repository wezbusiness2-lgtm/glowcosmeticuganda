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
import { UgandaFlag } from './UgandaFlag';

interface ModalContainerProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalContainer: React.FC<ModalContainerProps> = ({ title, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D3B73]/45 backdrop-blur-xs p-0 sm:p-4"
    onClick={onClose}
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => e.stopPropagation()}
      className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-[28px] bg-white border border-[#D6E4F0] max-h-[90vh] flex flex-col shadow-2xl"
    >
      <div className="sm:hidden w-12 h-1.5 bg-[#CBD5E1] rounded-full mx-auto mt-3" />
      <div className="flex items-center justify-between px-6 sm:px-7 py-5 border-b border-[#D6E4F0]">
        <h3 className="font-display font-bold text-xl sm:text-2xl text-[#0D3B73]">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="w-11 h-11 flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0D3B73] hover:bg-[#F0F7FF] cursor-pointer"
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
  if (/^0(77|78|76|79|39)/.test(local)) return 'MTN MoMo';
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
  const [amount, setAmount] = useState(String(GLOW_FUNDING_RULES.minDeposit));
  const [method, setMethod] = useState<'MTN MoMo' | 'Airtel Money'>(
    detectUgandaNetwork(initialLocalPhone) || 'MTN MoMo'
  );
  const [phoneNumber, setPhoneNumber] = useState(initialLocalPhone);
  const [username, setUsername] = useState(user.fullName);
  const [pendingTx, setPendingTx] = useState<WalletTransaction | null>(initialPendingTx);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const syncedExpiredRef = useRef<string | null>(null);
  const depositPollInFlightRef = useRef(false);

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
    const pollId = window.setInterval(() => {
      if (depositPollInFlightRef.current) return;
      depositPollInFlightRef.current = true;
      glowApi
        .checkDeposit(pendingTx.id)
        .then((nextState) => {
          onStatusSync?.(nextState);
          const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || null;
          if (updatedTx) {
            setPendingTx(updatedTx);
          }
          if (nextState.confirmed) {
            onConfirmed(nextState);
            onClose();
          } else if (updatedTx && (updatedTx.status === 'Failed' || updatedTx.status === 'Expired')) {
            setError(nextState.statusMessage || updatedTx.note);
          }
        })
        .catch(() => {
          // Retry on next interval
        })
        .finally(() => {
          depositPollInFlightRef.current = false;
        });
    }, 4000);
    return () => window.clearInterval(pollId);
  }, [pendingTx?.id, pendingTx?.status, onConfirmed, onClose, onStatusSync]);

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
        if (nextState.confirmed) {
          onConfirmed(nextState);
          onClose();
        } else {
          setError(
            nextState.statusMessage ||
              'This deposit prompt expired before approval.'
          );
        }
      })
      .catch(() => {
        // UI still shows Expired immediately from timestamp
      });
  }, [pendingTx, nowMs, onConfirmed, onClose, onStatusSync]);

  const presets = [10000, 20000, 50000, 100000, 200000, 500000];
  const numericDeposit = Math.max(0, Math.round(Number(amount) || 0));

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
        username,
      });
      if (res.confirmed) {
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
      setError(err instanceof Error ? err.message : 'Unable to submit deposit request.');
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
      if (nextState.confirmed) {
        onConfirmed(nextState);
        onClose();
        return;
      }
      onStatusSync?.(nextState);
      const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || pendingTx;
      setPendingTx(updatedTx);
      setError(nextState.statusMessage || 'Deposit request is still awaiting verification.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check deposit status.');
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
              : 'Deposit Pending Verification'
        }
        onClose={onClose}
      >
        <div className="space-y-5 text-center py-2">
          <div className="w-12 h-12 rounded-2xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center mx-auto">
            {isExpired ? (
              <Clock className="w-6 h-6 text-[#DC2626]" />
            ) : (
              <Smartphone className="w-6 h-6 text-[#1267DC]" />
            )}
          </div>

          <div className="space-y-2">
            <h4 className="font-display font-bold text-xl text-[#0D3B73]">
              {isExpired
                ? 'Deposit request expired'
                : isFailed
                  ? 'Deposit not completed'
                  : 'Approve PIN Prompt on Your Phone'}
            </h4>
            <p className="text-sm text-[#475569] leading-relaxed max-w-sm mx-auto">
              {isExpired ? (
                <>
                  This deposit request for{' '}
                  <span className="font-semibold text-[#1267DC] tabular-nums">
                    {formatUGX(pendingTx.amount)}
                  </span>{' '}
                  was not approved in time and has expired. Please start a new deposit.
                </>
              ) : isFailed ? (
                <>
                  Your deposit request for{' '}
                  <span className="font-semibold text-[#1267DC] tabular-nums">
                    {formatUGX(pendingTx.amount)}
                  </span>{' '}
                  was not completed. Please start a new deposit.
                </>
              ) : (
                <>
                  A <span className="font-medium text-[#0F172A]">{networkShort}</span> payment
                  prompt for{' '}
                  <span className="font-semibold text-[#1267DC] tabular-nums">
                    {formatUGX(pendingTx.amount)}
                  </span>{' '}
                  was sent to{' '}
                  <span className="font-medium text-[#0F172A] tabular-nums">
                    {pendingTx.phoneNumber || phoneNumber}
                  </span>
                  . Enter your mobile money PIN — your balance updates automatically.
                </>
              )}
            </p>
          </div>

          {!isTerminalBad && !isApproved && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F0F7FF] border border-[#D6E4F0] text-xs font-medium text-[#1267DC] tabular-nums">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Window {formatCountdown(remainingSeconds)}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C] text-left">
              {error}
            </div>
          )}

          <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 space-y-2 text-xs text-left">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Reference</span>
              <span className="font-medium text-[#0F172A] tabular-nums">{pendingTx.reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Deposit Amount</span>
              <span className="font-semibold text-[#1267DC] tabular-nums">
                {formatUGX(pendingTx.amount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Network</span>
              <span className="text-[#0F172A]">{pendingTx.method}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Verification Window</span>
              <span className="text-[#0F172A] tabular-nums">
                {isExpired ? 'Expired (5 min limit)' : `${formatCountdown(remainingSeconds)} left`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Status</span>
              <span
                className={`font-medium ${
                  isTerminalBad
                    ? 'text-[#DC2626]'
                    : isApproved
                      ? 'text-[#15803D]'
                      : 'text-[#B45309]'
                }`}
              >
                {isExpired
                  ? 'Expired'
                  : isFailed
                    ? 'Failed'
                    : isApproved
                      ? 'Approved'
                      : 'Pending Verification'}
              </span>
            </div>
          </div>

          {!isTerminalBad && (
            <button
              type="button"
              disabled={loading}
              onClick={handleCheckPayment}
              className="w-full min-h-[48px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-sm transition-all duration-150 cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Checking status...' : 'Refresh deposit status'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setError(null);
              setPendingTx(null);
            }}
            className={`w-full min-h-[44px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isTerminalBad
                ? 'glow-green-gradient text-white hover:brightness-105'
                : 'text-[#64748B] hover:text-[#0D3B73] py-1'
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

        <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-5 space-y-3">
          <label htmlFor="deposit-amount" className="block text-sm font-semibold text-[#0F172A]">
            Payment amount (UGX · Min {GLOW_FUNDING_RULES.minDeposit.toLocaleString('en-US')})
          </label>
          <input
            id="deposit-amount"
            type="number"
            min={GLOW_FUNDING_RULES.minDeposit}
            max={50000000}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full h-14 px-4 rounded-xl bg-white border border-[#CBD5E1] text-xl font-semibold tabular-nums text-[#0F172A] focus:outline-none focus:border-[#2589F5]"
          />

          <div className="grid grid-cols-3 gap-2.5">
            {presets.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmount(String(val))}
                className={`min-h-[46px] px-3 rounded-xl border text-sm tabular-nums transition-colors cursor-pointer ${
                  Number(amount) === val
                    ? 'bg-[#E0EEFF] border-[#2589F5] font-semibold text-[#0D3B73]'
                    : 'bg-white border-[#D6E4F0] font-medium text-[#475569] hover:border-[#2589F5]/50'
                }`}
              >
                {val.toLocaleString('en-US')}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-sm font-semibold text-[#0F172A] mb-2">
            Mobile Money Network
          </span>
          <div className="grid grid-cols-2 gap-3">
            {(['MTN MoMo', 'Airtel Money'] as const).map((network) => {
              const selected = method === network;
              return (
                <button
                  key={network}
                  type="button"
                  onClick={() => setMethod(network)}
                  className={`min-h-[50px] px-4 rounded-xl border text-base font-semibold transition-all duration-150 cursor-pointer ${
                    selected
                      ? 'glow-primary-gradient border-transparent text-white shadow-xs'
                      : 'bg-[#F8FBFF] border-[#CBD5E1] text-[#0D3B73] hover:border-[#2589F5]/60'
                  }`}
                >
                  {network}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="deposit-phone" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
            Mobile money number
          </label>
          <div className="flex items-stretch rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] focus-within:border-[#2589F5] overflow-hidden transition-colors">
            <div className="h-13 px-3.5 bg-[#E8F2FF] border-r border-[#D6E4F0] flex items-center gap-2 shrink-0">
              <UgandaFlag className="w-5 h-3.5" />
              <span className="text-sm font-semibold text-[#0D3B73] tabular-nums">+256</span>
            </div>
            <input
              id="deposit-phone"
              type="tel"
              required
              value={phoneNumber}
              onChange={(e) => handlePhoneChange(e.target.value)}
              placeholder="07XXXXXXXX"
              className="flex-1 min-w-0 h-13 px-3.5 bg-transparent text-base tabular-nums text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none"
            />
          </div>
          <p className="mt-1.5 text-xs text-[#64748B]">
            GLOW UGANDA detects MTN MoMo or Airtel Money automatically from your phone number.
          </p>
        </div>

        <div>
          <label
            htmlFor="deposit-username"
            className="block text-sm font-semibold text-[#0F172A] mb-1.5"
          >
            Your username
          </label>
          <input
            id="deposit-username"
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter your username"
            className="w-full h-13 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-base text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
          />
        </div>

        <p className="text-xs text-[#64748B] text-center">
          You will receive an automatic mobile money PIN prompt on your phone to confirm.
        </p>

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[54px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-base inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer disabled:opacity-60 shadow-[0_6px_16px_rgba(22,163,74,0.28)]"
        >
          <span>{loading ? 'Sending prompt...' : `Deposit Now (${formatUGX(numericDeposit)})`}</span>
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
  const withdrawPollInFlightRef = useRef(false);

  useEffect(() => {
    if (!pendingTx || pendingTx.status !== 'Processing') return;
    const pollId = window.setInterval(() => {
      if (withdrawPollInFlightRef.current) return;
      withdrawPollInFlightRef.current = true;
      glowApi
        .checkWithdraw(pendingTx.id)
        .then((nextState) => {
          if (nextState.confirmed) {
            onSuccess(nextState);
            onClose();
            return;
          }
          const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || pendingTx;
          setPendingTx(updatedTx);
          if (updatedTx.status === 'Failed') {
            onRequestCreated?.(nextState);
            setError(
              nextState.statusMessage ||
                'This withdrawal could not be completed. Held funds were returned to your wallet.'
            );
          } else if (nextState.statusMessage) {
            setStatusMessage(nextState.statusMessage);
          }
        })
        .catch(() => {
          // Retry on next interval
        })
        .finally(() => {
          withdrawPollInFlightRef.current = false;
        });
    }, 4000);
    return () => window.clearInterval(pollId);
  }, [pendingTx?.id, pendingTx?.status, onSuccess, onClose, onRequestCreated]);

  const numericAmount = Math.max(0, Math.round(Number(amount) || 0));
  const feeAmount = Math.round(numericAmount * (GLOW_FUNDING_RULES.withdrawalFeePercent / 100));
  const netPayout = Math.max(0, numericAmount - feeAmount);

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
      if (nextState.confirmed) {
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
          nextState.statusMessage || 'Withdrawal request submitted and awaiting verification.'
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
      if (nextState.confirmed) {
        onSuccess(nextState);
        onClose();
        return;
      }
      const updatedTx = nextState.transactions.find((t) => t.id === pendingTx.id) || pendingTx;
      setPendingTx(updatedTx);
      if (updatedTx.status === 'Failed') {
        onRequestCreated?.(nextState);
        setError(
          nextState.statusMessage ||
            'This withdrawal request could not be completed. Held funds were returned to your wallet.'
        );
      } else {
        setStatusMessage(
          nextState.statusMessage || 'Withdrawal request is still awaiting verification.'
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
        title={isFailed ? 'Withdrawal Failed' : 'Withdrawal Pending Verification'}
        onClose={onClose}
      >
        <div className="space-y-5 text-center py-2">
          <div className="w-12 h-12 rounded-2xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center mx-auto">
            <ArrowUpRight className="w-6 h-6 text-[#1267DC]" />
          </div>

          <div className="space-y-2">
            <h4 className="font-display font-bold text-xl text-[#0D3B73]">
              {isFailed ? 'Withdrawal Not Completed' : 'Automatic Payout Processing'}
            </h4>
            <p className="text-sm text-[#475569] leading-relaxed max-w-sm mx-auto">
              {isFailed ? (
                <>
                  Your payout of{' '}
                  <span className="font-semibold text-[#15803D] tabular-nums">
                    {formatUGX(payoutNet)}
                  </span>{' '}
                  did not complete on mobile money and was returned to your wallet.
                </>
              ) : (
                <>
                  Your net payout of{' '}
                  <span className="font-semibold text-[#15803D] tabular-nums">
                    {formatUGX(payoutNet)}
                  </span>{' '}
                  to <span className="font-medium text-[#0F172A]">{pendingTx.method}</span> is
                  confirming automatically on the network.
                </>
              )}
            </p>
          </div>

          {error ? (
            <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C] text-left">
              {error}
            </div>
          ) : statusMessage ? (
            <div className="rounded-xl border border-[#D6E4F0] bg-[#F0F7FF] px-4 py-3 text-xs text-[#0D3B73] text-left">
              {statusMessage}
            </div>
          ) : null}

          <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 space-y-2 text-xs text-left">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Reference</span>
              <span className="font-medium text-[#0F172A] tabular-nums">{pendingTx.reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Channel</span>
              <span className="text-[#0F172A]">{pendingTx.method}</span>
            </div>
            {bonded && (
              <div className="flex justify-between">
                <span className="text-[#64748B]">Account</span>
                <span className="text-[#0F172A] tabular-nums">{bonded.accountNumber}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#64748B]">Requested Amount</span>
              <span className="text-[#0F172A] tabular-nums">{formatUGX(gross)}</span>
            </div>
            {typeof pendingTx.fee === 'number' && pendingTx.fee > 0 && (
              <div className="flex justify-between">
                <span className="text-[#64748B]">
                  Withdraw Fee ({GLOW_FUNDING_RULES.withdrawalFeePercent}%)
                </span>
                <span className="text-[#DC2626] tabular-nums">-{formatUGX(pendingTx.fee)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#64748B]">Exact Payout Sent</span>
              <span className="font-semibold text-[#15803D] tabular-nums">
                {formatUGX(payoutNet)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Status</span>
              <span
                className={`font-medium ${
                  isFailed
                    ? 'text-[#DC2626]'
                    : isCompleted
                      ? 'text-[#15803D]'
                      : 'text-[#B45309]'
                }`}
              >
                {pendingTx.status}
              </span>
            </div>
          </div>

          {!isFailed && (
            <button
              type="button"
              disabled={loading}
              onClick={handleCheckWithdraw}
              className="w-full min-h-[48px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-sm transition-all duration-150 cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Checking status...' : 'Refresh payout status'}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[#64748B] hover:text-[#0D3B73] transition-colors py-1 cursor-pointer"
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
        <div className="rounded-2xl glow-rose-surface border border-[#D6E4F0] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs sm:text-sm text-[#64748B]">Available to Withdraw</p>
              <p className="mt-1 font-display font-bold text-2xl sm:text-3xl text-[#0D3B73] tabular-nums">
                {formatUGX(totalAvailableToWithdraw)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#64748B]">Min · Fee · Hours</p>
              <p className="text-xs sm:text-sm font-medium text-[#0F172A] tabular-nums mt-0.5">
                3,000 UGX · 15% · 24hrs
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#D6E4F0] grid grid-cols-2 gap-4 text-xs sm:text-sm">
            <div>
              <p className="text-[#64748B]">Main Wallet</p>
              <p className="font-semibold text-[#0F172A] tabular-nums mt-0.5 text-base">
                {formatUGX(user.withdrawableWallet)}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Bonus &amp; Check-in</p>
              <p
                className={`font-semibold tabular-nums mt-0.5 text-base ${
                  bonusUnlocked ? 'text-[#15803D]' : 'text-[#1267DC]'
                }`}
              >
                {formatUGX(user.bonusWallet)}{' '}
                <span className="text-xs font-normal">
                  ({bonusUnlocked ? 'Unlocked' : 'Locked'})
                </span>
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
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
          <div className="rounded-xl border border-[#D6E4F0] bg-[#F0F7FF] px-4 py-3.5 text-sm text-[#0D3B73] space-y-3">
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
                  className="min-h-[44px] px-5 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-sm cursor-pointer"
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
                    className="min-h-[44px] px-5 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-sm cursor-pointer"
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
          <label
            htmlFor="withdraw-amount"
            className="block text-sm font-semibold text-[#0F172A] mb-1.5"
          >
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
            className="w-full h-14 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-lg font-semibold tabular-nums text-[#0F172A] focus:outline-none focus:border-[#2589F5]"
          />
        </div>

        <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-5 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-[#64748B]">Requested Amount</span>
            <span className="font-medium tabular-nums text-[#0F172A]">
              {formatUGX(numericAmount)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#64748B]">Withdraw Fee (15%)</span>
            <span className="tabular-nums text-[#DC2626]">-{formatUGX(feeAmount)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-[#D6E4F0] text-base">
            <span className="font-semibold text-[#0D3B73]">Exact Payout Received</span>
            <span className="font-semibold tabular-nums text-[#15803D]">
              {formatUGX(netPayout)}
            </span>
          </div>
        </div>

        {bonded ? (
          <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 space-y-2 text-xs sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#15803D]">Bonded Payout Account</span>
              <span className="text-xs text-[#64748B]">Locked (Bonded Once)</span>
            </div>
            <div className="flex justify-between gap-2 pt-1">
              <span className="text-[#64748B]">Channel</span>
              <span className="font-medium text-[#0F172A]">{bonded.method}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#64748B]">Account / Number</span>
              <span className="font-semibold text-[#1267DC] tabular-nums">
                {bonded.accountNumber}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#64748B]">Account Name</span>
              <span className="font-medium text-[#0F172A]">{bonded.accountName}</span>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#D6E4F0] bg-[#F0F7FF] p-4 space-y-3 text-xs sm:text-sm text-[#0D3B73]">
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
                className="min-h-[44px] px-5 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs sm:text-sm cursor-pointer"
              >
                Bond Withdraw Account in Mine
              </button>
            )}
          </div>
        )}

        {bonded?.method === 'Bank Account' && (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
            Automatic payouts currently support MTN Mobile Money and Airtel Money accounts only.
          </div>
        )}

        <button
          type="submit"
          disabled={
            loading ||
            Boolean(user.withdrawRestricted) ||
            !hasVip ||
            !bonded ||
            bonded.method === 'Bank Account'
          }
          className="w-full min-h-[54px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-base transition-all cursor-pointer disabled:opacity-50 shadow-[0_6px_16px_rgba(22,163,74,0.28)]"
        >
          {user.withdrawRestricted
            ? 'Withdrawals Restricted'
            : !hasVip
              ? 'VIP Plan Required to Activate Withdraw'
              : !bonded
                ? 'Bond Withdraw Account in Mine First'
                : bonded.method === 'Bank Account'
                  ? 'Mobile Money Account Required for Auto Payout'
                  : loading
                    ? 'Sending Payout...'
                    : `Withdraw Automatically (Receive ${formatUGX(netPayout)})`}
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
        nextState.statusMessage ||
          (nextState.confirmed
            ? 'Deposit approved and credited to your wallet.'
            : 'Deposit request is still awaiting verification.')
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
        nextState.statusMessage ||
          (nextState.confirmed
            ? 'Withdrawal completed.'
            : 'Withdrawal request is still awaiting verification.')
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
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === tab
                  ? 'glow-primary-gradient text-white border border-transparent shadow-xs'
                  : 'bg-[#F0F7FF] text-[#64748B] border border-[#D6E4F0] hover:text-[#0D3B73]'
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
          <p className="py-10 text-center text-sm text-[#64748B]">
            No deposit or withdrawal records yet.
          </p>
        ) : (
          <div className="divide-y divide-[#E2ECF7]">
            {filtered.map((tx) => {
              const positive = tx.amount >= 0;
              const isPending = tx.status === 'Pending' || tx.status === 'Processing';
              const isFailed = tx.status === 'Failed' || tx.status === 'Expired';
              return (
                <div key={tx.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0 mt-0.5">
                      {positive ? (
                        <ArrowDownLeft className="w-4 h-4 text-[#15803D]" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4 text-[#1267DC]" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#0F172A]">{tx.type}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {tx.method} · {tx.reference} ·{' '}
                        <span
                          className={`font-medium ${
                            isFailed
                              ? 'text-[#DC2626]'
                              : isPending
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                          }`}
                        >
                          {tx.status === 'Completed' ? 'Approved' : tx.status}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{tx.note}</p>
                      {tx.status === 'Pending' && tx.type === 'Deposit' && (
                        <button
                          type="button"
                          disabled={checkingId === tx.id}
                          onClick={() => handleCheckDeposit(tx.id)}
                          className="mt-2 min-h-[34px] px-3 rounded-lg border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-medium text-[#1267DC] cursor-pointer disabled:opacity-60"
                        >
                          {checkingId === tx.id ? 'Checking...' : 'Check status'}
                        </button>
                      )}
                      {tx.status === 'Processing' && tx.type === 'Withdrawal' && (
                        <button
                          type="button"
                          disabled={checkingId === tx.id}
                          onClick={() => handleCheckWithdraw(tx.id)}
                          className="mt-2 min-h-[34px] px-3 rounded-lg border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-medium text-[#1267DC] cursor-pointer disabled:opacity-60"
                        >
                          {checkingId === tx.id ? 'Checking...' : 'Check status'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-semibold tabular-nums text-sm ${
                        isFailed
                          ? 'text-[#DC2626]'
                          : isPending
                            ? 'text-[#B45309]'
                            : positive
                              ? 'text-[#15803D]'
                              : 'text-[#0F172A]'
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
                    <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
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
        nextState.statusMessage ||
          (nextState.confirmed
            ? 'Deposit approved and credited to your wallet.'
            : 'Deposit request is still awaiting verification.')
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
        nextState.statusMessage ||
          (nextState.confirmed
            ? 'Withdrawal completed.'
            : 'Withdrawal request is still awaiting verification.')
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
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === tab
                  ? 'glow-primary-gradient text-white border border-transparent shadow-xs'
                  : 'bg-[#F0F7FF] text-[#64748B] border border-[#D6E4F0] hover:text-[#0D3B73]'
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
            <Bell className="w-6 h-6 text-[#1267DC] mx-auto" />
            <p className="text-sm text-[#64748B]">No account activities recorded yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2ECF7]">
            {filtered.map((tx) => {
              const positive = tx.amount > 0;
              const negative = tx.amount < 0;
              const isPending = tx.status === 'Pending' || tx.status === 'Processing';
              const isFailed = tx.status === 'Failed' || tx.status === 'Expired';
              return (
                <div key={tx.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0 mt-0.5">
                      {positive ? (
                        <ArrowDownLeft className="w-4 h-4 text-[#15803D]" />
                      ) : negative ? (
                        <ArrowUpRight className="w-4 h-4 text-[#1267DC]" />
                      ) : (
                        <Bell className="w-4 h-4 text-[#1267DC]" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#0F172A]">{tx.type}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {tx.method} · {tx.reference} ·{' '}
                        <span
                          className={`font-medium ${
                            isFailed
                              ? 'text-[#DC2626]'
                              : isPending
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#475569] mt-0.5 leading-relaxed">{tx.note}</p>
                      {tx.status === 'Pending' && tx.type === 'Deposit' && (
                        <button
                          type="button"
                          disabled={checkingId === tx.id}
                          onClick={() => handleCheckDeposit(tx.id)}
                          className="mt-2 min-h-[34px] px-3 rounded-lg border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-medium text-[#1267DC] cursor-pointer disabled:opacity-60"
                        >
                          {checkingId === tx.id ? 'Checking...' : 'Check status'}
                        </button>
                      )}
                      {tx.status === 'Processing' && tx.type === 'Withdrawal' && (
                        <button
                          type="button"
                          disabled={checkingId === tx.id}
                          onClick={() => handleCheckWithdraw(tx.id)}
                          className="mt-2 min-h-[34px] px-3 rounded-lg border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-medium text-[#1267DC] cursor-pointer disabled:opacity-60"
                        >
                          {checkingId === tx.id ? 'Checking...' : 'Check status'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-semibold tabular-nums text-sm ${
                        isFailed
                          ? 'text-[#DC2626]'
                          : isPending
                            ? 'text-[#B45309]'
                            : positive
                              ? 'text-[#15803D]'
                              : negative
                                ? 'text-[#0F172A]'
                                : 'text-[#64748B]'
                      }`}
                    >
                      {tx.amount === 0
                        ? 'Notice'
                        : `${positive ? '+' : '-'}${formatUGX(Math.abs(tx.amount))}`}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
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
            <p className="text-xs font-semibold tracking-[0.16em] text-[#1267DC] uppercase">
              Purchase Confirmed
            </p>
            <h4 className="font-display font-bold text-2xl text-[#0D3B73] tracking-tight">
              GLOW PRODUCT PURCHASED
            </h4>
            <p className="text-sm text-[#475569] leading-relaxed max-w-sm mx-auto">
              <span className="font-semibold text-[#0F172A]">{plan.productName}</span> is now active
              on your account. Your first daily income of{' '}
              <span className="font-semibold text-[#15803D] tabular-nums">
                +{formatUGX(plan.dailyIncome)}
              </span>{' '}
              has reflected immediately in your Main Wallet, and future payouts reflect every 24
              hours across {plan.cycleDays} days.
            </p>
          </div>

          <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 space-y-2 text-xs text-left">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Product</span>
              <span className="font-medium text-[#0F172A]">{plan.productName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Amount Paid</span>
              <span className="font-semibold text-[#1267DC] tabular-nums">
                {formatUGX(plan.investAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Total Return ({plan.cycleDays} Days)</span>
              <span className="font-semibold text-[#15803D] tabular-nums">
                {formatUGX(plan.totalIncome)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#F8FBFF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#475569] cursor-pointer"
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
              className="flex-1 min-h-[46px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs cursor-pointer"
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
          <div className="rounded-2xl overflow-hidden border border-[#D6E4F0] aspect-[16/9] bg-[#E8F2FF]">
            <img
              src={plan.image}
              alt={plan.productName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 space-y-2.5">
          <div className="flex justify-between text-xs">
            <span className="text-[#64748B]">Product</span>
            <span className="font-medium text-[#0F172A]">{plan.productName}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-[#64748B]">Category</span>
            <span className="text-[#475569]">{plan.productCategory}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-[#64748B]">Cycle Duration</span>
            <span className="font-medium text-[#0F172A] tabular-nums">{plan.cycleDays} Days</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-[#64748B]">Daily Income (Every 24hrs · Day 1 Instant)</span>
            <span className="font-semibold text-[#15803D] tabular-nums">
              +{formatUGX(plan.dailyIncome)} / day
            </span>
          </div>
          <div className="flex justify-between text-xs pt-2 border-t border-[#D6E4F0]">
            <span className="font-medium text-[#0D3B73]">Total Return (60 Days)</span>
            <span className="font-semibold text-[#1267DC] tabular-nums">
              {formatUGX(plan.totalIncome)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 space-y-2">
          <p className="text-xs font-semibold text-[#0D3B73]">Funding Source</p>
          <div className="flex justify-between text-xs">
            <span className="text-[#64748B]">Main Wallet (Deposits &amp; Income)</span>
            <span className="font-semibold text-[#0F172A] tabular-nums">
              {formatUGX(user.withdrawableWallet)}
            </span>
          </div>
          <p className="text-[11px] text-[#64748B] leading-relaxed pt-1">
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
            <div className="rounded-xl border border-[#D6E4F0] bg-[#F0F7FF] px-4 py-3 text-xs text-[#0D3B73]">
              Deposit <span className="font-semibold tabular-nums">{formatUGX(shortfall)}</span>{' '}
              more to activate {plan.productName}.
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToDeposit();
              }}
              className="w-full min-h-[48px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-sm cursor-pointer shadow-[0_6px_16px_rgba(22,163,74,0.28)]"
            >
              Deposit Funds Now
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirm}
            className="w-full min-h-[48px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-[0_6px_16px_rgba(22,163,74,0.28)]"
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
