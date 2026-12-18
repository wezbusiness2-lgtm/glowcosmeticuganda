import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Lock,
  MessageCircle,
  RefreshCw,
  ScanSearch,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Trophy,
  Unlock,
  UserX,
  Users,
} from 'lucide-react';
import {
  GLOW_FUNDING_RULES,
  GLOW_PRODUCT_PLANS,
  TEAM_BONUS_MILESTONES,
  formatUGX,
} from '../data/glowPlans';
import { getAdminToken, glowApi } from '../lib/api';
import type {
  AdminGatewayStatusResponse,
  AdminInvestorSummary,
  AdminOverviewResponse,
} from '../types/glow';
import { AdminGatewayScanPanel } from './AdminGatewayScanPanel';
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
  const [gatewayStatus, setGatewayStatus] = useState<AdminGatewayStatusResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<'accounts' | 'gateway' | 'referrals' | 'chat'>('accounts');
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [copiedAdminRef, setCopiedAdminRef] = useState<'code' | 'link' | null>(null);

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
  const [showResetModal, setShowResetModal] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const fetchOverview = async () => {
    setLoadingOverview(true);
    setActionError(null);
    try {
      const [data, gateway] = await Promise.all([
        glowApi.admin.getOverview(),
        glowApi.admin.getGatewayStatus().catch(() => null),
      ]);
      setOverview(data);
      if (gateway) {
        setGatewayStatus(gateway);
      }
      setAuthenticated(true);
    } catch (err) {
      setAuthenticated(false);
      setOverview(null);
      setGatewayStatus(null);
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

  const handleRefreshWebsite = () => {
    window.location.reload();
  };

  const handleConfirmResetWebsite = async () => {
    setActionError(null);
    setBusyActionId('reset-website');
    try {
      const next = await glowApi.admin.resetWebsite();
      setOverview(next);
      setShowResetModal(false);
      showNotice('Website data deleted and reset to 0 investor accounts.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reset website data.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCopyAdminReferral = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAdminRef(type);
      setTimeout(() => setCopiedAdminRef(null), 2200);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleClaimAdminMilestone = async (
    milestoneId: string,
    title: string,
    rewardAmount: number
  ) => {
    setActionError(null);
    setBusyActionId(`admin-ms-${milestoneId}`);
    try {
      const next = await glowApi.admin.claimReferralMilestone(milestoneId);
      setOverview(next);
      showNotice(
        `Claimed ${title} reward (${formatUGX(rewardAmount)}) into Admin referral earnings.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to claim milestone reward.');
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
    <div className="min-h-screen glow-site-bg text-[#0F172A] pb-16">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D6E4F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg overflow-hidden bg-[#E0EEFF] border border-[#D6E4F0] shrink-0">
              <img
                src="/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg"
                alt="GLOW UGANDA"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </span>
            <span className="font-display font-bold text-sm sm:text-base tracking-[0.12em] text-[#0D3B73] whitespace-nowrap">
              GLOW UGANDA
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="text-xs sm:text-sm font-medium text-[#475569] truncate">
              Admin Console
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-medium text-[#0D3B73] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#1267DC]" />
              <span>Investor App</span>
            </button>
            {authenticated && (
              <button
                type="button"
                onClick={handleAdminLogout}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-medium text-[#B91C1C] inline-flex items-center gap-1.5 cursor-pointer"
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
          <div className="py-20 text-center text-sm text-[#64748B]">
            Checking Admin Console status...
          </div>
        ) : !authenticated ? (
          <div className="max-w-md mx-auto mt-8 rounded-[28px] bg-white border border-[#D6E4F0] p-6 sm:p-8 shadow-sm">
            <div className="w-11 h-11 rounded-2xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center mb-4">
              <ShieldCheck className="w-5 h-5 text-[#1267DC]" />
            </div>
            <h1 className="font-display font-bold text-2xl text-[#0D3B73]">
              {needsSetup ? 'Set Admin Passcode' : 'Admin Console Sign In'}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#64748B] leading-relaxed">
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
                <label htmlFor="admin-passcode" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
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
                  className="w-full h-12 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full min-h-[48px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-sm cursor-pointer disabled:opacity-60 shadow-[0_6px_16px_rgba(22,163,74,0.28)]"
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
                <p className="text-xs font-semibold tracking-[0.16em] text-[#1267DC] uppercase">
                  GLOW UGANDA Operations
                </p>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0D3B73] tracking-tight mt-1">
                  Admin Account &amp; Investor Management
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#E8F2FF] border border-[#D6E4F0]">
                  <button
                    type="button"
                    onClick={() => setActiveSection('accounts')}
                    className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                      activeSection === 'accounts'
                        ? 'glow-primary-gradient text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0D3B73]'
                    }`}
                  >
                    Investor Accounts
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('gateway')}
                    className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      activeSection === 'gateway'
                        ? 'glow-primary-gradient text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0D3B73]'
                    }`}
                  >
                    <ScanSearch className="w-4 h-4" />
                    <span>Gateway Scan</span>
                    {gatewayStatus &&
                      gatewayStatus.stats.pendingDeposits +
                        gatewayStatus.stats.processingWithdrawals >
                        0 && (
                        <span
                          className={`min-w-[20px] h-[20px] px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums ${
                            activeSection === 'gateway'
                              ? 'bg-white text-[#1267DC]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                          }`}
                        >
                          {gatewayStatus.stats.pendingDeposits +
                            gatewayStatus.stats.processingWithdrawals}
                        </span>
                      )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('referrals')}
                    className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      activeSection === 'referrals'
                        ? 'glow-primary-gradient text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0D3B73]'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span>Referral &amp; Invites</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('chat')}
                    className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      activeSection === 'chat'
                        ? 'glow-primary-gradient text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0D3B73]'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Live Chat</span>
                    {chatUnreadCount > 0 && (
                      <span
                        className={`min-w-[20px] h-[20px] px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums ${
                          activeSection === 'chat'
                            ? 'bg-white text-[#1267DC]'
                            : 'glow-primary-gradient text-white'
                        }`}
                      >
                        {chatUnreadCount}
                      </span>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={fetchOverview}
                  disabled={loadingOverview}
                  className="min-h-[42px] px-4 rounded-xl border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#1267DC] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
                  <span>{loadingOverview ? 'Refreshing...' : 'Refresh Ledger'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRefreshWebsite}
                  className="min-h-[42px] px-4 rounded-xl border border-[#D6E4F0] bg-white hover:bg-[#F0F7FF] text-xs font-semibold text-[#0D3B73] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#1267DC]" />
                  <span>Refresh Website</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowResetModal(true)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-semibold text-[#B91C1C] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Website Data</span>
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

            {activeSection === 'gateway' && (
              <AdminGatewayScanPanel
                gateway={gatewayStatus}
                onGatewayUpdated={setGatewayStatus}
                onOverviewUpdated={setOverview}
                onNotice={(msg) => {
                  if (msg) showNotice(msg);
                }}
                onError={(msg) => setActionError(msg || null)}
              />
            )}

            {activeSection === 'referrals' && overview?.adminReferral && (() => {
              const adminRef = overview.adminReferral;
              const adminInviteLink =
                typeof window !== 'undefined'
                  ? `${window.location.origin}/?ref=${adminRef.referralCode}`
                  : `https://glowbeauty-cosmetic-ugandxyz.online/?ref=${adminRef.referralCode}`;
              const levels = [
                { tier: 1 as const, label: 'Level 1 (Direct)', desc: 'Members who joined with Admin invite link', percent: 20 },
                { tier: 2 as const, label: 'Level 2', desc: 'Members invited by Admin Level 1 partners', percent: 2 },
                { tier: 3 as const, label: 'Level 3', desc: 'Members invited by Admin Level 2 partners', percent: 1 },
              ];

              return (
                <div className="space-y-6">
                  {/* Admin Invite Code & Shareable Link */}
                  <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-4 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <span className="w-12 h-12 rounded-2xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0">
                          <Users className="w-5 h-5 text-[#1267DC]" />
                        </span>
                        <div>
                          <h2 className="font-display font-bold text-lg sm:text-xl text-[#0D3B73]">
                            Admin Invitation Link &amp; Code
                          </h2>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            Invite investors directly under Admin · Permanent 6-character code
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F0F7FF] border border-[#D6E4F0] text-xs text-[#64748B]">
                        <span>Code:</span>
                        <span className="font-display font-bold text-sm text-[#1267DC] tracking-widest tabular-nums">
                          {adminRef.referralCode}
                        </span>
                      </span>
                    </div>

                    <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs sm:text-sm font-medium text-[#0F172A] tabular-nums break-all min-w-0">
                        {adminInviteLink}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyAdminReferral(adminRef.referralCode, 'code')}
                          className="min-h-[40px] px-3.5 rounded-xl border border-[#D6E4F0] bg-white hover:bg-[#E0EEFF] text-xs font-semibold text-[#1267DC] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedAdminRef === 'code' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#15803D]" />
                              <span className="text-[#15803D]">Code Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Code</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyAdminReferral(adminInviteLink, 'link')}
                          className="min-h-[40px] px-4 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedAdminRef === 'link' ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Link Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Invite Link</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Admin Referral Summary Metrics */}
                  <section className="rounded-2xl glow-rose-surface border border-[#D6E4F0] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#D6E4F0] shadow-xs">
                    <div className="p-5">
                      <p className="text-xs font-medium text-[#64748B] uppercase tracking-wider">Team Size</p>
                      <p className="mt-1.5 font-display font-bold text-2xl text-[#0D3B73] tabular-nums">
                        {adminRef.teamSize} Users
                      </p>
                    </div>
                    <div className="p-5">
                      <p className="text-xs font-medium text-[#64748B] uppercase tracking-wider">Team Investment</p>
                      <p className="mt-1.5 font-display font-bold text-2xl text-[#1267DC] tabular-nums">
                        {formatUGX(adminRef.teamInvestment)}
                      </p>
                    </div>
                    <div className="p-5">
                      <p className="text-xs font-medium text-[#64748B] uppercase tracking-wider">
                        Referral &amp; Bonus Earnings
                      </p>
                      <p className="mt-1.5 font-display font-bold text-2xl text-[#15803D] tabular-nums">
                        {formatUGX(adminRef.referralEarnings)}
                      </p>
                    </div>
                  </section>

                  {/* Admin Team Rewards / Milestones */}
                  <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-5 shadow-xs">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="font-display font-bold text-xl text-[#0D3B73]">
                          Admin Team Rewards
                        </h2>
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-[#1267DC] uppercase mt-1">
                          EARN MILESTONE PRIZES
                        </p>
                      </div>
                      <span className="w-11 h-11 rounded-2xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0">
                        <Trophy className="w-5 h-5 text-[#1267DC]" />
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {TEAM_BONUS_MILESTONES.map((milestone) => {
                        const isClaimed = adminRef.claimedMilestones.includes(milestone.id);
                        const progressPercent = Math.min(
                          100,
                          Math.floor((adminRef.teamInvestment / milestone.targetAmount) * 100)
                        );
                        const isUnlocked = adminRef.teamInvestment >= milestone.targetAmount;
                        const isClaiming = busyActionId === `admin-ms-${milestone.id}`;

                        return (
                          <div
                            key={milestone.id}
                            className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 space-y-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-display font-bold text-base text-[#0D3B73]">
                                  {milestone.title}
                                </h3>
                                <p className="text-xs text-[#64748B] tabular-nums mt-0.5">
                                  Target: UGX {milestone.targetAmount.toLocaleString('en-US')}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-[10px] font-medium tracking-[0.14em] text-[#64748B] uppercase">
                                  REWARD
                                </p>
                                <p className="font-display font-bold text-base text-[#15803D] tabular-nums mt-0.5">
                                  UGX {milestone.rewardAmount.toLocaleString('en-US')}
                                </p>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs text-[#64748B] tabular-nums">
                                <span>{progressPercent}% Complete</span>
                                <span>
                                  {Math.round(
                                    Math.min(adminRef.teamInvestment, milestone.targetAmount)
                                  ).toLocaleString('en-US')}{' '}
                                  / {milestone.targetAmount.toLocaleString('en-US')}
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-[#D6E4F0] overflow-hidden">
                                <div
                                  className="h-full rounded-full glow-primary-gradient transition-all duration-300"
                                  style={{ width: `${progressPercent}%` }}
                                />
                              </div>
                            </div>

                            {isClaimed ? (
                              <div className="w-full min-h-[38px] rounded-xl bg-[#ECFDF3] border border-[#BBF7D0] text-[#15803D] font-semibold text-xs inline-flex items-center justify-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Reward Claimed</span>
                              </div>
                            ) : isUnlocked ? (
                              <button
                                type="button"
                                disabled={isClaiming}
                                onClick={() =>
                                  handleClaimAdminMilestone(
                                    milestone.id,
                                    milestone.title,
                                    milestone.rewardAmount
                                  )
                                }
                                className="w-full min-h-[38px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                              >
                                <Trophy className="w-3.5 h-3.5" />
                                <span>{isClaiming ? 'Claiming...' : 'Claim Reward'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="w-full min-h-[38px] rounded-xl bg-[#E2ECF7] border border-[#CBD5E1] text-[#64748B] font-semibold text-xs tracking-[0.14em] uppercase inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>LOCKED</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* 3-Level Breakdown & Invited Team Roster */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-4 shadow-xs">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display font-bold text-lg text-[#0D3B73]">Commission Levels</h2>
                        <span className="text-xs font-semibold text-[#1267DC]">
                          {GLOW_FUNDING_RULES.referralRates.map((r) => `${r.percent}%`).join(' · ')}
                        </span>
                      </div>
                      <div className="divide-y divide-[#E2ECF7]">
                        {levels.map((lvl) => {
                          const members = adminRef.team.filter((m) => m.tier === lvl.tier);
                          const earned = members.reduce((s, m) => s + m.commissionEarned, 0);
                          return (
                            <div
                              key={lvl.tier}
                              className="py-3.5 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-10 h-10 rounded-xl bg-[#E0EEFF] flex items-center justify-center shrink-0">
                                  <Award className="w-4 h-4 text-[#1267DC]" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-[#0F172A]">{lvl.label}</p>
                                  <p className="text-xs text-[#64748B] truncate">{lvl.desc}</p>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-display font-bold text-base text-[#1267DC] tabular-nums">
                                  {lvl.percent}%
                                </p>
                                <p className="text-xs text-[#64748B] tabular-nums">
                                  {members.length} · {formatUGX(earned)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-4 shadow-xs">
                      <h2 className="font-display font-bold text-lg text-[#0D3B73]">
                        Admin Invited Team ({adminRef.team.length})
                      </h2>
                      {adminRef.team.length === 0 ? (
                        <div className="py-8 text-center text-xs sm:text-sm text-[#64748B]">
                          No investors have registered using the Admin referral code yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#E2ECF7] max-h-72 overflow-y-auto pr-1">
                          {adminRef.team.map((member) => (
                            <div
                              key={member.id}
                              className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                            >
                              <div>
                                <p className="font-medium text-[#0F172A]">{member.fullName}</p>
                                <p className="text-xs text-[#64748B] tabular-nums mt-0.5">
                                  Level {member.tier} · {member.phoneMasked} ·{' '}
                                  {member.activePlansCount} active plan
                                  {member.activePlansCount === 1 ? '' : 's'}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="font-semibold text-[#15803D] tabular-nums">
                                  +{formatUGX(member.commissionEarned)}
                                </p>
                                <p className="text-[11px] text-[#64748B]">
                                  {new Date(member.joinedAt).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>

                  {/* Admin Referral & Team Bonus Commission History */}
                  <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-4 shadow-xs">
                    <h2 className="font-display font-bold text-lg text-[#0D3B73]">
                      Admin Commission &amp; Team Bonus Ledger
                    </h2>
                    {adminRef.transactions.length === 0 ? (
                      <p className="text-xs sm:text-sm text-[#64748B] py-4">
                        Commission credits and claimed milestone prizes will appear here when your invited team activates VIP plans.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2ECF7]">
                        {adminRef.transactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="py-3 flex items-center justify-between gap-4 text-xs sm:text-sm"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#0F172A] truncate">
                                {tx.type} · {tx.method}
                              </p>
                              <p className="text-xs text-[#64748B] truncate mt-0.5">{tx.note}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-semibold text-[#15803D] tabular-nums">
                                +{formatUGX(tx.amount)}
                              </p>
                              <p className="text-[11px] text-[#64748B] tabular-nums">
                                {tx.reference} · {new Date(tx.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              );
            })()}

            {activeSection === 'accounts' && (
              <>
                {/* 4 Core Aggregate Ledger Metrics */}
                <section
                  aria-label="Platform totals"
                  className="rounded-2xl glow-rose-surface border border-[#D6E4F0] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#D6E4F0] shadow-xs"
                >
                  <div className="p-5">
                    <p className="text-xs font-medium text-[#64748B]">Total Members Register</p>
                    <p className="mt-1.5 font-display font-bold text-2xl text-[#0D3B73] tabular-nums">
                      {overview?.metrics.totalMembersRegistered ?? 0}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-medium text-[#64748B]">Total Members Invested</p>
                    <p className="mt-1.5 font-display font-bold text-2xl text-[#1267DC] tabular-nums">
                      {overview?.metrics.totalMembersInvested ?? 0}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-medium text-[#64748B]">Total Deposit</p>
                    <p className="mt-1.5 font-display font-bold text-2xl text-[#15803D] tabular-nums">
                      {formatUGX(overview?.metrics.totalDeposit ?? 0)}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-medium text-[#64748B]">Total Withdraw</p>
                    <p className="mt-1.5 font-display font-bold text-2xl text-[#0F172A] tabular-nums">
                      {formatUGX(overview?.metrics.totalWithdraw ?? 0)}
                    </p>
                  </div>
                </section>

                {/* Investor Account Management */}
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <h2 className="font-display font-bold text-xl text-[#0D3B73]">
                      Investor&apos;s Account Management ({filteredInvestors.length})
                    </h2>
                    <div className="relative w-full sm:w-80">
                      <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search username, phone, email, or code"
                        className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-xs sm:text-sm text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    {filteredInvestors.map((inv) => (
                      <article
                        key={inv.id}
                        className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-5 shadow-xs"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h3 className="font-display font-bold text-lg text-[#0D3B73]">
                                {inv.fullName}
                              </h3>
                              {inv.banned && (
                                <span className="text-xs font-medium text-[#DC2626]">
                                  Account Banned
                                </span>
                              )}
                              <span
                                className={`text-xs font-medium ${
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
                            <p className="mt-1 text-xs text-[#64748B] tabular-nums">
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
                              className="min-h-[38px] px-3.5 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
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
                              className="min-h-[38px] px-3.5 rounded-xl border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-[#0D3B73] font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5 text-[#1267DC]" />
                              <span>Debit / Credit</span>
                            </button>

                            <button
                              type="button"
                              disabled={busyActionId === `restrict-${inv.id}`}
                              onClick={() => handleToggleWithdrawRestriction(inv)}
                              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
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
                              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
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
                              className="min-h-[38px] px-3.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>Delete Account</span>
                            </button>
                          </div>
                        </div>

                        {/* Per-Investor Stats Grid */}
                        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-[#E2ECF7] text-xs">
                          <div>
                            <dt className="text-[#64748B]">Bonus Wallet</dt>
                            <dd className="mt-1 text-sm font-semibold text-[#1267DC] tabular-nums">
                              {formatUGX(inv.bonusWallet)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#64748B]">Withdrawable Wallet</dt>
                            <dd className="mt-1 text-sm font-semibold text-[#0F172A] tabular-nums">
                              {formatUGX(inv.withdrawableWallet)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#64748B]">Total Deposit</dt>
                            <dd className="mt-1 text-sm font-semibold text-[#15803D] tabular-nums">
                              {formatUGX(inv.totalDeposited)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#64748B]">Total Withdraw</dt>
                            <dd className="mt-1 text-sm font-semibold text-[#475569] tabular-nums">
                              {formatUGX(inv.totalWithdrawn)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#64748B] flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-[#1267DC]" />
                              <span>Total Invited</span>
                            </dt>
                            <dd className="mt-1 text-sm font-semibold text-[#0F172A] tabular-nums">
                              {inv.totalInvitedMembers}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#64748B]">Invited Investors</dt>
                            <dd className="mt-1 text-sm font-semibold text-[#1267DC] tabular-nums">
                              {inv.totalInvitedInvestors}
                            </dd>
                          </div>
                        </dl>

                        {/* Active Plans List with Remove Button */}
                        <div className="pt-4 border-t border-[#E2ECF7]">
                          <p className="text-xs text-[#475569] mb-2.5">
                            Active Plans ({inv.activePlans.length}) · Total Invested:{' '}
                            <span className="font-semibold tabular-nums text-[#0F172A]">
                              {formatUGX(inv.totalInvested)}
                            </span>
                          </p>

                          {inv.activePlans.length === 0 ? (
                            <p className="text-xs text-[#64748B]">No active plans on this account.</p>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              {inv.activePlans.map((plan) => (
                                <div
                                  key={plan.id}
                                  className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] px-4 py-3 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-medium text-[#0F172A] truncate">
                                      {plan.productName}
                                    </p>
                                    <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                                      {formatUGX(plan.investAmount)} · +{formatUGX(plan.dailyIncome)}/day · Day{' '}
                                      {plan.daysClaimed}/{plan.cycleDays}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busyActionId === `rm-${plan.id}`}
                                    onClick={() => handleRemovePlan(inv, plan.id, plan.productName)}
                                    className="min-h-[34px] px-3 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] font-medium text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D3B73]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setGrantTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#D6E4F0] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-display font-bold text-lg text-[#0D3B73]">
              Grant Bonus / VIP · {grantTarget.fullName}
            </h3>

            <form onSubmit={handleGrantSubmit} className="space-y-4">
              <div>
                <label htmlFor="grant-bonus" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Bonus Credit (UGX · optional)
                </label>
                <input
                  id="grant-bonus"
                  type="number"
                  min={0}
                  value={grantBonus}
                  onChange={(e) => setGrantBonus(e.target.value)}
                  placeholder="e.g. 15000"
                  className="w-full h-11 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-sm tabular-nums text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
                />
              </div>

              <div>
                <label htmlFor="grant-vip" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Activate VIP Skincare Plan (optional)
                </label>
                <select
                  id="grant-vip"
                  value={grantPlanId}
                  onChange={(e) => setGrantPlanId(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-sm text-[#0F172A] focus:outline-none focus:border-[#2589F5]"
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
                <label htmlFor="grant-note" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Note (optional)
                </label>
                <input
                  id="grant-note"
                  type="text"
                  value={grantNote}
                  onChange={(e) => setGrantNote(e.target.value)}
                  placeholder="e.g. VIP reward grant"
                  className="w-full h-11 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setGrantTarget(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FBFF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyActionId === `grant-${grantTarget.id}`}
                  className="flex-1 min-h-[44px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs cursor-pointer disabled:opacity-60"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D3B73]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setAdjustTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#D6E4F0] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-display font-bold text-lg text-[#0D3B73]">
              Debit / Credit Adjustment · {adjustTarget.fullName}
            </h3>

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                {(['credit', 'debit'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setAdjustDirection(dir)}
                    className={`min-h-[42px] rounded-xl border text-xs font-semibold capitalize cursor-pointer ${
                      adjustDirection === dir
                        ? 'glow-primary-gradient border-transparent text-white shadow-xs'
                        : 'bg-[#F8FBFF] border-[#CBD5E1] text-[#475569]'
                    }`}
                  >
                    {dir === 'credit' ? 'Credit (+)' : 'Debit (-)'}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="adj-wallet" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Target Wallet
                </label>
                <select
                  id="adj-wallet"
                  value={adjustWallet}
                  onChange={(e) =>
                    setAdjustWallet(e.target.value as 'withdrawableWallet' | 'bonusWallet')
                  }
                  className="w-full h-11 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-sm text-[#0F172A] focus:outline-none focus:border-[#2589F5]"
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
                <label htmlFor="adj-amount" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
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
                  className="w-full h-11 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-sm tabular-nums text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
                />
              </div>

              <div>
                <label htmlFor="adj-note" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Reason / Note (optional)
                </label>
                <input
                  id="adj-note"
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="e.g. Manual deposit reconciliation"
                  className="w-full h-11 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FBFF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyActionId === `adj-${adjustTarget.id}`}
                  className="flex-1 min-h-[44px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs cursor-pointer disabled:opacity-60"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D3B73]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#D6E4F0] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] flex items-center justify-center shrink-0">
                <UserX className="w-5 h-5 text-[#B91C1C]" />
              </div>
              <div>
                <h3 className="font-display font-bold text-lg text-[#0D3B73]">
                  Delete Investor Account
                </h3>
                <p className="text-xs text-[#64748B]">{deleteTarget.fullName}</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              Deleting <span className="font-semibold text-[#0F172A]">{deleteTarget.fullName}</span> (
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
                className="flex-1 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FBFF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyActionId === `del-${deleteTarget.id}`}
                onClick={handleConfirmDeleteInvestor}
                className="flex-1 min-h-[44px] rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-xs cursor-pointer disabled:opacity-60"
              >
                {busyActionId === `del-${deleteTarget.id}`
                  ? 'Deleting...'
                  : 'Confirm Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete / Reset Website Data Confirmation Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D3B73]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowResetModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#D6E4F0] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-[#B91C1C]" />
              </div>
              <div>
                <h3 className="font-display font-bold text-lg text-[#0D3B73]">
                  Delete &amp; Reset Website Data
                </h3>
                <p className="text-xs text-[#64748B]">Permanent website data reset</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              This will permanently delete all registered investor accounts, wallet balances,
              deposits, withdrawals, active plans, support tickets, and live chats from persistent
              storage. Your Admin passcode stays intact.
            </p>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FBFF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyActionId === 'reset-website'}
                onClick={handleConfirmResetWebsite}
                className="flex-1 min-h-[44px] rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-xs cursor-pointer disabled:opacity-60"
              >
                {busyActionId === 'reset-website' ? 'Resetting...' : 'Confirm Delete Website Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
