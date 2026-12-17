export type ProductCategoryFilter = 'All' | 'Daily Care' | 'Targeted Care' | 'Luxury Sets';

export type NavTab = 'home' | 'plans' | 'team' | 'profile';

export type ProductForm = 'soap' | 'serum' | 'lotion' | 'butter' | 'milk' | 'scrub' | 'cream' | 'kit' | 'hamper' | 'spa';

export interface GlowProductPlan {
  id: string;
  rank: number;
  productName: string;
  productCategory: string;
  productDescription: string;
  productForm: ProductForm;
  image?: string;
  group: Exclude<ProductCategoryFilter, 'All'>;
  investAmount: number;
  cycleDays: number;
  dailyIncome: number;
  totalIncome: number;
}

export interface ActiveProductPlan {
  id: string;
  planId: string;
  rank: number;
  productName: string;
  investAmount: number;
  dailyIncome: number;
  cycleDays: number;
  daysClaimed: number;
  totalEarned: number;
  activatedAt: string;
  lastClaimedAt: string;
  status: 'Active' | 'Completed';
}

export type TransactionType =
  | 'Welcome Bonus'
  | 'Daily Check-in'
  | 'Deposit'
  | 'Withdrawal'
  | 'Product Activation'
  | 'Daily Income'
  | 'Referral Bonus'
  | 'Team Bonus'
  | 'Admin Grant'
  | 'Admin Adjustment';

export interface WalletTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  fee?: number;
  chargedAmount?: number;
  netAmount?: number;
  walletAffected: 'Bonus Wallet' | 'Withdrawable Wallet' | 'Split Wallets';
  method: string;
  reference: string;
  status: 'Pending' | 'Approved' | 'Completed' | 'Processing' | 'Failed' | 'Expired';
  createdAt: string;
  expiresAt?: string;
  note: string;
  phoneNumber?: string;
  accountName?: string;
  gatewayProvider?: string;
  gatewayTxId?: string;
  gatewayReference?: string;
  gatewayStatus?: string;
  bonusDeducted?: number;
  mainDeducted?: number;
}

export interface TeamMember {
  id: string;
  fullName: string;
  phoneMasked: string;
  tier: 1 | 2 | 3;
  joinedAt: string;
  activePlansCount: number;
  commissionEarned: number;
}

export interface SupportTicket {
  id: string;
  topic: string;
  subject: string;
  message: string;
  status: 'Open' | 'Resolved';
  createdAt: string;
  reply?: string;
}

export type WithdrawPayoutMethod = 'MTN Mobile Money' | 'Airtel Money' | 'Bank Account';

export interface BoundWithdrawAccount {
  method: WithdrawPayoutMethod;
  accountNumber: string;
  accountName: string;
  boundAt: string;
}

export interface GlowUserProfile {
  id: string;
  fullName: string;
  email: string;
  countryCode: string;
  phone: string;
  referralCode: string;
  referredBy: string | null;
  bonusWallet: number;
  withdrawableWallet: number;
  hasSuccessfulDeposit?: boolean;
  hasVipPlan?: boolean;
  withdrawRestricted?: boolean;
  banned?: boolean;
  boundWithdrawAccount?: BoundWithdrawAccount | null;
  claimedMilestones?: string[];
  lastCheckInAt: string | null;
  createdAt: string;
}

export interface UserDashboardState {
  user: GlowUserProfile;
  activePlans: ActiveProductPlan[];
  transactions: WalletTransaction[];
  team: TeamMember[];
  tickets: SupportTicket[];
  teamInvestment?: number;
  claimedMilestones?: string[];
}

export interface AdminInvestorSummary {
  id: string;
  fullName: string;
  email: string;
  countryCode: string;
  phone: string;
  referralCode: string;
  referredBy: string | null;
  bonusWallet: number;
  withdrawableWallet: number;
  withdrawRestricted: boolean;
  banned: boolean;
  boundWithdrawAccount?: BoundWithdrawAccount | null;
  createdAt: string;
  totalDeposited: number;
  totalWithdrawn: number;
  totalInvested: number;
  totalInvitedMembers: number;
  totalInvitedInvestors: number;
  activePlans: ActiveProductPlan[];
}

export interface AdminReferralSummary {
  referralCode: string;
  referralEarnings: number;
  teamInvestment: number;
  teamSize: number;
  claimedMilestones: string[];
  team: TeamMember[];
  transactions: WalletTransaction[];
}

export interface AdminOverviewResponse {
  metrics: {
    totalMembersRegistered: number;
    totalMembersInvested: number;
    totalDeposit: number;
    totalWithdraw: number;
  };
  investors: AdminInvestorSummary[];
  adminReferral: AdminReferralSummary;
}

export interface AdminObpayScanResult {
  scannedAt: string;
  configured: boolean;
  reachable: boolean;
  env: string;
  baseUrl: string;
  queriedObpayId: string | null;
  merchantId: string | null;
  accountId: string | null;
  businessName: string | null;
  accountStatus: string | null;
  currency: string | null;
  balance: number | null;
  availableBalance: number | null;
  endpointUsed: string | null;
  endpointsChecked: number;
  credentialsStatus: {
    apiKey: boolean;
    apiSecret: boolean;
    publicKey: boolean;
    merchantId: boolean;
    accountId: boolean;
    webhookSecret: boolean;
  };
  localSummary: {
    obpayDepositCount: number;
    obpayWithdrawCount: number;
    obpayPendingCount: number;
    matchedTransactions: Array<{
      id: string;
      investorName: string;
      type: WalletTransaction['type'];
      amount: number;
      status: WalletTransaction['status'];
      reference: string;
      gatewayTxId?: string;
      createdAt: string;
    }>;
  };
  message: string;
}

export interface ChatMessage {
  id: string;
  clientMessageId?: string;
  userId: string;
  senderRole: 'investor' | 'admin';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface InvestorChatState {
  messages: ChatMessage[];
  adminOnline: boolean;
  unreadCount: number;
}

export interface AdminChatThread {
  userId: string;
  fullName: string;
  countryCode: string;
  phone: string;
  withdrawableWallet: number;
  bonusWallet: number;
  hasVipPlan: boolean;
  online: boolean;
  unreadCount: number;
  lastMessageAt: string | null;
  messages: ChatMessage[];
}

