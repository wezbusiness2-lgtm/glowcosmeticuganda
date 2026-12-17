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
  gatewayReference?: string;
  immediateStatus?: 'confirmed' | 'pending' | 'failed';
  message: string;
}

interface ObpayConfig {
  env: string;
  apiKey: string;
  apiSecret: string | null;
  publicKey: string | null;
  merchantId: string | null;
  accountId: string | null;
  webhookSecret: string | null;
  depositWebhookSecret: string | null;
  payoutWebhookSecret: string | null;
  depositCallbackUrl: string | null;
  payoutCallbackUrl: string | null;
  baseUrl: string;
  collectUrl: string | null;
  payoutUrl: string | null;
  verifyUrl: string | null;
  authType: 'bearer' | 'basic';
}

interface MarzConfig {
  apiKey: string;
  apiSecret: string | null;
  webhookSecret: string | null;
  baseUrl: string;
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

function getObpayConfig(): ObpayConfig | null {
  const apiKey = process.env.OBPAY_API_KEY?.trim() || process.env.OBPAY_PUBLIC_KEY?.trim();
  const apiSecret =
    (process.env.OBPAY_API_SECRET || process.env.OBPAY_SECRET_KEY)?.trim() || null;
  if (!apiKey || apiKey.length < 6) {
    return null;
  }

  const rawBaseUrl = process.env.OBPAY_BASE_URL?.trim() || 'https://api.obpay.online/api/v1';
  const normalizedBaseUrl = rawBaseUrl.replace(/\/+$/, '');
  if (!isAllowedGatewayHttpsUrl(normalizedBaseUrl)) {
    return null;
  }

  const collectUrl = process.env.OBPAY_COLLECT_URL?.trim() || null;
  const payoutUrl = process.env.OBPAY_PAYOUT_URL?.trim() || null;
  const verifyUrl = process.env.OBPAY_VERIFY_URL?.trim() || null;
  const depositCallbackUrl = process.env.OBPAY_DEPOSIT_CALLBACK_URL?.trim() || null;
  const payoutCallbackUrl = process.env.OBPAY_PAYOUT_CALLBACK_URL?.trim() || null;

  if (collectUrl && !isAllowedGatewayHttpsUrl(collectUrl)) return null;
  if (payoutUrl && !isAllowedGatewayHttpsUrl(payoutUrl)) return null;
  if (verifyUrl && !isAllowedGatewayHttpsUrl(verifyUrl)) return null;

  const authType =
    process.env.OBPAY_AUTH_TYPE?.trim().toLowerCase() === 'basic' ? 'basic' : 'bearer';

  return {
    env: process.env.OBPAY_ENV?.trim() || 'live',
    apiKey,
    apiSecret,
    publicKey: process.env.OBPAY_PUBLIC_KEY?.trim() || null,
    merchantId: process.env.OBPAY_MERCHANT_ID?.trim() || null,
    accountId: process.env.OBPAY_ACCOUNT_ID?.trim() || null,
    webhookSecret: process.env.OBPAY_WEBHOOK_SECRET?.trim() || null,
    depositWebhookSecret: process.env.OBPAY_DEPOSIT_WEBHOOK_SECRET?.trim() || null,
    payoutWebhookSecret: process.env.OBPAY_PAYOUT_WEBHOOK_SECRET?.trim() || null,
    depositCallbackUrl:
      depositCallbackUrl && isAllowedGatewayHttpsUrl(depositCallbackUrl)
        ? depositCallbackUrl
        : null,
    payoutCallbackUrl:
      payoutCallbackUrl && isAllowedGatewayHttpsUrl(payoutCallbackUrl)
        ? payoutCallbackUrl
        : null,
    baseUrl: normalizedBaseUrl,
    collectUrl,
    payoutUrl,
    verifyUrl,
    authType,
  };
}

function getObpayHeaders(cfg: ObpayConfig): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  if (cfg.merchantId) {
    headers['X-Merchant-Id'] = cfg.merchantId;
  }
  if (cfg.publicKey) {
    headers['X-Public-Key'] = cfg.publicKey;
  }

  if (cfg.authType === 'basic' && cfg.apiSecret) {
    headers.Authorization = `Basic ${Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString('base64')}`;
    return headers;
  }

  if (/^(Bearer|Basic)\s+/i.test(cfg.apiKey)) {
    headers.Authorization = cfg.apiKey;
  } else {
    headers.Authorization = `Bearer ${cfg.apiSecret || cfg.apiKey}`;
    headers['X-API-Key'] = cfg.apiKey;
    if (cfg.apiSecret) {
      headers['X-API-Secret'] = cfg.apiSecret;
    }
  }

  return headers;
}

function getMarzConfig(): MarzConfig | null {
  const apiKey = process.env.MARZPAY_API_KEY?.trim();
  const apiSecret = process.env.MARZPAY_API_SECRET?.trim() || null;
  if (!apiKey || apiKey.length < 6) {
    return null;
  }
  if (!apiSecret && !/^Basic\s+/i.test(apiKey) && !apiKey.includes(':') && apiKey.length < 12) {
    return null;
  }

  const rawBaseUrl = process.env.MARZPAY_BASE_URL?.trim() || 'https://wallet.wearemarz.com/api/v1';
  const normalizedBaseUrl = rawBaseUrl.replace(/\/+$/, '');
  if (!isAllowedGatewayHttpsUrl(normalizedBaseUrl)) {
    return null;
  }

  return {
    apiKey,
    apiSecret,
    webhookSecret: process.env.MARZPAY_WEBHOOK_SECRET?.trim() || null,
    baseUrl: normalizedBaseUrl,
  };
}

function getMarzAuthHeader(cfg: MarzConfig): string {
  if (cfg.apiSecret) {
    return `Basic ${Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString('base64')}`;
  }
  if (/^Basic\s+/i.test(cfg.apiKey) || /^Bearer\s+/i.test(cfg.apiKey)) {
    return cfg.apiKey;
  }
  if (cfg.apiKey.includes(':')) {
    return `Basic ${Buffer.from(cfg.apiKey).toString('base64')}`;
  }
  return `Bearer ${cfg.apiKey}`;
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

export function toUganda256(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('256')) return digits;
  if (digits.startsWith('0')) return `256${digits.slice(1)}`;
  return `256${digits}`;
}

export function toUgandaPlus256(phone: string): string {
  return `+${toUganda256(phone)}`;
}

function extractGatewayAmount(rawAmount: unknown): number | undefined {
  if (typeof rawAmount === 'number') {
    return Number.isFinite(rawAmount) ? rawAmount : undefined;
  }
  if (typeof rawAmount === 'string' && rawAmount.trim()) {
    const parsed = Number(rawAmount.replace(/,/g, ''));
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (rawAmount && typeof rawAmount === 'object') {
    const rawVal =
      (rawAmount as { raw?: unknown; value?: unknown; amount?: unknown }).raw ??
      (rawAmount as { value?: unknown }).value ??
      (rawAmount as { amount?: unknown }).amount;
    return extractGatewayAmount(rawVal);
  }
  return undefined;
}

function extractGatewayCurrency(rawAmount: unknown, fallbackCurrency?: unknown): string | undefined {
  if (rawAmount && typeof rawAmount === 'object') {
    const cur = (rawAmount as { currency?: unknown }).currency;
    if (typeof cur === 'string' && cur.trim()) {
      return cur.trim().toUpperCase();
    }
  }
  if (typeof fallbackCurrency === 'string' && fallbackCurrency.trim()) {
    return fallbackCurrency.trim().toUpperCase();
  }
  return undefined;
}

function extractGatewayErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const obj = payload as {
    message?: unknown;
    error?: unknown;
    errors?: Record<string, unknown>;
  };
  if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
  if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();
  if (obj.errors && typeof obj.errors === 'object') {
    const firstKey = Object.keys(obj.errors)[0];
    const firstVal = firstKey ? obj.errors[firstKey] : undefined;
    if (Array.isArray(firstVal) && typeof firstVal[0] === 'string') return firstVal[0];
    if (typeof firstVal === 'string') return firstVal;
  }
  return fallback;
}

export function isPaymentGatewayConfigured(): boolean {
  const obpay = getObpayConfig();
  const marz = getMarzConfig();
  const flw = getFlwSecret();
  const custom = getCustomGatewayConfig();
  return Boolean(
    obpay ||
      marz ||
      flw ||
      (custom.apiKey && (custom.collectUrl || custom.verifyUrl || custom.payoutUrl))
  );
}

interface ObpayTxNode {
  uuid?: string;
  id?: string | number;
  transaction_id?: string | number;
  transactionId?: string | number;
  reference?: string;
  tx_ref?: string;
  status?: string;
  amount?: unknown;
  currency?: string;
}

interface ObpayEnvelope {
  status?: string | boolean;
  success?: boolean;
  message?: string;
  error?: string;
  errors?: Record<string, unknown>;
  id?: string | number;
  uuid?: string;
  transaction_id?: string | number;
  transactionId?: string | number;
  transaction?: ObpayTxNode;
  data?: ObpayTxNode & {
    transaction?: ObpayTxNode;
    transactions?: ObpayTxNode[];
  };
}

function extractObpayTxNode(payload: ObpayEnvelope): ObpayTxNode | undefined {
  return payload.transaction ?? payload.data?.transaction ?? payload.data;
}

function extractObpayTxId(payload: ObpayEnvelope, node?: ObpayTxNode): string | undefined {
  const raw =
    node?.uuid ??
    node?.id ??
    node?.transaction_id ??
    node?.transactionId ??
    payload.uuid ??
    payload.id ??
    payload.transaction_id ??
    payload.transactionId;
  return raw !== undefined && raw !== null && String(raw).trim() ? String(raw).trim() : undefined;
}

function isConfirmedStatus(s: string): boolean {
  return s === 'completed' || s === 'successful' || s === 'approved' || s === 'paid';
}

function isFailedStatus(s: string): boolean {
  return (
    s === 'failed' ||
    s === 'cancelled' ||
    s === 'canceled' ||
    s === 'rejected' ||
    s === 'expired' ||
    s === 'reversed' ||
    s === 'declined'
  );
}

async function fetchObpayTransaction(
  obpay: ObpayConfig,
  tx: WalletTransaction,
  fallbackPath: 'collect' | 'disburse'
): Promise<{
  ok: boolean;
  uuid?: string;
  status: string;
  amount?: number;
  currency?: string;
  message?: string;
} | null> {
  const headers = getObpayHeaders(obpay);
  const endpoints: string[] = [];

  if (obpay.verifyUrl) {
    const target = new URL(obpay.verifyUrl);
    if (tx.gatewayReference) target.searchParams.set('reference', tx.gatewayReference);
    else target.searchParams.set('reference', tx.reference);
    if (tx.gatewayTxId) target.searchParams.set('transactionId', tx.gatewayTxId);
    endpoints.push(target.toString());
  } else {
    if (tx.gatewayTxId) {
      endpoints.push(`${obpay.baseUrl}/transactions/${encodeURIComponent(tx.gatewayTxId)}`);
      endpoints.push(`${obpay.baseUrl}/${fallbackPath}/${encodeURIComponent(tx.gatewayTxId)}`);
    }
    if (tx.gatewayReference) {
      endpoints.push(
        `${obpay.baseUrl}/transactions?reference=${encodeURIComponent(tx.gatewayReference)}`
      );
      endpoints.push(`${obpay.baseUrl}/transactions/${encodeURIComponent(tx.gatewayReference)}`);
    }
    endpoints.push(`${obpay.baseUrl}/transactions?reference=${encodeURIComponent(tx.reference)}`);
  }

  for (const endpoint of endpoints) {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers,
    });
    if (res.status === 404 || res.status === 405) {
      continue;
    }

    const payload = (await res.json().catch(() => ({}))) as ObpayEnvelope;
    const listMatch = Array.isArray(payload.data?.transactions)
      ? payload.data?.transactions.find(
          (item) =>
            (tx.gatewayTxId &&
              (item.uuid === tx.gatewayTxId ||
                String(item.id ?? '') === tx.gatewayTxId ||
                String(item.transaction_id ?? '') === tx.gatewayTxId)) ||
            (tx.gatewayReference &&
              (item.reference === tx.gatewayReference || item.tx_ref === tx.gatewayReference)) ||
            item.reference === tx.reference ||
            item.tx_ref === tx.reference
        )
      : undefined;

    const node = payload.data?.transaction ?? payload.transaction ?? listMatch ?? payload.data;
    const txStatus = String(node?.status || '').toLowerCase();
    const wrapperFailed =
      payload.success === false || String(payload.status || '').toLowerCase() === 'error';

    return {
      ok: res.ok && !wrapperFailed,
      uuid: extractObpayTxId(payload, node) ?? tx.gatewayTxId,
      status: txStatus,
      amount: extractGatewayAmount(node?.amount),
      currency: extractGatewayCurrency(node?.amount, node?.currency),
      message: typeof payload.message === 'string' ? payload.message : undefined,
    };
  }

  return null;
}

export async function initiateGatewayDeposit(params: {
  tx: WalletTransaction;
  email?: string;
  phoneNumber: string;
  fullName: string;
  callbackUrl?: string;
}): Promise<GatewayInitiateResult> {
  const obpay = getObpayConfig();
  const marz = getMarzConfig();
  const intlPhone = toUganda256(params.phoneNumber);
  const plusPhone = toUgandaPlus256(params.phoneNumber);
  const network = params.tx.method.includes('Airtel') ? 'AIRTEL' : 'MTN';

  const chargeAmount = params.tx.chargedAmount ?? params.tx.amount;

  if (obpay) {
    const gwReference = params.tx.gatewayReference || crypto.randomUUID();
    const callbackUrl =
      obpay.depositCallbackUrl ||
      (params.callbackUrl && isAllowedGatewayHttpsUrl(params.callbackUrl)
        ? params.callbackUrl
        : undefined);
    const collectEndpoints = obpay.collectUrl
      ? [obpay.collectUrl]
      : [
          `${obpay.baseUrl}/collect`,
          `${obpay.baseUrl}/collections`,
          `${obpay.baseUrl}/deposit`,
          `${obpay.baseUrl}/collect-money`,
        ];

    try {
      let res: Response | null = null;
      for (const endpoint of collectEndpoints) {
        const attempt = await fetch(endpoint, {
          method: 'POST',
          headers: getObpayHeaders(obpay),
          body: JSON.stringify({
            amount: chargeAmount,
            currency: 'UGX',
            phone_number: intlPhone,
            phone: plusPhone,
            network,
            reference: gwReference,
            description: `GLOW UGANDA Deposit ${params.tx.reference}`,
            customer_name: params.fullName,
            environment: obpay.env,
            ...(obpay.merchantId ? { merchant_id: obpay.merchantId } : {}),
            ...(obpay.accountId ? { account_id: obpay.accountId } : {}),
            ...(callbackUrl ? { callback_url: callbackUrl, webhook_url: callbackUrl } : {}),
          }),
        });
        res = attempt;
        if (attempt.status !== 404 && attempt.status !== 405) {
          break;
        }
      }

      if (!res) {
        return {
          configured: true,
          accepted: false,
          provider: 'OBPay',
          gatewayReference: gwReference,
          message: 'OBPay collection endpoint could not be reached.',
        };
      }

      const data = (await res.json().catch(() => ({}))) as ObpayEnvelope;
      const wrapperError =
        data.success === false || String(data.status || '').toLowerCase() === 'error';

      if (!res.ok || wrapperError) {
        return {
          configured: true,
          accepted: false,
          provider: 'OBPay',
          gatewayReference: gwReference,
          message: extractGatewayErrorMessage(
            data,
            'OBPay could not send the mobile money PIN prompt.'
          ),
        };
      }

      const txNode = extractObpayTxNode(data);
      const gwTxId = extractObpayTxId(data, txNode);
      const gwStatus = String(txNode?.status || '').toLowerCase();

      if (isFailedStatus(gwStatus)) {
        return {
          configured: true,
          accepted: false,
          provider: 'OBPay',
          gatewayTxId: gwTxId,
          gatewayReference: gwReference,
          immediateStatus: 'failed',
          message: extractGatewayErrorMessage(
            data,
            'OBPay declined the mobile money deposit request.'
          ),
        };
      }

      const immediateConfirmed = isConfirmedStatus(gwStatus);

      return {
        configured: true,
        accepted: true,
        provider: 'OBPay',
        gatewayTxId: gwTxId,
        gatewayReference: gwReference,
        immediateStatus: immediateConfirmed ? 'confirmed' : 'pending',
        message: immediateConfirmed
          ? 'Mobile money deposit confirmed automatically by OBPay.'
          : 'Mobile money PIN prompt sent automatically by OBPay.',
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: 'OBPay',
        gatewayReference: gwReference,
        message: 'Unable to reach OBPay payment gateway.',
      };
    }
  }

  if (marz) {
    const gwReference = params.tx.gatewayReference || crypto.randomUUID();
    const callbackUrl =
      params.callbackUrl && isAllowedGatewayHttpsUrl(params.callbackUrl)
        ? params.callbackUrl
        : undefined;
    try {
      const res = await fetch(`${marz.baseUrl}/collect-money`, {
        method: 'POST',
        headers: {
          Authorization: getMarzAuthHeader(marz),
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: chargeAmount,
          phone_number: plusPhone,
          reference: gwReference,
          country: 'UG',
          description: `GLOW UGANDA Deposit ${params.tx.reference}`,
          ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as ObpayEnvelope;

      if (!res.ok || String(data.status || '').toLowerCase() === 'error') {
        return {
          configured: true,
          accepted: false,
          provider: 'MarzPay',
          gatewayReference: gwReference,
          message: extractGatewayErrorMessage(
            data,
            'MarzPay could not send the mobile money PIN prompt.'
          ),
        };
      }

      const txNode = data.data?.transaction ?? data.data;
      const gwUuid = txNode?.uuid;
      const gwStatus = String(txNode?.status || '').toLowerCase();

      if (isFailedStatus(gwStatus)) {
        return {
          configured: true,
          accepted: false,
          provider: 'MarzPay',
          gatewayTxId: gwUuid ? String(gwUuid) : undefined,
          gatewayReference: gwReference,
          immediateStatus: 'failed',
          message: extractGatewayErrorMessage(
            data,
            'MarzPay declined the mobile money deposit request.'
          ),
        };
      }

      const immediateConfirmed = isConfirmedStatus(gwStatus);

      return {
        configured: true,
        accepted: true,
        provider: 'MarzPay',
        gatewayTxId: gwUuid ? String(gwUuid) : undefined,
        gatewayReference: gwReference,
        immediateStatus: immediateConfirmed ? 'confirmed' : 'pending',
        message: immediateConfirmed
          ? 'Mobile money deposit confirmed automatically by MarzPay.'
          : 'Mobile money PIN prompt sent automatically by MarzPay.',
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: 'MarzPay',
        gatewayReference: gwReference,
        message: 'Unable to reach MarzPay payment gateway.',
      };
    }
  }

  const flwKey = getFlwSecret();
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
          amount: chargeAmount,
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
          amount: chargeAmount,
          currency: 'UGX',
          network: params.tx.method,
          phoneNumber: intlPhone,
          username: params.fullName,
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
    provider: 'OBPay',
    message: 'Awaiting mobile money PIN confirmation.',
  };
}

async function fetchMarzTransaction(
  marz: MarzConfig,
  tx: WalletTransaction,
  fallbackPath: 'collect-money' | 'send-money'
): Promise<{
  ok: boolean;
  uuid?: string;
  status: string;
  amount?: number;
  currency?: string;
  message?: string;
} | null> {
  const authHeader = getMarzAuthHeader(marz);
  const endpoints: string[] = [];
  if (tx.gatewayTxId) {
    endpoints.push(`${marz.baseUrl}/transactions/${encodeURIComponent(tx.gatewayTxId)}`);
    endpoints.push(`${marz.baseUrl}/${fallbackPath}/${encodeURIComponent(tx.gatewayTxId)}`);
  } else if (tx.gatewayReference) {
    endpoints.push(
      `${marz.baseUrl}/transactions?reference=${encodeURIComponent(tx.gatewayReference)}`
    );
  }

  for (const endpoint of endpoints) {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
    });
    if (res.status === 404) {
      continue;
    }
    const payload = (await res.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      data?: {
        uuid?: string;
        status?: string;
        amount?: unknown;
        currency?: string;
        transaction?: {
          uuid?: string;
          status?: string;
          amount?: unknown;
          currency?: string;
        };
        transactions?: Array<{
          uuid?: string;
          reference?: string;
          status?: string;
          amount?: unknown;
          currency?: string;
        }>;
      };
    };

    const listMatch = Array.isArray(payload.data?.transactions)
      ? payload.data?.transactions.find(
          (item) =>
            (tx.gatewayTxId && item.uuid === tx.gatewayTxId) ||
            (tx.gatewayReference && item.reference === tx.gatewayReference)
        )
      : undefined;
    const node = payload.data?.transaction ?? listMatch ?? payload.data;
    const txStatus = String(node?.status || '').toLowerCase();
    return {
      ok: res.ok && String(payload.status || '').toLowerCase() !== 'error',
      uuid: node?.uuid ? String(node.uuid) : tx.gatewayTxId,
      status: txStatus,
      amount: extractGatewayAmount(node?.amount),
      currency: extractGatewayCurrency(node?.amount, node?.currency),
      message: typeof payload.message === 'string' ? payload.message : undefined,
    };
  }

  return null;
}

export async function verifyGatewayDeposit(tx: WalletTransaction): Promise<GatewayCheckResult> {
  const obpay = getObpayConfig();
  if (obpay) {
    if (!tx.gatewayTxId && !tx.gatewayReference && !tx.reference) {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'OBPay',
        message: 'Waiting for OBPay transaction reference.',
      };
    }
    try {
      const result = await fetchObpayTransaction(obpay, tx, 'collect');
      if (!result) {
        return {
          configured: true,
          outcome: 'pending',
          provider: 'OBPay',
          gatewayTxId: tx.gatewayTxId,
          message: 'Waiting for customer PIN confirmation on phone...',
        };
      }

      const confirmedStatus = isConfirmedStatus(result.status);
      const expectedCharge = tx.chargedAmount ?? tx.amount;
      const currencyOk = !result.currency || result.currency === 'UGX';
      const amountOk = result.amount === undefined || result.amount >= expectedCharge;

      if (result.ok && confirmedStatus && currencyOk && amountOk) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'OBPay',
          gatewayTxId: result.uuid ?? tx.gatewayTxId,
          message: 'OBPay confirmed mobile money PIN payment.',
        };
      }

      if (isFailedStatus(result.status)) {
        return {
          configured: true,
          outcome: 'failed',
          provider: 'OBPay',
          gatewayTxId: result.uuid ?? tx.gatewayTxId,
          message: result.message || 'Mobile money PIN confirmation failed or was cancelled.',
        };
      }

      return {
        configured: true,
        outcome: 'pending',
        provider: 'OBPay',
        gatewayTxId: result.uuid ?? tx.gatewayTxId,
        message: 'Waiting for customer PIN confirmation on phone...',
      };
    } catch {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'OBPay',
        gatewayTxId: tx.gatewayTxId,
        message: 'Could not reach OBPay to verify PIN confirmation yet.',
      };
    }
  }

  const marz = getMarzConfig();
  if (marz) {
    if (!tx.gatewayTxId && !tx.gatewayReference) {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'MarzPay',
        message: 'Waiting for MarzPay transaction reference.',
      };
    }
    try {
      const result = await fetchMarzTransaction(marz, tx, 'collect-money');
      if (!result) {
        return {
          configured: true,
          outcome: 'pending',
          provider: 'MarzPay',
          gatewayTxId: tx.gatewayTxId,
          message: 'Waiting for customer PIN confirmation on phone...',
        };
      }

      const confirmedStatus = isConfirmedStatus(result.status);
      const expectedCharge = tx.chargedAmount ?? tx.amount;
      const currencyOk = !result.currency || result.currency === 'UGX';
      const amountOk = result.amount === undefined || result.amount >= expectedCharge;

      if (result.ok && confirmedStatus && currencyOk && amountOk) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'MarzPay',
          gatewayTxId: result.uuid ?? tx.gatewayTxId,
          message: 'MarzPay confirmed mobile money PIN payment.',
        };
      }

      if (isFailedStatus(result.status)) {
        return {
          configured: true,
          outcome: 'failed',
          provider: 'MarzPay',
          gatewayTxId: result.uuid ?? tx.gatewayTxId,
          message: 'Mobile money PIN confirmation failed or was cancelled.',
        };
      }

      return {
        configured: true,
        outcome: 'pending',
        provider: 'MarzPay',
        gatewayTxId: result.uuid ?? tx.gatewayTxId,
        message: 'Waiting for customer PIN confirmation on phone...',
      };
    } catch {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'MarzPay',
        gatewayTxId: tx.gatewayTxId,
        message: 'Could not reach MarzPay to verify PIN confirmation yet.',
      };
    }
  }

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
        Number(gwData?.amount) >= (tx.chargedAmount ?? tx.amount)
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
        isConfirmedStatus(s) &&
        (!data.currency || data.currency === 'UGX') &&
        (data.amount === undefined || Number(data.amount) >= (tx.chargedAmount ?? tx.amount))
      ) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'Payment Gateway',
          gatewayTxId: data.id !== undefined ? String(data.id) : tx.gatewayTxId,
          message: 'Payment gateway confirmed deposit after PIN approval.',
        };
      }
      if (isFailedStatus(s)) {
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
    provider: 'OBPay',
    message:
      'Deposit remains pending until confirmed by OBPay after mobile money PIN approval.',
  };
}

export async function initiateGatewayWithdraw(params: {
  tx: WalletTransaction;
  bondedAccount: BoundWithdrawAccount;
  callbackUrl?: string;
}): Promise<GatewayInitiateResult> {
  const obpay = getObpayConfig();
  const marz = getMarzConfig();
  const netAmount = params.tx.netAmount ?? Math.abs(params.tx.amount);

  if (obpay) {
    if (params.bondedAccount.method === 'Bank Account') {
      return {
        configured: true,
        accepted: false,
        provider: 'OBPay',
        message:
          'Automated OBPay payouts currently support MTN Mobile Money and Airtel Money accounts.',
      };
    }

    const gwReference = params.tx.gatewayReference || crypto.randomUUID();
    const callbackUrl =
      obpay.payoutCallbackUrl ||
      (params.callbackUrl && isAllowedGatewayHttpsUrl(params.callbackUrl)
        ? params.callbackUrl
        : undefined);
    const network = params.bondedAccount.method.includes('Airtel') ? 'AIRTEL' : 'MTN';
    const intlPhone = toUganda256(params.bondedAccount.accountNumber);
    const plusPhone = toUgandaPlus256(params.bondedAccount.accountNumber);

    const payoutEndpoints = obpay.payoutUrl
      ? [obpay.payoutUrl]
      : [
          `${obpay.baseUrl}/disburse`,
          `${obpay.baseUrl}/payout`,
          `${obpay.baseUrl}/payouts`,
          `${obpay.baseUrl}/withdraw`,
          `${obpay.baseUrl}/send-money`,
        ];

    try {
      let res: Response | null = null;
      for (const endpoint of payoutEndpoints) {
        const attempt = await fetch(endpoint, {
          method: 'POST',
          headers: getObpayHeaders(obpay),
          body: JSON.stringify({
            amount: netAmount,
            currency: 'UGX',
            phone_number: intlPhone,
            phone: plusPhone,
            account_number: intlPhone,
            account_name: params.bondedAccount.accountName,
            network,
            reference: gwReference,
            description: `GLOW UGANDA Payout ${params.tx.reference}`,
            environment: obpay.env,
            ...(obpay.merchantId ? { merchant_id: obpay.merchantId } : {}),
            ...(obpay.accountId ? { account_id: obpay.accountId } : {}),
            ...(callbackUrl ? { callback_url: callbackUrl, webhook_url: callbackUrl } : {}),
          }),
        });
        res = attempt;
        if (attempt.status !== 404 && attempt.status !== 405) {
          break;
        }
      }

      if (!res) {
        return {
          configured: true,
          accepted: false,
          provider: 'OBPay',
          gatewayReference: gwReference,
          message: 'OBPay payout endpoint could not be reached.',
        };
      }

      const data = (await res.json().catch(() => ({}))) as ObpayEnvelope;
      const wrapperError =
        data.success === false || String(data.status || '').toLowerCase() === 'error';

      if (!res.ok || wrapperError) {
        return {
          configured: true,
          accepted: false,
          provider: 'OBPay',
          gatewayReference: gwReference,
          message: extractGatewayErrorMessage(data, 'OBPay declined withdrawal payout.'),
        };
      }

      const txNode = extractObpayTxNode(data);
      const gwTxId = extractObpayTxId(data, txNode);
      const gwStatus = String(txNode?.status || '').toLowerCase();

      if (isFailedStatus(gwStatus)) {
        return {
          configured: true,
          accepted: false,
          provider: 'OBPay',
          gatewayTxId: gwTxId,
          gatewayReference: gwReference,
          immediateStatus: 'failed',
          message: extractGatewayErrorMessage(data, 'OBPay reported withdrawal payout failed.'),
        };
      }

      const immediateConfirmed = isConfirmedStatus(gwStatus);

      return {
        configured: true,
        accepted: true,
        provider: 'OBPay',
        gatewayTxId: gwTxId,
        gatewayReference: gwReference,
        immediateStatus: immediateConfirmed ? 'confirmed' : 'pending',
        message: immediateConfirmed
          ? 'Withdrawal payout sent and completed automatically by OBPay.'
          : 'Withdrawal sent automatically via OBPay and awaiting completion.',
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: 'OBPay',
        gatewayReference: gwReference,
        message: 'Unable to reach OBPay payout gateway.',
      };
    }
  }

  if (marz) {
    if (params.bondedAccount.method === 'Bank Account') {
      return {
        configured: true,
        accepted: false,
        provider: 'MarzPay',
        message:
          'Automated MarzPay payouts currently support MTN Mobile Money and Airtel Money accounts.',
      };
    }

    const gwReference = params.tx.gatewayReference || crypto.randomUUID();
    const callbackUrl =
      params.callbackUrl && isAllowedGatewayHttpsUrl(params.callbackUrl)
        ? params.callbackUrl
        : undefined;

    try {
      const res = await fetch(`${marz.baseUrl}/send-money`, {
        method: 'POST',
        headers: {
          Authorization: getMarzAuthHeader(marz),
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: netAmount,
          phone_number: toUgandaPlus256(params.bondedAccount.accountNumber),
          country: 'UG',
          reference: gwReference,
          currency: 'UGX',
          description: `GLOW UGANDA Payout ${params.tx.reference}`,
          ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as ObpayEnvelope;

      if (!res.ok || String(data.status || '').toLowerCase() === 'error') {
        return {
          configured: true,
          accepted: false,
          provider: 'MarzPay',
          gatewayReference: gwReference,
          message: extractGatewayErrorMessage(data, 'MarzPay declined withdrawal payout.'),
        };
      }

      const txNode = data.data?.transaction ?? data.data;
      const gwUuid = txNode?.uuid;
      const gwStatus = String(txNode?.status || '').toLowerCase();

      if (isFailedStatus(gwStatus)) {
        return {
          configured: true,
          accepted: false,
          provider: 'MarzPay',
          gatewayTxId: gwUuid ? String(gwUuid) : undefined,
          gatewayReference: gwReference,
          immediateStatus: 'failed',
          message: extractGatewayErrorMessage(data, 'MarzPay reported withdrawal payout failed.'),
        };
      }

      const immediateConfirmed = isConfirmedStatus(gwStatus);

      return {
        configured: true,
        accepted: true,
        provider: 'MarzPay',
        gatewayTxId: gwUuid ? String(gwUuid) : undefined,
        gatewayReference: gwReference,
        immediateStatus: immediateConfirmed ? 'confirmed' : 'pending',
        message: immediateConfirmed
          ? 'Withdrawal payout sent and completed automatically by MarzPay.'
          : 'Withdrawal sent automatically via MarzPay and awaiting completion.',
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: 'MarzPay',
        gatewayReference: gwReference,
        message: 'Unable to reach MarzPay payout gateway.',
      };
    }
  }

  const flwKey = getFlwSecret();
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
    provider: 'OBPay',
    message: 'Withdrawal submitted and awaiting OBPay confirmation.',
  };
}

export async function verifyGatewayWithdraw(tx: WalletTransaction): Promise<GatewayCheckResult> {
  const obpay = getObpayConfig();
  if (obpay) {
    if (!tx.gatewayTxId && !tx.gatewayReference && !tx.reference) {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'OBPay',
        message: 'Withdrawal is processing with OBPay...',
      };
    }
    try {
      const result = await fetchObpayTransaction(obpay, tx, 'disburse');
      if (!result) {
        return {
          configured: true,
          outcome: 'pending',
          provider: 'OBPay',
          gatewayTxId: tx.gatewayTxId,
          message: 'Withdrawal is still processing with OBPay...',
        };
      }

      const expectedNet = tx.netAmount ?? Math.abs(tx.amount);
      const currencyOk = !result.currency || result.currency === 'UGX';
      const amountOk = result.amount === undefined || result.amount >= expectedNet;

      if (result.ok && currencyOk && amountOk && isConfirmedStatus(result.status)) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'OBPay',
          gatewayTxId: result.uuid ?? tx.gatewayTxId,
          message: 'OBPay confirmed withdrawal payout completed.',
        };
      }

      if (isFailedStatus(result.status)) {
        return {
          configured: true,
          outcome: 'failed',
          provider: 'OBPay',
          gatewayTxId: result.uuid ?? tx.gatewayTxId,
          message: result.message || 'OBPay reported withdrawal payout failed.',
        };
      }

      return {
        configured: true,
        outcome: 'pending',
        provider: 'OBPay',
        gatewayTxId: result.uuid ?? tx.gatewayTxId,
        message: 'Withdrawal is still processing with OBPay...',
      };
    } catch {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'OBPay',
        gatewayTxId: tx.gatewayTxId,
        message: 'Unable to reach OBPay to check payout status yet.',
      };
    }
  }

  const marz = getMarzConfig();
  if (marz) {
    if (!tx.gatewayTxId && !tx.gatewayReference) {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'MarzPay',
        message: 'Withdrawal is processing with MarzPay...',
      };
    }
    try {
      const result = await fetchMarzTransaction(marz, tx, 'send-money');
      if (!result) {
        return {
          configured: true,
          outcome: 'pending',
          provider: 'MarzPay',
          gatewayTxId: tx.gatewayTxId,
          message: 'Withdrawal is still processing with MarzPay...',
        };
      }

      const expectedNet = tx.netAmount ?? Math.abs(tx.amount);
      const currencyOk = !result.currency || result.currency === 'UGX';
      const amountOk = result.amount === undefined || result.amount >= expectedNet;

      if (result.ok && currencyOk && amountOk && isConfirmedStatus(result.status)) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'MarzPay',
          gatewayTxId: result.uuid ?? tx.gatewayTxId,
          message: 'MarzPay confirmed withdrawal payout completed.',
        };
      }

      if (isFailedStatus(result.status)) {
        return {
          configured: true,
          outcome: 'failed',
          provider: 'MarzPay',
          gatewayTxId: result.uuid ?? tx.gatewayTxId,
          message: result.message || 'MarzPay reported withdrawal payout failed.',
        };
      }

      return {
        configured: true,
        outcome: 'pending',
        provider: 'MarzPay',
        gatewayTxId: result.uuid ?? tx.gatewayTxId,
        message: 'Withdrawal is still processing with MarzPay...',
      };
    } catch {
      return {
        configured: true,
        outcome: 'pending',
        provider: 'MarzPay',
        gatewayTxId: tx.gatewayTxId,
        message: 'Unable to reach MarzPay to check payout status yet.',
      };
    }
  }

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
      if (res.ok && isConfirmedStatus(s)) {
        return {
          configured: true,
          outcome: 'confirmed',
          provider: 'Payment Gateway',
          gatewayTxId: tx.gatewayTxId,
          message: 'Payment gateway confirmed withdrawal payout.',
        };
      }
      if (isFailedStatus(s)) {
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
    provider: 'OBPay',
    message: 'Withdrawal remains processing until confirmed by OBPay.',
  };
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyHmacOrSecret(
  headerVal: string | string[] | undefined,
  secret: string | null,
  rawBody: string
): boolean {
  if (!secret) return false;
  const candidate = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (typeof candidate !== 'string' || !candidate.trim()) return false;
  if (safeEqualStrings(candidate.trim(), secret)) return true;
  const cleanSig = candidate.replace(/^sha256=/i, '').trim().toLowerCase();
  const expectedHmac = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex')
    .toLowerCase();
  return safeEqualStrings(cleanSig, expectedHmac);
}

export function verifyGatewayWebhookRequest(params: {
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
}): { configured: boolean; valid: boolean } {
  const obpayCfg = getObpayConfig();
  const obpayWebhookSecret =
    obpayCfg?.webhookSecret || process.env.OBPAY_WEBHOOK_SECRET?.trim() || null;
  const obpayDepositSecret =
    obpayCfg?.depositWebhookSecret || process.env.OBPAY_DEPOSIT_WEBHOOK_SECRET?.trim() || null;
  const obpayPayoutSecret =
    obpayCfg?.payoutWebhookSecret || process.env.OBPAY_PAYOUT_WEBHOOK_SECRET?.trim() || null;
  const obpaySecrets = [obpayWebhookSecret, obpayDepositSecret, obpayPayoutSecret].filter(
    (s): s is string => Boolean(s)
  );
  const marzWebhookSecret =
    getMarzConfig()?.webhookSecret || process.env.MARZPAY_WEBHOOK_SECRET?.trim() || null;
  const flwHash = getFlwWebhookHash();
  const customSecret = getCustomGatewayConfig().webhookSecret;

  if (obpaySecrets.length === 0 && !marzWebhookSecret && !flwHash && !customSecret) {
    return { configured: false, valid: false };
  }

  const obpayCandidates = customSecret ? [...obpaySecrets, customSecret] : obpaySecrets;
  for (const secret of obpayCandidates) {
    if (
      verifyHmacOrSecret(params.headers['x-obpay-signature'], secret, params.rawBody) ||
      verifyHmacOrSecret(params.headers['x-signature'], secret, params.rawBody) ||
      verifyHmacOrSecret(params.headers['x-webhook-signature'], secret, params.rawBody) ||
      verifyHmacOrSecret(params.headers['x-webhook-secret'], secret, params.rawBody) ||
      verifyHmacOrSecret(params.headers['x-gateway-signature'], secret, params.rawBody)
    ) {
      return { configured: true, valid: true };
    }
  }

  const effectiveMarzSecret = marzWebhookSecret || customSecret;
  if (verifyHmacOrSecret(params.headers['x-marzpay-signature'], effectiveMarzSecret, params.rawBody)) {
    return { configured: true, valid: true };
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

  if (verifyHmacOrSecret(params.headers['x-gateway-signature'], customSecret, params.rawBody)) {
    return { configured: true, valid: true };
  }

  return { configured: true, valid: false };
}
