import React, { useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { formatUGX } from '../data/glowPlans';
import { glowApi } from '../lib/api';
import type {
  AdminGatewayLookupResult,
  AdminGatewayScanResponse,
  AdminGatewayStatusResponse,
  AdminOverviewResponse,
} from '../types/glow';

interface AdminGatewayScanPanelProps {
  gateway: AdminGatewayStatusResponse | null;
  onGatewayUpdated: (gateway: AdminGatewayStatusResponse) => void;
  onOverviewUpdated: (overview: AdminOverviewResponse) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export const AdminGatewayScanPanel: React.FC<AdminGatewayScanPanelProps> = ({
  gateway,
  onGatewayUpdated,
  onOverviewUpdated,
  onNotice,
  onError,
}) => {
  const [scanningAll, setScanningAll] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [scanningTxId, setScanningTxId] = useState<string | null>(null);
  const [lookupInput, setLookupInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'deposit' | 'withdrawal'>('all');
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [lastScan, setLastScan] = useState<AdminGatewayScanResponse['scanSummary'] | null>(null);
  const [lookupResult, setLookupResult] = useState<AdminGatewayLookupResult | null>(null);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/payments/pesajet/webhook`
      : 'https://<your-domain>/api/payments/pesajet/webhook';

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleScanAll = async (testOnly = false) => {
    onError('');
    if (testOnly) {
      setTestingConn(true);
    } else {
      setScanningAll(true);
    }
    try {
      const res = await glowApi.admin.scanGateway({ testConnection: true });
      onGatewayUpdated(res.gateway);
      onOverviewUpdated(res.overview);
      setLastScan(res.scanSummary);
      if (testOnly) {
        onNotice(
          res.scanSummary.connectionMessage ||
            (res.scanSummary.connectionOk
              ? 'PesaJet gateway connection verified.'
              : 'PesaJet connection test finished.')
        );
      } else {
        onNotice(
          `Gateway scan complete: checked ${res.scanSummary.scannedCount} pending item(s), updated ${res.scanSummary.updatedCount}.`
        );
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to scan PesaJet payment gateway.');
    } finally {
      setScanningAll(false);
      setTestingConn(false);
    }
  };

  const handleLookupOrScanId = async (txGatewayId: string, fromRow = false) => {
    const cleanId = txGatewayId.trim();
    if (!cleanId) return;
    onError('');
    if (fromRow) {
      setScanningTxId(cleanId);
    } else {
      setLookingUp(true);
    }
    try {
      const res = await glowApi.admin.scanGateway({ transactionId: cleanId });
      onGatewayUpdated(res.gateway);
      onOverviewUpdated(res.overview);
      setLastScan(res.scanSummary);
      if (res.lookupResult) {
        setLookupResult(res.lookupResult);
        onNotice(
          res.lookupResult.reconciled
            ? `PesaJet ${res.lookupResult.transactionId} (${res.lookupResult.status}) reconciled into ledger.`
            : `PesaJet ${res.lookupResult.transactionId} current status: ${res.lookupResult.status}.`
        );
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to verify PesaJet transaction ID.');
    } finally {
      setScanningTxId(null);
      setLookingUp(false);
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleLookupOrScanId(lookupInput, false);
  };

  const items = gateway?.recentTransactions || [];
  const filteredItems = items.filter((item) => {
    if (filter === 'active') {
      return item.status === 'Pending' || item.status === 'Processing';
    }
    if (filter === 'deposit') return item.type === 'Deposit';
    if (filter === 'withdrawal') return item.type === 'Withdrawal';
    return true;
  });

  const apiKeyReady = Boolean(gateway?.config.apiKeyConfigured);
  const webhookReady = Boolean(gateway?.config.webhookSecretConfigured);

  return (
    <div className="space-y-6">
      {/* Gateway Configuration & Live Scan Controls */}
      <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="w-12 h-12 rounded-2xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0">
              <ScanSearch className="w-6 h-6 text-[#1267DC]" />
            </span>
            <div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#0D3B73]">
                PesaJet Payment Gateway Scan
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                Scan pending deposits and payouts directly against PesaJet, verify live API status, and reconcile balances automatically.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={testingConn || scanningAll}
              onClick={() => handleScanAll(true)}
              className="min-h-[42px] px-4 rounded-xl border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#1267DC] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Activity className={`w-4 h-4 ${testingConn ? 'animate-pulse' : ''}`} />
              <span>{testingConn ? 'Testing...' : 'Test Connection'}</span>
            </button>

            <button
              type="button"
              disabled={scanningAll || testingConn}
              onClick={() => handleScanAll(false)}
              className="min-h-[42px] px-4 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
            >
              <RefreshCw className={`w-4 h-4 ${scanningAll ? 'animate-spin' : ''}`} />
              <span>{scanningAll ? 'Scanning Gateway...' : 'Scan All Pending Payments'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[#64748B]">API Key (PESAJET_API_KEY)</p>
              <p
                className={`mt-1 font-semibold ${
                  apiKeyReady ? 'text-[#15803D]' : 'text-[#DC2626]'
                }`}
              >
                {apiKeyReady ? 'Configured' : 'Not Configured'}
              </p>
            </div>
            {apiKeyReady ? (
              <ShieldCheck className="w-5 h-5 text-[#15803D] shrink-0" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-[#DC2626] shrink-0" />
            )}
          </div>

          <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[#64748B]">Webhook Secret (HMAC-SHA256)</p>
              <p
                className={`mt-1 font-semibold ${
                  webhookReady ? 'text-[#15803D]' : 'text-[#B45309]'
                }`}
              >
                {webhookReady ? 'Configured & Signed' : 'Missing Secret'}
              </p>
            </div>
            {webhookReady ? (
              <ShieldCheck className="w-5 h-5 text-[#15803D] shrink-0" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-[#B45309] shrink-0" />
            )}
          </div>

          <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-3.5">
            <p className="text-[#64748B]">Gateway Endpoint</p>
            <p className="mt-1 font-medium text-[#0F172A] truncate tabular-nums">
              {gateway?.config.baseUrl || 'https://payments.pesajet.com/api/v1'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#0D3B73] uppercase tracking-wider">
              PesaJet Webhook Destination URL
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#0F172A] break-all tabular-nums">
              {webhookUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyWebhook}
            className="min-h-[36px] px-3.5 rounded-xl border border-[#D6E4F0] bg-white hover:bg-[#E0EEFF] text-xs font-semibold text-[#1267DC] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            {copiedWebhook ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
                <span className="text-[#15803D]">Copied URL</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy URL</span>
              </>
            )}
          </button>
        </div>

        {lastScan && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
              lastScan.connectionOk === false
                ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                : 'bg-[#ECFDF3] border-[#BBF7D0] text-[#15803D]'
            }`}
          >
            <div className="space-y-0.5">
              <p className="font-semibold">
                {lastScan.connectionMessage || 'Gateway scan completed.'}
              </p>
              <p className="tabular-nums opacity-90">
                Scanned {lastScan.scannedCount} · Updated {lastScan.updatedCount} (Approved deposits:{' '}
                {lastScan.approvedDeposits}, Completed payouts: {lastScan.completedWithdrawals},
                Failed/Expired: {lastScan.failedOrExpired})
                {lastScan.errorsCount > 0 ? ` · Network errors: ${lastScan.errorsCount}` : ''}
              </p>
            </div>
            <span className="text-[11px] tabular-nums shrink-0 opacity-85">
              {new Date(lastScan.checkedAt).toLocaleTimeString()}
            </span>
          </div>
        )}
      </section>

      {/* Gateway Stats Strip */}
      <section className="rounded-2xl glow-rose-surface border border-[#D6E4F0] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#D6E4F0] shadow-xs">
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Pending Deposits</p>
          <p className="mt-1.5 font-display font-bold text-2xl text-[#B45309] tabular-nums">
            {gateway?.stats.pendingDeposits ?? 0}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Processing Payouts</p>
          <p className="mt-1.5 font-display font-bold text-2xl text-[#1267DC] tabular-nums">
            {gateway?.stats.processingWithdrawals ?? 0}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Approved Deposits</p>
          <p className="mt-1.5 font-display font-bold text-2xl text-[#15803D] tabular-nums">
            {gateway?.stats.approvedDeposits ?? 0}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Completed Payouts</p>
          <p className="mt-1.5 font-display font-bold text-2xl text-[#0D3B73] tabular-nums">
            {gateway?.stats.completedWithdrawals ?? 0}
          </p>
        </div>
      </section>

      {/* Direct PesaJet Transaction ID Lookup */}
      <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-4 shadow-xs">
        <div>
          <h3 className="font-display font-bold text-base sm:text-lg text-[#0D3B73]">
            Verify PesaJet Transaction ID
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Paste a PesaJet transaction ID to query its live status from PesaJet and reconcile any matching investor ledger entry.
          </p>
        </div>

        <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Paste PesaJet transactionId (e.g. txn_...)"
            className="flex-1 h-11 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-xs sm:text-sm text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
          />
          <button
            type="submit"
            disabled={lookingUp || !lookupInput.trim()}
            className="min-h-[44px] px-5 rounded-xl glow-primary-gradient hover:brightness-105 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <ScanSearch className="w-4 h-4" />
            <span>{lookingUp ? 'Checking...' : 'Scan Transaction ID'}</span>
          </button>
        </form>

        {lookupResult && (
          <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div>
              <p className="text-[#64748B]">PesaJet ID</p>
              <p className="mt-0.5 font-medium text-[#0F172A] truncate tabular-nums">
                {lookupResult.transactionId}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Type &amp; Network</p>
              <p className="mt-0.5 font-medium text-[#0F172A] uppercase">
                {lookupResult.type} · {lookupResult.provider}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Amount</p>
              <p className="mt-0.5 font-semibold text-[#1267DC] tabular-nums">
                {formatUGX(lookupResult.amount)}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Phone</p>
              <p className="mt-0.5 font-medium text-[#0F172A] tabular-nums">
                {lookupResult.phoneNumber}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">PesaJet Status</p>
              <p
                className={`mt-0.5 font-semibold ${
                  lookupResult.status === 'COMPLETED'
                    ? 'text-[#15803D]'
                    : lookupResult.status === 'FAILED' || lookupResult.status === 'EXPIRED'
                      ? 'text-[#DC2626]'
                      : 'text-[#B45309]'
                }`}
              >
                {lookupResult.status}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">GLOW Match</p>
              <p className="mt-0.5 font-medium text-[#0D3B73] truncate">
                {lookupResult.matchedUserName
                  ? `${lookupResult.matchedUserName} (${lookupResult.matchedLocalStatus})`
                  : 'No local record'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Recent Deposit & Withdrawal Gateway Ledger */}
      <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="font-display font-bold text-base sm:text-lg text-[#0D3B73]">
            Gateway Transaction Scan Log ({filteredItems.length})
          </h3>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Pending / Processing' },
                { id: 'deposit', label: 'Deposits' },
                { id: 'withdrawal', label: 'Withdrawals' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  filter === tab.id
                    ? 'glow-primary-gradient text-white border border-transparent'
                    : 'bg-[#F0F7FF] text-[#64748B] border border-[#D6E4F0] hover:text-[#0D3B73]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="py-10 text-center text-xs sm:text-sm text-[#64748B]">
            No deposit or withdrawal transactions match this filter yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E2ECF7]">
            {filteredItems.map((tx) => {
              const isDeposit = tx.type === 'Deposit';
              const isPending = tx.status === 'Pending' || tx.status === 'Processing';
              const isFailed = tx.status === 'Failed' || tx.status === 'Expired';
              const isBusy = Boolean(tx.gatewayTxId && scanningTxId === tx.gatewayTxId);
              return (
                <div
                  key={`${tx.userId}-${tx.id}`}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0 mt-0.5">
                      {isDeposit ? (
                        <ArrowDownLeft className="w-4 h-4 text-[#15803D]" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4 text-[#1267DC]" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {tx.fullName} · {tx.type}
                        </p>
                        <span
                          className={`text-xs font-semibold ${
                            isFailed
                              ? 'text-[#DC2626]'
                              : isPending
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] tabular-nums mt-0.5">
                        {tx.method} · {tx.phone} · Ref: {tx.reference}
                        {tx.gatewayTxId ? ` · PesaJet: ${tx.gatewayTxId}` : ''}
                      </p>
                      <p className="text-[11px] text-[#475569] mt-0.5 truncate">{tx.note}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <p
                        className={`text-sm font-semibold tabular-nums ${
                          isFailed
                            ? 'text-[#DC2626]'
                            : isPending
                              ? 'text-[#B45309]'
                              : isDeposit
                                ? 'text-[#15803D]'
                                : 'text-[#0F172A]'
                        }`}
                      >
                        {isDeposit ? '+' : '-'}
                        {formatUGX(Math.abs(tx.amount))}
                      </p>
                      {!isDeposit && typeof tx.netAmount === 'number' && (
                        <p className="text-[11px] text-[#15803D] tabular-nums">
                          Net payout: {formatUGX(tx.netAmount)}
                        </p>
                      )}
                      <p className="text-[11px] text-[#64748B] tabular-nums">
                        {new Date(tx.createdAt).toLocaleString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    {tx.gatewayTxId ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleLookupOrScanId(tx.gatewayTxId!, true)}
                        className="min-h-[34px] px-3 rounded-lg border border-[#D6E4F0] bg-[#F0F7FF] hover:bg-[#E0EEFF] text-xs font-semibold text-[#1267DC] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Scanning</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Scan</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#64748B] px-2">Local</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
