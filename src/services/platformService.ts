import {
  DEFAULT_BANNERS,
  DEFAULT_CATEGORIES,
  DEFAULT_GAME_PROVIDERS,
  DEFAULT_GAMES,
  DEFAULT_MINING_CONFIG,
  DEFAULT_MINING_STATUS,
  DEFAULT_PAYMENT_GATEWAYS,
  DEFAULT_POPUPS,
  DEFAULT_PROMO_EVENTS,
  DEFAULT_PROMO_TASKS,
  DEFAULT_ROULETTE_CONFIG,
  DEFAULT_SETTINGS,
  DEFAULT_VIP_TIERS,
} from '../data/catalogDefaults';
import type {
  ActivePaymentGatewaySummary,
  AdminDashboardMetrics,
  AdminLiveFeedItem,
  AgentProfile,
  AuditLogEntry,
  DemoGame,
  GameCategory,
  GameProviderConfig,
  GameProviderId,
  GameSessionRecord,
  LeaderboardEntry,
  LobbyBanner,
  MiningConfig,
  MiningStatus,
  PaymentGatewayConfig,
  PaymentGatewayId,
  PaymentOrder,
  PermissionMatrixRow,
  PlatformNotification,
  PlatformSettings,
  PromoClaimRecord,
  PromoEvent,
  PromoPopup,
  PromoRedeemCode,
  PromoTask,
  PromotionsOverviewData,
  ProviderLaunchResult,
  ReferralRecord,
  RouletteConfig,
  RouletteCycle,
  RouletteHelper,
  SaveGameProviderPayload,
  SavePaymentGatewayPayload,
  SupportTicket,
  UserProfile,
  UserRole,
  UserSession,
  VipTier,
  VirtualTransaction,
  VirtualWallet,
} from '../types/platform';
import { apiRequest, apiUploadFile, setAuthToken } from './apiClient';

export function getDeviceLabel(): { deviceLabel: string; browserInfo: string } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Web Client';
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(ua);
  const browser = /Chrome/i.test(ua)
    ? 'Chrome'
    : /Firefox/i.test(ua)
      ? 'Firefox'
      : /Safari/i.test(ua)
        ? 'Safari'
        : 'Navegador Web';
  return {
    deviceLabel: isMobile ? `Celular · ${browser}` : `Desktop · ${browser}`,
    browserInfo: ua.slice(0, 150),
  };
}

// --- Autenticação e Sessão PHP ---

export async function checkAdminBootstrapStatus(): Promise<boolean> {
  try {
    const res = await apiRequest<{ claimed: boolean }>('auth.php?action=admin_bootstrap_status');
    return Boolean(res.claimed);
  } catch {
    return true;
  }
}

export async function claimInitialSuperAdmin(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<{ profile: UserProfile; wallet: VirtualWallet }> {
  const dev = getDeviceLabel();
  const res = await apiRequest<{
    token: string;
    profile: UserProfile;
    wallet: VirtualWallet;
  }>('auth.php?action=admin_bootstrap_claim', {
    method: 'POST',
    body: { ...params, ...dev },
  });
  setAuthToken(res.token);
  return { profile: res.profile, wallet: res.wallet };
}

export async function registerAccount(params: {
  displayName: string;
  email: string;
  phone?: string;
  password: string;
  referredByCode?: string;
}): Promise<{ profile: UserProfile; wallet: VirtualWallet }> {
  const dev = getDeviceLabel();
  const res = await apiRequest<{
    token: string;
    profile: UserProfile;
    wallet: VirtualWallet;
  }>('auth.php?action=register', {
    method: 'POST',
    body: { ...params, ...dev },
  });
  setAuthToken(res.token);
  return { profile: res.profile, wallet: res.wallet };
}

export async function loginAccount(params: {
  email: string;
  password: string;
}): Promise<{ profile: UserProfile; wallet: VirtualWallet }> {
  const dev = getDeviceLabel();
  const res = await apiRequest<{
    token: string;
    profile: UserProfile;
    wallet: VirtualWallet;
  }>('auth.php?action=login', {
    method: 'POST',
    body: { ...params, ...dev },
  });
  setAuthToken(res.token);
  return { profile: res.profile, wallet: res.wallet };
}

export async function logoutAccount(): Promise<void> {
  try {
    await apiRequest('auth.php?action=logout', { method: 'POST', requireAuth: true });
  } catch {
    // ignore if already expired
  } finally {
    setAuthToken(null);
  }
}

export async function requestPasswordReset(email: string): Promise<string> {
  const res = await apiRequest<{ message: string }>('auth.php?action=request_reset', {
    method: 'POST',
    body: { email },
  });
  return res.message;
}

export async function verifyUserEmail(): Promise<boolean> {
  const res = await apiRequest<{ emailVerified: boolean }>('auth.php?action=verify_email', {
    method: 'POST',
    requireAuth: true,
  });
  return res.emailVerified;
}

// --- Perfil e Sessões ---

export async function updateUserProfileInfo(
  _uid: string,
  displayName: string,
  phone: string
): Promise<void> {
  await apiRequest('profile.php?action=update', {
    method: 'POST',
    body: { displayName, phone },
    requireAuth: true,
  });
}

export async function fetchUserSessions(_uid: string): Promise<UserSession[]> {
  const res = await apiRequest<{ sessions: UserSession[] }>('profile.php?action=sessions', {
    requireAuth: true,
  });
  return res.sessions;
}

export async function revokeUserSession(_uid: string, sessionId: string): Promise<void> {
  await apiRequest('profile.php?action=revoke_session', {
    method: 'POST',
    body: { sessionId },
    requireAuth: true,
  });
}

// --- Carteira e Jogos ---

export async function fetchTransactions(_uid: string): Promise<VirtualTransaction[]> {
  const res = await apiRequest<{ transactions: VirtualTransaction[] }>(
    'wallet.php?action=transactions',
    { requireAuth: true }
  );
  return res.transactions;
}

export async function claimDailyDemoReload(
  _uid: string,
  _currentWallet: VirtualWallet,
  _reloadAmount: number
): Promise<VirtualWallet> {
  const res = await apiRequest<{ wallet: VirtualWallet }>('wallet.php?action=daily_reload', {
    method: 'POST',
    requireAuth: true,
  });
  return res.wallet;
}

export async function fetchGameSessions(_uid: string): Promise<GameSessionRecord[]> {
  const res = await apiRequest<{ sessions: GameSessionRecord[] }>('games.php?action=history', {
    requireAuth: true,
  });
  return res.sessions;
}

export async function recordDemoGameRound(params: {
  uid: string;
  displayName: string;
  game: DemoGame;
  betAmount: number;
  winAmount: number;
  multiplier: number;
  outcome: 'win' | 'loss' | 'push';
  summary: string;
  currentWallet: VirtualWallet;
}): Promise<VirtualWallet> {
  const res = await apiRequest<{ wallet: VirtualWallet }>('games.php?action=play_round', {
    method: 'POST',
    requireAuth: true,
    body: {
      gameId: params.game.id,
      gameTitle: params.game.title,
      categorySlug: params.game.categorySlug,
      betAmount: params.betAmount,
      winAmount: params.winAmount,
      multiplier: params.multiplier,
      outcome: params.outcome,
      summary: params.summary,
    },
  });
  return res.wallet;
}

// --- Catálogo Público e Ranking ---

export async function fetchPublicCatalog(): Promise<{
  games: DemoGame[];
  categories: GameCategory[];
  banners: LobbyBanner[];
  settings: PlatformSettings;
  notifications: PlatformNotification[];
  popups: PromoPopup[];
}> {
  try {
    const res = await apiRequest<{
      games?: DemoGame[];
      categories?: GameCategory[];
      banners?: LobbyBanner[];
      settings?: PlatformSettings | null;
      notifications?: PlatformNotification[];
      popups?: PromoPopup[];
    }>('catalog.php?action=all');

    return {
      games: res.games && res.games.length > 0 ? res.games : DEFAULT_GAMES,
      categories: res.categories && res.categories.length > 0 ? res.categories : DEFAULT_CATEGORIES,
      banners: res.banners && res.banners.length > 0 ? res.banners : DEFAULT_BANNERS,
      settings: res.settings || DEFAULT_SETTINGS,
      notifications: res.notifications || [],
      popups: res.popups ?? DEFAULT_POPUPS,
    };
  } catch {
    return {
      games: DEFAULT_GAMES,
      categories: DEFAULT_CATEGORIES,
      banners: DEFAULT_BANNERS,
      settings: DEFAULT_SETTINGS,
      notifications: [],
      popups: DEFAULT_POPUPS,
    };
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const res = await apiRequest<{ entries: LeaderboardEntry[] }>('catalog.php?action=leaderboard');
    return res.entries || [];
  } catch {
    return [];
  }
}

// --- Centro de Agentes e Afiliados ---

export async function trackReferralVisit(code: string, sourcePage: string): Promise<void> {
  const cleanCode = code.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  if (cleanCode.length < 3) return;
  try {
    await apiRequest('agency.php?action=track_click', {
      method: 'POST',
      body: { code: cleanCode, sourcePage },
    });
  } catch {
    // non-blocking
  }
}

export async function fetchAgencyDashboard(
  _uid: string,
  _userProfile: UserProfile
): Promise<{
  agent: AgentProfile;
  referrals: ReferralRecord[];
  subagents: AgentProfile[];
  clicksCount: number;
}> {
  return apiRequest<{
    agent: AgentProfile;
    referrals: ReferralRecord[];
    subagents: AgentProfile[];
    clicksCount: number;
  }>('agency.php?action=dashboard', { requireAuth: true });
}

// --- Suporte ---

export async function createSupportTicket(
  _uid: string,
  _userEmail: string,
  subject: string,
  message: string
): Promise<void> {
  await apiRequest('support.php', {
    method: 'POST',
    requireAuth: true,
    body: { subject, message },
  });
}

export async function fetchUserTickets(_uid: string): Promise<SupportTicket[]> {
  const res = await apiRequest<{ tickets: SupportTicket[] }>('support.php', {
    requireAuth: true,
  });
  return res.tickets || [];
}

// --- Painel Administrativo ---

const EMPTY_METRICS: AdminDashboardMetrics = {
  totalUsers: 0,
  newUsersToday: 0,
  onlineUsersCount: 0,
  activeBettorsTotal: 0,
  activeBettorsToday: 0,
  roundsTotal: 0,
  roundsToday: 0,
  totalAgents: 0,
  totalClicks: 0,
  activeGames: 0,
  activeGatewaysCount: 0,
  activeProvidersCount: 0,
  activePopupsCount: 0,
  activeRouletteCyclesCount: 0,
  totalPromoCreditsClaimed: 0,
  depositsTotalAmount: 0,
  depositsTodayAmount: 0,
  depositsTodayCount: 0,
  withdrawalsPendingCount: 0,
  withdrawalsPaidAmount: 0,
  depositsPaidCount: 0,
  depositsPendingCount: 0,
  uniqueDepositors: 0,
  conversionRatePercent: 0,
  userToDepositRatePercent: 0,
  totalWagered: 0,
  totalPrizesPaid: 0,
  wageredToday: 0,
  prizesPaidToday: 0,
  ggrToday: 0,
  grossGgr: 0,
  realRtpPercent: 0,
  avgProviderGgrFeePercent: 7.5,
  estimatedProviderCost: 0,
  estimatedNetGgr: 0,
  totalDepositBonusesCredits: 0,
  totalCpaPaidAmount: 0,
  cpaByLevel: {
    n1Amount: 0,
    n1Count: 0,
    n2Amount: 0,
    n2Count: 0,
    n3Amount: 0,
    n3Count: 0,
  },
  totalRolloverTarget: 0,
  totalRolloverProgress: 0,
  netCashFlowBrl: 0,
};

export async function fetchAdminDashboardData(): Promise<{
  users: UserProfile[];
  agents: AgentProfile[];
  games: DemoGame[];
  categories: GameCategory[];
  banners: LobbyBanner[];
  permissions: PermissionMatrixRow[];
  auditLogs: AuditLogEntry[];
  notifications: PlatformNotification[];
  tickets: SupportTicket[];
  settings: PlatformSettings;
  gateways: PaymentGatewayConfig[];
  providers: GameProviderConfig[];
  metrics: AdminDashboardMetrics;
  rouletteConfig: RouletteConfig;
  promoEvents: PromoEvent[];
  promoTasks: PromoTask[];
  vipTiers: VipTier[];
  promoCodes: PromoRedeemCode[];
  pendingPromoClaims: PromoClaimRecord[];
  popups: PromoPopup[];
  liveFeed: AdminLiveFeedItem[];
  miningConfig: MiningConfig;
}> {
  const res = await apiRequest<{
    users: UserProfile[];
    agents: AgentProfile[];
    games: DemoGame[];
    categories: GameCategory[];
    banners: LobbyBanner[];
    permissions: PermissionMatrixRow[];
    auditLogs: AuditLogEntry[];
    notifications: PlatformNotification[];
    tickets: SupportTicket[];
    settings: PlatformSettings | null;
    gateways?: PaymentGatewayConfig[];
    providers?: GameProviderConfig[];
    metrics?: AdminDashboardMetrics;
    rouletteConfig?: RouletteConfig;
    promoEvents?: PromoEvent[];
    promoTasks?: PromoTask[];
    vipTiers?: VipTier[];
    promoCodes?: PromoRedeemCode[];
    pendingPromoClaims?: PromoClaimRecord[];
    popups?: PromoPopup[];
    liveFeed?: AdminLiveFeedItem[];
    miningConfig?: MiningConfig;
  }>('admin.php?action=dashboard', { requireAuth: true });

  return {
    ...res,
    settings: res.settings || DEFAULT_SETTINGS,
    gateways:
      res.gateways && res.gateways.length > 0 ? res.gateways : DEFAULT_PAYMENT_GATEWAYS,
    providers:
      res.providers && res.providers.length > 0 ? res.providers : DEFAULT_GAME_PROVIDERS,
    metrics: res.metrics || EMPTY_METRICS,
    rouletteConfig: res.rouletteConfig || DEFAULT_ROULETTE_CONFIG,
    promoEvents: res.promoEvents && res.promoEvents.length > 0 ? res.promoEvents : DEFAULT_PROMO_EVENTS,
    promoTasks: res.promoTasks && res.promoTasks.length > 0 ? res.promoTasks : DEFAULT_PROMO_TASKS,
    vipTiers: res.vipTiers && res.vipTiers.length > 0 ? res.vipTiers : DEFAULT_VIP_TIERS,
    promoCodes: res.promoCodes || [],
    pendingPromoClaims: res.pendingPromoClaims || [],
    popups: res.popups || DEFAULT_POPUPS,
    liveFeed: res.liveFeed || [],
    miningConfig: res.miningConfig || DEFAULT_MINING_CONFIG,
  };
}

export async function adminSyncDefaultCatalog(_actor: { uid: string; email: string }): Promise<void> {
  await apiRequest('admin.php?action=sync_catalog', {
    method: 'POST',
    requireAuth: true,
    body: {},
  });
}

export async function adminUpdateUserRoleStatus(
  _actor: { uid: string; email: string },
  targetUid: string,
  role: UserRole,
  status: 'active' | 'suspended'
): Promise<void> {
  await apiRequest('admin.php?action=update_user', {
    method: 'POST',
    requireAuth: true,
    body: { targetUid, role, status },
  });
}

export async function adminAdjustUserCredits(
  _actor: { uid: string; email: string },
  targetUid: string,
  deltaAmount: number
): Promise<void> {
  await apiRequest('admin.php?action=adjust_credits', {
    method: 'POST',
    requireAuth: true,
    body: { targetUid, deltaAmount },
  });
}

export async function adminSaveGame(
  _actor: { uid: string; email: string },
  game: DemoGame
): Promise<void> {
  await apiRequest('admin.php?action=save_game', {
    method: 'POST',
    requireAuth: true,
    body: game,
  });
}

export async function adminDeleteGame(
  _actor: { uid: string; email: string },
  gameId: string
): Promise<void> {
  await apiRequest('admin.php?action=delete_game', {
    method: 'POST',
    requireAuth: true,
    body: { gameId },
  });
}

export async function adminSaveCategory(
  _actor: { uid: string; email: string },
  category: GameCategory
): Promise<void> {
  await apiRequest('admin.php?action=save_category', {
    method: 'POST',
    requireAuth: true,
    body: category,
  });
}

export async function adminSaveBanner(
  _actor: { uid: string; email: string },
  banner: LobbyBanner
): Promise<void> {
  await apiRequest('admin.php?action=save_banner', {
    method: 'POST',
    requireAuth: true,
    body: banner,
  });
}

export async function adminPublishNotification(
  _actor: { uid: string; email: string },
  notif: { title: string; message: string; category: 'promo' | 'system' | 'agency' }
): Promise<void> {
  await apiRequest('admin.php?action=publish_notification', {
    method: 'POST',
    requireAuth: true,
    body: notif,
  });
}

export async function adminSavePermission(
  _actor: { uid: string; email: string },
  row: PermissionMatrixRow
): Promise<void> {
  await apiRequest('admin.php?action=save_permission', {
    method: 'POST',
    requireAuth: true,
    body: row,
  });
}

export async function adminSaveSettings(
  _actor: { uid: string; email: string },
  settings: PlatformSettings
): Promise<PlatformSettings | null> {
  const res = await apiRequest<{ ok: boolean; settings?: PlatformSettings | null }>(
    'admin.php?action=save_settings',
    {
      method: 'POST',
      requireAuth: true,
      body: settings,
    }
  );
  return res.settings ?? null;
}

export async function adminResolveTicket(
  _actor: { uid: string; email: string },
  ticket: SupportTicket
): Promise<void> {
  if (!ticket.id) return;
  await apiRequest('admin.php?action=resolve_ticket', {
    method: 'POST',
    requireAuth: true,
    body: { ticketId: ticket.id },
  });
}

// --- Gateways PIX (Admin & Carteira) ---

export async function fetchAdminGateways(): Promise<PaymentGatewayConfig[]> {
  const res = await apiRequest<{ gateways: PaymentGatewayConfig[] }>(
    'admin.php?action=gateways',
    { requireAuth: true }
  );
  return res.gateways && res.gateways.length > 0 ? res.gateways : DEFAULT_PAYMENT_GATEWAYS;
}

export async function adminSaveGateway(
  payload: SavePaymentGatewayPayload
): Promise<PaymentGatewayConfig | null> {
  const res = await apiRequest<{ ok: boolean; gateway: PaymentGatewayConfig | null }>(
    'admin.php?action=save_gateway',
    {
      method: 'POST',
      requireAuth: true,
      body: payload,
    }
  );
  return res.gateway;
}

export async function adminToggleGateway(params: {
  gatewayId: PaymentGatewayId;
  isActive?: boolean;
  setDefault?: boolean;
}): Promise<void> {
  await apiRequest('admin.php?action=toggle_gateway', {
    method: 'POST',
    requireAuth: true,
    body: params,
  });
}

export async function adminTestGateway(
  gatewayId: PaymentGatewayId
): Promise<{ ok: boolean; message: string }> {
  return apiRequest<{ ok: boolean; message: string }>('admin.php?action=test_gateway', {
    method: 'POST',
    requireAuth: true,
    body: { gatewayId },
  });
}

export async function fetchActiveGatewaysAndOrders(): Promise<{
  activeGateways: ActivePaymentGatewaySummary[];
  orders: PaymentOrder[];
}> {
  try {
    return await apiRequest<{
      activeGateways: ActivePaymentGatewaySummary[];
      orders: PaymentOrder[];
    }>('payments.php?action=overview', { requireAuth: true });
  } catch {
    return { activeGateways: [], orders: [] };
  }
}

export async function createPixOrder(params: {
  gatewayId?: PaymentGatewayId;
  amount: number;
}): Promise<PaymentOrder> {
  const res = await apiRequest<{ order: PaymentOrder }>('payments.php?action=create_order', {
    method: 'POST',
    requireAuth: true,
    body: params,
  });
  return res.order;
}

export async function simulateSandboxPixPaid(orderUid: string): Promise<VirtualWallet | null> {
  const res = await apiRequest<{ ok: boolean; wallet: VirtualWallet | null }>(
    'payments.php?action=simulate_paid',
    {
      method: 'POST',
      requireAuth: true,
      body: { orderUid },
    }
  );
  return res.wallet;
}

// --- Fornecedores de API de Jogos ---

export async function adminSaveProvider(
  payload: SaveGameProviderPayload
): Promise<GameProviderConfig | null> {
  const res = await apiRequest<{ ok: boolean; provider: GameProviderConfig | null }>(
    'admin.php?action=save_provider',
    {
      method: 'POST',
      requireAuth: true,
      body: payload,
    }
  );
  return res.provider;
}

export async function adminToggleProvider(params: {
  providerId: GameProviderId;
  isActive: boolean;
}): Promise<void> {
  await apiRequest('admin.php?action=toggle_provider', {
    method: 'POST',
    requireAuth: true,
    body: params,
  });
}

export async function adminTestProvider(
  providerId: GameProviderId
): Promise<{ ok: boolean; message: string }> {
  return apiRequest<{ ok: boolean; message: string }>('admin.php?action=test_provider', {
    method: 'POST',
    requireAuth: true,
    body: { providerId },
  });
}

export async function adminSyncProviderGames(
  providerId: GameProviderId
): Promise<{ ok: boolean; count: number; message: string }> {
  return apiRequest<{ ok: boolean; count: number; message: string }>(
    'admin.php?action=sync_provider_games',
    {
      method: 'POST',
      requireAuth: true,
      body: { providerId },
    }
  );
}

export async function launchProviderGame(gameId: string): Promise<ProviderLaunchResult> {
  return apiRequest<ProviderLaunchResult>('games.php?action=launch_provider_game', {
    method: 'POST',
    requireAuth: true,
    body: { gameId },
  });
}

// --- Promoções Chinesas & Roleta da Fortuna ---

export async function fetchPromotionsOverview(isAuthenticated: boolean): Promise<PromotionsOverviewData> {
  try {
    return await apiRequest<PromotionsOverviewData>('promotions.php?action=overview', {
      requireAuth: isAuthenticated,
    });
  } catch {
    return {
      rouletteConfig: DEFAULT_ROULETTE_CONFIG,
      rouletteCycle: null,
      rouletteHelpers: [],
      events: DEFAULT_PROMO_EVENTS,
      tasks: DEFAULT_PROMO_TASKS,
      vipTiers: DEFAULT_VIP_TIERS,
      userVip: {
        currentLevel: 1,
        currentName: 'VIP 1 · Bronze Imperial',
        rebatePercent: 0.3,
        totalWagered: 0,
        nextLevel: 2,
        nextName: 'VIP 2 · Prata Nobre',
        nextMinWagered: 5000,
      },
      rebate: {
        rebatePercent: 0.3,
        totalWagered: 0,
        lastClaimedSnapshot: 0,
        eligibleWagered: 0,
        claimableCredits: 0,
      },
      readyPendingItems: [],
      pendingClaims: [],
      claimHistory: [],
      mining: DEFAULT_MINING_STATUS,
    };
  }
}

export async function spinChineseRoulette(): Promise<{
  ok: boolean;
  addedAmount: number;
  sliceIndex: number;
  wonLabel: string;
  cycle: RouletteCycle;
  helpers: RouletteHelper[];
}> {
  return apiRequest('promotions.php?action=roulette_spin', {
    method: 'POST',
    requireAuth: true,
    body: {},
  });
}

export async function boostRouletteByShare(): Promise<{
  ok: boolean;
  alreadyUsed: boolean;
  addedAmount: number;
  cycle: RouletteCycle;
  helpers: RouletteHelper[];
}> {
  return apiRequest('promotions.php?action=roulette_share_boost', {
    method: 'POST',
    requireAuth: true,
    body: {},
  });
}

export async function claimRoulettePrize(): Promise<{
  ok: boolean;
  pendingApproval: boolean;
  rewardCredits: number;
  wallet: VirtualWallet | null;
}> {
  return apiRequest('promotions.php?action=roulette_claim', {
    method: 'POST',
    requireAuth: true,
    body: {},
  });
}

export async function claimPromoEvent(eventId: string): Promise<{
  ok: boolean;
  rewardCredits: number;
  wallet: VirtualWallet;
}> {
  return apiRequest('promotions.php?action=claim_event', {
    method: 'POST',
    requireAuth: true,
    body: { eventId },
  });
}

export async function claimPromoTask(taskId: string): Promise<{
  ok: boolean;
  rewardCredits: number;
  wallet: VirtualWallet;
}> {
  return apiRequest('promotions.php?action=claim_task', {
    method: 'POST',
    requireAuth: true,
    body: { taskId },
  });
}

export async function claimRebateBonus(): Promise<{
  ok: boolean;
  rewardCredits: number;
  wallet: VirtualWallet;
}> {
  return apiRequest('promotions.php?action=claim_rebate', {
    method: 'POST',
    requireAuth: true,
    body: {},
  });
}

export async function claimVipLevelBonus(level: number): Promise<{
  ok: boolean;
  rewardCredits: number;
  wallet: VirtualWallet;
}> {
  return apiRequest('promotions.php?action=claim_vip', {
    method: 'POST',
    requireAuth: true,
    body: { level },
  });
}

export async function redeemPromoCode(code: string): Promise<{
  ok: boolean;
  rewardCredits: number;
  wallet: VirtualWallet;
}> {
  return apiRequest('promotions.php?action=redeem_code', {
    method: 'POST',
    requireAuth: true,
    body: { code },
  });
}

export async function claimAllPendingPromos(): Promise<{
  ok: boolean;
  claimedCount: number;
  totalReward: number;
  wallet: VirtualWallet;
}> {
  return apiRequest('promotions.php?action=claim_all_pending', {
    method: 'POST',
    requireAuth: true,
    body: {},
  });
}

export async function claimMiningBonus(): Promise<{
  ok: boolean;
  rewardCredits: number;
  slotTime: string;
  wallet: VirtualWallet;
  mining: MiningStatus;
}> {
  return apiRequest('promotions.php?action=claim_mining', {
    method: 'POST',
    requireAuth: true,
    body: {},
  });
}

// --- Admin Promo, Roleta & Mineração ---

export async function adminSaveMiningConfig(config: MiningConfig): Promise<MiningConfig> {
  const res = await apiRequest<{ ok: boolean; miningConfig: MiningConfig }>(
    'admin.php?action=save_mining_config',
    {
      method: 'POST',
      requireAuth: true,
      body: config,
    }
  );
  return res.miningConfig;
}

export async function adminSaveRouletteConfig(config: RouletteConfig): Promise<RouletteConfig> {
  const res = await apiRequest<{ ok: boolean; rouletteConfig: RouletteConfig }>(
    'admin.php?action=save_roulette_config',
    {
      method: 'POST',
      requireAuth: true,
      body: config,
    }
  );
  return res.rouletteConfig;
}

export async function adminSavePromoEvent(event: PromoEvent): Promise<void> {
  await apiRequest('admin.php?action=save_promo_event', {
    method: 'POST',
    requireAuth: true,
    body: event,
  });
}

export async function adminDeletePromoEvent(id: string): Promise<void> {
  await apiRequest('admin.php?action=delete_promo_event', {
    method: 'POST',
    requireAuth: true,
    body: { id },
  });
}

export async function adminSavePromoTask(task: PromoTask): Promise<void> {
  await apiRequest('admin.php?action=save_promo_task', {
    method: 'POST',
    requireAuth: true,
    body: task,
  });
}

export async function adminDeletePromoTask(id: string): Promise<void> {
  await apiRequest('admin.php?action=delete_promo_task', {
    method: 'POST',
    requireAuth: true,
    body: { id },
  });
}

export async function adminSaveVipTier(tier: VipTier): Promise<void> {
  await apiRequest('admin.php?action=save_vip_tier', {
    method: 'POST',
    requireAuth: true,
    body: tier,
  });
}

export async function adminSavePromoCode(code: Partial<PromoRedeemCode>): Promise<void> {
  await apiRequest('admin.php?action=save_promo_code', {
    method: 'POST',
    requireAuth: true,
    body: code,
  });
}

export async function adminDeletePromoCode(id: string): Promise<void> {
  await apiRequest('admin.php?action=delete_promo_code', {
    method: 'POST',
    requireAuth: true,
    body: { id },
  });
}

export async function adminResolvePromoClaim(
  claimId: string,
  decision: 'approve' | 'reject'
): Promise<void> {
  await apiRequest('admin.php?action=resolve_promo_claim', {
    method: 'POST',
    requireAuth: true,
    body: { claimId, decision },
  });
}

// --- Upload de Banners, Popups Promocionais e 12 Temas ---

export async function adminUploadBannerImage(file: File): Promise<{
  ok: boolean;
  url: string;
  mime: string;
  size: number;
}> {
  const fd = new FormData();
  fd.append('file', file);
  return apiUploadFile('upload.php?action=upload_banner', fd);
}

export async function adminDeleteBanner(id: string): Promise<void> {
  await apiRequest('admin.php?action=delete_banner', {
    method: 'POST',
    requireAuth: true,
    body: { id },
  });
}

export async function adminSavePopup(popup: PromoPopup): Promise<void> {
  await apiRequest('admin.php?action=save_popup', {
    method: 'POST',
    requireAuth: true,
    body: popup,
  });
}

export async function adminDeletePopup(id: string): Promise<void> {
  await apiRequest('admin.php?action=delete_popup', {
    method: 'POST',
    requireAuth: true,
    body: { id },
  });
}

export async function adminSaveTheme(themeId: string): Promise<string> {
  const res = await apiRequest<{ ok: boolean; activeTheme: string }>(
    'admin.php?action=save_theme',
    {
      method: 'POST',
      requireAuth: true,
      body: { themeId },
    }
  );
  return res.activeTheme;
}


