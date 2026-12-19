import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { GLOW_FUNDING_RULES, GLOW_PRODUCT_PLANS, TEAM_BONUS_MILESTONES } from '../src/data/glowPlans';
import type {
  ActiveProductPlan,
  AdminChatThread,
  AdminGatewayLookupResult,
  AdminGatewayScanResponse,
  AdminGatewayStatusResponse,
  AdminGatewayTransactionItem,
  AdminInvestorSummary,
  AdminOverviewResponse,
  ChatMessage,
  GlowUserProfile,
  InvestorChatState,
  SupportTicket,
  TeamMember,
  UserDashboardState,
  WalletTransaction,
  WithdrawPayoutMethod,
} from '../src/types/glow';
import {
  checkPesaJetTransaction,
  getPesaJetConfigSummary,
  initiatePesaJetDeposit,
  initiatePesaJetWithdrawal,
  isPesaJetConfigured,
  resolvePesaJetOutcome,
  resolvePesaJetProvider,
  testPesaJetConnection,
  verifyPesaJetWebhook,
} from './pesajet';

export interface ChatSocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, data?: string): void;
}

const WS_READY_OPEN = 1;

export interface StoredUser extends GlowUserProfile {
  passwordHash: string;
  passwordSalt: string;
}

export interface AdminAccountStore {
  referralCode: string;
  withdrawableWallet: number;
  claimedMilestones: string[];
}

export interface StoreSchema {
  secret: string;
  adminCredential?: {
    hash: string;
    salt: string;
  };
  adminAccount?: AdminAccountStore;
  users: StoredUser[];
  activePlans: Record<string, ActiveProductPlan[]>;
  transactions: Record<string, WalletTransaction[]>;
  team: Record<string, TeamMember[]>;
  tickets: Record<string, SupportTicket[]>;
  chats?: Record<string, ChatMessage[]>;
  chatLastReadByAdmin?: Record<string, string>;
  chatLastReadByInvestor?: Record<string, string>;
}

const ADMIN_ACCOUNT_ID = '__admin__';
const IS_SERVERLESS = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.NOW_REGION ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
);
const LOCAL_DATA_DIR = path.resolve(process.cwd(), '.data');
const TMP_DATA_DIR = path.resolve('/tmp', 'glow-uganda-data');
const BUNDLED_STORE_PATH = path.resolve(LOCAL_DATA_DIR, 'glow-uganda-store.json');
let activeDataDir = IS_SERVERLESS ? TMP_DATA_DIR : LOCAL_DATA_DIR;

function getStorePath(): string {
  return path.join(activeDataDir, 'glow-uganda-store.json');
}

export const COOKIE_NAME = 'glow_uganda_session';

function ensureDataDir(): boolean {
  try {
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true });
    }
    return true;
  } catch (err) {
    if (activeDataDir !== TMP_DATA_DIR) {
      try {
        activeDataDir = TMP_DATA_DIR;
        if (!fs.existsSync(activeDataDir)) {
          fs.mkdirSync(activeDataDir, { recursive: true });
        }
        return true;
      } catch (tmpErr) {
        console.error('Failed to create fallback /tmp data directory:', tmpErr);
        return false;
      }
    }
    console.error('Failed to create data directory:', err);
    return false;
  }
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash, salt: usedSalt };
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

const REFERRAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateReferralCode(existingCodes?: Set<string>): string {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += REFERRAL_ALPHABET[crypto.randomInt(0, REFERRAL_ALPHABET.length)];
    }
    if (!existingCodes || !existingCodes.has(code)) {
      return code;
    }
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function generateReference(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, '').replace(/^0+/, '');
}

function maskPhone(countryCode: string, phone: string): string {
  const clean = normalizePhone(phone);
  if (clean.length <= 4) return `${countryCode} ${clean}`;
  return `${countryCode} ${clean.slice(0, 3)}•••${clean.slice(-3)}`;
}

function createInitialStore(): StoreSchema {
  return {
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    adminAccount: {
      referralCode: generateReferralCode(),
      withdrawableWallet: 0,
      claimedMilestones: [],
    },
    users: [],
    activePlans: {},
    transactions: {
      [ADMIN_ACCOUNT_ID]: [],
    },
    team: {
      [ADMIN_ACCOUNT_ID]: [],
    },
    tickets: {},
    chats: {},
    chatLastReadByAdmin: {},
    chatLastReadByInvestor: {},
  };
}

function ensureAdminAccount(targetStore: StoreSchema): AdminAccountStore {
  const existingUserCodes = new Set(
    (targetStore.users || []).map((u) => u.referralCode).filter(Boolean)
  );
  if (!targetStore.adminAccount) {
    targetStore.adminAccount = {
      referralCode: generateReferralCode(existingUserCodes),
      withdrawableWallet: 0,
      claimedMilestones: [],
    };
  } else {
    if (
      !targetStore.adminAccount.referralCode ||
      existingUserCodes.has(targetStore.adminAccount.referralCode)
    ) {
      targetStore.adminAccount.referralCode = generateReferralCode(existingUserCodes);
    }
    if (!Number.isFinite(targetStore.adminAccount.withdrawableWallet)) {
      targetStore.adminAccount.withdrawableWallet = 0;
    }
    if (!Array.isArray(targetStore.adminAccount.claimedMilestones)) {
      targetStore.adminAccount.claimedMilestones = [];
    }
  }
  targetStore.team = targetStore.team || {};
  targetStore.team[ADMIN_ACCOUNT_ID] = targetStore.team[ADMIN_ACCOUNT_ID] || [];
  targetStore.transactions = targetStore.transactions || {};
  targetStore.transactions[ADMIN_ACCOUNT_ID] = targetStore.transactions[ADMIN_ACCOUNT_ID] || [];
  return targetStore.adminAccount;
}

function normalizeLoadedStore(parsed: StoreSchema): StoreSchema {
  parsed.users = parsed.users || [];
  parsed.activePlans = parsed.activePlans || {};
  parsed.transactions = parsed.transactions || {};
  parsed.team = parsed.team || {};
  parsed.tickets = parsed.tickets || {};
  parsed.chats = parsed.chats || {};
  parsed.chatLastReadByAdmin = parsed.chatLastReadByAdmin || {};
  parsed.chatLastReadByInvestor = parsed.chatLastReadByInvestor || {};

  // Ensure legacy demo account is removed if present in persisted storage
  const demoId = 'user_glow_uganda_demo';
  if (parsed.users.some((u) => u.id === demoId)) {
    parsed.users = parsed.users.filter((u) => u.id !== demoId);
  }
  delete parsed.activePlans[demoId];
  delete parsed.transactions[demoId];
  delete parsed.team[demoId];
  delete parsed.tickets[demoId];
  delete parsed.chats[demoId];
  delete parsed.chatLastReadByAdmin[demoId];
  delete parsed.chatLastReadByInvestor[demoId];

  ensureAdminAccount(parsed);
  if (process.env.SESSION_SECRET) {
    parsed.secret = process.env.SESSION_SECRET;
  }
  return parsed;
}

function getBundledOrInitialStore(): StoreSchema {
  if (fs.existsSync(BUNDLED_STORE_PATH)) {
    try {
      const bundledRaw = fs.readFileSync(BUNDLED_STORE_PATH, 'utf8');
      const bundled = JSON.parse(bundledRaw) as StoreSchema;
      return normalizeLoadedStore(bundled);
    } catch {
      // Fall through to default initial store
    }
  }
  return normalizeLoadedStore(createInitialStore());
}

function loadStore(): StoreSchema {
  ensureDataDir();
  const currentStorePath = getStorePath();

  if (!fs.existsSync(currentStorePath)) {
    const initial = IS_SERVERLESS ? getBundledOrInitialStore() : normalizeLoadedStore(createInitialStore());
    try {
      fs.writeFileSync(currentStorePath, JSON.stringify(initial, null, 2), 'utf8');
    } catch (writeErr) {
      console.error('Non-fatal initial store write error:', writeErr);
    }
    return initial;
  }

  try {
    const raw = fs.readFileSync(currentStorePath, 'utf8');
    const parsed = JSON.parse(raw) as StoreSchema;
    const hadAdminAccount = Boolean(parsed.adminAccount?.referralCode);
    normalizeLoadedStore(parsed);
    if (!hadAdminAccount) {
      try {
        fs.writeFileSync(currentStorePath, JSON.stringify(parsed, null, 2), 'utf8');
      } catch (writeErr) {
        console.error('Non-fatal admin account migration write error:', writeErr);
      }
    }
    return parsed;
  } catch {
    const initial = normalizeLoadedStore(createInitialStore());
    try {
      fs.writeFileSync(currentStorePath, JSON.stringify(initial, null, 2), 'utf8');
    } catch (writeErr) {
      console.error('Non-fatal fallback store write error:', writeErr);
    }
    return initial;
  }
}

interface UpstashConfig {
  url: string;
  token: string;
  key: string;
}

function isPublicHttpsUrl(raw: string): URL | null {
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
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

function getUpstashConfig(): UpstashConfig | null {
  const rawUrl =
    process.env.UPSTASH_REDIS_REST_URL?.trim() || process.env.KV_REST_API_URL?.trim() || '';
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || process.env.KV_REST_API_TOKEN?.trim() || '';
  if (!rawUrl || !token) return null;
  const parsed = isPublicHttpsUrl(rawUrl);
  if (!parsed) return null;
  const key = process.env.UPSTASH_STORE_KEY?.trim() || 'glow_uganda:store:v1';
  return {
    url: rawUrl.replace(/\/+$/, ''),
    token,
    key,
  };
}

function isUpstashConfigured(): boolean {
  return Boolean(getUpstashConfig());
}

async function runUpstashCommand<T = unknown>(
  cfg: UpstashConfig,
  command: string[]
): Promise<T> {
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    result?: T;
    error?: string;
  };
  if (!res.ok || payload.error) {
    throw new Error(payload.error || `Upstash Redis error (${res.status})`);
  }
  return payload.result as T;
}

let storeInstance: StoreSchema | null = null;
let store = undefined as unknown as StoreSchema;
let activeHttpRequestDepth = 0;
let upstashDirty = false;
let upstashWriteChain: Promise<void> = Promise.resolve();

function writeLocalStoreFile(targetStore: StoreSchema): void {
  const serialized = JSON.stringify(targetStore, null, 2);
  if (!ensureDataDir()) return;
  const targetPath = getStorePath();
  const tmpPath = `${targetPath}.tmp`;
  try {
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    if (activeDataDir !== TMP_DATA_DIR) {
      activeDataDir = TMP_DATA_DIR;
      if (ensureDataDir()) {
        try {
          const fallbackPath = getStorePath();
          const fallbackTmp = `${fallbackPath}.tmp`;
          fs.writeFileSync(fallbackTmp, serialized, 'utf8');
          fs.renameSync(fallbackTmp, fallbackPath);
          return;
        } catch (fallbackErr) {
          console.error('Failed to persist store to /tmp fallback:', fallbackErr);
          return;
        }
      }
    }
    console.error('Failed to persist store to disk (keeping in-memory state):', err);
  }
}

async function flushStoreToUpstash(targetStore: StoreSchema): Promise<void> {
  const cfg = getUpstashConfig();
  if (!cfg) return;
  const compact = JSON.stringify(targetStore);
  try {
    await runUpstashCommand(cfg, ['SET', cfg.key, compact]);
  } catch (firstErr) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    try {
      await runUpstashCommand(cfg, ['SET', cfg.key, compact]);
    } catch (retryErr) {
      throw retryErr instanceof Error ? retryErr : firstErr;
    }
  }
}

function queueUpstashFlush(targetStore: StoreSchema): Promise<void> {
  const nextWrite = upstashWriteChain
    .catch(() => {
      // Keep chain alive after prior error
    })
    .then(() => flushStoreToUpstash(targetStore));
  upstashWriteChain = nextWrite;
  return nextWrite;
}

function applyStoreInPlace(nextState: StoreSchema): StoreSchema {
  if (storeInstance) {
    if (!nextState.adminCredential) {
      delete storeInstance.adminCredential;
    }
    Object.assign(storeInstance, nextState);
    store = storeInstance;
    return storeInstance;
  }
  storeInstance = nextState;
  store = nextState;
  return nextState;
}

async function ensureRemoteStoreSynced(): Promise<StoreSchema> {
  const cfg = getUpstashConfig();
  if (!cfg) {
    return getStore();
  }

  // Wait for any in-flight write in this container before reading fresh remote state
  await upstashWriteChain.catch(() => {});

  const rawRemote = await runUpstashCommand<string | null>(cfg, ['GET', cfg.key]);
  if (typeof rawRemote === 'string' && rawRemote.trim().length > 0) {
    const parsed = normalizeLoadedStore(JSON.parse(rawRemote) as StoreSchema);
    const active = applyStoreInPlace(parsed);
    writeLocalStoreFile(active);
    return active;
  }

  const seeded = storeInstance ? normalizeLoadedStore(storeInstance) : getBundledOrInitialStore();
  const setResult = await runUpstashCommand<string | null>(cfg, [
    'SET',
    cfg.key,
    JSON.stringify(seeded),
    'NX',
  ]);
  if (setResult === 'OK') {
    const active = applyStoreInPlace(seeded);
    writeLocalStoreFile(active);
    return active;
  }

  // Another serverless instance seeded first; fetch its authoritative record
  const concurrentRemote = await runUpstashCommand<string | null>(cfg, ['GET', cfg.key]);
  if (typeof concurrentRemote === 'string' && concurrentRemote.trim().length > 0) {
    const parsed = normalizeLoadedStore(JSON.parse(concurrentRemote) as StoreSchema);
    const active = applyStoreInPlace(parsed);
    writeLocalStoreFile(active);
    return active;
  }

  return applyStoreInPlace(seeded);
}

export function getStore(): StoreSchema {
  if (!storeInstance) {
    storeInstance = loadStore();
    store = storeInstance;
    if (settleAllUsersDailyIncome()) {
      saveStore(storeInstance);
    }
  }
  return storeInstance;
}

export function saveStore(targetStore: StoreSchema = getStore()): void {
  writeLocalStoreFile(targetStore);
  if (isUpstashConfigured()) {
    upstashDirty = true;
    if (activeHttpRequestDepth === 0) {
      upstashDirty = false;
      void queueUpstashFlush(targetStore).catch((err) => {
        console.error('Background Upstash store flush failed:', err);
      });
    }
  }
}

const DAILY_CYCLE_MS = 24 * 60 * 60 * 1000;
const UGANDA_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;
const DEPOSIT_EXPIRY_MS = 5 * 60 * 1000;

function getUgandaDayIndex(ms: number): number {
  return Math.floor((ms + UGANDA_UTC_OFFSET_MS) / DAILY_CYCLE_MS);
}

function getUgandaMidnightMs(dayIndex: number): number {
  return dayIndex * DAILY_CYCLE_MS - UGANDA_UTC_OFFSET_MS;
}

function expireStaleDepositsForUser(userId: string): boolean {
  const list = store.transactions[userId] || [];
  if (list.length === 0) return false;
  const nowMs = Date.now();
  let changed = false;

  for (const tx of list) {
    if (tx.type !== 'Deposit' || tx.status !== 'Pending') continue;
    const createdMs = new Date(tx.createdAt).getTime();
    if (!tx.expiresAt && Number.isFinite(createdMs)) {
      tx.expiresAt = new Date(createdMs + DEPOSIT_EXPIRY_MS).toISOString();
      changed = true;
    }
    const expiresMs = tx.expiresAt
      ? new Date(tx.expiresAt).getTime()
      : createdMs + DEPOSIT_EXPIRY_MS;
    if (Number.isFinite(expiresMs) && nowMs >= expiresMs) {
      tx.status = 'Expired';
      tx.note = `Deposit request expired after 5 minutes (${tx.phoneNumber || tx.method})`;
      changed = true;
    }
  }

  return changed;
}

function expireAllStaleDeposits(): boolean {
  let changed = false;
  for (const user of store.users) {
    if (expireStaleDepositsForUser(user.id)) {
      changed = true;
    }
  }
  return changed;
}

function finalizeDepositApproved(
  user: StoredUser,
  tx: WalletTransaction,
  opts?: {
    gatewayTxId?: string;
    gatewayReference?: string;
    gatewayStatus?: string;
  }
): boolean {
  if (tx.type !== 'Deposit') return false;
  if (opts?.gatewayTxId) tx.gatewayTxId = opts.gatewayTxId;
  if (opts?.gatewayReference) tx.gatewayReference = opts.gatewayReference;
  if (opts?.gatewayStatus) tx.gatewayStatus = opts.gatewayStatus;
  if (tx.status === 'Approved' || tx.status === 'Completed') {
    return false;
  }
  user.withdrawableWallet += tx.amount;
  tx.status = 'Approved';
  tx.gateway = 'pesajet';
  tx.gatewayStatus = opts?.gatewayStatus || 'COMPLETED';
  tx.note = `Deposit approved via ${tx.method} (${tx.phoneNumber || 'Mobile Money'}) · Credited ${tx.amount.toLocaleString('en-US')} UGX`;
  return true;
}

function finalizeDepositFailure(
  tx: WalletTransaction,
  status: 'Failed' | 'Expired',
  reason?: string,
  opts?: {
    gatewayTxId?: string;
    gatewayReference?: string;
    gatewayStatus?: string;
  }
): boolean {
  if (tx.type !== 'Deposit') return false;
  if (opts?.gatewayTxId) tx.gatewayTxId = opts.gatewayTxId;
  if (opts?.gatewayReference) tx.gatewayReference = opts.gatewayReference;
  if (opts?.gatewayStatus) tx.gatewayStatus = opts.gatewayStatus;
  if (tx.status !== 'Pending') {
    return false;
  }
  tx.status = status;
  tx.gatewayStatus = opts?.gatewayStatus || status.toUpperCase();
  const cleanReason = reason?.trim();
  tx.note =
    status === 'Expired'
      ? cleanReason || `Deposit request expired (${tx.phoneNumber || tx.method})`
      : cleanReason || `Deposit failed via ${tx.method} (${tx.phoneNumber || 'Mobile Money'})`;
  return true;
}

function finalizeWithdrawCompleted(
  tx: WalletTransaction,
  opts?: {
    gatewayTxId?: string;
    gatewayReference?: string;
    gatewayStatus?: string;
  }
): boolean {
  if (tx.type !== 'Withdrawal') return false;
  if (opts?.gatewayTxId) tx.gatewayTxId = opts.gatewayTxId;
  if (opts?.gatewayReference) tx.gatewayReference = opts.gatewayReference;
  if (opts?.gatewayStatus) tx.gatewayStatus = opts.gatewayStatus;
  if (tx.status !== 'Processing') {
    return false;
  }
  tx.status = 'Completed';
  tx.gateway = 'pesajet';
  tx.gatewayStatus = opts?.gatewayStatus || 'COMPLETED';
  const net = tx.netAmount ?? Math.abs(tx.amount);
  tx.note = `Payout ${net.toLocaleString('en-US')} UGX completed via PesaJet (${tx.method})`;
  return true;
}

function finalizeWithdrawFailed(
  user: StoredUser,
  tx: WalletTransaction,
  reason?: string,
  opts?: {
    gatewayTxId?: string;
    gatewayReference?: string;
    gatewayStatus?: string;
  }
): boolean {
  if (tx.type !== 'Withdrawal') return false;
  if (opts?.gatewayTxId) tx.gatewayTxId = opts.gatewayTxId;
  if (opts?.gatewayReference) tx.gatewayReference = opts.gatewayReference;
  if (opts?.gatewayStatus) tx.gatewayStatus = opts.gatewayStatus;
  if (tx.status !== 'Processing' || tx.refunded) {
    return false;
  }
  const bonusRestore = typeof tx.bonusDeducted === 'number' ? tx.bonusDeducted : 0;
  const mainRestore =
    typeof tx.mainDeducted === 'number'
      ? tx.mainDeducted
      : Math.max(0, Math.abs(tx.amount) - bonusRestore);
  user.bonusWallet += bonusRestore;
  user.withdrawableWallet += mainRestore;
  tx.refunded = true;
  tx.status = 'Failed';
  tx.gatewayStatus = opts?.gatewayStatus || 'FAILED';
  const cleanReason = reason?.trim();
  tx.note = cleanReason
    ? `Withdrawal failed (${cleanReason}) · Funds returned to your wallet`
    : 'Withdrawal failed on mobile money network · Funds returned to your wallet';
  return true;
}

function settleAutomaticDailyIncomeForUser(user: StoredUser): boolean {
  if (user.banned) return false;
  const plans = store.activePlans[user.id] || [];
  if (plans.length === 0) return false;
  const nowMs = Date.now();
  let changed = false;

  for (const plan of plans) {
    if (plan.status !== 'Active' || plan.daysClaimed >= plan.cycleDays) continue;
    const lastMs = new Date(plan.lastClaimedAt).getTime();
    if (!Number.isFinite(lastMs)) continue;
    const elapsedMs = nowMs - lastMs;
    const daysElapsed = Math.floor(elapsedMs / DAILY_CYCLE_MS);
    if (daysElapsed <= 0) continue;

    const remainingDays = plan.cycleDays - plan.daysClaimed;
    const dueDays = Math.min(remainingDays, daysElapsed);
    if (dueDays <= 0) continue;

    store.transactions[user.id] = store.transactions[user.id] || [];
    for (let d = 1; d <= dueDays; d += 1) {
      plan.daysClaimed += 1;
      plan.totalEarned += plan.dailyIncome;
      user.withdrawableWallet += plan.dailyIncome;
      const creditIso = new Date(lastMs + d * DAILY_CYCLE_MS).toISOString();
      store.transactions[user.id].unshift({
        id: `tx_${crypto.randomBytes(5).toString('hex')}`,
        type: 'Daily Income',
        amount: plan.dailyIncome,
        walletAffected: 'Withdrawable Wallet',
        method: `${plan.productName} (Day ${plan.daysClaimed}/${plan.cycleDays})`,
        reference: generateReference('INC'),
        status: 'Completed',
        createdAt: creditIso,
        note: `Automatic 24-hour income from ${plan.productName} credited (Day ${plan.daysClaimed}/${plan.cycleDays})`,
      });
    }

    plan.lastClaimedAt = new Date(lastMs + dueDays * DAILY_CYCLE_MS).toISOString();
    if (plan.daysClaimed >= plan.cycleDays) {
      plan.status = 'Completed';
    }
    changed = true;
  }

  if (changed) {
    store.transactions[user.id].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  return changed;
}

function settleAllUsersDailyIncome(): boolean {
  let changed = false;
  for (const user of store.users) {
    if (settleAutomaticDailyIncomeForUser(user)) {
      changed = true;
    }
  }
  return changed;
}

function signToken(userId: string): string {
  const currentStore = getStore();
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', currentStore.secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyToken(token: string): string | null {
  const currentStore = getStore();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', currentStore.secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { uid?: string };
    return typeof decoded.uid === 'string' ? decoded.uid : null;
  } catch {
    return null;
  }
}

function getEnvAdminPasscode(): string | null {
  const raw = process.env.ADMIN_PASSCODE?.trim();
  return raw && raw.length >= 4 ? raw : null;
}

function verifyEnvAdminPasscode(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function signAdminToken(): string {
  const currentStore = getStore();
  const payload = Buffer.from(JSON.stringify({ role: 'admin', iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', currentStore.secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string): boolean {
  const currentStore = getStore();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', currentStore.secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      iat?: number;
    };
    const maxAgeMs = 12 * 60 * 60 * 1000;
    return decoded.role === 'admin' && typeof decoded.iat === 'number' && Date.now() - decoded.iat < maxAgeMs;
  } catch {
    return false;
  }
}

export function parseCookies(req: { headers: { cookie?: string } }): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        result[k] = decodeURIComponent(v);
      } catch {
        result[k] = v;
      }
    }
  }
  return result;
}

function hasSuccessfulDeposit(userId: string): boolean {
  return (store.transactions[userId] || []).some(
    (t) => t.type === 'Deposit' && (t.status === 'Approved' || t.status === 'Completed')
  );
}

function hasVipPlan(userId: string): boolean {
  return (store.activePlans[userId] || []).length > 0;
}

function getUgandaDayKey(dateOrMs: string | number): string {
  const date = typeof dateOrMs === 'number' ? new Date(dateOrMs) : new Date(dateOrMs);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kampala',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

type ReferrerNode =
  | {
      kind: 'user';
      id: string;
      referralCode: string;
      referredBy: string | null;
      user: StoredUser;
    }
  | {
      kind: 'admin';
      id: typeof ADMIN_ACCOUNT_ID;
      referralCode: string;
      referredBy: null;
    };

function findReferrerNode(code: string | null | undefined): ReferrerNode | null {
  if (!code) return null;
  const adminAcc = ensureAdminAccount(store);
  if (adminAcc.referralCode === code) {
    return {
      kind: 'admin',
      id: ADMIN_ACCOUNT_ID,
      referralCode: adminAcc.referralCode,
      referredBy: null,
    };
  }
  const refUser = store.users.find((u) => u.referralCode === code);
  if (!refUser) return null;
  return {
    kind: 'user',
    id: refUser.id,
    referralCode: refUser.referralCode,
    referredBy: refUser.referredBy,
    user: refUser,
  };
}

function computeTeamInvestmentForCode(
  rootCode: string,
  ownerId: string
): { teamInvestment: number; teamSize: number } {
  const visitedUserIds = new Set<string>();
  let frontierCodes = [rootCode];
  let teamInvestment = 0;
  let downlineUsersCount = 0;

  for (let tier = 0; tier < 3; tier += 1) {
    if (frontierCodes.length === 0) break;
    const codeSet = new Set(frontierCodes);
    const nextCodes: string[] = [];

    for (const candidate of store.users) {
      if (candidate.id === ownerId || visitedUserIds.has(candidate.id)) continue;
      if (!candidate.referredBy || !codeSet.has(candidate.referredBy)) continue;
      visitedUserIds.add(candidate.id);
      downlineUsersCount += 1;
      const plans = store.activePlans[candidate.id] || [];
      teamInvestment += plans.reduce((sum, p) => sum + p.investAmount, 0);
      nextCodes.push(candidate.referralCode);
    }

    frontierCodes = nextCodes;
  }

  const teamRosterLength = (store.team[ownerId] || []).length;
  return {
    teamInvestment,
    teamSize: Math.max(downlineUsersCount, teamRosterLength),
  };
}

function sanitizeUser(u: StoredUser): GlowUserProfile {
  const { passwordHash: _ph, passwordSalt: _ps, ...publicProfile } = u;
  return {
    ...publicProfile,
    hasSuccessfulDeposit: hasSuccessfulDeposit(u.id),
    hasVipPlan: hasVipPlan(u.id),
    withdrawRestricted: Boolean(u.withdrawRestricted),
    banned: Boolean(u.banned),
    boundWithdrawAccount: u.boundWithdrawAccount ?? null,
    claimedMilestones: Array.isArray(u.claimedMilestones) ? u.claimedMilestones : [],
  };
}

function buildDashboard(user: StoredUser): UserDashboardState {
  const incomeChanged = settleAutomaticDailyIncomeForUser(user);
  const expiredChanged = expireStaleDepositsForUser(user.id);
  if (incomeChanged || expiredChanged) {
    saveStore(store);
  }
  const { teamInvestment } = computeTeamInvestmentForCode(user.referralCode, user.id);
  const claimedMilestones = Array.isArray(user.claimedMilestones) ? user.claimedMilestones : [];
  return {
    user: sanitizeUser(user),
    activePlans: store.activePlans[user.id] || [],
    transactions: (store.transactions[user.id] || []).slice(0, 80),
    team: store.team[user.id] || [],
    tickets: store.tickets[user.id] || [],
    teamInvestment,
    claimedMilestones,
  };
}

function syncReferrerTeamCount(targetUser: StoredUser, delta: number): void {
  let currentRefCode = targetUser.referredBy;
  const seenRefIds = new Set<string>();
  for (const tier of [1, 2, 3] as const) {
    if (!currentRefCode) break;
    const node = findReferrerNode(currentRefCode);
    if (!node || seenRefIds.has(node.id)) break;
    seenRefIds.add(node.id);
    const memberRecord = (store.team[node.id] || []).find(
      (m) => m.fullName === targetUser.fullName && m.tier === tier
    );
    if (memberRecord) {
      memberRecord.activePlansCount = Math.max(0, memberRecord.activePlansCount + delta);
    }
    currentRefCode = node.referredBy;
  }
}

function buildAdminOverview(): AdminOverviewResponse {
  const incomeChanged = settleAllUsersDailyIncome();
  const expiredChanged = expireAllStaleDeposits();
  if (incomeChanged || expiredChanged) {
    saveStore(store);
  }

  let totalDeposit = 0;
  let totalWithdraw = 0;
  let totalMembersInvested = 0;

  const investors: AdminInvestorSummary[] = store.users.map((u) => {
    const plans = store.activePlans[u.id] || [];
    const txs = store.transactions[u.id] || [];
    const teamList = store.team[u.id] || [];

    const userDeposited = txs
      .filter((t) => t.type === 'Deposit' && (t.status === 'Approved' || t.status === 'Completed'))
      .reduce((sum, t) => sum + Math.max(0, t.amount), 0);
    const userWithdrawn = txs
      .filter((t) => t.type === 'Withdrawal' && t.status !== 'Failed')
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
    const userInvested = plans.reduce((sum, p) => sum + p.investAmount, 0);

    totalDeposit += userDeposited;
    totalWithdraw += userWithdrawn;
    if (plans.length > 0) {
      totalMembersInvested += 1;
    }

    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      countryCode: u.countryCode,
      phone: u.phone,
      referralCode: u.referralCode,
      referredBy: u.referredBy,
      bonusWallet: u.bonusWallet,
      withdrawableWallet: u.withdrawableWallet,
      withdrawRestricted: Boolean(u.withdrawRestricted),
      banned: Boolean(u.banned),
      boundWithdrawAccount: u.boundWithdrawAccount ?? null,
      createdAt: u.createdAt,
      totalDeposited: userDeposited,
      totalWithdrawn: userWithdrawn,
      totalInvested: userInvested,
      totalInvitedMembers: teamList.length,
      totalInvitedInvestors: teamList.filter((m) => m.activePlansCount > 0).length,
      activePlans: plans,
    };
  });

  const adminAcc = ensureAdminAccount(store);
  const adminTeamStats = computeTeamInvestmentForCode(adminAcc.referralCode, ADMIN_ACCOUNT_ID);

  return {
    metrics: {
      totalMembersRegistered: store.users.length,
      totalMembersInvested,
      totalDeposit,
      totalWithdraw,
    },
    investors,
    adminReferral: {
      referralCode: adminAcc.referralCode,
      referralEarnings: adminAcc.withdrawableWallet,
      teamInvestment: adminTeamStats.teamInvestment,
      teamSize: adminTeamStats.teamSize,
      claimedMilestones: adminAcc.claimedMilestones,
      team: store.team[ADMIN_ACCOUNT_ID] || [],
      transactions: (store.transactions[ADMIN_ACCOUNT_ID] || []).slice(0, 60),
    },
  };
}

function buildAdminGatewayStatus(): AdminGatewayStatusResponse {
  const items: AdminGatewayTransactionItem[] = [];
  let pendingDeposits = 0;
  let processingWithdrawals = 0;
  let approvedDeposits = 0;
  let completedWithdrawals = 0;
  let failedOrExpired = 0;

  for (const u of store.users) {
    const list = store.transactions[u.id] || [];
    for (const tx of list) {
      if (tx.type !== 'Deposit' && tx.type !== 'Withdrawal') continue;
      if (tx.type === 'Deposit') {
        if (tx.status === 'Pending') pendingDeposits += 1;
        else if (tx.status === 'Approved' || tx.status === 'Completed') approvedDeposits += 1;
        else if (tx.status === 'Failed' || tx.status === 'Expired') failedOrExpired += 1;
      } else {
        if (tx.status === 'Processing' || tx.status === 'Pending') processingWithdrawals += 1;
        else if (tx.status === 'Completed' || tx.status === 'Approved') completedWithdrawals += 1;
        else if (tx.status === 'Failed' || tx.status === 'Expired') failedOrExpired += 1;
      }

      items.push({
        userId: u.id,
        fullName: u.fullName,
        phone: `${u.countryCode} ${u.phone}`,
        id: tx.id,
        type: tx.type,
        amount: tx.amount,
        netAmount: tx.netAmount,
        fee: tx.fee,
        method: tx.method,
        reference: tx.reference,
        status: tx.status,
        createdAt: tx.createdAt,
        note: tx.note,
        gateway: tx.gateway,
        gatewayTxId: tx.gatewayTxId,
        gatewayReference: tx.gatewayReference,
        gatewayStatus: tx.gatewayStatus,
      });
    }
  }

  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return {
    config: getPesaJetConfigSummary(),
    stats: {
      pendingDeposits,
      processingWithdrawals,
      approvedDeposits,
      completedWithdrawals,
      failedOrExpired,
    },
    recentTransactions: items.slice(0, 60),
  };
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function appendSetCookie(res: ServerResponse, cookieValue: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieValue);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieValue]);
  }
}

function isSecureRequest(req: IncomingMessage): boolean {
  const protoHeader = req.headers['x-forwarded-proto'];
  if (typeof protoHeader === 'string' && protoHeader.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
}

function setSessionCookie(req: IncomingMessage, res: ServerResponse, token: string): void {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Max-Age=604800',
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  appendSetCookie(res, parts.join('; '));
}

function clearSessionCookie(res: ServerResponse): void {
  appendSetCookie(res, `${COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`);
}

function authenticateInvestor(req: IncomingMessage, res: ServerResponse): StoredUser | null {
  const cookies = parseCookies(req);
  const authHeader = req.headers.authorization;
  const bearer =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;
  const token = bearer || cookies[COOKIE_NAME];
  if (!token) {
    sendJson(res, 401, { error: 'Authentication required.' });
    return null;
  }
  const userId = verifyToken(token);
  if (!userId) {
    sendJson(res, 401, { error: 'Invalid or expired session.' });
    return null;
  }
  const user = store.users.find((u) => u.id === userId);
  if (!user) {
    clearSessionCookie(res);
    sendJson(res, 401, { error: 'Account not found.' });
    return null;
  }
  if (user.banned) {
    clearSessionCookie(res);
    sendJson(res, 403, { error: 'This account has been banned by GLOW UGANDA Admin.' });
    return null;
  }
  return user;
}

function authenticateAdmin(req: IncomingMessage, res: ServerResponse): boolean {
  const authHeader = req.headers.authorization;
  const bearer =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;
  if (!bearer || !verifyAdminToken(bearer)) {
    sendJson(res, 401, { error: 'Admin authentication required.' });
    return false;
  }
  return true;
}

const MAX_BODY_BYTES = 1024 * 1024;

async function readJsonBody(
  req: IncomingMessage & { body?: unknown; rawBody?: string }
): Promise<{ body: Record<string, unknown>; rawBody: string }> {
  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8');
      if (!text.trim()) return { body: {}, rawBody: text };
      const parsed = JSON.parse(text) as Record<string, unknown>;
      return { body: parsed && typeof parsed === 'object' ? parsed : {}, rawBody: text };
    }
    if (typeof req.body === 'string') {
      if (!req.body.trim()) return { body: {}, rawBody: req.body };
      const parsed = JSON.parse(req.body) as Record<string, unknown>;
      return { body: parsed && typeof parsed === 'object' ? parsed : {}, rawBody: req.body };
    }
    if (typeof req.body === 'object' && req.body !== null) {
      const raw = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body);
      return { body: req.body as Record<string, unknown>, rawBody: raw };
    }
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      const err = new Error('Request payload too large.') as Error & { status?: number };
      err.status = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const rawBody = Buffer.concat(chunks).toString('utf8');
  if (!rawBody.trim()) {
    return { body: {}, rawBody };
  }
  try {
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    return { body: parsed && typeof parsed === 'object' ? parsed : {}, rawBody };
  } catch {
    const err = new Error('Invalid JSON request payload.') as Error & { status?: number };
    err.status = 400;
    throw err;
  }
}

export function createApiApp(options?: {
  investorSockets?: Map<string, Set<ChatSocketLike>>;
  adminSockets?: Set<ChatSocketLike>;
}) {
  getStore();
  const investorSockets = options?.investorSockets ?? new Map<string, Set<ChatSocketLike>>();
  const adminSockets = options?.adminSockets ?? new Set<ChatSocketLike>();

  const sendWs = (ws: ChatSocketLike, payload: unknown) => {
    if (ws.readyState === WS_READY_OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const disconnectInvestorSockets = (userId: string) => {
    const sockets = investorSockets.get(userId);
    if (sockets) {
      for (const sock of sockets) {
        sock.close(4003, 'Account unavailable');
      }
      investorSockets.delete(userId);
    }
    for (const sock of adminSockets) {
      sendWs(sock, { type: 'presence:investor', userId, online: false });
    }
  };

  const syncBackgroundTasks = () => {
    const incomeChanged = settleAllUsersDailyIncome();
    const expiredChanged = expireAllStaleDeposits();
    if (incomeChanged || expiredChanged) {
      saveStore(store);
    }
  };

  const getInvestorChatState = (userId: string): InvestorChatState => {
    store.chats = store.chats || {};
    store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
    const messages = store.chats[userId] || [];
    const lastRead = store.chatLastReadByInvestor[userId];
    const lastReadMs = lastRead ? new Date(lastRead).getTime() : 0;
    const unreadCount = messages.filter(
      (m) => m.senderRole === 'admin' && new Date(m.createdAt).getTime() > lastReadMs
    ).length;
    return {
      messages,
      adminOnline: adminSockets.size > 0,
      unreadCount,
    };
  };

  const buildAdminChatThreads = (): AdminChatThread[] => {
    store.chats = store.chats || {};
    store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
    const threads: AdminChatThread[] = store.users.map((u) => {
      const messages = store.chats![u.id] || [];
      const lastRead = store.chatLastReadByAdmin![u.id];
      const lastReadMs = lastRead ? new Date(lastRead).getTime() : 0;
      const unreadCount = messages.filter(
        (m) => m.senderRole === 'investor' && new Date(m.createdAt).getTime() > lastReadMs
      ).length;
      const lastMsg = messages[messages.length - 1];
      return {
        userId: u.id,
        fullName: u.fullName,
        countryCode: u.countryCode,
        phone: u.phone,
        withdrawableWallet: u.withdrawableWallet,
        bonusWallet: u.bonusWallet,
        hasVipPlan: hasVipPlan(u.id),
        online: (investorSockets.get(u.id)?.size || 0) > 0,
        unreadCount,
        lastMessageAt: lastMsg ? lastMsg.createdAt : null,
        messages,
      };
    });

    threads.sort((a, b) => {
      if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
      const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.fullName.localeCompare(b.fullName);
    });
    return threads;
  };

  const appendAndBroadcastChatMessage = (params: {
    userId: string;
    senderRole: 'investor' | 'admin';
    senderName: string;
    text: string;
    clientMessageId?: string;
  }): ChatMessage => {
    store.chats = store.chats || {};
    store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
    store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
    store.chats[params.userId] = store.chats[params.userId] || [];

    const existing = params.clientMessageId
      ? store.chats[params.userId].find((m) => m.clientMessageId === params.clientMessageId)
      : undefined;
    if (existing) {
      return existing;
    }

    const nowIso = new Date().toISOString();
    const message: ChatMessage = {
      id: `msg_${crypto.randomBytes(6).toString('hex')}`,
      clientMessageId: params.clientMessageId,
      userId: params.userId,
      senderRole: params.senderRole,
      senderName: params.senderName,
      text: params.text,
      createdAt: nowIso,
    };

    store.chats[params.userId].push(message);
    if (store.chats[params.userId].length > 300) {
      store.chats[params.userId] = store.chats[params.userId].slice(-300);
    }

    if (params.senderRole === 'admin') {
      store.chatLastReadByAdmin[params.userId] = nowIso;
    } else {
      store.chatLastReadByInvestor[params.userId] = nowIso;
    }
    saveStore(store);

    const payload = {
      type: 'chat:message',
      userId: params.userId,
      message,
      adminOnline: adminSockets.size > 0,
    };

    const userSet = investorSockets.get(params.userId);
    if (userSet) {
      for (const sock of userSet) {
        sendWs(sock, payload);
      }
    }
    for (const sock of adminSockets) {
      sendWs(sock, payload);
    }

    return message;
  };

  const dispatchRequest = async (
    req: IncomingMessage & { body?: unknown; rawBody?: string },
    res: ServerResponse,
    method: string,
    pathname: string
  ): Promise<void> => {
    try {
      const needsBody = method === 'POST' || method === 'PATCH' || method === 'PUT';
      const { body, rawBody } = needsBody ? await readJsonBody(req) : { body: {}, rawBody: '' };

      // Register account: 1,500 UGX Welcome Bonus
      if (method === 'POST' && pathname === '/api/auth/register') {
        const { username, fullName, email, countryCode, phone, password, confirmPassword, referralCode } = body;
        const resolvedUsername =
          typeof username === 'string' && username.trim()
            ? username.trim()
            : typeof fullName === 'string'
              ? fullName.trim()
              : '';
        if (resolvedUsername.length < 2) {
          sendJson(res, 400, { error: 'Please enter your username (at least 2 characters).' });
          return;
        }
        if (typeof countryCode !== 'string' || !countryCode.startsWith('+')) {
          sendJson(res, 400, { error: 'Please select a valid country code.' });
          return;
        }
        if (typeof phone !== 'string' || normalizePhone(phone).length < 7) {
          sendJson(res, 400, { error: 'Please enter a valid phone number.' });
          return;
        }
        if (typeof password !== 'string' || password.length < 6) {
          sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
          return;
        }
        if (confirmPassword !== undefined && confirmPassword !== password) {
          sendJson(res, 400, {
            error: 'Passwords do not match. Please enter the same password.',
          });
          return;
        }
        const cleanEmail = typeof email === 'string' ? email.trim() : '';
        if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          sendJson(res, 400, { error: 'Recovery email format is invalid.' });
          return;
        }

        const cleanPhone = normalizePhone(phone);
        const existing = store.users.find(
          (u) => u.countryCode === countryCode && u.phone === cleanPhone
        );
        if (existing) {
          sendJson(res, 409, { error: 'An account with this phone number already exists.' });
          return;
        }

        const adminAcc = ensureAdminAccount(store);
        const refCodeInput =
          typeof referralCode === 'string' ? referralCode.trim().toUpperCase() : '';
        const level1Referrer = refCodeInput ? findReferrerNode(refCodeInput) : null;

        const { hash, salt } = hashPassword(password);
        const nowIso = new Date().toISOString();
        const userId = `user_${crypto.randomBytes(6).toString('hex')}`;
        const usedCodes = new Set(store.users.map((u) => u.referralCode));
        usedCodes.add(adminAcc.referralCode);

        const newUser: StoredUser = {
          id: userId,
          fullName: resolvedUsername,
          email: cleanEmail,
          countryCode,
          phone: cleanPhone,
          referralCode: generateReferralCode(usedCodes),
          referredBy: level1Referrer ? level1Referrer.referralCode : null,
          bonusWallet: GLOW_FUNDING_RULES.welcomeBonus,
          withdrawableWallet: 0,
          claimedMilestones: [],
          lastCheckInAt: null,
          createdAt: nowIso,
          passwordHash: hash,
          passwordSalt: salt,
        };

        store.users.push(newUser);
        store.activePlans[userId] = [];
        store.team[userId] = [];
        store.tickets[userId] = [];
        store.transactions[userId] = [
          {
            id: `tx_${crypto.randomBytes(5).toString('hex')}`,
            type: 'Welcome Bonus',
            amount: GLOW_FUNDING_RULES.welcomeBonus,
            walletAffected: 'Bonus Wallet',
            method: 'GLOW UGANDA Welcome',
            reference: generateReference('GLW'),
            status: 'Completed',
            createdAt: nowIso,
            note: `Welcome Bonus (${GLOW_FUNDING_RULES.welcomeBonus.toLocaleString('en-US')} UGX)`,
          },
        ];

        const addTeamMember = (ownerId: string, tier: 1 | 2 | 3) => {
          store.team[ownerId] = store.team[ownerId] || [];
          store.team[ownerId].unshift({
            id: `team_${crypto.randomBytes(4).toString('hex')}`,
            fullName: newUser.fullName,
            phoneMasked: maskPhone(newUser.countryCode, newUser.phone),
            tier,
            joinedAt: nowIso,
            activePlansCount: 0,
            commissionEarned: 0,
          });
        };

        let currentNode: ReferrerNode | null = level1Referrer;
        const seenRefIds = new Set<string>();
        for (const tier of [1, 2, 3] as const) {
          if (!currentNode || seenRefIds.has(currentNode.id)) break;
          seenRefIds.add(currentNode.id);
          addTeamMember(currentNode.id, tier);
          currentNode = currentNode.referredBy ? findReferrerNode(currentNode.referredBy) : null;
        }

        saveStore(store);
        const token = signToken(newUser.id);
        setSessionCookie(req, res, token);
        sendJson(res, 201, { ...buildDashboard(newUser), token });
        return;
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const { countryCode, phone, password } = body;
        if (
          typeof countryCode !== 'string' ||
          typeof phone !== 'string' ||
          typeof password !== 'string'
        ) {
          sendJson(res, 400, { error: 'Phone number and password are required.' });
          return;
        }
        const cleanPhone = normalizePhone(phone);
        const user = store.users.find(
          (u) => u.countryCode === countryCode && u.phone === cleanPhone
        );
        if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
          sendJson(res, 401, { error: 'Invalid phone number or password.' });
          return;
        }
        if (user.banned) {
          sendJson(res, 403, { error: 'This account has been banned by GLOW UGANDA Admin.' });
          return;
        }
        const token = signToken(user.id);
        setSessionCookie(req, res, token);
        sendJson(res, 200, { ...buildDashboard(user), token });
        return;
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        clearSessionCookie(res);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (method === 'GET' && pathname === '/api/auth/me') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        sendJson(res, 200, buildDashboard(user));
        return;
      }

      if (method === 'GET' && pathname === '/api/auth/referral-default') {
        const adminAcc = ensureAdminAccount(store);
        sendJson(res, 200, { defaultReferralCode: adminAcc.referralCode });
        return;
      }

      // Daily Check-in Bonus
      if (method === 'POST' && pathname === '/api/checkin') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const cycleMs = 24 * 60 * 60 * 1000;
        const nowMs = Date.now();
        if (user.lastCheckInAt) {
          const lastMs = new Date(user.lastCheckInAt).getTime();
          const elapsed = nowMs - lastMs;
          const sameDay = getUgandaDayKey(lastMs) === getUgandaDayKey(nowMs);
          if (elapsed < cycleMs || sameDay) {
            const hrsLeft = Math.max(1, Math.ceil((cycleMs - elapsed) / (60 * 60 * 1000)));
            sendJson(res, 400, {
              error: `Daily check-in is limited to once a day and resets after 24 hours. Next 200 UGX check-in unlocks in ${hrsLeft}h.`,
            });
            return;
          }
        }

        const bonus = GLOW_FUNDING_RULES.dailyCheckInBonus;
        const nowIso = new Date(nowMs).toISOString();
        user.bonusWallet += bonus;
        user.lastCheckInAt = nowIso;

        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Daily Check-in',
          amount: bonus,
          walletAffected: 'Bonus Wallet',
          method: 'GLOW UGANDA Check-in',
          reference: generateReference('CHK'),
          status: 'Completed',
          createdAt: nowIso,
          note: 'Daily check-in reward (+200 UGX · Resets after 24h · Withdrawable after deposit)',
        });

        saveStore(store);
        sendJson(res, 200, buildDashboard(user));
        return;
      }

      if (method === 'PATCH' && pathname === '/api/profile') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { username, fullName, email } = body;
        const updatedUsername =
          typeof username === 'string' && username.trim().length >= 2
            ? username.trim()
            : typeof fullName === 'string' && fullName.trim().length >= 2
              ? fullName.trim()
              : null;
        if (updatedUsername) {
          user.fullName = updatedUsername;
        }
        if (typeof email === 'string') {
          const trimmed = email.trim();
          if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
            sendJson(res, 400, { error: 'Invalid email format.' });
            return;
          }
          user.email = trimmed;
        }
        saveStore(store);
        sendJson(res, 200, buildDashboard(user));
        return;
      }

      if (method === 'POST' && pathname === '/api/profile/bind-withdraw') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        if (user.boundWithdrawAccount) {
          sendJson(res, 409, {
            error: 'Your withdrawal account is already bonded and can only be bound once.',
          });
          return;
        }
        const { method: channel, accountNumber, accountName } = body;
        const allowedMethods: WithdrawPayoutMethod[] = [
          'MTN Mobile Money',
          'Airtel Money',
          'Bank Account',
        ];
        if (typeof channel !== 'string' || !allowedMethods.includes(channel as WithdrawPayoutMethod)) {
          sendJson(res, 400, { error: 'Select a valid withdrawal channel.' });
          return;
        }
        const cleanNumber = typeof accountNumber === 'string' ? accountNumber.trim() : '';
        if (cleanNumber.length < 6 || cleanNumber.length > 32) {
          sendJson(res, 400, { error: 'Enter a valid mobile money or bank account number.' });
          return;
        }
        if (channel !== 'Bank Account' && cleanNumber.replace(/\D/g, '').length < 9) {
          sendJson(res, 400, {
            error: 'Enter a valid mobile money phone number (at least 9 digits).',
          });
          return;
        }
        const cleanName = typeof accountName === 'string' ? accountName.trim() : '';
        if (cleanName.length < 2 || cleanName.length > 80) {
          sendJson(res, 400, { error: 'Enter the registered account holder name.' });
          return;
        }

        user.boundWithdrawAccount = {
          method: channel as WithdrawPayoutMethod,
          accountNumber: cleanNumber,
          accountName: cleanName,
          boundAt: new Date().toISOString(),
        };
        saveStore(store);
        sendJson(res, 200, buildDashboard(user));
        return;
      }

      // Deposit (Automatic via PesaJet Collection)
      if (method === 'POST' && pathname === '/api/wallet/deposit') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        if (!isPesaJetConfigured()) {
          sendJson(res, 503, {
            error:
              'PesaJet automatic deposit gateway is not configured yet. Add PESAJET_API_KEY in Settings -> Secrets.',
          });
          return;
        }
        const { amount, method: payMethod, phoneNumber, username, fullName, accountRef } = body;
        const numAmount = Number(amount);
        if (
          !Number.isFinite(numAmount) ||
          numAmount < GLOW_FUNDING_RULES.minDeposit ||
          numAmount > 50000000
        ) {
          sendJson(res, 400, {
            error: `Minimum deposit is ${GLOW_FUNDING_RULES.minDeposit.toLocaleString('en-US')} UGX (max 50,000,000 UGX).`,
          });
          return;
        }

        const rawPhone = String(phoneNumber ?? accountRef ?? '').trim();
        const digitsOnly = rawPhone.replace(/\D/g, '');
        if (digitsOnly.length < 9 || digitsOnly.length > 13) {
          sendJson(res, 400, { error: 'Enter a valid Uganda mobile money number (e.g. 0772104820).' });
          return;
        }

        const normalizedLocal = digitsOnly.startsWith('256')
          ? `0${digitsOnly.slice(3)}`
          : digitsOnly.startsWith('0')
            ? digitsOnly
            : `0${digitsOnly}`;

        let resolvedMethod: 'MTN MoMo' | 'Airtel Money' =
          payMethod === 'Airtel Money' ? 'Airtel Money' : 'MTN MoMo';
        if (/^0(77|78|76|79|39)/.test(normalizedLocal)) {
          resolvedMethod = 'MTN MoMo';
        } else if (/^0(70|75|74|20)/.test(normalizedLocal)) {
          resolvedMethod = 'Airtel Money';
        } else if (payMethod !== 'MTN MoMo' && payMethod !== 'Airtel Money') {
          sendJson(res, 400, { error: 'Select MTN MoMo or Airtel Money.' });
          return;
        }

        const cleanName =
          typeof username === 'string' && username.trim().length >= 2
            ? username.trim()
            : typeof fullName === 'string' && fullName.trim().length >= 2
              ? fullName.trim()
              : user.fullName;

        const rounded = Math.round(numAmount);
        const fee = 0;
        const chargedAmount = rounded;
        const nowMs = Date.now();
        const createdAtIso = new Date(nowMs).toISOString();
        const defaultExpiresAtIso = new Date(nowMs + DEPOSIT_EXPIRY_MS).toISOString();
        const txId = `tx_${crypto.randomBytes(5).toString('hex')}`;
        const reference = generateReference('DEP');

        let gatewayTx;
        try {
          gatewayTx = await initiatePesaJetDeposit({
            amount: chargedAmount,
            phoneNumber: normalizedLocal,
            method: resolvedMethod,
            reference,
            username: cleanName,
            idempotencyKey: txId,
          });
        } catch (gatewayErr) {
          sendJson(res, 502, {
            error:
              gatewayErr instanceof Error
                ? gatewayErr.message
                : 'Unable to reach PesaJet mobile money gateway.',
          });
          return;
        }

        const initialOutcome = resolvePesaJetOutcome({ status: gatewayTx.status });
        if (initialOutcome === 'FAILED' || initialOutcome === 'EXPIRED') {
          sendJson(res, 400, {
            error: gatewayTx.failureReason || 'PesaJet could not initiate the deposit prompt.',
          });
          return;
        }

        const tx: WalletTransaction = {
          id: txId,
          type: 'Deposit',
          amount: rounded,
          fee,
          chargedAmount,
          walletAffected: 'Withdrawable Wallet',
          method: resolvedMethod,
          reference,
          status: 'Pending',
          createdAt: createdAtIso,
          expiresAt: gatewayTx.expiresAt || defaultExpiresAtIso,
          note: `PesaJet ${resolvedMethod} prompt sent to ${normalizedLocal} (${cleanName}) · Enter PIN on your phone`,
          phoneNumber: normalizedLocal,
          accountName: cleanName,
          gateway: 'pesajet',
          gatewayTxId: gatewayTx.transactionId,
          gatewayReference: gatewayTx.providerReference,
          gatewayStatus: gatewayTx.status,
        };

        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift(tx);

        if (initialOutcome === 'COMPLETED') {
          finalizeDepositApproved(user, tx, {
            gatewayTxId: gatewayTx.transactionId,
            gatewayReference: gatewayTx.providerReference,
            gatewayStatus: gatewayTx.status,
          });
          saveStore(store);
          sendJson(res, 200, {
            ...buildDashboard(user),
            pendingRequestId: txId,
            confirmed: true,
            statusMessage: 'Deposit confirmed automatically via PesaJet and credited to your wallet.',
          });
          return;
        }

        saveStore(store);
        sendJson(res, 200, {
          ...buildDashboard(user),
          pendingRequestId: txId,
          confirmed: false,
          statusMessage:
            'Mobile money prompt sent to your phone via PesaJet. Enter your PIN to confirm.',
        });
        return;
      }

      const depositCheckMatch =
        method === 'POST' ? pathname.match(/^\/api\/wallet\/deposit\/([^/]+)\/check$/) : null;
      if (depositCheckMatch) {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const txId = decodeURIComponent(depositCheckMatch[1]);
        const list = store.transactions[user.id] || [];
        const tx = list.find((item) => item.id === txId && item.type === 'Deposit');
        if (!tx) {
          sendJson(res, 404, { error: 'Deposit request not found.' });
          return;
        }

        if (tx.status === 'Pending' && tx.gatewayTxId && isPesaJetConfigured()) {
          try {
            const remote = await checkPesaJetTransaction(tx.gatewayTxId);
            const outcome = resolvePesaJetOutcome({ status: remote.status });
            if (outcome === 'COMPLETED') {
              finalizeDepositApproved(user, tx, {
                gatewayTxId: remote.transactionId,
                gatewayReference: remote.providerReference,
                gatewayStatus: remote.status,
              });
              saveStore(store);
            } else if (outcome === 'FAILED') {
              finalizeDepositFailure(tx, 'Failed', remote.failureReason, {
                gatewayTxId: remote.transactionId,
                gatewayReference: remote.providerReference,
                gatewayStatus: remote.status,
              });
              saveStore(store);
            } else if (outcome === 'EXPIRED') {
              finalizeDepositFailure(tx, 'Expired', remote.failureReason, {
                gatewayTxId: remote.transactionId,
                gatewayReference: remote.providerReference,
                gatewayStatus: remote.status,
              });
              saveStore(store);
            } else if (remote.status && remote.status !== tx.gatewayStatus) {
              tx.gatewayStatus = remote.status;
              saveStore(store);
            }
          } catch (checkErr) {
            console.error('PesaJet deposit status check warning:', checkErr);
          }
        }

        if (expireStaleDepositsForUser(user.id)) {
          saveStore(store);
        }

        if (tx.status === 'Approved' || tx.status === 'Completed') {
          sendJson(res, 200, {
            ...buildDashboard(user),
            confirmed: true,
            statusMessage: 'Deposit confirmed via PesaJet and credited to your wallet.',
          });
          return;
        }

        if (tx.status === 'Expired') {
          sendJson(res, 200, {
            ...buildDashboard(user),
            confirmed: false,
            statusMessage:
              'This deposit prompt expired before approval. Please start a new deposit.',
          });
          return;
        }

        if (tx.status === 'Failed') {
          sendJson(res, 200, {
            ...buildDashboard(user),
            confirmed: false,
            statusMessage: tx.note || 'This deposit request could not be completed.',
          });
          return;
        }

        sendJson(res, 200, {
          ...buildDashboard(user),
          confirmed: false,
          statusMessage: 'Waiting for you to approve the PesaJet mobile money prompt on your phone.',
        });
        return;
      }

      // Withdraw (Automatic via PesaJet Disbursement)
      if (method === 'POST' && pathname === '/api/wallet/withdraw') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        if (!isPesaJetConfigured()) {
          sendJson(res, 503, {
            error:
              'PesaJet automatic withdrawal gateway is not configured yet. Add PESAJET_API_KEY in Settings -> Secrets.',
          });
          return;
        }
        if (user.withdrawRestricted) {
          sendJson(res, 403, {
            error: 'Withdrawals are currently restricted on your account. Please contact GLOW UGANDA Support Desk.',
          });
          return;
        }
        if (!hasVipPlan(user.id)) {
          sendJson(res, 403, {
            error:
              'Withdrawals are active only after having a VIP product plan. Activate a GLOW UGANDA product plan to unlock withdrawals.',
          });
          return;
        }
        const { amount, method: payMethod } = body;
        const numAmount = Number(amount);
        if (!Number.isFinite(numAmount) || numAmount < GLOW_FUNDING_RULES.minWithdrawal) {
          sendJson(res, 400, {
            error: `Minimum withdrawal is ${GLOW_FUNDING_RULES.minWithdrawal.toLocaleString('en-US')} UGX.`,
          });
          return;
        }
        if (numAmount > 10000000) {
          sendJson(res, 400, { error: 'Single withdrawal limit is 10,000,000 UGX.' });
          return;
        }
        const rounded = Math.round(numAmount);
        const depositDone = hasSuccessfulDeposit(user.id);
        const vipActive = hasVipPlan(user.id);
        const bonusUnlocked = vipActive && depositDone;
        const unlockedBonus = bonusUnlocked ? user.bonusWallet : 0;
        const totalAvailableToWithdraw = user.withdrawableWallet + unlockedBonus;

        if (totalAvailableToWithdraw < rounded) {
          if (!bonusUnlocked && user.withdrawableWallet + user.bonusWallet >= rounded) {
            sendJson(res, 400, {
              error:
                'Welcome bonus and daily check-in credits can only be withdrawn after a successful deposit and VIP activation.',
            });
            return;
          }
          sendJson(res, 400, {
            error: bonusUnlocked
              ? 'Insufficient withdrawable balance across your Main Wallet and unlocked Bonus Wallet.'
              : 'Insufficient Main Wallet balance. Welcome bonus and daily check-in credits unlock after a successful deposit.',
          });
          return;
        }
        if (!user.boundWithdrawAccount) {
          sendJson(res, 400, {
            error: 'Please bond your withdrawal account on the Mine page before requesting a payout.',
          });
          return;
        }

        const bondedMethod = user.boundWithdrawAccount.method;
        const bondedNumber = user.boundWithdrawAccount.accountNumber;
        const bondedName = user.boundWithdrawAccount.accountName;
        const bondedDestination = `${bondedNumber} (${bondedName})`;
        if (typeof payMethod === 'string' && payMethod !== bondedMethod) {
          sendJson(res, 400, {
            error: 'Withdrawal channel must match your bonded account in Mine.',
          });
          return;
        }

        const provider = resolvePesaJetProvider(bondedMethod, bondedNumber);
        if (!provider) {
          sendJson(res, 400, {
            error:
              'Automatic PesaJet payouts support MTN Mobile Money and Airtel Money accounts only.',
          });
          return;
        }

        const fee = Math.round(rounded * (GLOW_FUNDING_RULES.withdrawalFeePercent / 100));
        const netAmount = rounded - fee;

        const bonusDeducted = bonusUnlocked ? Math.min(user.bonusWallet, rounded) : 0;
        const mainDeducted = rounded - bonusDeducted;
        user.bonusWallet -= bonusDeducted;
        user.withdrawableWallet -= mainDeducted;

        const walletLabel =
          bonusDeducted > 0 && mainDeducted > 0
            ? 'Split Wallets'
            : bonusDeducted > 0
              ? 'Bonus Wallet'
              : 'Withdrawable Wallet';

        const txId = `tx_${crypto.randomBytes(5).toString('hex')}`;
        const reference = generateReference('WDR');

        let payoutTx;
        try {
          payoutTx = await initiatePesaJetWithdrawal({
            amount: netAmount,
            phoneNumber: bondedNumber,
            method: bondedMethod,
            reference,
            accountName: bondedName,
            idempotencyKey: txId,
          });
        } catch (payoutErr) {
          // Restore held funds immediately if PesaJet rejects payout creation
          user.bonusWallet += bonusDeducted;
          user.withdrawableWallet += mainDeducted;
          sendJson(res, 502, {
            error:
              payoutErr instanceof Error
                ? payoutErr.message
                : 'Unable to initiate PesaJet automatic payout. No funds were deducted.',
          });
          return;
        }

        const initialOutcome = resolvePesaJetOutcome({ status: payoutTx.status });
        if (initialOutcome === 'FAILED' || initialOutcome === 'EXPIRED') {
          user.bonusWallet += bonusDeducted;
          user.withdrawableWallet += mainDeducted;
          sendJson(res, 400, {
            error:
              payoutTx.failureReason ||
              'PesaJet could not process the payout. No funds were deducted.',
          });
          return;
        }

        const tx: WalletTransaction = {
          id: txId,
          type: 'Withdrawal',
          amount: -rounded,
          fee,
          netAmount,
          walletAffected: walletLabel,
          method: bondedMethod,
          reference,
          status: 'Processing',
          createdAt: new Date().toISOString(),
          note: `Automatic payout ${netAmount.toLocaleString('en-US')} UGX to ${bondedDestination} (15% fee ${fee.toLocaleString('en-US')} UGX) via PesaJet`,
          bonusDeducted,
          mainDeducted,
          gateway: 'pesajet',
          gatewayTxId: payoutTx.transactionId,
          gatewayReference: payoutTx.providerReference,
          gatewayStatus: payoutTx.status,
          refunded: false,
        };

        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift(tx);

        if (initialOutcome === 'COMPLETED') {
          finalizeWithdrawCompleted(tx, {
            gatewayTxId: payoutTx.transactionId,
            gatewayReference: payoutTx.providerReference,
            gatewayStatus: payoutTx.status,
          });
          saveStore(store);
          sendJson(res, 200, {
            ...buildDashboard(user),
            pendingRequestId: txId,
            confirmed: true,
            statusMessage: 'Withdrawal sent automatically via PesaJet to your mobile money account.',
          });
          return;
        }

        saveStore(store);
        sendJson(res, 200, {
          ...buildDashboard(user),
          pendingRequestId: txId,
          confirmed: false,
          statusMessage:
            'Automatic PesaJet payout initiated and awaiting mobile money confirmation.',
        });
        return;
      }

      const withdrawCheckMatch =
        method === 'POST' ? pathname.match(/^\/api\/wallet\/withdraw\/([^/]+)\/check$/) : null;
      if (withdrawCheckMatch) {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const txId = decodeURIComponent(withdrawCheckMatch[1]);
        const list = store.transactions[user.id] || [];
        const tx = list.find((item) => item.id === txId && item.type === 'Withdrawal');
        if (!tx) {
          sendJson(res, 404, { error: 'Withdrawal request not found.' });
          return;
        }

        if (tx.status === 'Processing' && tx.gatewayTxId && isPesaJetConfigured()) {
          try {
            const remote = await checkPesaJetTransaction(tx.gatewayTxId);
            const outcome = resolvePesaJetOutcome({ status: remote.status });
            if (outcome === 'COMPLETED') {
              finalizeWithdrawCompleted(tx, {
                gatewayTxId: remote.transactionId,
                gatewayReference: remote.providerReference,
                gatewayStatus: remote.status,
              });
              saveStore(store);
            } else if (outcome === 'FAILED' || outcome === 'EXPIRED') {
              finalizeWithdrawFailed(user, tx, remote.failureReason, {
                gatewayTxId: remote.transactionId,
                gatewayReference: remote.providerReference,
                gatewayStatus: remote.status,
              });
              saveStore(store);
            } else if (remote.status && remote.status !== tx.gatewayStatus) {
              tx.gatewayStatus = remote.status;
              saveStore(store);
            }
          } catch (checkErr) {
            console.error('PesaJet withdrawal status check warning:', checkErr);
          }
        }

        if (tx.status === 'Completed' || tx.status === 'Approved') {
          sendJson(res, 200, {
            ...buildDashboard(user),
            confirmed: true,
            statusMessage: 'Withdrawal confirmed and completed via PesaJet.',
          });
          return;
        }

        if (tx.status === 'Failed') {
          sendJson(res, 200, {
            ...buildDashboard(user),
            confirmed: false,
            statusMessage: 'This withdrawal could not be completed; funds were returned to your wallet.',
          });
          return;
        }

        sendJson(res, 200, {
          ...buildDashboard(user),
          confirmed: false,
          statusMessage: 'Automatic payout is still processing on mobile money network.',
        });
        return;
      }

      // Signed PesaJet Webhook Receiver (single URL or separate deposit/withdraw aliases)
      if (
        method === 'POST' &&
        (pathname === '/api/payments/pesajet/webhook' ||
          pathname === '/api/payments/pesajet/deposit/webhook' ||
          pathname === '/api/payments/pesajet/withdraw/webhook')
      ) {
        const verification = verifyPesaJetWebhook(
          rawBody,
          body,
          req.headers['x-webhook-signature']
        );
        if (!verification.configured) {
          sendJson(res, 503, { error: 'PesaJet webhook signing secret is not configured.' });
          return;
        }
        if (!verification.valid) {
          sendJson(res, 401, { error: 'Invalid webhook signature.' });
          return;
        }

        const eventName = typeof body.event === 'string' ? body.event : '';
        if (eventName === 'ping') {
          sendJson(res, 200, { received: true, event: 'ping' });
          return;
        }

        const webhookCurrency = typeof body.currency === 'string' ? body.currency.toUpperCase() : '';
        if (webhookCurrency && webhookCurrency !== 'UGX') {
          sendJson(res, 400, { error: 'Unsupported currency.' });
          return;
        }

        const gatewayTxId =
          typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
        const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
        const providerRef =
          typeof body.providerReference === 'string' ? body.providerReference.trim() : undefined;
        const failureReason =
          typeof body.failureReason === 'string' ? body.failureReason.trim() : undefined;
        const statusText = typeof body.status === 'string' ? body.status : undefined;

        let matchedUser: StoredUser | undefined;
        let matchedTx: WalletTransaction | undefined;

        for (const candidateUser of store.users) {
          const list = store.transactions[candidateUser.id] || [];
          const found = list.find(
            (item) =>
              (item.type === 'Deposit' || item.type === 'Withdrawal') &&
              ((gatewayTxId && item.gatewayTxId === gatewayTxId) ||
                (reference && item.reference === reference))
          );
          if (found) {
            matchedUser = candidateUser;
            matchedTx = found;
            break;
          }
        }

        if (!matchedUser || !matchedTx) {
          sendJson(res, 200, { received: true, ignored: true });
          return;
        }

        const outcome = resolvePesaJetOutcome({ event: eventName, status: statusText });
        let changed = false;

        if (matchedTx.type === 'Deposit') {
          if (outcome === 'COMPLETED') {
            changed = finalizeDepositApproved(matchedUser, matchedTx, {
              gatewayTxId: gatewayTxId || undefined,
              gatewayReference: providerRef,
              gatewayStatus: statusText || 'COMPLETED',
            });
          } else if (outcome === 'FAILED') {
            changed = finalizeDepositFailure(matchedTx, 'Failed', failureReason, {
              gatewayTxId: gatewayTxId || undefined,
              gatewayReference: providerRef,
              gatewayStatus: statusText || 'FAILED',
            });
          } else if (outcome === 'EXPIRED') {
            changed = finalizeDepositFailure(matchedTx, 'Expired', failureReason, {
              gatewayTxId: gatewayTxId || undefined,
              gatewayReference: providerRef,
              gatewayStatus: statusText || 'EXPIRED',
            });
          }
        } else if (matchedTx.type === 'Withdrawal') {
          if (outcome === 'COMPLETED') {
            changed = finalizeWithdrawCompleted(matchedTx, {
              gatewayTxId: gatewayTxId || undefined,
              gatewayReference: providerRef,
              gatewayStatus: statusText || 'COMPLETED',
            });
          } else if (outcome === 'FAILED' || outcome === 'EXPIRED') {
            changed = finalizeWithdrawFailed(matchedUser, matchedTx, failureReason, {
              gatewayTxId: gatewayTxId || undefined,
              gatewayReference: providerRef,
              gatewayStatus: statusText || outcome,
            });
          }
        }

        if (changed) {
          saveStore(store);
        }

        sendJson(res, 200, { received: true, status: matchedTx.status });
        return;
      }

      // Activate Product Plan
      if (method === 'POST' && pathname === '/api/plans/activate') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { planId } = body;
        const plan = GLOW_PRODUCT_PLANS.find((p) => p.id === planId);
        if (!plan) {
          sendJson(res, 404, { error: 'Selected GLOW UGANDA product plan does not exist.' });
          return;
        }

        if (user.withdrawableWallet < plan.investAmount) {
          const shortfall = plan.investAmount - user.withdrawableWallet;
          sendJson(res, 400, {
            error: `Insufficient deposited/earned balance. Welcome bonus and daily check-ins cannot buy VIP plans — deposit ${shortfall.toLocaleString('en-US')} UGX more to activate ${plan.productName}.`,
          });
          return;
        }

        user.withdrawableWallet -= plan.investAmount;

        const nowIso = new Date().toISOString();
        const immediateDay1 = plan.dailyIncome;
        user.withdrawableWallet += immediateDay1;

        const newPlan: ActiveProductPlan = {
          id: `plan_${crypto.randomBytes(5).toString('hex')}`,
          planId: plan.id,
          rank: plan.rank,
          productName: plan.productName,
          investAmount: plan.investAmount,
          dailyIncome: plan.dailyIncome,
          cycleDays: plan.cycleDays,
          daysClaimed: 1,
          totalEarned: immediateDay1,
          activatedAt: nowIso,
          lastClaimedAt: nowIso,
          status: plan.cycleDays <= 1 ? 'Completed' : 'Active',
        };

        store.activePlans[user.id] = store.activePlans[user.id] || [];
        store.activePlans[user.id].unshift(newPlan);

        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Product Activation',
          amount: -plan.investAmount,
          walletAffected: 'Withdrawable Wallet',
          method: plan.productName,
          reference: generateReference('PRD'),
          status: 'Completed',
          createdAt: nowIso,
          note: `Activated ${plan.productName} (${plan.cycleDays} Days) using deposited/earned wallet`,
        });

        store.transactions[user.id].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Daily Income',
          amount: immediateDay1,
          walletAffected: 'Withdrawable Wallet',
          method: `${plan.productName} (Day 1/${plan.cycleDays})`,
          reference: generateReference('INC'),
          status: 'Completed',
          createdAt: nowIso,
          note: `Immediate Day 1 income from ${plan.productName} credited on purchase (Day 1/${plan.cycleDays})`,
        });

        const seenRefIds = new Set<string>();
        const distributeCommission = (
          referrerCode: string | null,
          percent: number,
          tier: 1 | 2 | 3
        ): ReferrerNode | null => {
          if (!referrerCode) return null;
          const node = findReferrerNode(referrerCode);
          if (!node || seenRefIds.has(node.id)) return null;
          seenRefIds.add(node.id);

          const commission = Math.round(plan.investAmount * (percent / 100));
          if (commission > 0) {
            if (node.kind === 'admin') {
              const adminAcc = ensureAdminAccount(store);
              adminAcc.withdrawableWallet += commission;
            } else {
              node.user.withdrawableWallet += commission;
            }

            store.transactions[node.id] = store.transactions[node.id] || [];
            store.transactions[node.id].unshift({
              id: `tx_${crypto.randomBytes(5).toString('hex')}`,
              type: 'Referral Bonus',
              amount: commission,
              walletAffected: 'Withdrawable Wallet',
              method: `Level ${tier} (${percent}%)`,
              reference: generateReference('REF'),
              status: 'Completed',
              createdAt: nowIso,
              note: `${percent}% referral commission from ${user.fullName} (${plan.productName})`,
            });

            const memberRecord = (store.team[node.id] || []).find(
              (m) => m.fullName === user.fullName && m.tier === tier
            );
            if (memberRecord) {
              memberRecord.activePlansCount += 1;
              memberRecord.commissionEarned += commission;
            }
          }
          return node;
        };

        const l1 = distributeCommission(user.referredBy, 20, 1);
        const l2 = l1 ? distributeCommission(l1.referredBy, 2, 2) : null;
        if (l2) distributeCommission(l2.referredBy, 1, 3);

        saveStore(store);
        sendJson(res, 201, buildDashboard(user));
        return;
      }

      // Claim Team Bonus Milestone Prize (Investor)
      const userMilestoneMatch =
        method === 'POST' ? pathname.match(/^\/api\/team\/milestones\/([^/]+)\/claim$/) : null;
      if (userMilestoneMatch) {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const milestoneId = decodeURIComponent(userMilestoneMatch[1]);
        const milestone = TEAM_BONUS_MILESTONES.find((m) => m.id === milestoneId);
        if (!milestone) {
          sendJson(res, 404, { error: 'Selected Team Bonus milestone does not exist.' });
          return;
        }

        user.claimedMilestones = Array.isArray(user.claimedMilestones) ? user.claimedMilestones : [];
        if (user.claimedMilestones.includes(milestone.id)) {
          sendJson(res, 409, { error: `${milestone.title} prize has already been claimed.` });
          return;
        }

        const { teamInvestment } = computeTeamInvestmentForCode(user.referralCode, user.id);
        if (teamInvestment < milestone.targetAmount) {
          sendJson(res, 400, {
            error: `${milestone.title} is locked. Team investment must reach ${milestone.targetAmount.toLocaleString('en-US')} UGX.`,
          });
          return;
        }

        const nowIso = new Date().toISOString();
        user.claimedMilestones.push(milestone.id);
        user.withdrawableWallet += milestone.rewardAmount;
        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Team Bonus',
          amount: milestone.rewardAmount,
          walletAffected: 'Withdrawable Wallet',
          method: `${milestone.title} Reward`,
          reference: generateReference('TMB'),
          status: 'Completed',
          createdAt: nowIso,
          note: `${milestone.title} Team Bonus claimed (Target ${milestone.targetAmount.toLocaleString('en-US')} UGX reached)`,
        });

        saveStore(store);
        sendJson(res, 200, buildDashboard(user));
        return;
      }

      const planClaimMatch =
        method === 'POST' ? pathname.match(/^\/api\/plans\/([^/]+)\/claim$/) : null;
      if (planClaimMatch) {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        sendJson(res, 403, {
          error:
            'Manual income collection is disabled. Day 1 income reflects immediately after purchase, and subsequent daily income reflects automatically every 24 hours.',
        });
        return;
      }

      // Admin Auth & Management
      if (method === 'GET' && pathname === '/api/admin/status') {
        const envPass = getEnvAdminPasscode();
        sendJson(res, 200, {
          needsSetup: !envPass && !store.adminCredential,
          usesEnvSecret: Boolean(envPass),
        });
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/bootstrap') {
        const envPass = getEnvAdminPasscode();
        if (envPass || store.adminCredential) {
          sendJson(res, 409, { error: 'Admin passcode is already configured.' });
          return;
        }
        const { passcode } = body;
        if (typeof passcode !== 'string' || passcode.trim().length < 6) {
          sendJson(res, 400, { error: 'Choose an admin passcode of at least 6 characters.' });
          return;
        }
        store.adminCredential = hashPassword(passcode.trim());
        saveStore(store);
        sendJson(res, 200, { token: signAdminToken() });
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/login') {
        const { passcode } = body;
        if (typeof passcode !== 'string' || !passcode.trim()) {
          sendJson(res, 400, { error: 'Admin passcode is required.' });
          return;
        }
        const candidate = passcode.trim();
        const envPass = getEnvAdminPasscode();
        let ok = false;
        if (envPass) {
          ok = verifyEnvAdminPasscode(candidate, envPass);
        } else if (store.adminCredential) {
          ok = verifyPassword(candidate, store.adminCredential.hash, store.adminCredential.salt);
        } else {
          sendJson(res, 400, { error: 'Admin passcode not set up yet.' });
          return;
        }
        if (!ok) {
          sendJson(res, 401, { error: 'Invalid admin passcode.' });
          return;
        }
        sendJson(res, 200, { token: signAdminToken() });
        return;
      }

      if (method === 'GET' && pathname === '/api/admin/overview') {
        if (!authenticateAdmin(req, res)) return;
        sendJson(res, 200, buildAdminOverview());
        return;
      }

      if (method === 'GET' && pathname === '/api/admin/gateway') {
        if (!authenticateAdmin(req, res)) return;
        if (expireAllStaleDeposits()) {
          saveStore(store);
        }
        sendJson(res, 200, buildAdminGatewayStatus());
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/gateway/scan') {
        if (!authenticateAdmin(req, res)) return;
        const lookupId =
          typeof body.transactionId === 'string' && body.transactionId.trim()
            ? body.transactionId.trim()
            : '';
        const shouldTestConnection = body.testConnection === true;

        let scannedCount = 0;
        let updatedCount = 0;
        let approvedDeposits = 0;
        let completedWithdrawals = 0;
        let failedOrExpired = 0;
        let errorsCount = 0;
        let connectionOk: boolean | undefined;
        let connectionMessage: string | undefined;
        let lookupResult: AdminGatewayLookupResult | undefined;

        if (lookupId) {
          if (!isPesaJetConfigured()) {
            sendJson(res, 503, {
              error: 'PESAJET_API_KEY is not configured in Settings -> Secrets.',
            });
            return;
          }
          try {
            const remote = await checkPesaJetTransaction(lookupId);
            scannedCount = 1;
            const outcome = resolvePesaJetOutcome({ status: remote.status });

            let matchedUser: StoredUser | undefined;
            let matchedTx: WalletTransaction | undefined;
            for (const candidate of store.users) {
              const list = store.transactions[candidate.id] || [];
              const found = list.find(
                (item) =>
                  (item.type === 'Deposit' || item.type === 'Withdrawal') &&
                  (item.gatewayTxId === remote.transactionId ||
                    item.gatewayTxId === lookupId ||
                    (remote.reference && item.reference === remote.reference))
              );
              if (found) {
                matchedUser = candidate;
                matchedTx = found;
                break;
              }
            }

            let reconciled = false;
            if (matchedUser && matchedTx) {
              if (matchedTx.type === 'Deposit') {
                if (outcome === 'COMPLETED') {
                  reconciled = finalizeDepositApproved(matchedUser, matchedTx, {
                    gatewayTxId: remote.transactionId,
                    gatewayReference: remote.providerReference,
                    gatewayStatus: remote.status,
                  });
                  if (reconciled) approvedDeposits += 1;
                } else if (outcome === 'FAILED') {
                  reconciled = finalizeDepositFailure(matchedTx, 'Failed', remote.failureReason, {
                    gatewayTxId: remote.transactionId,
                    gatewayReference: remote.providerReference,
                    gatewayStatus: remote.status,
                  });
                  if (reconciled) failedOrExpired += 1;
                } else if (outcome === 'EXPIRED') {
                  reconciled = finalizeDepositFailure(matchedTx, 'Expired', remote.failureReason, {
                    gatewayTxId: remote.transactionId,
                    gatewayReference: remote.providerReference,
                    gatewayStatus: remote.status,
                  });
                  if (reconciled) failedOrExpired += 1;
                }
              } else if (matchedTx.type === 'Withdrawal') {
                if (outcome === 'COMPLETED') {
                  reconciled = finalizeWithdrawCompleted(matchedTx, {
                    gatewayTxId: remote.transactionId,
                    gatewayReference: remote.providerReference,
                    gatewayStatus: remote.status,
                  });
                  if (reconciled) completedWithdrawals += 1;
                } else if (outcome === 'FAILED' || outcome === 'EXPIRED') {
                  reconciled = finalizeWithdrawFailed(matchedUser, matchedTx, remote.failureReason, {
                    gatewayTxId: remote.transactionId,
                    gatewayReference: remote.providerReference,
                    gatewayStatus: remote.status,
                  });
                  if (reconciled) failedOrExpired += 1;
                }
              }
              if (reconciled) {
                updatedCount = 1;
                saveStore(store);
              }
            }

            lookupResult = {
              transactionId: remote.transactionId,
              type: remote.type,
              status: remote.status,
              amount: remote.amount,
              currency: remote.currency,
              provider: remote.provider,
              phoneNumber: remote.phoneNumber,
              reference: remote.reference,
              providerReference: remote.providerReference,
              failureReason: remote.failureReason,
              matchedUserName: matchedUser?.fullName,
              matchedLocalStatus: matchedTx?.status,
              reconciled,
            };
          } catch (lookupErr) {
            sendJson(res, 400, {
              error:
                lookupErr instanceof Error
                  ? lookupErr.message
                  : 'Unable to look up transaction ID on PesaJet.',
            });
            return;
          }
        } else {
          if (shouldTestConnection || isPesaJetConfigured()) {
            const conn = await testPesaJetConnection();
            connectionOk = conn.ok;
            connectionMessage = conn.message;
          }

          if (isPesaJetConfigured()) {
            const targets: Array<{ user: StoredUser; tx: WalletTransaction }> = [];
            for (const u of store.users) {
              const list = store.transactions[u.id] || [];
              for (const tx of list) {
                if (
                  ((tx.type === 'Deposit' && tx.status === 'Pending') ||
                    (tx.type === 'Withdrawal' && tx.status === 'Processing')) &&
                  tx.gatewayTxId
                ) {
                  targets.push({ user: u, tx });
                }
              }
            }
            targets.sort(
              (a, b) => new Date(b.tx.createdAt).getTime() - new Date(a.tx.createdAt).getTime()
            );

            for (const { user: targetUser, tx: targetTx } of targets.slice(0, 40)) {
              if (!targetTx.gatewayTxId) continue;
              scannedCount += 1;
              try {
                const remote = await checkPesaJetTransaction(targetTx.gatewayTxId);
                const outcome = resolvePesaJetOutcome({ status: remote.status });
                let reconciled = false;

                if (targetTx.type === 'Deposit') {
                  if (outcome === 'COMPLETED') {
                    reconciled = finalizeDepositApproved(targetUser, targetTx, {
                      gatewayTxId: remote.transactionId,
                      gatewayReference: remote.providerReference,
                      gatewayStatus: remote.status,
                    });
                    if (reconciled) approvedDeposits += 1;
                  } else if (outcome === 'FAILED') {
                    reconciled = finalizeDepositFailure(targetTx, 'Failed', remote.failureReason, {
                      gatewayTxId: remote.transactionId,
                      gatewayReference: remote.providerReference,
                      gatewayStatus: remote.status,
                    });
                    if (reconciled) failedOrExpired += 1;
                  } else if (outcome === 'EXPIRED') {
                    reconciled = finalizeDepositFailure(targetTx, 'Expired', remote.failureReason, {
                      gatewayTxId: remote.transactionId,
                      gatewayReference: remote.providerReference,
                      gatewayStatus: remote.status,
                    });
                    if (reconciled) failedOrExpired += 1;
                  }
                } else if (targetTx.type === 'Withdrawal') {
                  if (outcome === 'COMPLETED') {
                    reconciled = finalizeWithdrawCompleted(targetTx, {
                      gatewayTxId: remote.transactionId,
                      gatewayReference: remote.providerReference,
                      gatewayStatus: remote.status,
                    });
                    if (reconciled) completedWithdrawals += 1;
                  } else if (outcome === 'FAILED' || outcome === 'EXPIRED') {
                    reconciled = finalizeWithdrawFailed(
                      targetUser,
                      targetTx,
                      remote.failureReason,
                      {
                        gatewayTxId: remote.transactionId,
                        gatewayReference: remote.providerReference,
                        gatewayStatus: remote.status,
                      }
                    );
                    if (reconciled) failedOrExpired += 1;
                  }
                }

                if (reconciled) {
                  updatedCount += 1;
                }
              } catch {
                errorsCount += 1;
              }
            }
          }

          if (expireAllStaleDeposits() || updatedCount > 0) {
            saveStore(store);
          }
        }

        const responsePayload: AdminGatewayScanResponse = {
          gateway: buildAdminGatewayStatus(),
          overview: buildAdminOverview(),
          scanSummary: {
            scannedCount,
            updatedCount,
            approvedDeposits,
            completedWithdrawals,
            failedOrExpired,
            errorsCount,
            connectionOk,
            connectionMessage,
            checkedAt: new Date().toISOString(),
          },
          lookupResult,
        };
        sendJson(res, 200, responsePayload);
        return;
      }

      const adminMilestoneMatch =
        method === 'POST'
          ? pathname.match(/^\/api\/admin\/referrals\/milestones\/([^/]+)\/claim$/)
          : null;
      if (adminMilestoneMatch) {
        if (!authenticateAdmin(req, res)) return;
        const milestoneId = decodeURIComponent(adminMilestoneMatch[1]);
        const milestone = TEAM_BONUS_MILESTONES.find((m) => m.id === milestoneId);
        if (!milestone) {
          sendJson(res, 404, { error: 'Selected Team Bonus milestone does not exist.' });
          return;
        }

        const adminAcc = ensureAdminAccount(store);
        if (adminAcc.claimedMilestones.includes(milestone.id)) {
          sendJson(res, 409, { error: `${milestone.title} prize has already been claimed.` });
          return;
        }

        const { teamInvestment } = computeTeamInvestmentForCode(adminAcc.referralCode, ADMIN_ACCOUNT_ID);
        if (teamInvestment < milestone.targetAmount) {
          sendJson(res, 400, {
            error: `${milestone.title} is locked. Team investment must reach ${milestone.targetAmount.toLocaleString('en-US')} UGX.`,
          });
          return;
        }

        const nowIso = new Date().toISOString();
        adminAcc.claimedMilestones.push(milestone.id);
        adminAcc.withdrawableWallet += milestone.rewardAmount;
        store.transactions[ADMIN_ACCOUNT_ID] = store.transactions[ADMIN_ACCOUNT_ID] || [];
        store.transactions[ADMIN_ACCOUNT_ID].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Team Bonus',
          amount: milestone.rewardAmount,
          walletAffected: 'Withdrawable Wallet',
          method: `${milestone.title} Reward`,
          reference: generateReference('TMB'),
          status: 'Completed',
          createdAt: nowIso,
          note: `${milestone.title} Admin Team Bonus claimed (Target ${milestone.targetAmount.toLocaleString('en-US')} UGX reached)`,
        });

        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }

      const adminGrantMatch =
        method === 'POST' ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/grant$/) : null;
      if (adminGrantMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminGrantMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: 'Investor account not found.' });
          return;
        }

        const { bonusAmount, planId, note } = body;
        const parsedBonus = bonusAmount ? Math.round(Number(bonusAmount)) : 0;
        const hasBonus = Number.isFinite(parsedBonus) && parsedBonus > 0;
        const plan =
          typeof planId === 'string' && planId.trim()
            ? GLOW_PRODUCT_PLANS.find((p) => p.id === planId.trim())
            : undefined;

        if (typeof planId === 'string' && planId.trim() && !plan) {
          sendJson(res, 404, { error: 'Selected VIP product plan not found.' });
          return;
        }
        if (!hasBonus && !plan) {
          sendJson(res, 400, { error: 'Enter a bonus amount or select a VIP product plan to grant.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const cleanNote = typeof note === 'string' && note.trim() ? note.trim() : undefined;
        store.transactions[investor.id] = store.transactions[investor.id] || [];

        if (hasBonus) {
          investor.bonusWallet += parsedBonus;
          store.transactions[investor.id].unshift({
            id: `tx_${crypto.randomBytes(5).toString('hex')}`,
            type: 'Admin Grant',
            amount: parsedBonus,
            walletAffected: 'Bonus Wallet',
            method: 'Admin Bonus Grant',
            reference: generateReference('ADM'),
            status: 'Completed',
            createdAt: nowIso,
            note: cleanNote || `Admin granted +${parsedBonus.toLocaleString('en-US')} UGX bonus`,
          });
        }

        if (plan) {
          const grantedPlan: ActiveProductPlan = {
            id: `plan_${crypto.randomBytes(5).toString('hex')}`,
            planId: plan.id,
            rank: plan.rank,
            productName: plan.productName,
            investAmount: plan.investAmount,
            dailyIncome: plan.dailyIncome,
            cycleDays: plan.cycleDays,
            daysClaimed: 0,
            totalEarned: 0,
            activatedAt: nowIso,
            lastClaimedAt: nowIso,
            status: 'Active',
          };
          store.activePlans[investor.id] = store.activePlans[investor.id] || [];
          store.activePlans[investor.id].unshift(grantedPlan);
          syncReferrerTeamCount(investor, 1);

          store.transactions[investor.id].unshift({
            id: `tx_${crypto.randomBytes(5).toString('hex')}`,
            type: 'Admin Grant',
            amount: plan.investAmount,
            walletAffected: 'Bonus Wallet',
            method: `VIP Grant · ${plan.productName}`,
            reference: generateReference('VIP'),
            status: 'Completed',
            createdAt: nowIso,
            note: cleanNote || `Admin activated VIP plan: ${plan.productName}`,
          });
        }

        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }

      const adminAdjustMatch =
        method === 'POST' ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/adjust$/) : null;
      if (adminAdjustMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminAdjustMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: 'Investor account not found.' });
          return;
        }

        const { direction, wallet, amount, note } = body;
        if (direction !== 'credit' && direction !== 'debit') {
          sendJson(res, 400, { error: 'Adjustment direction must be credit or debit.' });
          return;
        }
        if (wallet !== 'withdrawableWallet' && wallet !== 'bonusWallet') {
          sendJson(res, 400, { error: 'Select Withdrawable Wallet or Bonus Wallet.' });
          return;
        }
        const targetWallet: 'withdrawableWallet' | 'bonusWallet' = wallet;
        const rounded = Math.round(Number(amount));
        if (!Number.isFinite(rounded) || rounded <= 0) {
          sendJson(res, 400, { error: 'Enter a valid adjustment amount greater than 0.' });
          return;
        }
        if (direction === 'debit' && investor[targetWallet] < rounded) {
          sendJson(res, 400, {
            error: `Insufficient funds in ${targetWallet === 'bonusWallet' ? 'Bonus Wallet' : 'Withdrawable Wallet'} to debit ${rounded.toLocaleString('en-US')} UGX.`,
          });
          return;
        }

        investor[targetWallet] += direction === 'credit' ? rounded : -rounded;
        const walletLabel = targetWallet === 'bonusWallet' ? 'Bonus Wallet' : 'Withdrawable Wallet';
        const cleanNote = typeof note === 'string' && note.trim() ? note.trim() : undefined;

        store.transactions[investor.id] = store.transactions[investor.id] || [];
        store.transactions[investor.id].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Admin Adjustment',
          amount: direction === 'credit' ? rounded : -rounded,
          walletAffected: walletLabel,
          method: direction === 'credit' ? 'Admin Credit' : 'Admin Debit',
          reference: generateReference('ADJ'),
          status: 'Completed',
          createdAt: new Date().toISOString(),
          note:
            cleanNote ||
            `Admin ${direction === 'credit' ? 'credited' : 'debited'} ${rounded.toLocaleString('en-US')} UGX (${walletLabel})`,
        });

        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }

      const adminRestrictMatch =
        method === 'PATCH'
          ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/withdraw-restriction$/)
          : null;
      if (adminRestrictMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminRestrictMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: 'Investor account not found.' });
          return;
        }
        const { restricted } = body;
        investor.withdrawRestricted = Boolean(restricted);

        store.transactions[investor.id] = store.transactions[investor.id] || [];
        store.transactions[investor.id].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Admin Adjustment',
          amount: 0,
          walletAffected: 'Withdrawable Wallet',
          method: 'Withdrawal Policy',
          reference: generateReference('POL'),
          status: 'Completed',
          createdAt: new Date().toISOString(),
          note: investor.withdrawRestricted
            ? 'Account withdrawals restricted by Admin'
            : 'Account withdrawals re-enabled by Admin',
        });

        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }

      const adminBanMatch =
        method === 'PATCH' ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/ban$/) : null;
      if (adminBanMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminBanMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: 'Investor account not found.' });
          return;
        }
        const { banned } = body;
        investor.banned = Boolean(banned);

        store.transactions[investor.id] = store.transactions[investor.id] || [];
        store.transactions[investor.id].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Admin Adjustment',
          amount: 0,
          walletAffected: 'Withdrawable Wallet',
          method: 'Account Access',
          reference: generateReference('ACC'),
          status: 'Completed',
          createdAt: new Date().toISOString(),
          note: investor.banned
            ? 'Investor account banned by Admin'
            : 'Investor account unbanned by Admin',
        });

        if (investor.banned) {
          disconnectInvestorSockets(investor.id);
        }

        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }

      const adminDeleteInvestorMatch =
        method === 'DELETE' ? pathname.match(/^\/api\/admin\/investors\/([^/]+)$/) : null;
      if (adminDeleteInvestorMatch) {
        if (!authenticateAdmin(req, res)) return;
        const targetId = decodeURIComponent(adminDeleteInvestorMatch[1]);
        const idx = store.users.findIndex((u) => u.id === targetId);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Investor account not found.' });
          return;
        }

        store.users.splice(idx, 1);

        delete store.activePlans[targetId];
        delete store.transactions[targetId];
        delete store.team[targetId];
        delete store.tickets[targetId];
        if (store.chats) delete store.chats[targetId];
        if (store.chatLastReadByAdmin) delete store.chatLastReadByAdmin[targetId];
        if (store.chatLastReadByInvestor) delete store.chatLastReadByInvestor[targetId];

        disconnectInvestorSockets(targetId);
        saveStore(store);

        for (const sock of adminSockets) {
          sendWs(sock, { type: 'chat:admin:init', threads: buildAdminChatThreads() });
        }

        sendJson(res, 200, buildAdminOverview());
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/reset-website') {
        if (!authenticateAdmin(req, res)) return;
        const oldUsers = [...(store.users || [])];
        for (const u of oldUsers) {
          disconnectInvestorSockets(u.id);
        }

        const fresh = normalizeLoadedStore(createInitialStore());
        fresh.secret = process.env.SESSION_SECRET || store.secret || fresh.secret;
        if (store.adminCredential) {
          fresh.adminCredential = store.adminCredential;
        }
        ensureAdminAccount(fresh);
        applyStoreInPlace(fresh);
        saveStore(store);

        for (const sock of adminSockets) {
          sendWs(sock, { type: 'chat:admin:init', threads: buildAdminChatThreads() });
        }

        sendJson(res, 200, buildAdminOverview());
        return;
      }

      const adminDeletePlanMatch =
        method === 'DELETE'
          ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/plans\/([^/]+)$/)
          : null;
      if (adminDeletePlanMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminDeletePlanMatch[1]);
        const activePlanId = decodeURIComponent(adminDeletePlanMatch[2]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: 'Investor account not found.' });
          return;
        }
        const plans = store.activePlans[investor.id] || [];
        const idx = plans.findIndex((p) => p.id === activePlanId);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Active product plan not found on investor account.' });
          return;
        }

        const [removed] = plans.splice(idx, 1);
        syncReferrerTeamCount(investor, -1);

        store.transactions[investor.id] = store.transactions[investor.id] || [];
        store.transactions[investor.id].unshift({
          id: `tx_${crypto.randomBytes(5).toString('hex')}`,
          type: 'Admin Adjustment',
          amount: 0,
          walletAffected: 'Withdrawable Wallet',
          method: 'Plan Removed',
          reference: generateReference('RMV'),
          status: 'Completed',
          createdAt: new Date().toISOString(),
          note: `Admin removed product plan: ${removed.productName}`,
        });

        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }

      if (method === 'POST' && pathname === '/api/support/tickets') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { topic, subject, message } = body;
        if (typeof topic !== 'string' || !topic.trim()) {
          sendJson(res, 400, { error: 'Please choose a support topic.' });
          return;
        }
        if (typeof subject !== 'string' || subject.trim().length < 3) {
          sendJson(res, 400, { error: 'Please enter a brief subject.' });
          return;
        }
        if (typeof message !== 'string' || message.trim().length < 8) {
          sendJson(res, 400, { error: 'Please describe your inquiry (at least 8 characters).' });
          return;
        }

        const ticket: SupportTicket = {
          id: `tkt_${crypto.randomBytes(4).toString('hex')}`,
          topic: topic.trim(),
          subject: subject.trim(),
          message: message.trim(),
          status: 'Open',
          createdAt: new Date().toISOString(),
          reply:
            'Your ticket has been received by the GLOW UGANDA Support Desk. Average response time is under 2 hours (9am - 9pm).',
        };

        store.tickets[user.id] = store.tickets[user.id] || [];
        store.tickets[user.id].unshift(ticket);
        saveStore(store);
        sendJson(res, 201, buildDashboard(user));
        return;
      }

      // Investor REST chat endpoints
      if (method === 'GET' && pathname === '/api/chat') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        sendJson(res, 200, getInvestorChatState(user.id));
        return;
      }

      if (method === 'POST' && pathname === '/api/chat') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { text, clientMessageId } = body;
        if (typeof text !== 'string' || !text.trim() || text.trim().length > 1500) {
          sendJson(res, 400, { error: 'Enter a message between 1 and 1,500 characters.' });
          return;
        }
        const cleanClientId =
          typeof clientMessageId === 'string' && clientMessageId.trim().length > 0
            ? clientMessageId.trim().slice(0, 80)
            : undefined;
        const message = appendAndBroadcastChatMessage({
          userId: user.id,
          senderRole: 'investor',
          senderName: user.fullName,
          text: text.trim(),
          clientMessageId: cleanClientId,
        });
        sendJson(res, 201, { message, state: getInvestorChatState(user.id) });
        return;
      }

      if (method === 'POST' && pathname === '/api/chat/read') {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
        store.chatLastReadByInvestor[user.id] = new Date().toISOString();
        saveStore(store);
        sendJson(res, 200, getInvestorChatState(user.id));
        return;
      }

      // Admin REST chat endpoints
      if (method === 'GET' && pathname === '/api/admin/chats') {
        if (!authenticateAdmin(req, res)) return;
        sendJson(res, 200, { threads: buildAdminChatThreads() });
        return;
      }

      const adminChatReadMatch =
        method === 'POST' ? pathname.match(/^\/api\/admin\/chats\/([^/]+)\/read$/) : null;
      if (adminChatReadMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminChatReadMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: 'Investor account not found.' });
          return;
        }
        store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
        store.chatLastReadByAdmin[investor.id] = new Date().toISOString();
        saveStore(store);
        for (const sock of adminSockets) {
          sendWs(sock, { type: 'chat:read', userId: investor.id, by: 'admin' });
        }
        sendJson(res, 200, { threads: buildAdminChatThreads() });
        return;
      }

      const adminChatSendMatch =
        method === 'POST' ? pathname.match(/^\/api\/admin\/chats\/([^/]+)$/) : null;
      if (adminChatSendMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminChatSendMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: 'Investor account not found.' });
          return;
        }
        const { text, clientMessageId } = body;
        if (typeof text !== 'string' || !text.trim() || text.trim().length > 1500) {
          sendJson(res, 400, { error: 'Enter a reply between 1 and 1,500 characters.' });
          return;
        }
        const cleanClientId =
          typeof clientMessageId === 'string' && clientMessageId.trim().length > 0
            ? clientMessageId.trim().slice(0, 80)
            : undefined;
        const message = appendAndBroadcastChatMessage({
          userId: investor.id,
          senderRole: 'admin',
          senderName: 'GLOW UGANDA Admin',
          text: text.trim(),
          clientMessageId: cleanClientId,
        });
        sendJson(res, 201, { message, threads: buildAdminChatThreads() });
        return;
      }

      sendJson(res, 404, { error: 'API route not found.' });
    } catch (err) {
      console.error('API request error:', err);
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message =
        err instanceof Error && err.message ? err.message : 'Internal server error.';
      sendJson(res, status >= 400 && status < 600 ? status : 500, { error: message });
    }
  };

  const handleRequest = async (
    req: IncomingMessage & { body?: unknown; rawBody?: string },
    res: ServerResponse
  ): Promise<void> => {
    const method = (req.method || 'GET').toUpperCase();
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const rewrittenPath = parsedUrl.searchParams.get('__path');
    const pathname = rewrittenPath
      ? rewrittenPath.startsWith('/')
        ? rewrittenPath.split('?')[0]
        : `/${rewrittenPath.split('?')[0]}`
      : parsedUrl.pathname;

    if (method === 'GET' && (pathname === '/api/health' || pathname === '/api/index')) {
      sendJson(res, 200, { ok: true });
      return;
    }

    activeHttpRequestDepth += 1;
    let ended = false;
    let bufferedEnd: unknown;
    const interceptedRes = new Proxy(res, {
      get(target, prop) {
        if (prop === 'headersSent') {
          return ended || target.headersSent;
        }
        if (prop === 'end') {
          return (chunk?: unknown) => {
            ended = true;
            if (chunk !== undefined) bufferedEnd = chunk;
            return target;
          };
        }
        const val = Reflect.get(target, prop, target);
        return typeof val === 'function' ? val.bind(target) : val;
      },
      set(target, prop, value) {
        return Reflect.set(target, prop, value, target);
      },
    });

    try {
      await ensureRemoteStoreSynced();
      syncBackgroundTasks();
      await dispatchRequest(req, interceptedRes, method, pathname);
    } catch (err) {
      console.error('API storage/request error:', err);
      if (!interceptedRes.headersSent) {
        sendJson(interceptedRes, 500, {
          error: 'Unable to sync account storage right now. Please try again.',
        });
      }
    } finally {
      if (upstashDirty && isUpstashConfigured()) {
        upstashDirty = false;
        try {
          await queueUpstashFlush(store);
        } catch (flushErr) {
          console.error('Failed to flush store to Upstash Redis:', flushErr);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            bufferedEnd = JSON.stringify({
              error: 'Unable to save changes to persistent storage. Please try again.',
            });
            ended = true;
          }
        }
      }
      activeHttpRequestDepth = Math.max(0, activeHttpRequestDepth - 1);
      if (ended && !res.headersSent) {
        res.end(bufferedEnd);
      }
    }
  };

  return {
    handleRequest,
    syncBackgroundTasks,
    sendWs,
    getInvestorChatState,
    buildAdminChatThreads,
    appendAndBroadcastChatMessage,
  };
}
