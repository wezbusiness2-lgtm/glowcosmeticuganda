import type {
  AdminChatThread,
  AdminGatewayScanResponse,
  AdminGatewayStatusResponse,
  AdminOverviewResponse,
  ChatMessage,
  InvestorChatState,
  UserDashboardState,
  WithdrawPayoutMethod,
} from '../types/glow';

const TOKEN_STORAGE_KEY = 'glow_uganda_auth_token';
let adminBearerToken: string | null = null;

export function getAdminToken(): string | null {
  return adminBearerToken;
}

export function setAdminToken(token: string | null): void {
  adminBearerToken = token;
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string; token?: string };
  if (!res.ok) {
    if ((res.status === 401 || res.status === 403) && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/register')) {
      setStoredToken(null);
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  if (typeof data.token === 'string') {
    setStoredToken(data.token);
  }
  return data;
}

export interface RegisterPayload {
  username: string;
  fullName?: string;
  email?: string;
  countryCode: string;
  phone: string;
  password: string;
  confirmPassword?: string;
  referralCode: string;
}

export interface LoginPayload {
  countryCode: string;
  phone: string;
  password: string;
}

export const glowApi = {
  getSession: () => apiRequest<UserDashboardState>('/api/auth/me'),
  getDefaultReferralCode: () =>
    apiRequest<{ defaultReferralCode: string }>('/api/auth/referral-default'),
  register: (payload: RegisterPayload) =>
    apiRequest<UserDashboardState & { token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: LoginPayload) =>
    apiRequest<UserDashboardState & { token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: async () => {
    await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    setStoredToken(null);
  },
  claimDailyCheckIn: () =>
    apiRequest<UserDashboardState>('/api/checkin', {
      method: 'POST',
    }),
  updateProfile: (payload: { username?: string; fullName?: string; email: string }) =>
    apiRequest<UserDashboardState>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  bindWithdrawAccount: (payload: {
    method: WithdrawPayoutMethod;
    accountNumber: string;
    accountName: string;
  }) =>
    apiRequest<UserDashboardState>('/api/profile/bind-withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deposit: (payload: {
    amount: number;
    method: 'MTN MoMo' | 'Airtel Money';
    phoneNumber: string;
    username: string;
    fullName?: string;
  }) =>
    apiRequest<
      UserDashboardState & {
        pendingRequestId?: string;
        confirmed?: boolean;
        statusMessage?: string;
      }
    >('/api/wallet/deposit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkDeposit: (txId: string) =>
    apiRequest<UserDashboardState & { confirmed?: boolean; statusMessage?: string }>(
      `/api/wallet/deposit/${encodeURIComponent(txId)}/check`,
      {
        method: 'POST',
      }
    ),
  withdraw: (payload: { amount: number; method: string; destination: string }) =>
    apiRequest<
      UserDashboardState & {
        pendingRequestId?: string;
        confirmed?: boolean;
        statusMessage?: string;
      }
    >('/api/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkWithdraw: (txId: string) =>
    apiRequest<UserDashboardState & { confirmed?: boolean; statusMessage?: string }>(
      `/api/wallet/withdraw/${encodeURIComponent(txId)}/check`,
      {
        method: 'POST',
      }
    ),
  activatePlan: (planId: string) =>
    apiRequest<UserDashboardState>('/api/plans/activate', {
      method: 'POST',
      body: JSON.stringify({ planId }),
    }),
  claimTeamMilestone: (milestoneId: string) =>
    apiRequest<UserDashboardState>(
      `/api/team/milestones/${encodeURIComponent(milestoneId)}/claim`,
      {
        method: 'POST',
      }
    ),
  createTicket: (payload: { topic: string; subject: string; message: string }) =>
    apiRequest<UserDashboardState>('/api/support/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getChat: () => apiRequest<InvestorChatState>('/api/chat'),
  sendChat: (payload: { text: string; clientMessageId?: string }) =>
    apiRequest<{ message: ChatMessage; state: InvestorChatState }>('/api/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markChatRead: () =>
    apiRequest<InvestorChatState>('/api/chat/read', {
      method: 'POST',
    }),
  admin: {
    getStatus: () =>
      apiRequest<{ needsSetup: boolean; usesEnvSecret: boolean }>('/api/admin/status'),
    bootstrap: async (passcode: string) => {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !data.token) throw new Error(data.error || 'Admin setup failed.');
      setAdminToken(data.token);
      return data.token;
    },
    login: async (passcode: string) => {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !data.token) throw new Error(data.error || 'Invalid admin passcode.');
      setAdminToken(data.token);
      return data.token;
    },
    logout: () => {
      setAdminToken(null);
    },
    request: async <T>(path: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers);
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (adminBearerToken) {
        headers.set('Authorization', `Bearer ${adminBearerToken}`);
      }
      const res = await fetch(path, { ...options, headers });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        if (res.status === 401) setAdminToken(null);
        throw new Error(data.error || `Admin request failed (${res.status})`);
      }
      return data;
    },
    getOverview: () => glowApi.admin.request<AdminOverviewResponse>('/api/admin/overview'),
    claimReferralMilestone: (milestoneId: string) =>
      glowApi.admin.request<AdminOverviewResponse>(
        `/api/admin/referrals/milestones/${encodeURIComponent(milestoneId)}/claim`,
        {
          method: 'POST',
        }
      ),
    grant: (userId: string, payload: { bonusAmount?: number; planId?: string; note?: string }) =>
      glowApi.admin.request<AdminOverviewResponse>(
        `/api/admin/investors/${encodeURIComponent(userId)}/grant`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    adjust: (
      userId: string,
      payload: {
        direction: 'credit' | 'debit';
        wallet: 'withdrawableWallet' | 'bonusWallet';
        amount: number;
        note?: string;
      }
    ) =>
      glowApi.admin.request<AdminOverviewResponse>(
        `/api/admin/investors/${encodeURIComponent(userId)}/adjust`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    setWithdrawRestriction: (userId: string, restricted: boolean) =>
      glowApi.admin.request<AdminOverviewResponse>(
        `/api/admin/investors/${encodeURIComponent(userId)}/withdraw-restriction`,
        {
          method: 'PATCH',
          body: JSON.stringify({ restricted }),
        }
      ),
    setBanStatus: (userId: string, banned: boolean) =>
      glowApi.admin.request<AdminOverviewResponse>(
        `/api/admin/investors/${encodeURIComponent(userId)}/ban`,
        {
          method: 'PATCH',
          body: JSON.stringify({ banned }),
        }
      ),
    deleteInvestor: (userId: string) =>
      glowApi.admin.request<AdminOverviewResponse>(
        `/api/admin/investors/${encodeURIComponent(userId)}`,
        {
          method: 'DELETE',
        }
      ),
    resetWebsite: () =>
      glowApi.admin.request<AdminOverviewResponse>('/api/admin/reset-website', {
        method: 'POST',
      }),
    removePlan: (userId: string, activePlanId: string) =>
      glowApi.admin.request<AdminOverviewResponse>(
        `/api/admin/investors/${encodeURIComponent(userId)}/plans/${encodeURIComponent(activePlanId)}`,
        {
          method: 'DELETE',
        }
      ),
    getChats: () => glowApi.admin.request<{ threads: AdminChatThread[] }>('/api/admin/chats'),
    sendChat: (userId: string, payload: { text: string; clientMessageId?: string }) =>
      glowApi.admin.request<{ message: ChatMessage; threads: AdminChatThread[] }>(
        `/api/admin/chats/${encodeURIComponent(userId)}`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    markChatRead: (userId: string) =>
      glowApi.admin.request<{ threads: AdminChatThread[] }>(
        `/api/admin/chats/${encodeURIComponent(userId)}/read`,
        {
          method: 'POST',
        }
      ),
    getGatewayStatus: () =>
      glowApi.admin.request<AdminGatewayStatusResponse>('/api/admin/gateway'),
    scanGateway: (payload?: { transactionId?: string; testConnection?: boolean }) =>
      glowApi.admin.request<AdminGatewayScanResponse>('/api/admin/gateway/scan', {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }),
  },
};

export function getChatWebSocketUrl(role: 'investor' | 'admin'): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const token = role === 'admin' ? getAdminToken() : getStoredToken();
  const params = new URLSearchParams({ role });
  if (token) params.set('token', token);
  return `${protocol}//${window.location.host}/ws/chat?${params.toString()}`;
}
