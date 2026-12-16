import crypto from 'node:crypto';
import type { BoundWithdrawAccount, WalletTransaction } from '../src/types/glow';

export interface GatewayCheckResult {
  configured: boolean;
  outcome: 'confirmed' | 'pending' | 'failed';
  provider: string;
  gatewayTxId?: string;
  message: string;
}

export interface GatewayInitiateResult {
  configured: boolean;
  accepted: boolean;
  provider: string;
  gatewayTxId?: string;
  message: string;
}

function getFlwSecret(): string | null {
  const key = process.env.FLW_SECRET_KEY?.trim();
  return key && key.length >= 8 ? key : null;
}

function getFlwWebhookHash(): string | null {
  const hash = process.env.FLW_WEBHOOK_HASH?.trim();
  return hash && hash.length >= 4 ? hash : null;
}

function getCustomGatewayConfig(): {
  collectUrl: string | null;
  verifyUrl: string | null;
  payoutUrl: string | null;
  apiKey: string | null;
  webhookSecret: string | null;
} {
  return {
    collectUrl: process.env.PAYMENT_GATEWAY_COLLECT_URL?.trim() || null,
    verifyUrl: process.env.PAYMENT_GATEWAY_VERIFY_URL?.trim() || null,
    payoutUrl: process.env.PAYMENT_GATEWAY_PAYOUT_URL?.trim() || null,
    apiKey: process.env.PAYMENT_GATEWAY_API_KEY?.trim() || null,
    webhookSecret: process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET?.trim() || null,
  };
}

function isAllowedGatewayHttpsUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }
  return true;
}

export function toUganda256(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('256')) return digits;
  if (digits.startsWith('0')) return `256${digits.slice(1)}`;
  return `256${digits}`;
}

export function isPaymentGatewayConfigured(): boolean {
  const flw = getFlwSecret();
  const custom = getCustomGatewayConfig();
  return Boolean(
    flw || (custom.apiKey && (custom.collectUrl || custom.verifyUrl || custom.payoutUrl))
  );
}

export async function initiateGatewayDeposit(params: {
  tx: WalletTransaction;
  email?: string;
  phoneNumber: string;
  fullName: string;
}): Promise<GatewayInitiateResult> {
  const flwKey = getFlwSecret();
  const intlPhone = toUganda256(params.phoneNumber);
  const network = params.tx.method.includes('Airtel') ? 'AIRTEL' : 'MTN';

  if (flwKey) {
    try {
      const res = await fetch('https://api.flutterwave.com/v3/charges?type=mobile_money_uganda', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${flwKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tx_ref: params.tx.reference,
          amount: params.tx.amount,
          currency: 'UGX',
          email: params.email || `${intlPhone}@glowuganda.local`,
          phone_number: intlPhone,
          fullname: params.fullName,
          network,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: { id?: string | number; status?: string };
      };
      if (!res.ok || data.status === 'error') {
        return {
          configured: true,
          accepted: false,
          provider: 'Flutterwave',
          message: data.message || 'Payment gateway could not send mobile money prompt.',
        };
      }
      return {
        configured: true,
        accepted: true,
        provider: 'Flutterwave',
        gatewayTxId: data.data?.id !== undefined ? String(data.data.id) : undefined,
        message: 'Mobile money PIN prompt sent by Flutterwave payment gateway.',
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: 'Flutterwave',
        message: 'Unable to reach Flutterwave payment gateway.',
      };
    }
  }

  const custom = getCustomGatewayConfig();
  if (custom.collectUrl && custom.apiKey) {
    if (!isAllowedGatewayHttpsUrl(custom.collectUrl)) {
      return {
        configured: true,
        accepted: false,
        provider: 'Payment Gateway',
        message: 'Configured PAYMENT_GATEWAY_COLLECT_URL is not an allowed HTTPS endpoint.',
      };
    }
    try {
      const res = await fetch(custom.collectUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${custom.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reference: params.tx.reference,
          amount: params.tx.amount,
          currency: 'UGX',
          network: params.tx.method,
          phoneNumber: intlPhone,
          fullName: params.fullName,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string | number;
        transactionId?: string | number;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        return {
          configured: true,
          accepted: false,
          provider: 'Payment Gateway',
          message: data.error || data.message || 'Payment gateway declined deposit initiation.',
        };
      }
      const gwId = data.transactionId ?? data.id;
      return {
        configured: true,
        accepted: true,
        provider: 'Payment Gateway',
        gatewayTxId: gwId !== undefined ? String(gwId) : undefined,
        message: 'Mobile money PIN prompt sent by payment gateway.',
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: 'Payment Gateway',
        message: 'Unable to connect to payment gateway.',
      };
    }
  }

  return {
    configured: false,
    accepted: true,
    provider: 'Payment Gateway',
    message: 'Awaiting payment gateway PIN confirmation.',
  };
}

export async function verifyGatewayDeposit(tx: WalletTransaction): Promise<GatewayCheckResult> {
  const flwKey = getFlwSecret();
  if (flwKey) {
    try {
      const endpoint = tx.gatewayTxId
        ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(tx.gatewayTxId)}/verify`
        : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(tx.reference)}`;
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${flwKey}` },
      });
      const payload = (await res.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: {
          id?: string | number;
          status?: string;
          amount?: number;
          currency?: string;
        };
      };
      const gwData = payload.data;
      const gwStatus = String(gwData?.status || '').toLowerCase();

      if (
        res.ok &&
        payload.status === 'success' &&
        gwStatus === 'successful' &&
        gwData?.currency === 'UGX' &&
        Number(gwData?.amount) >= tx.amount
      ) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'Flutterwave',
          gatewayTxId: gwData?.id !== undefined ? String(gwData.id) : tx.gatewayTxId,
          message: 'Payment gateway confirmed mobile money PIN payment.',
        };
      }

      if (gwStatus === 'failed' || gwStatus === 'cancelled') {
        return {
          configured: true,
          outcome: 'failed',
          provider: 'Flutterwave',
          gatewayTxId: gwData?.id !== undefined ? String(gwData.id) : tx.gatewayTxId,
          message: 'Mobile money PIN confirmation failed or was cancelled.',
        };
      }

      return {
        configured: true,
        outcome: 'pending',
        provider: 'Flutterwave',
        gatewayTxId: gwData?.id !== undefined ? String(gwData.id) : tx.gatewayTxId,
        message: 'Waiting for customer PIN confirmation on phone...',
      };
    } catch {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Flutterwave',
        message: 'Could not reach Flutterwave to verify PIN confirmation yet.',
      };
    }
  }

  const custom = getCustomGatewayConfig();
  if (custom.verifyUrl && custom.apiKey) {
    if (!isAllowedGatewayHttpsUrl(custom.verifyUrl)) {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Payment Gateway',
        message: 'Configured PAYMENT_GATEWAY_VERIFY_URL is not a valid HTTPS URL.',
      };
    }
    try {
      const verifyTarget = new URL(custom.verifyUrl);
      verifyTarget.searchParams.set('reference', tx.reference);
      if (tx.gatewayTxId) verifyTarget.searchParams.set('transactionId', tx.gatewayTxId);
      const res = await fetch(verifyTarget.toString(), {
        method: 'GET',
        headers: { Authorization: `Bearer ${custom.apiKey}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        amount?: number;
        currency?: string;
        id?: string | number;
      };
      const s = String(data.status || '').toLowerCase();
      if (
        res.ok &&
        (s === 'successful' || s === 'approved' || s === 'completed') &&
        (!data.currency || data.currency === 'UGX') &&
        (data.amount === undefined || Number(data.amount) >= tx.amount)
      ) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'Payment Gateway',
          gatewayTxId: data.id !== undefined ? String(data.id) : tx.gatewayTxId,
          message: 'Payment gateway confirmed deposit after PIN approval.',
        };
      }
      if (s === 'failed' || s === 'cancelled' || s === 'rejected') {
        return {
          configured: true,
          outcome: 'failed',
          provider: 'Payment Gateway',
          message: 'Payment gateway declined or cancelled this deposit.',
        };
      }
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Payment Gateway',
        message: 'Waiting for customer PIN confirmation on phone...',
      };
    } catch {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Payment Gateway',
        message: 'Unable to reach payment gateway verify endpoint yet.',
      };
    }
  }

  return {
    configured: false,
    outcome: 'pending',
    provider: 'Payment Gateway',
    message:
      'Deposit remains pending until confirmed by the payment gateway after PIN approval.',
  };
}

export async function initiateGatewayWithdraw(params: {
  tx: WalletTransaction;
  bondedAccount: BoundWithdrawAccount;
}): Promise<GatewayInitiateResult> {
  const flwKey = getFlwSecret();
  const netAmount = params.tx.netAmount ?? Math.abs(params.tx.amount);

  if (flwKey) {
    if (params.bondedAccount.method === 'Bank Account') {
      return {
        configured: true,
        accepted: false,
        provider: 'Flutterwave',
        message:
          'Automated gateway payouts currently support MTN Mobile Money and Airtel Money accounts.',
      };
    }
    try {
      const res = await fetch('https://api.flutterwave.com/v3/transfers', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${flwKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          account_bank: 'MPS',
          account_number: toUganda256(params.bondedAccount.accountNumber),
          amount: netAmount,
          currency: 'UGX',
          narration: `GLOW UGANDA Payout ${params.tx.reference}`,
          reference: params.tx.reference,
          beneficiary_name: params.bondedAccount.accountName,
          debit_currency: 'UGX',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: { id?: string | number; status?: string };
      };
      if (!res.ok || data.status === 'error') {
        return {
          configured: true,
          accepted: false,
          provider: 'Flutterwave',
          message: data.message || 'Payment gateway declined withdrawal payout.',
        };
      }
      return {
        configured: true,
        accepted: true,
        provider: 'Flutterwave',
        gatewayTxId: data.data?.id !== undefined ? String(data.data.id) : undefined,
        message: 'Withdrawal queued with Flutterwave payment gateway for confirmation.',
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: 'Flutterwave',
        message: 'Unable to reach Flutterwave payout gateway.',
      };
    }
  }

  const custom = getCustomGatewayConfig();
  if (custom.payoutUrl && custom.apiKey) {
    if (!isAllowedGatewayHttpsUrl(custom.payoutUrl)) {
      return {
        configured: true,
        accepted: false,
        provider: 'Payment Gateway',
        message: 'Configured PAYMENT_GATEWAY_PAYOUT_URL is not a valid HTTPS URL.',
      };
    }
    try {
      const res = await fetch(custom.payoutUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${custom.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reference: params.tx.reference,
          amount: netAmount,
          currency: 'UGX',
          method: params.bondedAccount.method,
          accountNumber:
            params.bondedAccount.method === 'Bank Account'
              ? params.bondedAccount.accountNumber
              : toUganda256(params.bondedAccount.accountNumber),
          accountName: params.bondedAccount.accountName,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string | number;
        transactionId?: string | number;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        return {
          configured: true,
          accepted: false,
          provider: 'Payment Gateway',
          message: data.error || data.message || 'Payment gateway declined payout request.',
        };
      }
      const gwId = data.transactionId ?? data.id;
      return {
        configured: true,
        accepted: true,
        provider: 'Payment Gateway',
        gatewayTxId: gwId !== undefined ? String(gwId) : undefined,
        message: 'Withdrawal queued with payment gateway for confirmation.',
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: 'Payment Gateway',
        message: 'Unable to connect to payout gateway.',
      };
    }
  }

  return {
    configured: false,
    accepted: true,
    provider: 'Payment Gateway',
    message: 'Withdrawal submitted and awaiting payment gateway confirmation.',
  };
}

export async function verifyGatewayWithdraw(tx: WalletTransaction): Promise<GatewayCheckResult> {
  const flwKey = getFlwSecret();
  if (flwKey && tx.gatewayTxId) {
    try {
      const res = await fetch(
        `https://api.flutterwave.com/v3/transfers/${encodeURIComponent(tx.gatewayTxId)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${flwKey}` },
        }
      );
      const payload = (await res.json().catch(() => ({}))) as {
        status?: string;
        data?: { id?: string | number; status?: string; complete_message?: string };
      };
      const gwStatus = String(payload.data?.status || '').toUpperCase();
      if (res.ok && payload.status === 'success' && gwStatus === 'SUCCESSFUL') {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'Flutterwave',
          gatewayTxId: tx.gatewayTxId,
          message: 'Payment gateway confirmed withdrawal payout completed.',
        };
      }
      if (gwStatus === 'FAILED') {
        return {
          configured: true,
          outcome: 'failed',
          provider: 'Flutterwave',
          gatewayTxId: tx.gatewayTxId,
          message: payload.data?.complete_message || 'Payment gateway reported payout failed.',
        };
      }
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Flutterwave',
        gatewayTxId: tx.gatewayTxId,
        message: 'Withdrawal is still processing with payment gateway...',
      };
    } catch {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Flutterwave',
        message: 'Unable to reach Flutterwave to check payout status yet.',
      };
    }
  }

  const custom = getCustomGatewayConfig();
  if (custom.verifyUrl && custom.apiKey) {
    if (!isAllowedGatewayHttpsUrl(custom.verifyUrl)) {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Payment Gateway',
        message: 'Configured PAYMENT_GATEWAY_VERIFY_URL is not a valid HTTPS URL.',
      };
    }
    try {
      const verifyTarget = new URL(custom.verifyUrl);
      verifyTarget.searchParams.set('reference', tx.reference);
      verifyTarget.searchParams.set('type', 'withdrawal');
      if (tx.gatewayTxId) verifyTarget.searchParams.set('transactionId', tx.gatewayTxId);
      const res = await fetch(verifyTarget.toString(), {
        method: 'GET',
        headers: { Authorization: `Bearer ${custom.apiKey}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
      };
      const s = String(data.status || '').toLowerCase();
      if (res.ok && (s === 'successful' || s === 'completed' || s === 'approved')) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'Payment Gateway',
          gatewayTxId: tx.gatewayTxId,
          message: 'Payment gateway confirmed withdrawal payout.',
        };
      }
      if (s === 'failed' || s === 'reversed' || s === 'rejected') {
        return {
          configured: true,
          outcome: 'failed',
          provider: 'Payment Gateway',
          gatewayTxId: tx.gatewayTxId,
          message: data.message || 'Payment gateway reported payout failed.',
        };
      }
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Payment Gateway',
        message: 'Withdrawal is still processing with payment gateway...',
      };
    } catch {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'Payment Gateway',
        message: 'Unable to check payout gateway status yet.',
      };
    }
  }

  return {
    configured: false,
    outcome: 'pending',
    provider: 'Payment Gateway',
    message: 'Withdrawal remains processing until confirmed by the payment gateway.',
  };
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyGatewayWebhookRequest(params: {
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
}): { configured: boolean; valid: boolean } {
  const flwHash = getFlwWebhookHash();
  const customSecret = getCustomGatewayConfig().webhookSecret;

  if (!flwHash && !customSecret) {
    return { configured: false, valid: false };
  }

  const verifHashHeader = params.headers['verif-hash'];
  const flwCandidate = Array.isArray(verifHashHeader) ? verifHashHeader[0] : verifHashHeader;
  if (flwHash && typeof flwCandidate === 'string' && safeEqualStrings(flwCandidate, flwHash)) {
    return { configured: true, valid: true };
  }

  const secretHeader = params.headers['x-webhook-secret'];
  const secretCandidate = Array.isArray(secretHeader) ? secretHeader[0] : secretHeader;
  if (
    customSecret &&
    typeof secretCandidate === 'string' &&
    safeEqualStrings(secretCandidate, customSecret)
  ) {
    return { configured: true, valid: true };
  }

  const sigHeader = params.headers['x-gateway-signature'];
  const sigCandidate = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
  if (customSecret && typeof sigCandidate === 'string') {
    const cleanSig = sigCandidate.replace(/^sha256=/i, '').trim();
    const expectedHmac = crypto
      .createHmac('sha256', customSecret)
      .update(params.rawBody)
      .digest('hex');
    if (safeEqualStrings(cleanSig, expectedHmac)) {
      return { configured: true, valid: true };
    }
  }

  return { configured: true, valid: false };
}
