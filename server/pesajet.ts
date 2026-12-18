import crypto from 'node:crypto';
import { PesaJet, PesaJetError, WebhookClient } from '@pesajet/sdk';
import type { Provider, Transaction, TransactionStatus, WebhookPayload } from '@pesajet/sdk';

const DEFAULT_PESAJET_BASE_URL = 'https://payments.pesajet.com/api/v1';

export function isPublicHttpsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === '169.254.169.254'
    ) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

function getPesaJetApiKey(): string {
  return process.env.PESAJET_API_KEY?.trim() || '';
}

function getPesaJetWebhookSecret(): string {
  return process.env.PESAJET_WEBHOOK_SECRET?.trim() || '';
}

function getPesaJetBaseUrl(): string {
  const configured = process.env.PESAJET_BASE_URL?.trim();
  if (!configured) {
    return DEFAULT_PESAJET_BASE_URL;
  }
  const parsed = isPublicHttpsUrl(configured);
  if (!parsed) {
    throw new Error('PESAJET_BASE_URL must be a valid public HTTPS URL.');
  }
  return configured.replace(/\/+$/, '');
}

export function isPesaJetConfigured(): boolean {
  return getPesaJetApiKey().length > 0;
}

export function isPesaJetWebhookConfigured(): boolean {
  return getPesaJetWebhookSecret().length > 0;
}

function createPesaJetClient(): PesaJet {
  const apiKey = getPesaJetApiKey();
  if (!apiKey) {
    throw new Error(
      'PesaJet gateway is not configured on the server. Add PESAJET_API_KEY in Settings -> Secrets.'
    );
  }
  return new PesaJet({
    apiKey,
    baseUrl: getPesaJetBaseUrl(),
    webhookSecret: getPesaJetWebhookSecret() || undefined,
    timeoutMs: 25_000,
  });
}

export function formatUgandaPhoneE164(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('256') && digits.length >= 12) {
    return `+${digits.slice(0, 12)}`;
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    return `+256${digits.slice(1, 10)}`;
  }
  if (digits.length === 9 && /^[37]/.test(digits)) {
    return `+256${digits}`;
  }
  if (digits.startsWith('256')) {
    return `+${digits}`;
  }
  return `+256${digits.replace(/^0+/, '')}`;
}

export function resolvePesaJetProvider(
  methodOrChannel: string,
  phoneNumber: string
): Provider | null {
  const lower = methodOrChannel.toLowerCase();
  if (lower.includes('bank')) {
    return null;
  }
  if (lower.includes('mtn')) {
    return 'mtn';
  }
  if (lower.includes('airtel')) {
    return 'airtel';
  }

  const digits = phoneNumber.replace(/\D/g, '');
  const local = digits.startsWith('256')
    ? `0${digits.slice(3)}`
    : digits.startsWith('0')
      ? digits
      : `0${digits}`;
  if (/^0(77|78|76|79|39)/.test(local)) return 'mtn';
  if (/^0(70|75|74|20)/.test(local)) return 'airtel';
  return null;
}

export async function initiatePesaJetDeposit(params: {
  amount: number;
  phoneNumber: string;
  method: 'MTN MoMo' | 'Airtel Money';
  reference: string;
  username: string;
  idempotencyKey: string;
}): Promise<Transaction> {
  const provider = resolvePesaJetProvider(params.method, params.phoneNumber);
  if (!provider) {
    throw new Error('Unsupported mobile money network. Please select MTN MoMo or Airtel Money.');
  }
  const e164Phone = formatUgandaPhoneE164(params.phoneNumber);
  if (!/^\+256\d{9}$/.test(e164Phone)) {
    throw new Error('Enter a valid 9-digit Uganda mobile money number (e.g. 0772104820).');
  }

  const client = createPesaJetClient();
  try {
    return await client.payments.create({
      type: 'COLLECTION',
      amount: Math.round(params.amount),
      currency: 'UGX',
      phoneNumber: e164Phone,
      provider,
      reference: params.reference,
      description: `GLOW UGANDA deposit (${params.username})`,
      idempotencyKey: params.idempotencyKey,
      metadata: {
        kind: 'deposit',
        accountName: params.username,
      },
    });
  } catch (err) {
    if (err instanceof PesaJetError) {
      throw new Error(err.message || 'PesaJet could not initiate the deposit prompt.');
    }
    throw err;
  }
}

export async function initiatePesaJetWithdrawal(params: {
  amount: number;
  phoneNumber: string;
  method: string;
  reference: string;
  accountName: string;
  idempotencyKey: string;
}): Promise<Transaction> {
  const provider = resolvePesaJetProvider(params.method, params.phoneNumber);
  if (!provider) {
    throw new Error(
      'Automatic PesaJet payouts support MTN Mobile Money and Airtel Money accounts only.'
    );
  }
  const e164Phone = formatUgandaPhoneE164(params.phoneNumber);
  if (!/^\+256\d{9}$/.test(e164Phone)) {
    throw new Error('Bonded mobile money number must be a valid Uganda number (+2567XXXXXXXX).');
  }

  const client = createPesaJetClient();
  try {
    return await client.payments.create({
      type: 'DISBURSEMENT',
      amount: Math.round(params.amount),
      currency: 'UGX',
      phoneNumber: e164Phone,
      provider,
      reference: params.reference,
      description: `GLOW UGANDA payout (${params.accountName})`,
      idempotencyKey: params.idempotencyKey,
      metadata: {
        kind: 'withdrawal',
        accountName: params.accountName,
      },
    });
  } catch (err) {
    if (err instanceof PesaJetError) {
      throw new Error(err.message || 'PesaJet could not initiate the payout.');
    }
    throw err;
  }
}

export function getPesaJetConfigSummary(): {
  apiKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  baseUrl: string;
} {
  let baseUrl = DEFAULT_PESAJET_BASE_URL;
  try {
    baseUrl = getPesaJetBaseUrl();
  } catch {
    baseUrl = DEFAULT_PESAJET_BASE_URL;
  }
  return {
    apiKeyConfigured: isPesaJetConfigured(),
    webhookSecretConfigured: isPesaJetWebhookConfigured(),
    baseUrl,
  };
}

export async function testPesaJetConnection(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isPesaJetConfigured()) {
    return {
      ok: false,
      message: 'PESAJET_API_KEY is not configured in Settings -> Secrets.',
    };
  }
  const client = createPesaJetClient();
  try {
    await client.payments.preview({
      amount: 15000,
      provider: 'mtn',
      type: 'COLLECTION',
    });
    return {
      ok: true,
      message: 'Connected to PesaJet API cleanly (API key authenticated).',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof PesaJetError
          ? err.message || 'PesaJet rejected the API connection check.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach PesaJet API.',
    };
  }
}

export async function checkPesaJetTransaction(transactionId: string): Promise<Transaction> {
  const cleanId = transactionId.trim();
  if (!cleanId || cleanId.length > 120 || !/^[A-Za-z0-9_.:-]+$/.test(cleanId)) {
    throw new Error('Invalid PesaJet transaction ID format.');
  }
  const client = createPesaJetClient();
  try {
    return await client.payments.get(encodeURIComponent(cleanId));
  } catch (err) {
    if (err instanceof PesaJetError) {
      throw new Error(err.message || 'Could not retrieve PesaJet transaction status.');
    }
    throw err;
  }
}

function timingSafeMatchHexOrUtf8(expectedHex: string, received: string): boolean {
  const cleanReceived = received.trim().replace(/^sha256=/i, '');
  if (!cleanReceived) return false;

  const expectedLower = Buffer.from(expectedHex.toLowerCase(), 'utf8');
  const receivedLower = Buffer.from(cleanReceived.toLowerCase(), 'utf8');
  if (expectedLower.length === receivedLower.length && crypto.timingSafeEqual(expectedLower, receivedLower)) {
    return true;
  }
  return false;
}

export function verifyPesaJetWebhook(
  rawBody: string,
  parsedBody: Record<string, unknown>,
  signatureHeader: string | string[] | undefined
): { valid: boolean; configured: boolean } {
  const secret = getPesaJetWebhookSecret();
  if (!secret) {
    return { valid: false, configured: false };
  }

  const headerValue = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
  const bodySig = typeof parsedBody.signature === 'string' ? parsedBody.signature : undefined;
  const receivedSig = (headerValue || bodySig || '').trim();
  if (!receivedSig) {
    return { valid: false, configured: true };
  }

  // 1) Direct HMAC-SHA256 digest over exact raw payload (matches PesaJet dashboard specification)
  if (rawBody) {
    const expectedRawHex = crypto
      .createHmac('sha256', secret)
      .update(rawBody, 'utf8')
      .digest('hex');
    if (timingSafeMatchHexOrUtf8(expectedRawHex, receivedSig)) {
      return { valid: true, configured: true };
    }
  }

  // 2) Fallback to official @pesajet/sdk WebhookClient verification (strips embedded signature if present)
  try {
    const webhookClient = new WebhookClient(secret);
    const normalizedSig = receivedSig.replace(/^sha256=/i, '');
    if (rawBody && webhookClient.verify(rawBody, normalizedSig, secret)) {
      return { valid: true, configured: true };
    }
    if (Object.keys(parsedBody).length > 0 && webhookClient.verify(parsedBody, normalizedSig, secret)) {
      return { valid: true, configured: true };
    }
  } catch {
    // Signature mismatch or malformed payload
  }

  return { valid: false, configured: true };
}

export type PesaJetResolvedOutcome = 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'PENDING';

export function resolvePesaJetOutcome(params: {
  event?: string;
  status?: TransactionStatus | string;
}): PesaJetResolvedOutcome {
  const status = typeof params.status === 'string' ? params.status.toUpperCase() : '';
  const event = typeof params.event === 'string' ? params.event.toLowerCase() : '';

  if (status === 'COMPLETED' || status === 'SUCCESS' || status === 'SUCCEEDED' || event === 'payment.completed') {
    return 'COMPLETED';
  }
  if (status === 'FAILED' || status === 'CANCELLED' || status === 'CANCELED' || event === 'payment.failed') {
    return 'FAILED';
  }
  if (status === 'EXPIRED' || event === 'payment.expired') {
    return 'EXPIRED';
  }
  return 'PENDING';
}

export type { WebhookPayload as PesaJetWebhookPayload, Transaction as PesaJetTransaction };
