import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { GLOW_FUNDING_RULES, GLOW_PRODUCT_PLANS, TEAM_BONUS_MILESTONES } from './src/data/glowPlans';
import type {
  ActiveProductPlan,
  AdminChatThread,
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
} from './src/types/glow';
import {
  initiateGatewayDeposit,
  initiateGatewayWithdraw,
  verifyGatewayDeposit,
  verifyGatewayWebhookRequest,
  verifyGatewayWithdraw,
} from './server/paymentGateway';

interface StoredUser extends GlowUserProfile {
  passwordHash: string;
  passwordSalt: string;
}

interface AdminAccountStore {
  referralCode: string;
  withdrawableWallet: number;
  claimedMilestones: string[];
}

interface StoreSchema {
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
const BUNDLED_STORE_PATH = path.resolve(process.cwd(), '.data', 'glow-uganda-store.json');
const DATA_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'glow-uganda-data')
  : path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'glow-uganda-store.json');
const PORT = Number(process.env.PORT || 3000);
const COOKIE_NAME = 'glow_uganda_session';

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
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
  const demoId = 'user_glow_uganda_demo';
  const demoPassword = hashPassword('glowdemo');
  const now = Date.now();
  const oneDayAgo = new Date(now - 26 * 60 * 60 * 1000).toISOString();
  const threeDaysAgo = new Date(now - 74 * 60 * 60 * 1000).toISOString();
  const fiveDaysAgo = new Date(now - 120 * 60 * 60 * 1000).toISOString();

  const demoUser: StoredUser = {
    id: demoId,
    fullName: 'Samuel Okello',
    email: 'samuel.okello@example.com',
    countryCode: '+256',
    phone: '772104820',
    referralCode: 'GLW842',
    referredBy: null,
    bonusWallet: GLOW_FUNDING_RULES.welcomeBonus + GLOW_FUNDING_RULES.dailyCheckInBonus,
    withdrawableWallet: 24300,
    boundWithdrawAccount: {
      method: 'MTN Mobile Money',
      accountNumber: '0772104820',
      accountName: 'Samuel Okello',
      boundAt: fiveDaysAgo,
    },
    lastCheckInAt: oneDayAgo,
    createdAt: fiveDaysAgo,
    passwordHash: demoPassword.hash,
    passwordSalt: demoPassword.salt,
  };

  const usedCodes = new Set<string>([demoUser.referralCode]);

  return {
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    adminAccount: {
      referralCode: generateReferralCode(usedCodes),
      withdrawableWallet: 0,
      claimedMilestones: [],
    },
    users: [demoUser],
    activePlans: {
      [demoId]: [
        {
          id: 'plan_demo_1',
          planId: 'glow-radiance-bar-soap',
          rank: 1,
          productName: 'GLOW Radiance Bar Soap',
          investAmount: 15000,
          dailyIncome: 3000,
          cycleDays: 60,
          daysClaimed: 2,
          totalEarned: 6000,
          activatedAt: threeDaysAgo,
          lastClaimedAt: oneDayAgo,
          status: 'Active',
        },
        {
          id: 'plan_demo_2',
          planId: 'glow-vitamin-c-serum',
          rank: 2,
          productName: 'GLOW Vitamin C Serum',
          investAmount: 30000,
          dailyIncome: 6000,
          cycleDays: 60,
          daysClaimed: 1,
          totalEarned: 6000,
          activatedAt: threeDaysAgo,
          lastClaimedAt: oneDayAgo,
          status: 'Active',
        },
      ],
    },
    transactions: {
      [demoId]: [
        {
          id: 'tx_ug_1',
          type: 'Welcome Bonus',
          amount: 2000,
          walletAffected: 'Bonus Wallet',
          method: 'GLOW UGANDA Welcome',
          reference: 'GLW-REG2000',
          status: 'Completed',
          createdAt: fiveDaysAgo,
          note: 'Welcome Bonus (2,000 UGX)',
        },
        {
          id: 'tx_ug_2',
          type: 'Deposit',
          amount: 50000,
          walletAffected: 'Withdrawable Wallet',
          method: 'MTN Mobile Money',
          reference: 'DEP-84A219',
          status: 'Completed',
          createdAt: threeDaysAgo,
          note: 'Verified deposit via MTN Mobile Money',
        },
        {
          id: 'tx_ug_3',
          type: 'Product Activation',
          amount: -45000,
          walletAffected: 'Withdrawable Wallet',
          method: 'GLOW Radiance Bar Soap & Vitamin C Serum',
          reference: 'PRD-102938',
          status: 'Completed',
          createdAt: threeDaysAgo,
          note: 'Activated GLOW Radiance Bar Soap (15,000) & Vitamin C Serum (30,000)',
        },
        {
          id: 'tx_ug_4',
          type: 'Daily Income',
          amount: 9000,
          walletAffected: 'Withdrawable Wallet',
          method: '60-Day Product Cycle',
          reference: 'INC-29C410',
          status: 'Completed',
          createdAt: oneDayAgo,
          note: 'Daily product income credited',
        },
        {
          id: 'tx_ug_5',
          type: 'Daily Check-in',
          amount: 200,
          walletAffected: 'Bonus Wallet',
          method: 'GLOW UGANDA Check-in',
          reference: 'CHK-501A88',
          status: 'Completed',
          createdAt: oneDayAgo,
          note: 'Daily check-in reward (+200 UGX · Withdrawable after deposit)',
        },
        {
          id: 'tx_ug_6',
          type: 'Referral Bonus',
          amount: 6000,
          walletAffected: 'Withdrawable Wallet',
          method: 'Level 1 (20%)',
          reference: 'REF-901E22',
          status: 'Completed',
          createdAt: oneDayAgo,
          note: '20% commission from Grace Namukasa (GLOW Vitamin C Serum)',
        },
      ],
    },
    team: {
      [demoId]: [
        {
          id: 'team_1',
          fullName: 'Grace Namukasa',
          phoneMasked: '+256 704•••118',
          tier: 1,
          joinedAt: threeDaysAgo,
          activePlansCount: 1,
          commissionEarned: 6000,
        },
        {
          id: 'team_2',
          fullName: 'Daniel Kiggundu',
          phoneMasked: '+256 782•••904',
          tier: 2,
          joinedAt: oneDayAgo,
          activePlansCount: 1,
          commissionEarned: 600,
        },
      ],
    },
    tickets: {
      [demoId]: [
        {
          id: 'tkt_ug_1',
          topic: 'Withdrawals',
          subject: 'Withdrawal schedule & 15% fee',
          message: 'Please confirm daily withdrawal hours and processing fee.',
          status: 'Resolved',
          createdAt: threeDaysAgo,
          reply:
            'GLOW UGANDA withdrawals are available daily from 9am - 9pm starting at 3,000 UGX with a 15% withdrawal fee.',
        },
      ],
    },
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

function loadStore(): StoreSchema {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    if (process.env.VERCEL && fs.existsSync(BUNDLED_STORE_PATH)) {
      try {
        const bundledRaw = fs.readFileSync(BUNDLED_STORE_PATH, 'utf8');
        const bundled = JSON.parse(bundledRaw) as StoreSchema;
        bundled.chats = bundled.chats || {};
        bundled.chatLastReadByAdmin = bundled.chatLastReadByAdmin || {};
        bundled.chatLastReadByInvestor = bundled.chatLastReadByInvestor || {};
        ensureAdminAccount(bundled);
        if (process.env.SESSION_SECRET) {
          bundled.secret = process.env.SESSION_SECRET;
        }
        fs.writeFileSync(STORE_PATH, JSON.stringify(bundled, null, 2), 'utf8');
        return bundled;
      } catch {
        // Fall through to default store creation
      }
    }
    const initial = createInitialStore();
    initial.chats = {};
    initial.chatLastReadByAdmin = {};
    initial.chatLastReadByInvestor = {};
    ensureAdminAccount(initial);
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoreSchema;
    parsed.chats = parsed.chats || {};
    parsed.chatLastReadByAdmin = parsed.chatLastReadByAdmin || {};
    parsed.chatLastReadByInvestor = parsed.chatLastReadByInvestor || {};
    const hadAdminAccount = Boolean(parsed.adminAccount?.referralCode);
    ensureAdminAccount(parsed);
    const demoUser = parsed.users?.find((u) => u.id === 'user_glow_uganda_demo');
    if (demoUser && !demoUser.boundWithdrawAccount) {
      demoUser.boundWithdrawAccount = {
        method: 'MTN Mobile Money',
        accountNumber: '0772104820',
        accountName: demoUser.fullName,
        boundAt: demoUser.createdAt || new Date().toISOString(),
      };
    }
    if (!hadAdminAccount) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(parsed, null, 2), 'utf8');
    }
    return parsed;
  } catch {
    const initial = createInitialStore();
    initial.chats = {};
    initial.chatLastReadByAdmin = {};
    initial.chatLastReadByInvestor = {};
    ensureAdminAccount(initial);
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

function saveStore(store: StoreSchema): void {
  ensureDataDir();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

let store = loadStore();

const DAILY_CYCLE_MS = 24 * 60 * 60 * 1000;
const DEPOSIT_EXPIRY_MS = 5 * 60 * 1000;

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
      tx.gatewayStatus = 'EXPIRED';
      tx.note = `Deposit request expired after 5 minutes without PIN approval (${tx.phoneNumber || tx.method})`;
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
    if (elapsedMs < DAILY_CYCLE_MS) continue;

    const remainingDays = plan.cycleDays - plan.daysClaimed;
    const dueDays = Math.min(remainingDays, Math.floor(elapsedMs / DAILY_CYCLE_MS));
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
        note: `Automatic 24h income from ${plan.productName} credited (Day ${plan.daysClaimed}/${plan.cycleDays})`,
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

if (settleAllUsersDailyIncome()) {
  saveStore(store);
}

function signToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', store.secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', store.secret).update(payload).digest('base64url');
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
  const payload = Buffer.from(JSON.stringify({ role: 'admin', iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', store.secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', store.secret).update(payload).digest('base64url');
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

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  if (!bearer || !verifyAdminToken(bearer)) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      result[k] = decodeURIComponent(v);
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

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req);
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const token = bearer || cookies[COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const userId = verifyToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }
  const user = store.users.find((u) => u.id === userId);
  if (!user) {
    res.clearCookie(COOKIE_NAME, { path: '/' });
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (user.banned) {
    res.clearCookie(COOKIE_NAME, { path: '/' });
    res.status(403).json({ error: 'This account has been banned by GLOW UGANDA Admin.' });
    return;
  }
  req.currentUser = user;
  next();
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(isHttps),
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function createApiApp(options?: {
  investorSockets?: Map<string, Set<WebSocket>>;
  adminSockets?: Set<WebSocket>;
}) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );

  const investorSockets = options?.investorSockets ?? new Map<string, Set<WebSocket>>();
  const adminSockets = options?.adminSockets ?? new Set<WebSocket>();

  const sendWs = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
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

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Register account: 2,000 UGX Welcome Bonus
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { fullName, email, countryCode, phone, password, confirmPassword, referralCode } =
      req.body ?? {};
    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (typeof countryCode !== 'string' || !countryCode.startsWith('+')) {
      res.status(400).json({ error: 'Please select a valid country code.' });
      return;
    }
    if (typeof phone !== 'string' || normalizePhone(phone).length < 7) {
      res.status(400).json({ error: 'Please enter a valid phone number.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (confirmPassword !== undefined && confirmPassword !== password) {
      res.status(400).json({ error: 'Passwords do not match. Please enter the same password.' });
      return;
    }
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Recovery email format is invalid.' });
      return;
    }

    const cleanPhone = normalizePhone(phone);
    const existing = store.users.find(
      (u) => u.countryCode === countryCode && u.phone === cleanPhone
    );
    if (existing) {
      res.status(409).json({ error: 'An account with this phone number already exists.' });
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
      fullName: fullName.trim(),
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
        note: 'Welcome Bonus (2,000 UGX)',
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
    res.status(201).json({ ...buildDashboard(newUser), token });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { countryCode, phone, password } = req.body ?? {};
    if (typeof countryCode !== 'string' || typeof phone !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Phone number and password are required.' });
      return;
    }
    const cleanPhone = normalizePhone(phone);
    const user = store.users.find(
      (u) => u.countryCode === countryCode && u.phone === cleanPhone
    );
    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid phone number or password.' });
      return;
    }
    if (user.banned) {
      res.status(403).json({ error: 'This account has been banned by GLOW UGANDA Admin.' });
      return;
    }
    const token = signToken(user.id);
    setSessionCookie(req, res, token);
    res.json({ ...buildDashboard(user), token });
  });

  app.post('/api/auth/demo', (req: Request, res: Response) => {
    const demoUser = store.users.find((u) => u.id === 'user_glow_uganda_demo');
    if (!demoUser) {
      res.status(404).json({ error: 'Demo account unavailable.' });
      return;
    }
    if (demoUser.banned) {
      res.status(403).json({ error: 'This account has been banned by GLOW UGANDA Admin.' });
      return;
    }
    const token = signToken(demoUser.id);
    setSessionCookie(req, res, token);
    res.json({ ...buildDashboard(demoUser), token });
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    res.clearCookie(COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json(buildDashboard(req.currentUser!));
  });

  // Daily Check-in Bonus: +200 UGX once a day, resets after 24h (Bonus Wallet — withdrawable after successful deposit)
  app.post('/api/checkin', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    const cycleMs = 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    if (user.lastCheckInAt) {
      const lastMs = new Date(user.lastCheckInAt).getTime();
      const elapsed = nowMs - lastMs;
      const sameDay = getUgandaDayKey(lastMs) === getUgandaDayKey(nowMs);
      if (elapsed < cycleMs || sameDay) {
        const hrsLeft = Math.max(1, Math.ceil((cycleMs - elapsed) / (60 * 60 * 1000)));
        res.status(400).json({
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
    res.json(buildDashboard(user));
  });

  app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    const { fullName, email } = req.body ?? {};
    if (typeof fullName === 'string' && fullName.trim().length >= 2) {
      user.fullName = fullName.trim();
    }
    if (typeof email === 'string') {
      const trimmed = email.trim();
      if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        res.status(400).json({ error: 'Invalid email format.' });
        return;
      }
      user.email = trimmed;
    }
    saveStore(store);
    res.json(buildDashboard(user));
  });

  app.post('/api/profile/bind-withdraw', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    if (user.boundWithdrawAccount) {
      res.status(409).json({
        error: 'Your withdrawal account is already bonded and can only be bound once.',
      });
      return;
    }
    const { method, accountNumber, accountName } = req.body ?? {};
    const allowedMethods: WithdrawPayoutMethod[] = [
      'MTN Mobile Money',
      'Airtel Money',
      'Bank Account',
    ];
    if (typeof method !== 'string' || !allowedMethods.includes(method as WithdrawPayoutMethod)) {
      res.status(400).json({ error: 'Select a valid withdrawal channel.' });
      return;
    }
    const cleanNumber = typeof accountNumber === 'string' ? accountNumber.trim() : '';
    if (cleanNumber.length < 6 || cleanNumber.length > 32) {
      res.status(400).json({ error: 'Enter a valid mobile money or bank account number.' });
      return;
    }
    if (method !== 'Bank Account' && cleanNumber.replace(/\D/g, '').length < 9) {
      res.status(400).json({ error: 'Enter a valid mobile money phone number (at least 9 digits).' });
      return;
    }
    const cleanName = typeof accountName === 'string' ? accountName.trim() : '';
    if (cleanName.length < 2 || cleanName.length > 80) {
      res.status(400).json({ error: 'Enter the registered account holder name.' });
      return;
    }

    user.boundWithdrawAccount = {
      method: method as WithdrawPayoutMethod,
      accountNumber: cleanNumber,
      accountName: cleanName,
      boundAt: new Date().toISOString(),
    };
    saveStore(store);
    res.json(buildDashboard(user));
  });

  // Deposit: Minimum 15,000 UGX — initiated with payment gateway, confirmed only after PIN confirmation
  app.post('/api/wallet/deposit', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    const { amount, method, phoneNumber, fullName, collectionEmail, accountRef } = req.body ?? {};
    const numAmount = Number(amount);
    if (
      !Number.isFinite(numAmount) ||
      numAmount < GLOW_FUNDING_RULES.minDeposit ||
      numAmount > 50000000
    ) {
      res.status(400).json({
        error: `Minimum deposit is ${GLOW_FUNDING_RULES.minDeposit.toLocaleString('en-US')} UGX (max 50,000,000 UGX).`,
      });
      return;
    }

    const rawPhone = String(phoneNumber ?? accountRef ?? '').trim();
    const digitsOnly = rawPhone.replace(/\D/g, '');
    if (digitsOnly.length < 9 || digitsOnly.length > 13) {
      res.status(400).json({ error: 'Enter a valid Uganda mobile money number (e.g. 0772104820).' });
      return;
    }

    const normalizedLocal = digitsOnly.startsWith('256')
      ? `0${digitsOnly.slice(3)}`
      : digitsOnly.startsWith('0')
        ? digitsOnly
        : `0${digitsOnly}`;

    let resolvedMethod: 'MTN MoMo' | 'Airtel Money' =
      method === 'Airtel Money' ? 'Airtel Money' : 'MTN MoMo';
    if (/^0(77|78|76|39)/.test(normalizedLocal)) {
      resolvedMethod = 'MTN MoMo';
    } else if (/^0(70|75|74|20)/.test(normalizedLocal)) {
      resolvedMethod = 'Airtel Money';
    } else if (method !== 'MTN MoMo' && method !== 'Airtel Money') {
      res.status(400).json({ error: 'Select MTN MoMo or Airtel Money.' });
      return;
    }

    const cleanName = typeof fullName === 'string' && fullName.trim().length >= 2
      ? fullName.trim()
      : user.fullName;

    const cleanEmail =
      typeof collectionEmail === 'string' && collectionEmail.trim().length > 0
        ? collectionEmail.trim()
        : user.email || undefined;

    const rounded = Math.round(numAmount);
    const nowMs = Date.now();
    const createdAtIso = new Date(nowMs).toISOString();
    const expiresAtIso = new Date(nowMs + DEPOSIT_EXPIRY_MS).toISOString();
    const txId = `tx_${crypto.randomBytes(5).toString('hex')}`;
    const tx: WalletTransaction = {
      id: txId,
      type: 'Deposit',
      amount: rounded,
      walletAffected: 'Withdrawable Wallet',
      method: resolvedMethod,
      reference: generateReference('DEP'),
      status: 'Pending',
      createdAt: createdAtIso,
      expiresAt: expiresAtIso,
      note: `Awaiting ${resolvedMethod} PIN confirmation via payment gateway on ${normalizedLocal} (${cleanName}) · Expires in 5 mins`,
      phoneNumber: normalizedLocal,
      accountName: cleanName,
      collectionEmail: cleanEmail,
      gatewayStatus: 'PENDING_PIN',
    };

    const gw = await initiateGatewayDeposit({
      tx,
      email: cleanEmail,
      phoneNumber: normalizedLocal,
      fullName: cleanName,
    });
    if (gw.configured && !gw.accepted) {
      res.status(400).json({ error: gw.message });
      return;
    }

    tx.gatewayProvider = gw.provider;
    if (gw.gatewayTxId) {
      tx.gatewayTxId = gw.gatewayTxId;
    }

    store.transactions[user.id] = store.transactions[user.id] || [];
    store.transactions[user.id].unshift(tx);

    saveStore(store);
    res.json({ ...buildDashboard(user), pendingRequestId: txId, gatewayMessage: gw.message });
  });

  // Check payment gateway confirmation status for a Pending Deposit (credits only after gateway confirms PIN within 5 mins)
  app.post('/api/wallet/deposit/:txId/check', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    if (expireStaleDepositsForUser(user.id)) {
      saveStore(store);
    }
    const { txId } = req.params;
    const list = store.transactions[user.id] || [];
    const tx = list.find((item) => item.id === txId && item.type === 'Deposit');
    if (!tx) {
      res.status(404).json({ error: 'Deposit request not found.' });
      return;
    }

    if (tx.status === 'Approved' || tx.status === 'Completed') {
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: true,
        gatewayMessage: 'Deposit already confirmed by payment gateway.',
      });
      return;
    }

    if (tx.status === 'Expired') {
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: false,
        gatewayMessage:
          'This deposit request expired after 5 minutes without approval. Please start a new deposit.',
      });
      return;
    }

    if (tx.status === 'Failed') {
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: false,
        gatewayMessage: 'Payment gateway reported this deposit failed or expired.',
      });
      return;
    }

    const check = await verifyGatewayDeposit(tx);
    if (check.gatewayTxId) {
      tx.gatewayTxId = check.gatewayTxId;
    }
    tx.gatewayProvider = check.provider;

    if (check.outcome === 'confirmed') {
      tx.status = 'Approved';
      tx.gatewayStatus = 'PIN_CONFIRMED';
      tx.note = `Confirmed by ${check.provider} after ${tx.method} PIN approval (${tx.phoneNumber || user.phone})`;
      user.withdrawableWallet += tx.amount;
      saveStore(store);
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: true,
        gatewayMessage: check.message,
      });
      return;
    }

    if (check.outcome === 'failed') {
      tx.status = 'Failed';
      tx.gatewayStatus = 'FAILED';
      tx.note = `${tx.method} PIN confirmation failed or expired via ${check.provider}`;
      saveStore(store);
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: false,
        gatewayMessage: check.message,
      });
      return;
    }

    saveStore(store);
    res.json({
      ...buildDashboard(user),
      gatewayConfirmed: false,
      gatewayMessage: check.message,
    });
  });

  // Withdraw: Initiates payout via payment gateway; confirmed only after gateway settlement
  app.post('/api/wallet/withdraw', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    if (user.withdrawRestricted) {
      res.status(403).json({
        error: 'Withdrawals are currently restricted on your account. Please contact GLOW UGANDA Support Desk.',
      });
      return;
    }
    if (!hasVipPlan(user.id)) {
      res.status(403).json({
        error:
          'Withdrawals are active only after having a VIP product plan. Activate a GLOW UGANDA product plan to unlock withdrawals.',
      });
      return;
    }
    const { amount, method } = req.body ?? {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < GLOW_FUNDING_RULES.minWithdrawal) {
      res.status(400).json({
        error: `Minimum withdrawal is ${GLOW_FUNDING_RULES.minWithdrawal.toLocaleString('en-US')} UGX.`,
      });
      return;
    }
    if (numAmount > 10000000) {
      res.status(400).json({ error: 'Single withdrawal limit is 10,000,000 UGX.' });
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
        res.status(400).json({
          error:
            'Welcome bonus and daily check-in credits can only be withdrawn after a successful deposit and VIP activation.',
        });
        return;
      }
      res.status(400).json({
        error: bonusUnlocked
          ? 'Insufficient withdrawable balance across your Main Wallet and unlocked Bonus Wallet.'
          : 'Insufficient Main Wallet balance. Welcome bonus and daily check-in credits unlock after a successful deposit.',
      });
      return;
    }
    if (!user.boundWithdrawAccount) {
      res.status(400).json({
        error: 'Please bond your withdrawal account on the Mine page before requesting a payout.',
      });
      return;
    }

    const bondedMethod = user.boundWithdrawAccount.method;
    const bondedDestination = `${user.boundWithdrawAccount.accountNumber} (${user.boundWithdrawAccount.accountName})`;
    if (typeof method === 'string' && method !== bondedMethod) {
      res.status(400).json({
        error: 'Withdrawal channel must match your bonded account in Mine.',
      });
      return;
    }

    const fee = Math.round(rounded * (GLOW_FUNDING_RULES.withdrawalFeePercent / 100));
    const netAmount = rounded - fee;

    // Hold unlocked Bonus/Check-in balance first, then Main Withdrawable Wallet until gateway confirms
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
    const tx: WalletTransaction = {
      id: txId,
      type: 'Withdrawal',
      amount: -rounded,
      fee,
      netAmount,
      walletAffected: walletLabel,
      method: bondedMethod,
      reference: generateReference('WDR'),
      status: 'Processing',
      createdAt: new Date().toISOString(),
      note: `Payout to ${bondedDestination} · 15% fee (${fee.toLocaleString('en-US')} UGX) · Net ${netAmount.toLocaleString('en-US')} UGX · Awaiting gateway confirmation`,
      gatewayStatus: 'PENDING_GATEWAY',
      bonusDeducted,
      mainDeducted,
    };

    const gw = await initiateGatewayWithdraw({
      tx,
      bondedAccount: user.boundWithdrawAccount,
    });
    if (gw.configured && !gw.accepted) {
      // Refund held wallets immediately if gateway rejects initiation
      user.bonusWallet += bonusDeducted;
      user.withdrawableWallet += mainDeducted;
      res.status(400).json({ error: gw.message });
      return;
    }

    tx.gatewayProvider = gw.provider;
    if (gw.gatewayTxId) {
      tx.gatewayTxId = gw.gatewayTxId;
    }

    store.transactions[user.id] = store.transactions[user.id] || [];
    store.transactions[user.id].unshift(tx);

    saveStore(store);
    res.json({ ...buildDashboard(user), pendingRequestId: txId, gatewayMessage: gw.message });
  });

  // Check payment gateway confirmation status for a Processing Withdrawal
  app.post('/api/wallet/withdraw/:txId/check', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    const { txId } = req.params;
    const list = store.transactions[user.id] || [];
    const tx = list.find((item) => item.id === txId && item.type === 'Withdrawal');
    if (!tx) {
      res.status(404).json({ error: 'Withdrawal request not found.' });
      return;
    }

    if (tx.status === 'Completed' || tx.status === 'Approved') {
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: true,
        gatewayMessage: 'Withdrawal already confirmed by payment gateway.',
      });
      return;
    }

    if (tx.status === 'Failed') {
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: false,
        gatewayMessage: 'Payment gateway reported this payout failed; funds were returned.',
      });
      return;
    }

    const check = await verifyGatewayWithdraw(tx);
    tx.gatewayProvider = check.provider;
    if (check.gatewayTxId) {
      tx.gatewayTxId = check.gatewayTxId;
    }

    if (check.outcome === 'confirmed') {
      tx.status = 'Completed';
      tx.gatewayStatus = 'CONFIRMED';
      tx.note = `${tx.note.replace(' · Awaiting gateway confirmation', '')} · Confirmed by ${check.provider}`;
      saveStore(store);
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: true,
        gatewayMessage: check.message,
      });
      return;
    }

    if (check.outcome === 'failed') {
      tx.status = 'Failed';
      tx.gatewayStatus = 'FAILED';
      user.bonusWallet += tx.bonusDeducted ?? 0;
      user.withdrawableWallet += tx.mainDeducted ?? 0;
      tx.note = `Payout failed via ${check.provider} · Funds returned to wallet`;
      saveStore(store);
      res.json({
        ...buildDashboard(user),
        gatewayConfirmed: false,
        gatewayMessage: check.message,
      });
      return;
    }

    saveStore(store);
    res.json({
      ...buildDashboard(user),
      gatewayConfirmed: false,
      gatewayMessage: check.message,
    });
  });

  // Signed Payment Gateway Webhook for asynchronous Deposit PIN & Withdrawal settlement confirmations
  app.post('/api/payments/gateway/webhook', async (req: Request, res: Response) => {
    const rawBody = (req as Request & { rawBody?: string }).rawBody || JSON.stringify(req.body ?? {});
    const sigCheck = verifyGatewayWebhookRequest({
      headers: req.headers,
      rawBody,
    });

    if (!sigCheck.configured) {
      res.status(503).json({ error: 'Payment gateway webhook secret is not configured.' });
      return;
    }
    if (!sigCheck.valid) {
      res.status(401).json({ error: 'Invalid payment gateway webhook signature.' });
      return;
    }

    const body = (req.body ?? {}) as {
      event?: string;
      status?: string;
      reference?: string;
      tx_ref?: string;
      transactionId?: string | number;
      data?: {
        id?: string | number;
        tx_ref?: string;
        reference?: string;
        status?: string;
        amount?: number;
        currency?: string;
      };
    };

    const refCandidate = String(
      body.data?.tx_ref ||
        body.data?.reference ||
        body.tx_ref ||
        body.reference ||
        ''
    ).trim();
    const gwIdCandidate = String(body.data?.id || body.transactionId || '').trim();

    if (!refCandidate && !gwIdCandidate) {
      res.status(400).json({ error: 'Missing transaction reference.' });
      return;
    }

    let targetUser: StoredUser | undefined;
    let targetTx: WalletTransaction | undefined;
    for (const u of store.users) {
      const list = store.transactions[u.id] || [];
      const found = list.find(
        (t) =>
          (refCandidate && t.reference === refCandidate) ||
          (gwIdCandidate && t.gatewayTxId === gwIdCandidate)
      );
      if (found) {
        targetUser = u;
        targetTx = found;
        break;
      }
    }

    if (!targetUser || !targetTx) {
      res.status(404).json({ error: 'Referenced transaction not found.' });
      return;
    }

    if (expireStaleDepositsForUser(targetUser.id)) {
      saveStore(store);
    }

    const rawStatus = String(body.data?.status || body.status || '').toLowerCase();
    const isSuccessHint =
      rawStatus === 'successful' || rawStatus === 'completed' || rawStatus === 'approved';
    const isFailHint =
      rawStatus === 'failed' || rawStatus === 'cancelled' || rawStatus === 'reversed';

    if (targetTx.type === 'Deposit' && targetTx.status === 'Pending') {
      if (gwIdCandidate && !targetTx.gatewayTxId) {
        targetTx.gatewayTxId = gwIdCandidate;
      }
      const verified = await verifyGatewayDeposit(targetTx);
      const confirmed = verified.configured
        ? verified.outcome === 'confirmed'
        : isSuccessHint &&
          (!body.data?.currency || body.data.currency === 'UGX') &&
          (body.data?.amount === undefined || Number(body.data.amount) >= targetTx.amount);
      const failed = verified.configured ? verified.outcome === 'failed' : isFailHint;

      if (confirmed) {
        targetTx.status = 'Approved';
        targetTx.gatewayStatus = 'PIN_CONFIRMED';
        targetTx.gatewayProvider = verified.configured ? verified.provider : 'Gateway Webhook';
        targetTx.note = `Confirmed by ${targetTx.gatewayProvider} after ${targetTx.method} PIN approval (${targetTx.phoneNumber || targetUser.phone})`;
        targetUser.withdrawableWallet += targetTx.amount;
        saveStore(store);
      } else if (failed) {
        targetTx.status = 'Failed';
        targetTx.gatewayStatus = 'FAILED';
        targetTx.note = `${targetTx.method} PIN confirmation failed or cancelled`;
        saveStore(store);
      }
    } else if (targetTx.type === 'Withdrawal' && targetTx.status === 'Processing') {
      if (gwIdCandidate && !targetTx.gatewayTxId) {
        targetTx.gatewayTxId = gwIdCandidate;
      }
      const verified = await verifyGatewayWithdraw(targetTx);
      const confirmed = verified.configured ? verified.outcome === 'confirmed' : isSuccessHint;
      const failed = verified.configured ? verified.outcome === 'failed' : isFailHint;

      if (confirmed) {
        targetTx.status = 'Completed';
        targetTx.gatewayStatus = 'CONFIRMED';
        targetTx.gatewayProvider = verified.configured ? verified.provider : 'Gateway Webhook';
        targetTx.note = `${targetTx.note.replace(' · Awaiting gateway confirmation', '')} · Confirmed by ${targetTx.gatewayProvider}`;
        saveStore(store);
      } else if (failed) {
        targetTx.status = 'Failed';
        targetTx.gatewayStatus = 'FAILED';
        targetUser.bonusWallet += targetTx.bonusDeducted ?? 0;
        targetUser.withdrawableWallet += targetTx.mainDeducted ?? 0;
        targetTx.note = `Payout failed via payment gateway · Funds returned to wallet`;
        saveStore(store);
      }
    }

    res.json({ ok: true });
  });

  // Activate Glow Uganda Product Plan (60-Day Cycle) + 20-2-1 Referral Commissions
  // Welcome bonus and daily check-ins cannot buy VIP plans or generate referral bonuses.
  app.post('/api/plans/activate', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    const { planId } = req.body ?? {};
    const plan = GLOW_PRODUCT_PLANS.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'Selected GLOW UGANDA product plan does not exist.' });
      return;
    }

    if (user.withdrawableWallet < plan.investAmount) {
      const shortfall = plan.investAmount - user.withdrawableWallet;
      res.status(400).json({
        error: `Insufficient deposited/earned balance. Welcome bonus and daily check-ins cannot buy VIP plans — deposit ${shortfall.toLocaleString('en-US')} UGX more to activate ${plan.productName}.`,
      });
      return;
    }

    user.withdrawableWallet -= plan.investAmount;

    const nowIso = new Date().toISOString();
    const newPlan: ActiveProductPlan = {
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
    res.status(201).json(buildDashboard(user));
  });

  // Claim Team Bonus Milestone Prize (Investor)
  app.post('/api/team/milestones/:milestoneId/claim', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    const milestone = TEAM_BONUS_MILESTONES.find((m) => m.id === req.params.milestoneId);
    if (!milestone) {
      res.status(404).json({ error: 'Selected Team Bonus milestone does not exist.' });
      return;
    }

    user.claimedMilestones = Array.isArray(user.claimedMilestones) ? user.claimedMilestones : [];
    if (user.claimedMilestones.includes(milestone.id)) {
      res.status(409).json({ error: `${milestone.title} prize has already been claimed.` });
      return;
    }

    const { teamInvestment } = computeTeamInvestmentForCode(user.referralCode, user.id);
    if (teamInvestment < milestone.targetAmount) {
      res.status(400).json({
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
    res.json(buildDashboard(user));
  });

  // Manual income claiming is disabled; daily income reflects automatically every 24h
  app.post('/api/plans/:id/claim', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.status(403).json({
      error:
        'Manual income collection is disabled. All daily product income reflects automatically after 24 hours.',
    });
  });

  // Admin Console Auth & Account Management
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const envPass = getEnvAdminPasscode();
    res.json({
      needsSetup: !envPass && !store.adminCredential,
      usesEnvSecret: Boolean(envPass),
    });
  });

  app.post('/api/admin/bootstrap', (req: Request, res: Response) => {
    const envPass = getEnvAdminPasscode();
    if (envPass || store.adminCredential) {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Choose an admin passcode of at least 6 characters.' });
      return;
    }
    store.adminCredential = hashPassword(passcode.trim());
    saveStore(store);
    res.json({ token: signAdminToken() });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || !passcode.trim()) {
      res.status(400).json({ error: 'Admin passcode is required.' });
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
      res.status(400).json({ error: 'Admin passcode not set up yet.' });
      return;
    }
    if (!ok) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    res.json({ token: signAdminToken() });
  });

  app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
    res.json(buildAdminOverview());
  });

  app.post(
    '/api/admin/referrals/milestones/:milestoneId/claim',
    requireAdmin,
    (req: Request, res: Response) => {
      const milestone = TEAM_BONUS_MILESTONES.find((m) => m.id === req.params.milestoneId);
      if (!milestone) {
        res.status(404).json({ error: 'Selected Team Bonus milestone does not exist.' });
        return;
      }

      const adminAcc = ensureAdminAccount(store);
      if (adminAcc.claimedMilestones.includes(milestone.id)) {
        res.status(409).json({ error: `${milestone.title} prize has already been claimed.` });
        return;
      }

      const { teamInvestment } = computeTeamInvestmentForCode(adminAcc.referralCode, ADMIN_ACCOUNT_ID);
      if (teamInvestment < milestone.targetAmount) {
        res.status(400).json({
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
      res.json(buildAdminOverview());
    }
  );

  app.post('/api/admin/investors/:userId/grant', requireAdmin, (req: Request, res: Response) => {
    const investor = store.users.find((u) => u.id === req.params.userId);
    if (!investor) {
      res.status(404).json({ error: 'Investor account not found.' });
      return;
    }

    const { bonusAmount, planId, note } = req.body ?? {};
    const parsedBonus = bonusAmount ? Math.round(Number(bonusAmount)) : 0;
    const hasBonus = Number.isFinite(parsedBonus) && parsedBonus > 0;
    const plan = typeof planId === 'string' && planId.trim()
      ? GLOW_PRODUCT_PLANS.find((p) => p.id === planId.trim())
      : undefined;

    if (typeof planId === 'string' && planId.trim() && !plan) {
      res.status(404).json({ error: 'Selected VIP product plan not found.' });
      return;
    }
    if (!hasBonus && !plan) {
      res.status(400).json({ error: 'Enter a bonus amount or select a VIP product plan to grant.' });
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
    res.json(buildAdminOverview());
  });

  app.post('/api/admin/investors/:userId/adjust', requireAdmin, (req: Request, res: Response) => {
    const investor = store.users.find((u) => u.id === req.params.userId);
    if (!investor) {
      res.status(404).json({ error: 'Investor account not found.' });
      return;
    }

    const { direction, wallet, amount, note } = req.body ?? {};
    if (direction !== 'credit' && direction !== 'debit') {
      res.status(400).json({ error: 'Adjustment direction must be credit or debit.' });
      return;
    }
    if (wallet !== 'withdrawableWallet' && wallet !== 'bonusWallet') {
      res.status(400).json({ error: 'Select Withdrawable Wallet or Bonus Wallet.' });
      return;
    }
    const targetWallet: 'withdrawableWallet' | 'bonusWallet' = wallet;
    const rounded = Math.round(Number(amount));
    if (!Number.isFinite(rounded) || rounded <= 0) {
      res.status(400).json({ error: 'Enter a valid adjustment amount greater than 0.' });
      return;
    }
    if (direction === 'debit' && investor[targetWallet] < rounded) {
      res.status(400).json({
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
    res.json(buildAdminOverview());
  });

  app.patch(
    '/api/admin/investors/:userId/withdraw-restriction',
    requireAdmin,
    (req: Request, res: Response) => {
      const investor = store.users.find((u) => u.id === req.params.userId);
      if (!investor) {
        res.status(404).json({ error: 'Investor account not found.' });
        return;
      }
      const { restricted } = req.body ?? {};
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
      res.json(buildAdminOverview());
    }
  );

  app.patch(
    '/api/admin/investors/:userId/ban',
    requireAdmin,
    (req: Request, res: Response) => {
      const investor = store.users.find((u) => u.id === req.params.userId);
      if (!investor) {
        res.status(404).json({ error: 'Investor account not found.' });
        return;
      }
      const { banned } = req.body ?? {};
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
      res.json(buildAdminOverview());
    }
  );

  app.delete('/api/admin/investors/:userId', requireAdmin, (req: Request, res: Response) => {
    const targetId = req.params.userId;
    const idx = store.users.findIndex((u) => u.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Investor account not found.' });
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

    res.json(buildAdminOverview());
  });

  app.delete(
    '/api/admin/investors/:userId/plans/:activePlanId',
    requireAdmin,
    (req: Request, res: Response) => {
      const investor = store.users.find((u) => u.id === req.params.userId);
      if (!investor) {
        res.status(404).json({ error: 'Investor account not found.' });
        return;
      }
      const plans = store.activePlans[investor.id] || [];
      const idx = plans.findIndex((p) => p.id === req.params.activePlanId);
      if (idx === -1) {
        res.status(404).json({ error: 'Active product plan not found on investor account.' });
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
      res.json(buildAdminOverview());
    }
  );

  app.post('/api/support/tickets', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    const { topic, subject, message } = req.body ?? {};
    if (typeof topic !== 'string' || !topic.trim()) {
      res.status(400).json({ error: 'Please choose a support topic.' });
      return;
    }
    if (typeof subject !== 'string' || subject.trim().length < 3) {
      res.status(400).json({ error: 'Please enter a brief subject.' });
      return;
    }
    if (typeof message !== 'string' || message.trim().length < 8) {
      res.status(400).json({ error: 'Please describe your inquiry (at least 8 characters).' });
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
    res.status(201).json(buildDashboard(user));
  });

  // Live Chat helpers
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

  // Investor REST chat endpoints (initial sync + fallback)
  app.get('/api/chat', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json(getInvestorChatState(req.currentUser!.id));
  });

  app.post('/api/chat', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    const { text, clientMessageId } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim() || text.trim().length > 1500) {
      res.status(400).json({ error: 'Enter a message between 1 and 1,500 characters.' });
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
    res.status(201).json({ message, state: getInvestorChatState(user.id) });
  });

  app.post('/api/chat/read', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!;
    store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
    store.chatLastReadByInvestor[user.id] = new Date().toISOString();
    saveStore(store);
    res.json(getInvestorChatState(user.id));
  });

  // Admin REST chat endpoints
  app.get('/api/admin/chats', requireAdmin, (_req: Request, res: Response) => {
    res.json({ threads: buildAdminChatThreads() });
  });

  app.post('/api/admin/chats/:userId', requireAdmin, (req: Request, res: Response) => {
    const investor = store.users.find((u) => u.id === req.params.userId);
    if (!investor) {
      res.status(404).json({ error: 'Investor account not found.' });
      return;
    }
    const { text, clientMessageId } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim() || text.trim().length > 1500) {
      res.status(400).json({ error: 'Enter a reply between 1 and 1,500 characters.' });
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
    res.status(201).json({ message, threads: buildAdminChatThreads() });
  });

  app.post('/api/admin/chats/:userId/read', requireAdmin, (req: Request, res: Response) => {
    const investor = store.users.find((u) => u.id === req.params.userId);
    if (!investor) {
      res.status(404).json({ error: 'Investor account not found.' });
      return;
    }
    store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
    store.chatLastReadByAdmin[investor.id] = new Date().toISOString();
    saveStore(store);
    for (const sock of adminSockets) {
      sendWs(sock, { type: 'chat:read', userId: investor.id, by: 'admin' });
    }
    res.json({ threads: buildAdminChatThreads() });
  });

  return {
    app,
    syncBackgroundTasks,
    sendWs,
    getInvestorChatState,
    buildAdminChatThreads,
    appendAndBroadcastChatMessage,
  };
}

async function startServer(): Promise<void> {
  const investorSockets = new Map<string, Set<WebSocket>>();
  const adminSockets = new Set<WebSocket>();
  const {
    app,
    syncBackgroundTasks,
    sendWs,
    getInvestorChatState,
    buildAdminChatThreads,
    appendAndBroadcastChatMessage,
  } = createApiApp({ investorSockets, adminSockets });

  // Background 24h automatic income & 5-minute deposit expiry sweep every 30 seconds
  setInterval(syncBackgroundTasks, 30_000);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const rawUrl = req.url || '/';
    let pathname = '/';
    let query: URLSearchParams;
    try {
      const parsedUrl = new URL(rawUrl, 'http://localhost');
      pathname = parsedUrl.pathname;
      query = parsedUrl.searchParams;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/ws/chat') {
      return;
    }

    const role = query.get('role') === 'admin' ? 'admin' : 'investor';
    const queryToken = query.get('token') || '';
    const cookies = parseCookies(req as unknown as Request);
    const cookieToken = cookies[COOKIE_NAME] || '';

    if (role === 'admin') {
      if (!queryToken || !verifyAdminToken(queryToken)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, { role: 'admin' as const });
      });
      return;
    }

    const token = queryToken || cookieToken;
    const userId = token ? verifyToken(token) : null;
    const investor = userId ? store.users.find((u) => u.id === userId) : undefined;
    if (!investor || investor.banned) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, { role: 'investor' as const, userId: investor.id });
    });
  });

  wss.on('connection', (ws: WebSocket, auth: { role: 'admin' } | { role: 'investor'; userId: string }) => {
    if (auth.role === 'admin') {
      const wasOffline = adminSockets.size === 0;
      adminSockets.add(ws);
      sendWs(ws, { type: 'chat:admin:init', threads: buildAdminChatThreads() });

      if (wasOffline) {
        for (const sockSet of investorSockets.values()) {
          for (const sock of sockSet) {
            sendWs(sock, { type: 'presence:admin', adminOnline: true });
          }
        }
      }

      ws.on('message', (raw) => {
        let data: { type?: string; userId?: string; text?: string; clientMessageId?: string };
        try {
          data = JSON.parse(raw.toString()) as typeof data;
        } catch {
          return;
        }

        if (data.type === 'chat:send' && typeof data.userId === 'string' && typeof data.text === 'string') {
          const investor = store.users.find((u) => u.id === data.userId);
          const trimmed = data.text.trim();
          if (!investor || !trimmed || trimmed.length > 1500) return;
          const cleanClientId =
            typeof data.clientMessageId === 'string' && data.clientMessageId.trim().length > 0
              ? data.clientMessageId.trim().slice(0, 80)
              : undefined;
          appendAndBroadcastChatMessage({
            userId: investor.id,
            senderRole: 'admin',
            senderName: 'GLOW UGANDA Admin',
            text: trimmed,
            clientMessageId: cleanClientId,
          });
        } else if (data.type === 'chat:read' && typeof data.userId === 'string') {
          store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
          store.chatLastReadByAdmin[data.userId] = new Date().toISOString();
          saveStore(store);
          for (const sock of adminSockets) {
            sendWs(sock, { type: 'chat:read', userId: data.userId, by: 'admin' });
          }
        }
      });

      ws.on('close', () => {
        adminSockets.delete(ws);
        if (adminSockets.size === 0) {
          for (const sockSet of investorSockets.values()) {
            for (const sock of sockSet) {
              sendWs(sock, { type: 'presence:admin', adminOnline: false });
            }
          }
        }
      });
      return;
    }

    const userId = auth.userId;
    const existingSet = investorSockets.get(userId) || new Set<WebSocket>();
    const wasOffline = existingSet.size === 0;
    existingSet.add(ws);
    investorSockets.set(userId, existingSet);

    sendWs(ws, { type: 'chat:init', ...getInvestorChatState(userId) });

    if (wasOffline) {
      for (const sock of adminSockets) {
        sendWs(sock, { type: 'presence:investor', userId, online: true });
      }
    }

    ws.on('message', (raw) => {
      const investor = store.users.find((u) => u.id === userId);
      if (!investor || investor.banned) return;

      let data: { type?: string; text?: string; clientMessageId?: string };
      try {
        data = JSON.parse(raw.toString()) as typeof data;
      } catch {
        return;
      }

      if (data.type === 'chat:send' && typeof data.text === 'string') {
        const trimmed = data.text.trim();
        if (!trimmed || trimmed.length > 1500) return;
        const cleanClientId =
          typeof data.clientMessageId === 'string' && data.clientMessageId.trim().length > 0
            ? data.clientMessageId.trim().slice(0, 80)
            : undefined;
        appendAndBroadcastChatMessage({
          userId: investor.id,
          senderRole: 'investor',
          senderName: investor.fullName,
          text: trimmed,
          clientMessageId: cleanClientId,
        });
      } else if (data.type === 'chat:read') {
        store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
        store.chatLastReadByInvestor[userId] = new Date().toISOString();
        saveStore(store);
      }
    });

    ws.on('close', () => {
      const set = investorSockets.get(userId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          investorSockets.delete(userId);
          for (const sock of adminSockets) {
            sendWs(sock, { type: 'presence:investor', userId, online: false });
          }
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GLOW UGANDA listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}
