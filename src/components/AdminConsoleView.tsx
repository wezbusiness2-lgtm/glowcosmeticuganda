import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Gift,
  Lock,
  MessageCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Unlock,
  UserX,
  Users,
} from 'lucide-react';
import { GLOW_PRODUCT_PLANS, formatUGX } from '../data/glowPlans';
import { getAdminToken, glowApi } from '../lib/api';
import type { AdminInvestorSummary, AdminOverviewResponse } from '../types/glow';
import { AdminLiveChatPanel } from './AdminLiveChatPanel';

interface AdminConsoleViewProps {
  onBackToApp: () => void;
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({ onBackToApp }) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [usesEnvSecret, setUsesEnvSecret] = useState(false);
  const [authenticated, setAuthenticated] = useState(() => Boolean(getAdminToken()));

  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<'accounts' | 'chat'>('accounts');
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  // Active modal state for Grant Bonus / VIP or Debit / Credit
  const [grantTarget, setGrantTarget] = useState<AdminInvestorSummary | null>(null);
  const [grantBonus, setGrantBonus] = useState('');
  const [grantPlanId, setGrantPlanId] = useState('');
  const [grantNote, setGrantNote] = useState('');

  const [adjustTarget, setAdjustTarget] = useState<AdminInvestorSummary | null>(null);
  const [adjustDirection, setAdjustDirection] = useState<'credit' | 'debit'>('credit');
  const [adjustWallet, setAdjustWallet] = useState<'withdrawableWallet' | 'bonusWallet'>(
    'withdrawableWallet'
  );
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminInvestorSummary | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const fetchOverview = async () => {
    setLoadingOverview(true);
    setActionError(null);
    try {
      const data = await glowApi.admin.getOverview();
      setOverview(data);
      setAuthenticated(true);
    } catch (err) {
      setAuthenticated(false);
      setOverview(null);
      setAuthError(err instanceof Error ? err.message : 'Admin session expired.');
    } finally {
      setLoadingOverview(false);
    }
  };

  useEffect(() => {
    let active = true;
    glowApi.admin
      .getStatus()
      .then((res) => {
        if (!active) return;
        setNeedsSetup(res.needsSetup);
        setUsesEnvSecret(res.usesEnvSecret);
        if (getAdminToken()) {
          fetchOverview();
        }
      })
      .catch(() => {
        // Ignore status load error
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      if (needsSetup) {
        await glowApi.admin.bootstrap(passcode);
        setNeedsSetup(false);
      } else {
        await glowApi.admin.login(passcode);
      }
      setPasscode('');
      setAuthenticated(true);
      await fetchOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogout = () => {
    glowApi.admin.logout();
    setAuthenticated(false);
    setOverview(null);
  };

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => {
      setActionNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantTarget) return;
    setActionError(null);
    setBusyActionId(`grant-${grantTarget.id}`);
    try {
      const next = await glowApi.admin.grant(grantTarget.id, {
        bonusAmount: grantBonus ? Number(grantBonus) : undefined,
        planId: grantPlanId || undefined,
        note: grantNote.trim() || undefined,
      });
      setOverview(next);
      showNotice(`Granted bonus/VIP update to ${grantTarget.fullName}.`);
      setGrantTarget(null);
      setGrantBonus('');
      setGrantPlanId('');
      setGrantNote('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to apply grant.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setActionError(null);
    setBusyActionId(`adj-${adjustTarget.id}`);
    try {
      const next = await glowApi.admin.adjust(adjustTarget.id, {
        direction: adjustDirection,
        wallet: adjustWallet,
        amount: Number(adjustAmount),
        note: adjustNote.trim() || undefined,
      });
      setOverview(next);
      showNotice(
        `Applied ${adjustDirection} of ${formatUGX(Number(adjustAmount))} on ${adjustTarget.fullName}.`
      );
      setAdjustTarget(null);
      setAdjustAmount('');
      setAdjustNote('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to adjust investor wallet.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleToggleWithdrawRestriction = async (investor: AdminInvestorSummary) => {
    setActionError(null);
    setBusyActionId(`restrict-${investor.id}`);
    try {
      const nextState = !investor.withdrawRestricted;
      const next = await glowApi.admin.setWithdrawRestriction(investor.id, nextState);
      setOverview(next);
      showNotice(
        nextState
          ? `Withdrawals restricted for ${investor.fullName}.`
          : `Withdrawals re-enabled for ${investor.fullName}.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update restriction.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRemovePlan = async (investor: AdminInvestorSummary, activePlanId: string, name: string) => {
    setActionError(null);
    setBusyActionId(`rm-${activePlanId}`);
    try {
      const next = await glowApi.admin.removePlan(investor.id, activePlanId);
      setOverview(next);
      showNotice(`Removed ${name} from ${investor.fullName}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to remove active plan.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleToggleBan = async (investor: AdminInvestorSummary) => {
    setActionError(null);
    setBusyActionId(`ban-${investor.id}`);
    try {
      const nextBanned = !investor.banned;
      const next = await glowApi.admin.setBanStatus(investor.id, nextBanned);
      setOverview(next);
      showNotice(
        nextBanned
          ? `Banned only ${investor.fullName}'s account (${investor.countryCode} ${investor.phone}).`
          : `Unbanned ${investor.fullName}'s account (${investor.countryCode} ${investor.phone}).`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update account ban status.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmDeleteInvestor = async () => {
    if (!deleteTarget) return;
    setActionError(null);
    setBusyActionId(`del-${deleteTarget.id}`);
    try {
      const next = await glowApi.admin.deleteInvestor(deleteTarget.id);
      setOverview(next);
      showNotice(
        `Deleted only ${deleteTarget.fullName}'s account (${deleteTarget.countryCode} ${deleteTarget.phone}).`
      );
      setDeleteTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete investor account.');
    } finally {
      setBusyActionId(null);
    }
  };

  const filteredInvestors = (overview?.investors || []).filter((inv) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      inv.fullName.toLowerCase().includes(q) ||
      inv.phone.toLowerCase().includes(q) ||
      inv.email.toLowerCase().includes(q) ||
      inv.referralCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen glow-site-bg text-[#1A1111] pb-16">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#F2DADA]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg overflow-hidden bg-[#FCE8E8] border border-[#F2DADA] shrink-0">
              <img
                src="/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg"
                alt="GLOW UGANDA"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </span>
            <span className="font-display text-sm sm:text-base tracking-[0.12em] text-[#991B1B] whitespace-nowrap">
              GLOW UGANDA
            </span>
            <span className="text-[#D8B4B4]">·</span>
            <span className="text-xs sm:text-sm text-[#5A4747] truncate">
              Admin Console
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#1A1111] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#991B1B]" />
              <span>Investor App</span>
            </button>
            {authenticated && (
              <button
                type="button"
                onClick={handleAdminLogout}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs text-[#B91C1C] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
        {statusLoading ? (
          <div className="py-20 text-center text-sm text-[#6E5656]">
            Checking Admin Console status...
          </div>
        ) : !authenticated ? (
          <div className="max-w-md mx-auto mt-8 rounded-3xl bg-white border border-[#F2DADA] p-6 sm:p-8 shadow-sm">
            <div className="w-11 h-11 rounded-2xl bg-[#FCE8E8] border border-[#F2DADA] flex items-center justify-center mb-4">
              <ShieldCheck className="w-5 h-5 text-[#991B1B]" />
            </div>
            <h1 className="font-display text-2xl text-[#1A1111]">
              {needsSetup ? 'Set Admin Passcode' : 'Admin Console Sign In'}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#6E5656] leading-relaxed">
              {needsSetup
                ? 'First-run setup: choose an admin passcode (at least 6 characters) to lock and manage GLOW UGANDA investor accounts.'
                : usesEnvSecret
                  ? 'Enter the ADMIN_PASSCODE secret configured for GLOW UGANDA.'
                  : 'Enter your GLOW UGANDA Admin Console passcode to continue.'}
            </p>

            {authError && (
              <div className="mt-4 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="admin-passcode" className="block text-xs text-[#3F2E2E] mb-1.5">
                  Admin Passcode
                </label>
                <input
                  id="admin-passcode"
                  type="password"
                  required
                  minLength={needsSetup ? 6 : 4}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={needsSetup ? 'Create 6+ character passcode' : 'Enter admin passcode'}
                  className="w-full h-12 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-sm text-[#1A1111] placeholder:text-[#9E8484] focus:outline-none focus:border-[#991B1B]"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full min-h-[48px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm cursor-pointer disabled:opacity-60"
              >
                {authSubmitting
                  ? 'Verifying...'
                  : needsSetup
                    ? 'Save Passcode & Open Console'
                    : 'Unlock Admin Console'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div>
                <p className="text-xs tracking-[0.18em] text-[#991B1B] uppercase">
                  GLOW UGANDA Operations
                </p>
                <h1 className="font-display text-2xl sm:text-3xl text-[#1A1111] tracking-tight mt-1">
                  Admin Account &amp; Investor Management
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FDF2F2] border border-[#F2DADA]">
                  <button
                    type="button"
                    onClick={() => setActiveSection('accounts')}
                    className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm cursor-pointer transition-colors ${
                      activeSection === 'accounts'
                        ? 'bg-white text-[#991B1B] shadow-xs'
                        : 'text-[#6E5656] hover:text-[#1A1111]'
                    }`}
                  >
                    Investor Accounts
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('chat')}
                    className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      activeSection === 'chat'
                        ? 'bg-white text-[#991B1B] shadow-xs'
                        : 'text-[#6E5656] hover:text-[#1A1111]'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4 text-[#991B1B]" />
                    <span>Live Chat</span>
                    {chatUnreadCount > 0 && (
                      <span className="min-w-[20px] h-[20px] px-1.5 rounded-full glow-primary-gradient text-white text-[11px] inline-flex items-center justify-center tabular-nums">
                        {chatUnreadCount}
                      </span>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={fetchOverview}
                  disabled={loadingOverview}
                  className="min-h-[42px] px-4 rounded-xl border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] cursor-pointer disabled:opacity-60"
                >
                  {loadingOverview ? 'Refreshing...' : 'Refresh Ledger'}
                </button>
              </div>
            </div>

            {actionNotice && (
              <div className="rounded-2xl bg-[#ECFDF3] border border-[#BBF7D0] px-4 py-3 text-xs sm:text-sm text-[#15803D]">
                {actionNotice}
              </div>
            )}
            {actionError && (
              <div className="rounded-2xl bg-[#FEF2F2] border border-[#FCA5A5] px-4 py-3 text-xs sm:text-sm text-[#B91C1C]">
                {actionError}
              </div>
            )}

            {/* Live Chat Panel (kept mounted while authenticated so Admin stays connected online) */}
            <div className={activeSection === 'chat' ? 'block' : 'hidden'}>
              <AdminLiveChatPanel onTotalUnreadChange={setChatUnreadCount} />
            </div>

            {activeSection === 'accounts' && (
              <>
                {/* 4 Core Aggregate Ledger Metrics */}
                <section
                  aria-label="Platform totals"
                  className="rounded-2xl glow-rose-surface border border-[#F2DADA] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#F2DADA] shadow-xs"
                >
                  <div className="p-5">
                    <p className="text-xs text-[#6E5656]">Total Members Register</p>
                    <p className="mt-1.5 font-display text-2xl text-[#1A1111] tabular-nums">
                      {overview?.metrics.totalMembersRegistered ?? 0}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#6E5656]">Total Members Invested</p>
                    <p className="mt-1.5 font-display text-2xl text-[#991B1B] tabular-nums">
                      {overview?.metrics.totalMembersInvested ?? 0}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#6E5656]">Total Deposit</p>
                    <p className="mt-1.5 font-display text-2xl text-[#15803D] tabular-nums">
                      {formatUGX(overview?.metrics.totalDeposit ?? 0)}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#6E5656]">Total Withdraw</p>
                    <p className="mt-1.5 font-display text-2xl text-[#1A1111] tabular-nums">
                      {formatUGX(overview?.metrics.totalWithdraw ?? 0)}
                    </p>
                  </div>
                </section>

                {/* Investor Account Management */}
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <h2 className="font-display text-xl text-[#1A1111]">
                      Investor&apos;s Account Management ({filteredInvestors.length})
                    </h2>
                    <div className="relative w-full sm:w-80">
                      <Search className="w-4 h-4 text-[#6E5656] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search name, phone, email, or code"
                        className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-xs sm:text-sm text-[#1A1111] placeholder:text-[#9E8484] focus:outline-none focus:border-[#991B1B]"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    {filteredInvestors.map((inv) => (
                      <article
                        key={inv.id}
                        className="rounded-3xl bg-white border border-[#F2DADA] p-5 sm:p-6 space-y-5 shadow-xs"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h3 className="font-display text-lg text-[#1A1111]">
                                {inv.fullName}
                              </h3>
                              {inv.banned && (
                                <span className="text-xs text-[#DC2626]">
                                  Account Banned
                                </span>
                              )}
                              <span
                                className={`text-xs ${
                                  inv.withdrawRestricted
                                    ? 'text-[#DC2626]'
                                    : inv.activePlans.length > 0
                                      ? 'text-[#15803D]'
                                      : 'text-[#B45309]'
                                }`}
                              >
                                {inv.withdrawRestricted
                                  ? 'Withdraw Restricted'
                                  : inv.activePlans.length > 0
                                    ? 'Withdraw Active (VIP)'
                                    : 'Withdraw Inactive (No VIP)'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#6E5656] tabular-nums">
                              {inv.countryCode} {inv.phone}
                              {inv.email ? ` · ${inv.email}` : ''} · Code: {inv.referralCode}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setGrantTarget(inv);
                                setGrantBonus('');
                                setGrantPlanId('');
                                setGrantNote('');
                              }}
                              className="min-h-[38px] px-3.5 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Gift className="w-3.5 h-3.5" />
                              <span>Grant Bonus / VIP</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTarget(inv);
                                setAdjustDirection('credit');
                                setAdjustWallet('withdrawableWallet');
                                setAdjustAmount('');
                                setAdjustNote('');
                              }}
                              className="min-h-[38px] px-3.5 rounded-xl border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-[#1A1111] text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5 text-[#991B1B]" />
                              <span>Debit / Credit</span>
                            </button>

                            <button
                              type="button"
                              disabled={busyActionId === `restrict-${inv.id}`}
                              onClick={() => handleToggleWithdrawRestriction(inv)}
                              className={`min-h-[38px] px-3.5 rounded-xl border text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                                inv.withdrawRestricted
                                  ? 'border-[#BBF7D0] bg-[#ECFDF3] text-[#15803D] hover:bg-[#DCFCE7]'
                                  : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
                              }`}
                            >
                              {inv.withdrawRestricted ? (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>Allow Withdraw</span>
                                </>
                              ) : (
                                <>
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  <span>Restrict Withdraw</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={busyActionId === `ban-${inv.id}`}
                              onClick={() => handleToggleBan(inv)}
                              className={`min-h-[38px] px-3.5 rounded-xl border text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                                inv.banned
                                  ? 'border-[#BBF7D0] bg-[#ECFDF3] text-[#15803D] hover:bg-[#DCFCE7]'
                                  : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
                              }`}
                            >
                              {inv.banned ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Unban Account</span>
                                </>
                              ) : (
                                <>
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Ban Account</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={busyActionId === `del-${inv.id}`}
                              onClick={() => setDeleteTarget(inv)}
                              className="min-h-[38px] px-3.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>Delete Account</span>
                            </button>
                          </div>
                        </div>

                        {/* Per-Investor Stats Grid */}
                        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-[#F5E5E5] text-xs">
                          <div>
                            <dt className="text-[#6E5656]">Bonus Wallet</dt>
                            <dd className="mt-1 text-sm text-[#991B1B] tabular-nums">
                              {formatUGX(inv.bonusWallet)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#6E5656]">Withdrawable Wallet</dt>
                            <dd className="mt-1 text-sm text-[#1A1111] tabular-nums">
                              {formatUGX(inv.withdrawableWallet)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#6E5656]">Total Deposit</dt>
                            <dd className="mt-1 text-sm text-[#15803D] tabular-nums">
                              {formatUGX(inv.totalDeposited)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#6E5656]">Total Withdraw</dt>
                            <dd className="mt-1 text-sm text-[#3F2E2E] tabular-nums">
                              {formatUGX(inv.totalWithdrawn)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#6E5656] flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-[#991B1B]" />
                              <span>Total Invited</span>
                            </dt>
                            <dd className="mt-1 text-sm text-[#1A1111] tabular-nums">
                              {inv.totalInvitedMembers}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#6E5656]">Invited Investors</dt>
                            <dd className="mt-1 text-sm text-[#991B1B] tabular-nums">
                              {inv.totalInvitedInvestors}
                            </dd>
                          </div>
                        </dl>

                        {/* Active Plans List with Remove Button */}
                        <div className="pt-4 border-t border-[#F5E5E5]">
                          <p className="text-xs text-[#5A4747] mb-2.5">
                            Active Plans ({inv.activePlans.length}) · Total Invested:{' '}
                            <span className="tabular-nums text-[#1A1111]">{formatUGX(inv.totalInvested)}</span>
                          </p>

                          {inv.activePlans.length === 0 ? (
                            <p className="text-xs text-[#6E5656]">No active plans on this account.</p>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              {inv.activePlans.map((plan) => (
                                <div
                                  key={plan.id}
                                  className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] px-4 py-3 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm text-[#1A1111] truncate">
                                      {plan.productName}
                                    </p>
                                    <p className="text-[11px] text-[#6E5656] tabular-nums mt-0.5">
                                      {formatUGX(plan.investAmount)} · +{formatUGX(plan.dailyIncome)}/day · Day{' '}
                                      {plan.daysClaimed}/{plan.cycleDays}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busyActionId === `rm-${plan.id}`}
                                    onClick={() => handleRemovePlan(inv, plan.id, plan.productName)}
                                    className="min-h-[34px] px-3 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Remove</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </main>

      {/* Grant Bonus / VIP Plan Modal */}
      {grantTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1A1111]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setGrantTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#F2DADA] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-lg text-[#1A1111]">
              Grant Bonus / VIP · {grantTarget.fullName}
            </h3>

            <form onSubmit={handleGrantSubmit} className="space-y-4">
              <div>
                <label htmlFor="grant-bonus" className="block text-xs text-[#3F2E2E] mb-1.5">
                  Bonus Credit (UGX · optional)
                </label>
                <input
                  id="grant-bonus"
                  type="number"
                  min={0}
                  value={grantBonus}
                  onChange={(e) => setGrantBonus(e.target.value)}
                  placeholder="e.g. 15000"
                  className="w-full h-11 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-sm tabular-nums text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
                />
              </div>

              <div>
                <label htmlFor="grant-vip" className="block text-xs text-[#3F2E2E] mb-1.5">
                  Activate VIP Skincare Plan (optional)
                </label>
                <select
                  id="grant-vip"
                  value={grantPlanId}
                  onChange={(e) => setGrantPlanId(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-sm text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
                >
                  <option value="">None (bonus only)</option>
                  {GLOW_PRODUCT_PLANS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.productName} ({formatUGX(p.investAmount)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="grant-note" className="block text-xs text-[#3F2E2E] mb-1.5">
                  Note (optional)
                </label>
                <input
                  id="grant-note"
                  type="text"
                  value={grantNote}
                  onChange={(e) => setGrantNote(e.target.value)}
                  placeholder="e.g. VIP reward grant"
                  className="w-full h-11 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-sm text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setGrantTarget(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#F2DADA] bg-[#FFF8F8] text-xs text-[#3F2E2E] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyActionId === `grant-${grantTarget.id}`}
                  className="flex-1 min-h-[44px] rounded-xl glow-primary-gradient text-white text-xs cursor-pointer disabled:opacity-60"
                >
                  {busyActionId === `grant-${grantTarget.id}` ? 'Applying...' : 'Confirm Grant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Debit / Credit Adjustment Modal */}
      {adjustTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1A1111]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setAdjustTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#F2DADA] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-lg text-[#1A1111]">
              Debit / Credit Adjustment · {adjustTarget.fullName}
            </h3>

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                {(['credit', 'debit'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setAdjustDirection(dir)}
                    className={`min-h-[42px] rounded-xl border text-xs capitalize cursor-pointer ${
                      adjustDirection === dir
                        ? 'glow-primary-gradient border-transparent text-white'
                        : 'bg-[#FFF8F8] border-[#F2DADA] text-[#5A4747]'
                    }`}
                  >
                    {dir === 'credit' ? 'Credit (+)' : 'Debit (-)'}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="adj-wallet" className="block text-xs text-[#3F2E2E] mb-1.5">
                  Target Wallet
                </label>
                <select
                  id="adj-wallet"
                  value={adjustWallet}
                  onChange={(e) =>
                    setAdjustWallet(e.target.value as 'withdrawableWallet' | 'bonusWallet')
                  }
                  className="w-full h-11 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-sm text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
                >
                  <option value="withdrawableWallet">
                    Withdrawable Wallet ({formatUGX(adjustTarget.withdrawableWallet)})
                  </option>
                  <option value="bonusWallet">
                    Bonus Wallet ({formatUGX(adjustTarget.bonusWallet)})
                  </option>
                </select>
              </div>

              <div>
                <label htmlFor="adj-amount" className="block text-xs text-[#3F2E2E] mb-1.5">
                  Amount (UGX)
                </label>
                <input
                  id="adj-amount"
                  type="number"
                  min={1}
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="e.g. 20000"
                  className="w-full h-11 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-sm tabular-nums text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
                />
              </div>

              <div>
                <label htmlFor="adj-note" className="block text-xs text-[#3F2E2E] mb-1.5">
                  Reason / Note (optional)
                </label>
                <input
                  id="adj-note"
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="e.g. Manual deposit reconciliation"
                  className="w-full h-11 px-4 rounded-xl bg-[#FFF8F8] border border-[#E5CECE] text-sm text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#F2DADA] bg-[#FFF8F8] text-xs text-[#3F2E2E] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyActionId === `adj-${adjustTarget.id}`}
                  className="flex-1 min-h-[44px] rounded-xl glow-primary-gradient text-white text-xs cursor-pointer disabled:opacity-60"
                >
                  {busyActionId === `adj-${adjustTarget.id}` ? 'Saving...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Investor Account Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1A1111]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#F2DADA] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] flex items-center justify-center shrink-0">
                <UserX className="w-5 h-5 text-[#B91C1C]" />
              </div>
              <div>
                <h3 className="font-display text-lg text-[#1A1111]">
                  Delete Investor Account
                </h3>
                <p className="text-xs text-[#6E5656]">{deleteTarget.fullName}</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#5A4747] leading-relaxed">
              Deleting <span className="text-[#1A1111]">{deleteTarget.fullName}</span> (
              <span className="tabular-nums">
                {deleteTarget.countryCode} {deleteTarget.phone}
              </span>
              ) permanently removes only this account&apos;s profile, wallet balances, active plans,
              tickets, and live chat messages. All other investor accounts remain untouched.
            </p>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#F2DADA] bg-[#FFF8F8] text-xs text-[#3F2E2E] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyActionId === `del-${deleteTarget.id}`}
                onClick={handleConfirmDeleteInvestor}
                className="flex-1 min-h-[44px] rounded-xl glow-primary-gradient text-white text-xs cursor-pointer disabled:opacity-60"
              >
                {busyActionId === `del-${deleteTarget.id}`
                  ? 'Deleting...'
                  : 'Confirm Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
