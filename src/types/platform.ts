export type AppView =
  | 'lobby'
  | 'games'
  | 'promo'
  | 'agency'
  | 'wallet'
  | 'ranking'
  | 'profile'
  | 'admin'
  | 'support';

export type UserRole = 'player' | 'affiliate' | 'agent' | 'admin';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  role: UserRole;
  status: 'active' | 'suspended';
  referralCode: string;
  referredByCode?: string;
  referredByUid?: string;
  emailVerified: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserSession {
  id: string;
  uid: string;
  deviceLabel: string;
  browserInfo?: string;
  isActive: boolean;
  lastActiveAt: unknown;
  createdAt: unknown;
}

export interface VirtualWallet {
  uid: string;
  balance: number;
  totalEarned: number;
  totalWagered: number;
  rolloverTarget?: number;
  rolloverProgress?: number;
  lastDailyClaimAt?: string;
  updatedAt: unknown;
}

export type TransactionType =
  | 'welcome_bonus'
  | 'daily_reload'
  | 'game_bet'
  | 'game_win'
  | 'referral_bonus'
  | 'admin_adjust'
  | 'pix_credit'
  | 'deposit_bonus'
  | 'cpa_commission'
  | 'promo_bonus';

export interface VirtualTransaction {
  id?: string;
  uid: string;
  type: TransactionType;
  amount: number;
  balanceAfter: number;
  description: string;
  gameId?: string;
  createdAt: unknown;
}

export type GameEngineType = 'slots' | 'cards' | 'roulette' | 'mines' | 'crash' | 'dice';

export interface DemoGame {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  categorySlug: string;
  engineType: GameEngineType;
  thumbnailUrl?: string;
  accentTheme: 'gold' | 'blue' | 'crimson' | 'emerald';
  isPopular: boolean;
  isNew: boolean;
  isActive: boolean;
  minDemoBet: number;
  maxDemoBet: number;
  rtpDemo: number;
  providerId?: string | null;
  externalGameCode?: string | null;
  launchMode?: 'local_demo' | 'provider_iframe';
  sortOrder: number;
  updatedAt?: unknown;
}

export interface GameCategory {
  id: string;
  slug: string;
  name: string;
  iconName: string;
  sortOrder: number;
  isActive: boolean;
}

export interface GameSessionRecord {
  id?: string;
  uid: string;
  gameId: string;
  gameTitle: string;
  categorySlug: string;
  betAmount: number;
  winAmount: number;
  multiplier: number;
  outcome: 'win' | 'loss' | 'push';
  summary?: string;
  createdAt: unknown;
}

export interface AgentProfile {
  uid: string;
  displayName: string;
  code: string;
  tier: 1 | 2 | 3;
  parentAgentUid?: string;
  totalReferrals: number;
  totalSubagents: number;
  visitsCount: number;
  conversionRate: number;
  virtualCommissionEarned: number;
  status: 'active' | 'paused';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReferralRecord {
  id?: string;
  referrerUid: string;
  referrerCode: string;
  referredUid: string;
  referredName: string;
  level: 1 | 2 | 3;
  status: 'registered' | 'active';
  virtualBonusAwarded: number;
  createdAt: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  virtualScore: number;
  gamesPlayed: number;
  biggestMultiplier: number;
  tier: 'Bronze' | 'Prata' | 'Ouro' | 'Safira' | 'Imperial';
  updatedAt?: unknown;
}

export interface LobbyBanner {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetView: 'lobby' | 'games' | 'promo' | 'agency' | 'wallet' | 'ranking';
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface PlatformNotification {
  id?: string;
  title: string;
  message: string;
  targetUid: string;
  category: 'promo' | 'system' | 'agency';
  isActive: boolean;
  createdAt: unknown;
}

export interface PermissionMatrixRow {
  roleId: UserRole;
  label: string;
  canManageUsers: boolean;
  canManageAgents: boolean;
  canManageGames: boolean;
  canManageBanners: boolean;
  canViewAuditLogs: boolean;
  canEditSettings: boolean;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id?: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: unknown;
}

export interface PlatformSettings {
  platformName: string;
  welcomeBonusCredits: number;
  dailyReloadCredits: number;
  maintenanceMode: boolean;
  demoModeEnabled: boolean;
  globalRtpPercent: number;
  rolloverEnabled: boolean;
  rolloverMultiplier: number;
  depositBonusEnabled: boolean;
  firstDepositBonusPercent: number;
  reloadDepositBonusPercent: number;
  depositBonusMaxCredits: number;
  cpaEnabled: boolean;
  cpaMinDeposit: number;
  cpaN1Amount: number;
  cpaN2Amount: number;
  cpaN3Amount: number;
  fbTrackingEnabled: boolean;
  fbPixelId: string;
  hasFbCapiToken?: boolean;
  fbCapiTokenMasked?: string;
  fbTestEventCode?: string;
  fbCapiToken?: string;
  clearFbCapiToken?: boolean;
  activeTheme?: string;
  supportEmail: string;
  announcementTicker: string;
  updatedAt?: unknown;
}

export interface AdminDashboardMetrics {
  totalUsers: number;
  newUsersToday: number;
  onlineUsersCount?: number;
  activeBettorsTotal?: number;
  activeBettorsToday?: number;
  roundsTotal?: number;
  roundsToday?: number;
  totalAgents: number;
  totalClicks: number;
  activeGames: number;
  activeGatewaysCount: number;
  activeProvidersCount: number;
  activePopupsCount?: number;
  activeRouletteCyclesCount?: number;
  totalPromoCreditsClaimed?: number;
  depositsTotalAmount: number;
  depositsTodayAmount?: number;
  depositsTodayCount?: number;
  withdrawalsPendingCount?: number;
  withdrawalsPaidAmount?: number;
  depositsPaidCount: number;
  depositsPendingCount: number;
  uniqueDepositors: number;
  conversionRatePercent: number;
  userToDepositRatePercent: number;
  totalWagered: number;
  totalPrizesPaid: number;
  wageredToday?: number;
  prizesPaidToday?: number;
  ggrToday?: number;
  grossGgr: number;
  realRtpPercent: number;
  avgProviderGgrFeePercent: number;
  estimatedProviderCost: number;
  estimatedNetGgr: number;
  totalDepositBonusesCredits: number;
  totalCpaPaidAmount: number;
  cpaByLevel: {
    n1Amount: number;
    n1Count: number;
    n2Amount: number;
    n2Count: number;
    n3Amount: number;
    n3Count: number;
  };
  totalRolloverTarget: number;
  totalRolloverProgress: number;
  netCashFlowBrl: number;
  serverTimestamp?: string;
}

export type PopupDisplayTrigger = 'on_enter' | 'once_per_day' | 'after_login' | 'every_visit';

export interface PromoPopup {
  id: string;
  title: string;
  subtitle?: string;
  message: string;
  imageUrl?: string;
  popupType: 'notice' | 'promo_banner';
  ctaLabel: string;
  targetView: 'lobby' | 'games' | 'promo' | 'agency' | 'wallet' | 'roulette';
  displayTrigger: PopupDisplayTrigger;
  delaySeconds: number;
  targetAudience: 'all' | 'guests' | 'logged_in';
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  priorityOrder: number;
}

export interface AdminLiveFeedItem {
  id: string;
  kind: 'pix' | 'bet';
  actor: string;
  title: string;
  value: number;
  createdAt: string;
}

export interface SupportTicket {
  id?: string;
  uid: string;
  userEmail: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt: unknown;
}

export type PaymentGatewayId =
  | 'suitpay'
  | 'paggue'
  | 'digitopay'
  | 'ezzepay'
  | 'pixup'
  | 'bspay'
  | 'volut'
  | 'expfypay'
  | 'forceonepay';

export type PaymentGatewayEnvironment = 'sandbox' | 'production';

export interface PaymentGatewayFieldSpec {
  id: PaymentGatewayId;
  name: string;
  defaultBaseUrl: string;
  authSummary: string;
  clientIdLabel?: string;
  clientSecretLabel?: string;
  apiKeyLabel?: string;
  webhookSecretLabel: string;
}

export interface PaymentGatewayConfig {
  id: PaymentGatewayId;
  name: string;
  providerType: string;
  environment: PaymentGatewayEnvironment;
  isActive: boolean;
  isDefault: boolean;
  priorityOrder: number;
  minAmount: number;
  maxAmount: number;
  feePercent: number;
  apiBaseUrl: string;
  hasClientId: boolean;
  clientIdMasked: string;
  hasClientSecret: boolean;
  clientSecretMasked: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  hasWebhookSecret: boolean;
  webhookSecretMasked: string;
  hasRequiredCredentials: boolean;
  pixKeyOrAccount?: string;
  lastTestedAt?: string | null;
  lastTestStatus?: string | null;
  updatedAt?: string | null;
}

export interface SavePaymentGatewayPayload {
  id: PaymentGatewayId;
  environment: PaymentGatewayEnvironment;
  isActive: boolean;
  isDefault: boolean;
  priorityOrder: number;
  minAmount: number;
  maxAmount: number;
  feePercent: number;
  apiBaseUrl: string;
  clientId?: string;
  clientSecret?: string;
  apiKey?: string;
  webhookSecret?: string;
  pixKeyOrAccount?: string;
}

export interface ActivePaymentGatewaySummary {
  id: PaymentGatewayId;
  name: string;
  environment: PaymentGatewayEnvironment;
  isDefault: boolean;
  minAmount: number;
  maxAmount: number;
  feePercent: number;
}

export interface PaymentOrder {
  orderUid: string;
  gatewayId: PaymentGatewayId;
  gatewayName: string;
  externalTxId?: string | null;
  orderType: 'cash_in' | 'cash_out';
  amount: number;
  creditsAmount: number;
  bonusCredits?: number;
  isFirstDeposit?: boolean;
  pixCopyPaste: string;
  pixQrBase64?: string | null;
  status: 'pending' | 'paid' | 'failed' | 'expired';
  environment: PaymentGatewayEnvironment;
  createdAt: string;
  paidAt?: string | null;
}

export type GameProviderId =
  | 'fiverplay'
  | 'playfiver'
  | 'pragmatic'
  | 'spribe'
  | 'evolution'
  | 'jili_cq9'
  | 'slotegrator'
  | 'custom_api';

export interface GameProviderSpec {
  id: GameProviderId;
  name: string;
  protocolType: string;
  defaultBaseUrl: string;
  defaultLaunchEndpoint: string;
  defaultGamesListEndpoint: string;
  authSummary: string;
  agentCodeLabel?: string;
  agentTokenLabel?: string;
  secretKeyLabel?: string;
  callbackTokenLabel: string;
}

export interface GameProviderConfig {
  id: GameProviderId;
  name: string;
  protocolType: string;
  environment: PaymentGatewayEnvironment;
  isActive: boolean;
  priorityOrder: number;
  rtpOverride: number;
  ggrFeePercent: number;
  apiBaseUrl: string;
  launchEndpoint: string;
  gamesListEndpoint: string;
  hasAgentCode: boolean;
  agentCodeMasked: string;
  hasAgentToken: boolean;
  agentTokenMasked: string;
  hasSecretKey: boolean;
  secretKeyMasked: string;
  hasCallbackToken: boolean;
  callbackTokenMasked: string;
  hasRequiredCredentials: boolean;
  operatorCurrency?: string;
  lastSyncedAt?: string | null;
  lastSyncStatus?: string | null;
  updatedAt?: string | null;
}

export interface SaveGameProviderPayload {
  id: GameProviderId;
  environment: PaymentGatewayEnvironment;
  isActive: boolean;
  priorityOrder: number;
  rtpOverride: number;
  ggrFeePercent: number;
  apiBaseUrl: string;
  launchEndpoint: string;
  gamesListEndpoint: string;
  agentCode?: string;
  agentToken?: string;
  secretKey?: string;
  callbackToken?: string;
  operatorCurrency?: string;
}

export interface ProviderLaunchResult {
  sessionToken: string;
  launchUrl: string | null;
  isSandbox: boolean;
  providerId: string;
  providerName: string;
  externalGameCode: string;
  message: string;
}

// --- Roleta Chinesa & Central de Promoções ---

export interface RouletteSlice {
  label: string;
  value: number;
  color: string;
}

export interface RouletteConfig {
  isActive: boolean;
  title: string;
  subtitle: string;
  currencyLabel: string;
  targetAmount: number;
  rewardCredits: number;
  initialMinAmount: number;
  initialMaxAmount: number;
  inviteHelpMin: number;
  inviteHelpMax: number;
  shareBoostAmount: number;
  freeSpinsPerCycle: number;
  cycleHours: number;
  rolloverMultiplier: number;
  requireApproval: boolean;
  slices: RouletteSlice[];
}

export interface RouletteCycle {
  id: string;
  userUid: string;
  status: 'in_progress' | 'ready_to_claim' | 'claimed' | 'expired';
  targetAmount: number;
  currentAmount: number;
  spinsLeft: number;
  shareBoostUsed: boolean;
  invitesCount: number;
  expiresAt: string;
  claimedAt?: string | null;
  createdAt: string;
}

export interface RouletteHelper {
  id: string;
  helperName: string;
  amountAdded: number;
  source: 'spin' | 'share' | 'referral_signup';
  createdAt: string;
}

export interface PromoEvent {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  badgeText: string;
  rewardCredits: number;
  minDeposit: number;
  targetAction: 'roulette' | 'deposit' | 'agency' | 'claim';
  isActive: boolean;
  sortOrder: number;
  claimed?: boolean;
}

export type PromoTaskType =
  | 'daily_checkin'
  | 'invite_friends'
  | 'wager_volume'
  | 'play_rounds'
  | 'first_deposit';

export interface PromoTask {
  id: string;
  title: string;
  description: string;
  taskType: PromoTaskType;
  targetValue: number;
  currentValue?: number;
  rewardCredits: number;
  isDaily: boolean;
  isActive: boolean;
  sortOrder: number;
  completed?: boolean;
  claimed?: boolean;
}

export interface VipTier {
  level: number;
  name: string;
  minWagered: number;
  levelUpBonus: number;
  rebatePercent: number;
  weeklyBonus: number;
  colorHex: string;
  isActive: boolean;
  unlocked?: boolean;
  claimed?: boolean;
}

export interface PromoRedeemCode {
  id: string;
  code: string;
  title: string;
  rewardCredits: number;
  maxUses: number;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
  createdAt?: string;
}

export interface PromoClaimRecord {
  id: string;
  userUid: string;
  userName?: string;
  userEmail?: string;
  sourceType: 'roulette' | 'event' | 'task' | 'rebate' | 'vip' | 'redeem_code' | 'mining';
  sourceRefId: string;
  title: string;
  amountCredits: number;
  status: 'pending' | 'claimed' | 'rejected';
  claimedAt?: string | null;
  createdAt: string;
}

export interface ReadyPendingItem {
  id: string;
  sourceType: 'task' | 'vip' | 'rebate';
  sourceRefId: string;
  title: string;
  amountCredits: number;
  actionable: boolean;
}

export interface PromotionsOverviewData {
  rouletteConfig: RouletteConfig;
  rouletteCycle: RouletteCycle | null;
  rouletteHelpers: RouletteHelper[];
  events: PromoEvent[];
  tasks: PromoTask[];
  vipTiers: VipTier[];
  userVip: {
    currentLevel: number;
    currentName: string;
    rebatePercent: number;
    totalWagered: number;
    nextLevel: number | null;
    nextName: string | null;
    nextMinWagered: number | null;
  };
  rebate: {
    rebatePercent: number;
    totalWagered: number;
    lastClaimedSnapshot: number;
    eligibleWagered: number;
    claimableCredits: number;
  };
  readyPendingItems: ReadyPendingItem[];
  pendingClaims: PromoClaimRecord[];
  claimHistory: PromoClaimRecord[];
  mining?: MiningStatus;
}

export interface MiningConfig {
  isActive: boolean;
  title: string;
  subtitle: string;
  scheduleTimes: string[];
  windowDurationMinutes: number;
  minRewardCredits: number;
  maxRewardCredits: number;
  dailyClaimLimit: number;
  minDepositRequired: number;
  minVipLevel: number;
  rolloverMultiplier: number;
}

export interface MiningSlotItem {
  time: string;
  startsAt: string;
  endsAt: string;
  status: 'open' | 'claimed' | 'missed' | 'upcoming';
  claimed: boolean;
  rewardCredits: number | null;
}

export interface MiningWinnerItem {
  id: string;
  displayName: string;
  slotTime: string;
  rewardCredits: number;
  createdAt: string;
}

export interface MiningStatus {
  config: MiningConfig;
  serverTime: string;
  isWindowOpen: boolean;
  activeSlotDate: string | null;
  activeSlotTime: string | null;
  activeSlotEndsAt: string | null;
  activeSlotSecondsLeft: number;
  nextSlotTime: string | null;
  nextSlotStartsAt: string | null;
  secondsUntilNextSlot: number;
  todaySlots: MiningSlotItem[];
  claimedTodayCount: number;
  alreadyClaimedActiveSlot: boolean;
  canClaimNow: boolean;
  ineligibleReason: string | null;
  recentWinners: MiningWinnerItem[];
}


