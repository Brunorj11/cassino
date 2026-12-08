import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Coins,
  Copy,
  Cpu,
  Database,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  GitBranch,
  Image as ImageIcon,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  Palette,
  Percent,
  Plus,
  Radio,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Trash2,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_GAME_PROVIDERS,
  DEFAULT_MINING_CONFIG,
  DEFAULT_PAYMENT_GATEWAYS,
  DEFAULT_ROULETTE_CONFIG,
  GAME_PROVIDER_SPECS,
  PAYMENT_GATEWAY_SPECS,
} from '../data/catalogDefaults';
import { PLATFORM_THEMES } from '../data/themes';
import {
  adminAdjustUserCredits,
  adminDeleteGame,
  adminResolveTicket,
  adminSaveCategory,
  adminSaveGame,
  adminSaveGateway,
  adminSavePermission,
  adminSaveProvider,
  adminSaveSettings,
  adminSyncDefaultCatalog,
  adminSyncProviderGames,
  adminTestGateway,
  adminTestProvider,
  adminToggleGateway,
  adminToggleProvider,
  adminUpdateUserRoleStatus,
  fetchAdminDashboardData,
} from '../services/platformService';
import type {
  AdminDashboardMetrics,
  AdminLiveFeedItem,
  AgentProfile,
  AuditLogEntry,
  DemoGame,
  GameCategory,
  GameEngineType,
  GameProviderConfig,
  GameProviderId,
  LobbyBanner,
  MiningConfig,
  PaymentGatewayConfig,
  PaymentGatewayEnvironment,
  PaymentGatewayId,
  PermissionMatrixRow,
  PlatformNotification,
  PlatformSettings,
  PromoClaimRecord,
  PromoEvent,
  PromoPopup,
  PromoRedeemCode,
  PromoTask,
  RouletteConfig,
  SupportTicket,
  UserProfile,
  UserRole,
  VipTier,
} from '../types/platform';
import { AdminPromotionsTab } from './AdminPromotionsTab';
import { AdminThemesTab } from './AdminThemesTab';
import { AdminBannersPopupsTab } from './AdminBannersPopupsTab';

interface AdminPanelViewProps {
  currentUser: UserProfile | null;
  isAdmin: boolean;
  onCatalogRefresh: () => Promise<void>;
}

type AdminTab =
  | 'overview'
  | 'themes'
  | 'banners'
  | 'rules'
  | 'promotions'
  | 'gateways'
  | 'providers'
  | 'games'
  | 'users'
  | 'agents'
  | 'permissions'
  | 'audit'
  | 'settings';

const INITIAL_METRICS: AdminDashboardMetrics = {
  totalUsers: 0,
  newUsersToday: 0,
  totalAgents: 0,
  totalClicks: 0,
  activeGames: 0,
  activeGatewaysCount: 0,
  activeProvidersCount: 0,
  depositsTotalAmount: 0,
  depositsPaidCount: 0,
  depositsPendingCount: 0,
  uniqueDepositors: 0,
  conversionRatePercent: 0,
  userToDepositRatePercent: 0,
  totalWagered: 0,
  totalPrizesPaid: 0,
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

export function AdminPanelView({
  currentUser,
  isAdmin,
  onCatalogRefresh,
}: AdminPanelViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [games, setGames] = useState<DemoGame[]>([]);
  const [categories, setCategories] = useState<GameCategory[]>([]);
  const [banners, setBanners] = useState<LobbyBanner[]>([]);
  const [permissions, setPermissions] = useState<PermissionMatrixRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [metrics, setMetrics] = useState<AdminDashboardMetrics>(INITIAL_METRICS);
  const [gateways, setGateways] = useState<PaymentGatewayConfig[]>(DEFAULT_PAYMENT_GATEWAYS);
  const [providers, setProviders] = useState<GameProviderConfig[]>(DEFAULT_GAME_PROVIDERS);
  const [rouletteConfig, setRouletteConfig] = useState<RouletteConfig>(DEFAULT_ROULETTE_CONFIG);
  const [miningConfig, setMiningConfig] = useState<MiningConfig>(DEFAULT_MINING_CONFIG);
  const [promoEvents, setPromoEvents] = useState<PromoEvent[]>([]);
  const [promoTasks, setPromoTasks] = useState<PromoTask[]>([]);
  const [vipTiers, setVipTiers] = useState<VipTier[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoRedeemCode[]>([]);
  const [pendingPromoClaims, setPendingPromoClaims] = useState<PromoClaimRecord[]>([]);
  const [popups, setPopups] = useState<PromoPopup[]>([]);
  const [liveFeed, setLiveFeed] = useState<AdminLiveFeedItem[]>([]);
  const [livePollingEnabled, setLivePollingEnabled] = useState(true);

  // Rules & Meta CAPI state
  const [fbCapiTokenInput, setFbCapiTokenInput] = useState('');
  const [clearFbCapiToken, setClearFbCapiToken] = useState(false);
  const [showFbToken, setShowFbToken] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [gameRtpDrafts, setGameRtpDrafts] = useState<Record<string, number>>({});

  // Gateway form state
  const [selectedGatewayId, setSelectedGatewayId] = useState<PaymentGatewayId>('suitpay');
  const [gwEnv, setGwEnv] = useState<PaymentGatewayEnvironment>('sandbox');
  const [gwActive, setGwActive] = useState(false);
  const [gwDefault, setGwDefault] = useState(false);
  const [gwBaseUrl, setGwBaseUrl] = useState('');
  const [gwMinAmount, setGwMinAmount] = useState(10);
  const [gwMaxAmount, setGwMaxAmount] = useState(50000);
  const [gwFeePercent, setGwFeePercent] = useState(0);
  const [gwPixKey, setGwPixKey] = useState('');
  const [gwClientId, setGwClientId] = useState('');
  const [gwClientSecret, setGwClientSecret] = useState('');
  const [gwApiKey, setGwApiKey] = useState('');
  const [gwWebhookSecret, setGwWebhookSecret] = useState('');
  const [showSecrets, setShowSecrets] = useState(false);
  const [gwSaving, setGwSaving] = useState(false);
  const [gwTesting, setGwTesting] = useState(false);
  const [gwFeedback, setGwFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Game Provider form state
  const [selectedProviderId, setSelectedProviderId] = useState<GameProviderId>('fiverplay');
  const [provEnv, setProvEnv] = useState<PaymentGatewayEnvironment>('sandbox');
  const [provActive, setProvActive] = useState(false);
  const [provRtp, setProvRtp] = useState(96.8);
  const [provGgrFee, setProvGgrFee] = useState(7.5);
  const [provBaseUrl, setProvBaseUrl] = useState('');
  const [provLaunchEp, setProvLaunchEp] = useState('');
  const [provGamesEp, setProvGamesEp] = useState('');
  const [provCurrency, setProvCurrency] = useState('BRL');
  const [provAgentCode, setProvAgentCode] = useState('');
  const [provAgentToken, setProvAgentToken] = useState('');
  const [provSecretKey, setProvSecretKey] = useState('');
  const [provCallbackToken, setProvCallbackToken] = useState('');
  const [showProvSecrets, setShowProvSecrets] = useState(false);
  const [provSaving, setProvSaving] = useState(false);
  const [provTesting, setProvTesting] = useState(false);
  const [provSyncing, setProvSyncing] = useState(false);
  const [provFeedback, setProvFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Forms
  const [userSearch, setUserSearch] = useState('');
  const [newGameTitle, setNewGameTitle] = useState('');
  const [newGameCat, setNewGameCat] = useState('slots');
  const [newGameEngine, setNewGameEngine] = useState<GameEngineType>('slots');
  const [newGameProviderId, setNewGameProviderId] = useState('');
  const [newGameExternalCode, setNewGameExternalCode] = useState('');
  const [newCatName, setNewCatName] = useState('');

  const actor = currentUser
    ? { uid: currentUser.uid, email: currentUser.email }
    : { uid: 'admin', email: 'admin@aurumplay.demo' };

  const syncGatewayForm = (gw: PaymentGatewayConfig) => {
    setSelectedGatewayId(gw.id);
    setGwEnv(gw.environment);
    setGwActive(gw.isActive);
    setGwDefault(gw.isDefault);
    setGwBaseUrl(gw.apiBaseUrl);
    setGwMinAmount(gw.minAmount);
    setGwMaxAmount(gw.maxAmount);
    setGwFeePercent(gw.feePercent);
    setGwPixKey(gw.pixKeyOrAccount || '');
    setGwClientId('');
    setGwClientSecret('');
    setGwApiKey('');
    setGwWebhookSecret('');
    setGwFeedback(null);
  };

  const syncProviderForm = (pv: GameProviderConfig) => {
    setSelectedProviderId(pv.id);
    setProvEnv(pv.environment);
    setProvActive(pv.isActive);
    setProvRtp(pv.rtpOverride);
    setProvGgrFee(pv.ggrFeePercent ?? 7.5);
    setProvBaseUrl(pv.apiBaseUrl);
    setProvLaunchEp(pv.launchEndpoint);
    setProvGamesEp(pv.gamesListEndpoint);
    setProvCurrency(pv.operatorCurrency || 'BRL');
    setProvAgentCode('');
    setProvAgentToken('');
    setProvSecretKey('');
    setProvCallbackToken('');
    setProvFeedback(null);
  };

  const loadData = useCallback(async (silent = false) => {
    if (!isAdmin) return;
    if (!silent) setLoading(true);
    try {
      const data = await fetchAdminDashboardData();
      setUsers(data.users);
      setAgents(data.agents);
      setGames(data.games);
      const drafts: Record<string, number> = {};
      data.games.forEach((g) => {
        drafts[g.id] = g.rtpDemo;
      });
      setGameRtpDrafts(drafts);
      setCategories(data.categories);
      setBanners(data.banners);
      setPermissions(data.permissions);
      setAuditLogs(data.auditLogs);
      setNotifications(data.notifications);
      setTickets(data.tickets);
      setSettings(data.settings);
      setMetrics(data.metrics);
      setRouletteConfig(data.rouletteConfig);
      setMiningConfig(data.miningConfig);
      setPromoEvents(data.promoEvents);
      setPromoTasks(data.promoTasks);
      setVipTiers(data.vipTiers);
      setPromoCodes(data.promoCodes);
      setPendingPromoClaims(data.pendingPromoClaims);
      setPopups(data.popups);
      setLiveFeed(data.liveFeed);
      if (!silent) {
        setFbCapiTokenInput('');
        setClearFbCapiToken(false);
        setGateways(data.gateways);
        setProviders(data.providers);
        const currentGw =
          data.gateways.find((item) => item.id === selectedGatewayId) || data.gateways[0];
        if (currentGw) {
          syncGatewayForm(currentGw);
        }
        const currentPv =
          data.providers.find((item) => item.id === selectedProviderId) || data.providers[0];
        if (currentPv) {
          syncProviderForm(currentPv);
        }
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [isAdmin, selectedGatewayId, selectedProviderId]);

  useEffect(() => {
    loadData(false);
  }, [isAdmin]);

  // Polling em Tempo Real na tela inicial do painel administrativo (10s)
  useEffect(() => {
    if (!isAdmin || !livePollingEnabled || tab !== 'overview') return;
    const timer = window.setInterval(() => {
      loadData(true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [isAdmin, livePollingEnabled, tab, loadData]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl bg-[#0F131C] border border-rose-500/25 p-8 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">Acesso Restrito ao Administrador</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Esta área é protegida por controle de acesso baseado em função (RBAC). Apenas contas autorizadas com privilégio administrativo podem visualizar ou modificar configurações globais.
        </p>
      </div>
    );
  }

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGameTitle.trim()) return;
    const slug = newGameTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    await adminSaveGame(actor, {
      id: `game_${Date.now()}`,
      slug: slug || `game-${Date.now()}`,
      title: newGameTitle.trim(),
      subtitle: newGameProviderId
        ? `Integrado via ${newGameProviderId} (${newGameExternalCode || slug})`
        : 'Jogo demonstrativo adicionado pelo administrador',
      categorySlug: newGameCat,
      engineType: newGameEngine,
      accentTheme: newGameEngine === 'cards' || newGameEngine === 'mines' ? 'blue' : 'gold',
      isPopular: true,
      isNew: true,
      isActive: true,
      minDemoBet: 50,
      maxDemoBet: 5000,
      rtpDemo: 96.8,
      providerId: newGameProviderId || null,
      externalGameCode: newGameExternalCode.trim() || null,
      launchMode: newGameProviderId ? 'provider_iframe' : 'local_demo',
      sortOrder: games.length + 1,
    });
    setNewGameTitle('');
    setNewGameExternalCode('');
    await loadData();
    await onCatalogRefresh();
    notify('Jogo publicado no catálogo.');
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const slug = newCatName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    await adminSaveCategory(actor, {
      id: `cat_${Date.now()}`,
      slug: slug || `cat-${Date.now()}`,
      name: newCatName.trim(),
      iconName: 'Sparkles',
      sortOrder: categories.length + 1,
      isActive: true,
    });
    setNewCatName('');
    await loadData();
    await onCatalogRefresh();
    notify('Categoria adicionada.');
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.referralCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-[#161B2A] to-[#0F131C] border border-amber-500/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-amber-400">Controle Master · RBAC Verificado</div>
          <h1 className="text-2xl font-bold text-white">Painel Administrativo Central</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Gestão completa de usuários, agentes, catálogo demonstrativo, banners, permissões e auditoria.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              await adminSyncDefaultCatalog(actor);
              await loadData();
              await onCatalogRefresh();
              notify('Catálogo base verificado com sucesso no banco MySQL.');
            }}
            className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center gap-2 whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            Sincronizar Catálogo Base
          </button>
          <button
            onClick={() => loadData(false)}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#1A2133] border border-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {statusMsg}
        </div>
      )}

      {/* Admin Nav */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'overview', label: 'Tempo Real', icon: LayoutDashboard },
          { id: 'themes', label: '12 Temas', icon: Palette },
          { id: 'banners', label: 'Banners & Popups', icon: ImageIcon },
          { id: 'rules', label: 'RTP, Bônus & CPA', icon: SlidersHorizontal },
          { id: 'promotions', label: 'Promoções & Roleta', icon: Gift },
          { id: 'gateways', label: 'Gateways PIX', icon: Landmark },
          { id: 'providers', label: 'Provedores API', icon: Cpu },
          { id: 'games', label: 'Jogos & RTP', icon: Gamepad2 },
          { id: 'users', label: 'Usuários', icon: Users },
          { id: 'agents', label: 'Agentes & CPA', icon: GitBranch },
          { id: 'permissions', label: 'Permissões', icon: Lock },
          { id: 'audit', label: 'Auditoria', icon: ClipboardList },
          { id: 'settings', label: 'Configurações', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as AdminTab)}
              className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors ${
                active
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-[#0F131C] text-slate-300 border-white/10 hover:border-amber-500/40'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Overview — Tela Principal em Tempo Real (Fechamento Financeiro + Apostadores + Controle Total) */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Barra Superior Tempo Real */}
          <div className="rounded-2xl bg-[#0F131C] border border-emerald-500/25 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                <Radio className={`w-4 h-4 ${livePollingEnabled ? 'animate-pulse' : ''}`} />
                Fechamento em Tempo Real
              </span>
              <span className="text-slate-400 font-mono">
                Servidor: {metrics.serverTimestamp || 'Sincronizado'}
              </span>
              <button
                type="button"
                onClick={() => setTab('themes')}
                className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-amber-300 hover:border-amber-400 font-semibold"
              >
                Tema: {PLATFORM_THEMES.find((t) => t.id === settings?.activeTheme)?.name || 'Padrão'}
              </button>
              <button
                type="button"
                onClick={() => setTab('banners')}
                className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-blue-300 hover:border-blue-400 font-semibold"
              >
                {metrics.activePopupsCount ?? popups.filter((p) => p.isActive).length} popup(s) ativo(s)
              </button>
              <button
                type="button"
                onClick={() => setTab('promotions')}
                className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-amber-300 hover:border-amber-400 font-semibold"
              >
                Mineração: {miningConfig.isActive ? `${miningConfig.scheduleTimes.length} horários (${miningConfig.windowDurationMinutes}m)` : 'Pausada'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={livePollingEnabled}
                  onChange={(e) => setLivePollingEnabled(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4"
                />
                Auto-atualizar a cada 10s
              </label>
              <button
                type="button"
                onClick={() => loadData(false)}
                className="min-h-[36px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-bold"
              >
                Sincronizar Agora
              </button>
            </div>
          </div>

          {/* Quick Status & Instant Toggles */}
          {settings && (
            <div className="rounded-2xl bg-[#0F131C] border border-amber-500/20 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                  <Activity className="w-4 h-4" />
                  Controle Total da Plataforma (Chaves Instantâneas)
                </div>
                <button
                  type="button"
                  onClick={() => setTab('rules')}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold self-start sm:self-auto"
                >
                  Editar parâmetros detalhados →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
                {[
                  {
                    key: 'demoModeEnabled' as const,
                    label: 'Modo Demo',
                    sub: settings.demoModeEnabled ? 'Ativo' : 'Desativado',
                    active: settings.demoModeEnabled,
                  },
                  {
                    key: 'rolloverEnabled' as const,
                    label: 'Rollover',
                    sub: `${settings.rolloverMultiplier}x`,
                    active: settings.rolloverEnabled,
                  },
                  {
                    key: 'depositBonusEnabled' as const,
                    label: 'Bônus Depósito',
                    sub: `${settings.firstDepositBonusPercent}% / ${settings.reloadDepositBonusPercent}%`,
                    active: settings.depositBonusEnabled,
                  },
                  {
                    key: 'cpaEnabled' as const,
                    label: 'CPA N1/N2/N3',
                    sub: `R$ ${settings.cpaN1Amount}/${settings.cpaN2Amount}/${settings.cpaN3Amount}`,
                    active: settings.cpaEnabled,
                  },
                  {
                    key: 'fbTrackingEnabled' as const,
                    label: 'Facebook API',
                    sub: settings.fbPixelId ? `Pixel ${settings.fbPixelId.slice(-4)}` : 'Sem Pixel',
                    active: settings.fbTrackingEnabled,
                  },
                  {
                    key: 'maintenanceMode' as const,
                    label: 'Manutenção',
                    sub: settings.maintenanceMode ? 'Ligado' : 'Operando',
                    active: settings.maintenanceMode,
                  },
                ].map((sw) => (
                  <button
                    key={sw.key}
                    type="button"
                    onClick={async () => {
                      const next = { ...settings, [sw.key]: !sw.active };
                      setSettings(next);
                      const saved = await adminSaveSettings(actor, next);
                      if (saved) setSettings(saved);
                      await onCatalogRefresh();
                      notify(`${sw.label} ${!sw.active ? 'ativado' : 'desativado'}.`);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      sw.active
                        ? 'bg-emerald-500/10 border-emerald-500/35'
                        : 'bg-[#090B10] border-white/10 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{sw.label}</span>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          sw.active ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-slate-300 mt-1 truncate">
                      {sw.sub}
                    </div>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setTab('rules')}
                  className="p-3 rounded-xl border bg-amber-500/10 border-amber-500/35 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-300">RTP Global</span>
                    <Percent className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="text-sm font-mono font-bold text-white mt-0.5 tabular-nums">
                    {settings.globalRtpPercent.toFixed(1)}%
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Linha 1: Tempo Real Hoje — Online, Apostadores, Depósitos Hoje e GGR Hoje */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-[#0F131C] border border-emerald-500/20 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Jogadores Online (15m)</span>
                <Users className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-mono font-bold text-white tabular-nums">
                {metrics.onlineUsersCount ?? 0} online
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                +{metrics.newUsersToday} novos hoje · {metrics.totalUsers} total
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0F131C] border border-amber-500/20 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Apostadores Ativos (Hoje / Total)</span>
                <Gamepad2 className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-mono font-bold text-amber-400 tabular-nums">
                {metrics.activeBettorsToday ?? 0} hoje · {metrics.activeBettorsTotal ?? 0} total
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {metrics.roundsToday ?? 0} rodadas hoje · {(metrics.roundsTotal ?? 0).toLocaleString('pt-BR')} total
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Depósitos Hoje vs Saques</span>
                <Coins className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-mono font-bold text-emerald-400 tabular-nums">
                R$ {(metrics.depositsTodayAmount ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {metrics.depositsTodayCount ?? 0} dep. hoje · Saques: R$ {(metrics.withdrawalsPaidAmount ?? 0).toFixed(2)} ({metrics.withdrawalsPendingCount ?? 0} pend.)
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>GGR Hoje vs Acumulado</span>
                <BarChart3 className="w-4 h-4 text-blue-400" />
              </div>
              <div className="text-2xl font-mono font-bold text-blue-400 tabular-nums">
                {(metrics.ggrToday ?? 0).toLocaleString('pt-BR')} CR
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                Apostas hoje: {(metrics.wageredToday ?? 0).toLocaleString('pt-BR')} · Total GGR: {metrics.grossGgr.toLocaleString('pt-BR')} CR
              </div>
            </div>
          </div>

          {/* Linha 2: Fechamento Financeiro Geral (Total Depósitos, Conversão, RTP Real, CPA, Bônus) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Depósitos PIX Acumulados</span>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-xl font-mono font-bold text-emerald-400 tabular-nums">
                R$ {metrics.depositsTotalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {metrics.depositsPaidCount} pagos · {metrics.depositsPendingCount} pendentes · Conv. {metrics.conversionRatePercent.toFixed(1)}%
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Volume Total &amp; RTP Real</span>
                <Target className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-xl font-mono font-bold text-white tabular-nums">
                {metrics.totalWagered.toLocaleString('pt-BR')} CR
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                RTP Real: {metrics.realRtpPercent.toFixed(2)}% (Alvo {(settings?.globalRtpPercent ?? 96.5).toFixed(1)}%)
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 space-y-1.5">
              <div className="text-xs text-slate-400">CPA Pago (N1 + N2 + N3)</div>
              <div className="text-xl font-mono font-bold text-amber-400 tabular-nums">
                R$ {metrics.totalCpaPaidAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                N1: R$ {metrics.cpaByLevel.n1Amount.toFixed(0)} · N2: R$ {metrics.cpaByLevel.n2Amount.toFixed(0)} · N3: R$ {metrics.cpaByLevel.n3Amount.toFixed(0)}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 space-y-1.5">
              <div className="text-xs text-slate-400">Bônus, Promo &amp; Roleta</div>
              <div className="text-xl font-mono font-bold text-emerald-400 tabular-nums">
                +{(metrics.totalDepositBonusesCredits + (metrics.totalPromoCreditsClaimed ?? 0)).toLocaleString('pt-BR')} CR
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                Roletas ativas: {metrics.activeRouletteCyclesCount ?? 0} · Rollover: {metrics.totalRolloverProgress.toLocaleString('pt-BR')}/{metrics.totalRolloverTarget.toLocaleString('pt-BR')}
              </div>
            </div>
          </div>

          {/* Linha 3: Funil de Conversão + Saúde APIs + Feed Ao Vivo */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Funil &amp; Saldo Líquido</h3>
                <span className="text-xs font-mono font-bold text-emerald-400">
                  Saldo Líquido: R$ {metrics.netCashFlowBrl.toFixed(2)}
                </span>
              </div>
              <div className="space-y-3">
                {[
                  {
                    label: 'Cliques em Links de Agentes (?ref=)',
                    value: metrics.totalClicks,
                    max: Math.max(metrics.totalClicks, metrics.totalUsers, 1),
                    color: 'bg-blue-500',
                  },
                  {
                    label: 'Contas Registradas',
                    value: metrics.totalUsers,
                    max: Math.max(metrics.totalClicks, metrics.totalUsers, 1),
                    color: 'bg-amber-400',
                  },
                  {
                    label: 'Apostadores Únicos',
                    value: metrics.activeBettorsTotal ?? 0,
                    max: Math.max(metrics.totalUsers, 1),
                    color: 'bg-amber-500',
                  },
                  {
                    label: 'Depósitos PIX Confirmados',
                    value: metrics.depositsPaidCount,
                    max: Math.max(metrics.depositsPaidCount + metrics.depositsPendingCount, 1),
                    color: 'bg-emerald-500',
                  },
                ].map((step) => {
                  const pct = Math.min(100, Math.round((step.value / Math.max(1, step.max)) * 100));
                  return (
                    <div key={step.label} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">{step.label}</span>
                        <span className="font-mono font-bold text-white tabular-nums">
                          {step.value.toLocaleString('pt-BR')}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#090B10] border border-white/5 overflow-hidden">
                        <div className={`h-full ${step.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
                <div className="p-3 rounded-xl bg-[#090B10] border border-white/10">
                  <div className="text-slate-400">Gateways PIX</div>
                  <div className="font-mono font-bold text-emerald-400 mt-0.5">
                    {metrics.activeGatewaysCount}/{gateways.length} ativos
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#090B10] border border-white/10">
                  <div className="text-slate-400">Provedores API ({metrics.avgProviderGgrFeePercent}% GGR)</div>
                  <div className="font-mono font-bold text-amber-400 mt-0.5">
                    {metrics.activeProvidersCount}/{providers.length} ativos · Líq {metrics.estimatedNetGgr.toLocaleString('pt-BR')} CR
                  </div>
                </div>
              </div>
            </div>

            {/* Feed de Operações em Tempo Real (Apostas & PIX Reais do MySQL) */}
            <div className="lg:col-span-7 rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-amber-400" />
                  Movimentação em Tempo Real (PIX &amp; Apostas)
                </h3>
                <span className="text-[11px] text-slate-400 font-mono">
                  Últimos {liveFeed.length} eventos
                </span>
              </div>
              {liveFeed.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#090B10] border border-white/10 text-center text-xs text-slate-400">
                  Aguardando novas apostas ou pedidos PIX dos usuários.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {liveFeed.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-bold text-[10px] uppercase ${
                              item.kind === 'pix' ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {item.kind === 'pix' ? 'PIX' : 'APOSTA'}
                          </span>
                          <span className="font-semibold text-white truncate">{item.actor}</span>
                        </div>
                        <div className="text-slate-300 truncate mt-0.5">{item.title}</div>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 shrink-0">
                        {item.createdAt.slice(5, 16)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-3">
            <h3 className="text-base font-bold text-white">Chamados de Suporte Recentes</h3>
            {tickets.length === 0 ? (
              <div className="text-xs text-slate-400 py-4">Nenhum chamado de suporte registrado.</div>
            ) : (
              <div className="space-y-2.5">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">
                        {t.subject} <span className="text-slate-400 font-normal">· {t.userEmail}</span>
                      </div>
                      <p className="text-slate-400 mt-1">{t.message}</p>
                    </div>
                    {t.status === 'open' ? (
                      <button
                        onClick={async () => {
                          await adminResolveTicket(actor, t);
                          await loadData();
                          notify('Chamado marcado como resolvido.');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-emerald-500 text-black font-bold shrink-0"
                      >
                        Resolver
                      </button>
                    ) : (
                      <span className="text-emerald-400 font-semibold shrink-0">Resolvido</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 12 Temas Dinâmicos da Plataforma */}
      {tab === 'themes' && settings && (
        <AdminThemesTab
          activeThemeId={settings.activeTheme || 'aurum-obsidian'}
          onThemeSaved={async (themeId) => {
            setSettings({ ...settings, activeTheme: themeId });
            await onCatalogRefresh();
          }}
          onNotify={notify}
        />
      )}

      {/* Rules Tab: RTP Preciso, Rollover, Bônus 1º/Recarga, CPA N1/N2/N3, Modo Demo, Facebook API */}
      {tab === 'rules' && settings && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingRules(true);
            try {
              const payload: PlatformSettings = {
                ...settings,
                fbCapiToken: fbCapiTokenInput.trim() || undefined,
                clearFbCapiToken,
              };
              const updated = await adminSaveSettings(actor, payload);
              if (updated) setSettings(updated);
              setFbCapiTokenInput('');
              setClearFbCapiToken(false);
              await onCatalogRefresh();
              await loadData();
              notify('Regras operacionais, RTP, Rollover, CPA e Tracking salvos com sucesso.');
            } finally {
              setSavingRules(false);
            }
          }}
          className="space-y-5"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Controle Preciso de RTP & Modo Demo */}
            <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Target className="w-4 h-4 text-amber-400" />
                    Controle Preciso de RTP &amp; Modo Demo
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Define o retorno ao jogador global e habilita/pausa o modo demonstrativo.
                  </p>
                </div>
                <span className="text-lg font-mono font-bold text-amber-400 tabular-nums">
                  {settings.globalRtpPercent.toFixed(1)}%
                </span>
              </div>

              <div className="space-y-2">
                <input
                  type="range"
                  min={70}
                  max={99.5}
                  step={0.1}
                  value={settings.globalRtpPercent}
                  onChange={(e) =>
                    setSettings({ ...settings, globalRtpPercent: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[85, 90, 94, 96.5, 98].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSettings({ ...settings, globalRtpPercent: preset })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono border ${
                          settings.globalRtpPercent === preset
                            ? 'bg-amber-500 text-black border-amber-400 font-bold'
                            : 'bg-[#090B10] text-slate-300 border-white/10'
                        }`}
                      >
                        {preset}%
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={70}
                    max={99.5}
                    step="0.1"
                    value={settings.globalRtpPercent}
                    onChange={(e) =>
                      setSettings({ ...settings, globalRtpPercent: Number(e.target.value) })
                    }
                    className="w-24 min-h-[38px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white tabular-nums"
                  />
                </div>
              </div>

              <label className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-white">Modo Demo dos Jogos</div>
                  <div className="text-[11px] text-slate-400">
                    Permite jogar os títulos demonstrativos sem depósito real
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.demoModeEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, demoModeEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>
            </div>

            {/* 2. Sistema de Rollover */}
            <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-blue-400" />
                    Sistema de Rollover
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Exige aposta acumulada proporcional antes de liberar a meta da carteira.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.rolloverEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, rolloverEnabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                  <span className={settings.rolloverEnabled ? 'text-emerald-400' : 'text-slate-400'}>
                    {settings.rolloverEnabled ? 'Ativo' : 'Desativado'}
                  </span>
                </label>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-slate-400 block">
                  Multiplicador de Rollover (sobre Depósito + Bônus)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[1, 2, 3, 5, 10].map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      disabled={!settings.rolloverEnabled}
                      onClick={() => setSettings({ ...settings, rolloverMultiplier: mult })}
                      className={`min-h-[38px] px-3 rounded-xl font-mono text-xs border disabled:opacity-40 ${
                        settings.rolloverMultiplier === mult
                          ? 'bg-blue-600 text-white border-blue-500 font-bold'
                          : 'bg-[#090B10] text-slate-300 border-white/10'
                      }`}
                    >
                      {mult}x
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0.5}
                    max={20}
                    step="0.5"
                    disabled={!settings.rolloverEnabled}
                    value={settings.rolloverMultiplier}
                    onChange={(e) =>
                      setSettings({ ...settings, rolloverMultiplier: Number(e.target.value) })
                    }
                    className="w-24 min-h-[38px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white disabled:opacity-40"
                  />
                </div>
              </div>
            </div>

            {/* 3. Bônus de Depósito (1º e Demais Depósitos) */}
            <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Coins className="w-4 h-4 text-emerald-400" />
                    Bônus de Depósito (1º e Recargas)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Aplicado automaticamente na liquidação de depósitos PIX.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.depositBonusEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, depositBonusEnabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                  <span
                    className={
                      settings.depositBonusEnabled ? 'text-emerald-400' : 'text-slate-400'
                    }
                  >
                    {settings.depositBonusEnabled ? 'Ativo' : 'Desativado'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    1º Depósito (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    step="1"
                    disabled={!settings.depositBonusEnabled}
                    value={settings.firstDepositBonusPercent}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        firstDepositBonusPercent: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Demais Depósitos (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    step="1"
                    disabled={!settings.depositBonusEnabled}
                    value={settings.reloadDepositBonusPercent}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        reloadDepositBonusPercent: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Teto Máximo (CR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="100"
                    disabled={!settings.depositBonusEnabled}
                    value={settings.depositBonusMaxCredits}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        depositBonusMaxCredits: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white disabled:opacity-40"
                  />
                </div>
              </div>
            </div>

            {/* 4. Comissões CPA N1, N2 e N3 */}
            <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-amber-400" />
                    Comissões CPA N1, N2 e N3
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Paga comissão fixa em 3 níveis quando indicado faz 1º depósito qualificado.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.cpaEnabled}
                    onChange={(e) => setSettings({ ...settings, cpaEnabled: e.target.checked })}
                    className="w-4 h-4 accent-emerald-500"
                  />
                  <span className={settings.cpaEnabled ? 'text-emerald-400' : 'text-slate-400'}>
                    {settings.cpaEnabled ? 'Ativo' : 'Desativado'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Dep. Mín. (R$)</label>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    disabled={!settings.cpaEnabled}
                    value={settings.cpaMinDeposit}
                    onChange={(e) =>
                      setSettings({ ...settings, cpaMinDeposit: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">CPA N1 (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    disabled={!settings.cpaEnabled}
                    value={settings.cpaN1Amount}
                    onChange={(e) =>
                      setSettings({ ...settings, cpaN1Amount: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-amber-400 disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">CPA N2 (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    disabled={!settings.cpaEnabled}
                    value={settings.cpaN2Amount}
                    onChange={(e) =>
                      setSettings({ ...settings, cpaN2Amount: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-blue-400 disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">CPA N3 (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    disabled={!settings.cpaEnabled}
                    value={settings.cpaN3Amount}
                    onChange={(e) =>
                      setSettings({ ...settings, cpaN3Amount: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-slate-200 disabled:opacity-40"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 5. Facebook Pixel & Conversions API (CAPI) */}
          <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">
                  Rastreamento Facebook API (Meta Pixel + Conversions API)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Dispara PageView, CompleteRegistration, InitiateCheckout e Purchase (servidor + navegador).
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.fbTrackingEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, fbTrackingEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-500"
                />
                <span
                  className={
                    settings.fbTrackingEnabled ? 'text-emerald-400' : 'text-slate-400'
                  }
                >
                  {settings.fbTrackingEnabled ? 'Rastreamento Ativo' : 'Desativado'}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Facebook Pixel ID</label>
                <input
                  type="text"
                  placeholder="Ex: 123456789012345"
                  value={settings.fbPixelId}
                  onChange={(e) => setSettings({ ...settings, fbPixelId: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 flex items-center justify-between mb-1">
                  <span>Token Conversions API (AES-256-GCM)</span>
                  {settings.hasFbCapiToken && (
                    <span className="text-[10px] font-mono text-emerald-400">
                      Salvo ({settings.fbCapiTokenMasked})
                    </span>
                  )}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type={showFbToken ? 'text' : 'password'}
                    placeholder={
                      settings.hasFbCapiToken
                        ? `Manter atual (${settings.fbCapiTokenMasked})`
                        : 'Cole o Access Token Meta CAPI'
                    }
                    value={fbCapiTokenInput}
                    onChange={(e) => {
                      setFbCapiTokenInput(e.target.value);
                      setClearFbCapiToken(false);
                    }}
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFbToken((v) => !v)}
                    className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-slate-300"
                    aria-label="Mostrar ou ocultar token"
                  >
                    {showFbToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Test Event Code (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: TEST12345"
                  value={settings.fbTestEventCode || ''}
                  onChange={(e) =>
                    setSettings({ ...settings, fbTestEventCode: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingRules}
              className="min-h-[46px] px-7 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-105 text-black font-bold text-sm flex items-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingRules ? 'Salvando Parâmetros...' : 'Salvar Regras Operacionais & Tracking'}
            </button>
          </div>
        </form>
      )}

      {/* Gateways PIX */}
      {tab === 'gateways' && (() => {
        const selectedGw =
          gateways.find((g) => g.id === selectedGatewayId) || gateways[0];
        const spec =
          PAYMENT_GATEWAY_SPECS.find((s) => s.id === selectedGw.id) ||
          PAYMENT_GATEWAY_SPECS[0];
        const apiRoot =
          (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
        const webhookUrl =
          typeof window !== 'undefined'
            ? `${apiRoot.startsWith('http') ? apiRoot : window.location.origin + apiRoot}/webhook.php?gateway=${selectedGw.id}`
            : `/api/webhook.php?gateway=${selectedGw.id}`;

        const handleSaveGateway = async (e: React.FormEvent) => {
          e.preventDefault();
          setGwSaving(true);
          setGwFeedback(null);
          try {
            const saved = await adminSaveGateway({
              id: selectedGw.id,
              environment: gwEnv,
              isActive: gwActive,
              isDefault: gwDefault,
              priorityOrder: selectedGw.priorityOrder,
              minAmount: gwMinAmount,
              maxAmount: gwMaxAmount,
              feePercent: gwFeePercent,
              apiBaseUrl: gwBaseUrl.trim() || spec.defaultBaseUrl,
              clientId: gwClientId.trim() || undefined,
              clientSecret: gwClientSecret.trim() || undefined,
              apiKey: gwApiKey.trim() || undefined,
              webhookSecret: gwWebhookSecret.trim() || undefined,
              pixKeyOrAccount: gwPixKey.trim(),
            });
            await loadData();
            if (saved) {
              syncGatewayForm(saved);
            }
            setGwFeedback({
              ok: true,
              text: `${selectedGw.name} salvo com criptografia AES-256-GCM e aplicado.`,
            });
            notify(`Gateway ${selectedGw.name} atualizado.`);
          } catch (err: any) {
            setGwFeedback({
              ok: false,
              text: err?.message || 'Erro ao salvar credenciais do gateway.',
            });
          } finally {
            setGwSaving(false);
          }
        };

        const handleTestGateway = async () => {
          setGwTesting(true);
          setGwFeedback(null);
          try {
            const res = await adminTestGateway(selectedGw.id);
            setGwFeedback({ ok: res.ok, text: res.message });
            await loadData();
          } catch (err: any) {
            setGwFeedback({
              ok: false,
              text: err?.message || 'Erro ao testar conexão com o gateway.',
            });
          } finally {
            setGwTesting(false);
          }
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Lista dos 9 Gateways */}
            <div className="lg:col-span-5 rounded-2xl bg-[#0F131C] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between px-1">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Integrações PIX ({gateways.length})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Selecione o provedor para configurar credenciais e ativar.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-amber-400">
                  {gateways.filter((g) => g.isActive).length} ativo(s)
                </span>
              </div>

              <div className="space-y-2">
                {gateways.map((gw) => {
                  const isSelected = gw.id === selectedGw.id;
                  return (
                    <div
                      key={gw.id}
                      onClick={() => syncGatewayForm(gw)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          syncGatewayForm(gw);
                        }
                      }}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-blue-600/15 border-blue-500/60'
                          : 'bg-[#090B10] border-white/10 hover:border-amber-500/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              gw.isActive ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                          <span className="font-bold text-sm text-white truncate">
                            {gw.name}
                          </span>
                          {gw.isDefault && (
                            <span className="text-[10px] font-mono font-bold text-amber-400 uppercase">
                              Padrão
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                          <span>
                            {gw.environment === 'production' ? 'Produção' : 'Sandbox'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {gw.hasRequiredCredentials
                              ? 'Credenciais salvas'
                              : 'Aguardando chaves'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async (ev) => {
                          ev.stopPropagation();
                          try {
                            await adminToggleGateway({
                              gatewayId: gw.id,
                              isActive: !gw.isActive,
                            });
                            await loadData();
                            notify(
                              `${gw.name} ${!gw.isActive ? 'ativado' : 'desativado'}.`
                            );
                          } catch (err: any) {
                            setGwFeedback({
                              ok: false,
                              text: err?.message || 'Não foi possível alterar status.',
                            });
                          }
                        }}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold shrink-0 border ${
                          gw.isActive
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {gw.isActive ? 'Ativo' : 'Ativar'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Formulário de Configuração do Gateway Selecionado */}
            <form
              onSubmit={handleSaveGateway}
              className="lg:col-span-7 rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="text-xs font-mono text-amber-400 uppercase">
                    Provedor selecionado · {selectedGw.id}
                  </div>
                  <h3 className="text-xl font-bold text-white mt-0.5">
                    {selectedGw.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">{spec.authSummary}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSecrets((v) => !v)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-slate-300 flex items-center gap-1.5"
                  >
                    {showSecrets ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    {showSecrets ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
              </div>

              {gwFeedback && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                    gwFeedback.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{gwFeedback.text}</span>
                </div>
              )}

              {/* Ambiente e Switches */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-[#090B10] border border-white/10">
                  <div className="text-[11px] text-slate-400 mb-2">Ambiente</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['sandbox', 'production'] as const).map((envOption) => (
                      <button
                        key={envOption}
                        type="button"
                        onClick={() => setGwEnv(envOption)}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold ${
                          gwEnv === envOption
                            ? envOption === 'production'
                              ? 'bg-amber-500 text-black'
                              : 'bg-blue-600 text-white'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {envOption === 'sandbox' ? 'Sandbox' : 'Produção'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="p-3 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-white">Gateway Ativo</div>
                    <div className="text-[11px] text-slate-400">Disponível na carteira</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={gwActive}
                    onChange={(e) => setGwActive(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>

                <label className="p-3 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-white">Gateway Padrão</div>
                    <div className="text-[11px] text-slate-400">Prioridade principal</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={gwDefault}
                    onChange={(e) => {
                      setGwDefault(e.target.checked);
                      if (e.target.checked) setGwActive(true);
                    }}
                    className="w-4 h-4 accent-amber-500"
                  />
                </label>
              </div>

              {/* Credenciais Criptografadas */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                  <KeyRound className="w-4 h-4" />
                  Credenciais da API (armazenadas com AES-256-GCM no MySQL)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {spec.clientIdLabel && (
                    <div>
                      <label className="text-xs text-slate-300 flex items-center justify-between mb-1">
                        <span>{spec.clientIdLabel}</span>
                        {selectedGw.hasClientId && (
                          <span className="text-[10px] font-mono text-emerald-400">
                            Salvo ({selectedGw.clientIdMasked})
                          </span>
                        )}
                      </label>
                      <input
                        type={showSecrets ? 'text' : 'password'}
                        value={gwClientId}
                        onChange={(e) => setGwClientId(e.target.value)}
                        placeholder={
                          selectedGw.hasClientId
                            ? `Manter atual (${selectedGw.clientIdMasked})`
                            : `Cole aqui o ${spec.clientIdLabel}`
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {spec.clientSecretLabel && (
                    <div>
                      <label className="text-xs text-slate-300 flex items-center justify-between mb-1">
                        <span>{spec.clientSecretLabel}</span>
                        {selectedGw.hasClientSecret && (
                          <span className="text-[10px] font-mono text-emerald-400">
                            Salvo ({selectedGw.clientSecretMasked})
                          </span>
                        )}
                      </label>
                      <input
                        type={showSecrets ? 'text' : 'password'}
                        value={gwClientSecret}
                        onChange={(e) => setGwClientSecret(e.target.value)}
                        placeholder={
                          selectedGw.hasClientSecret
                            ? `Manter atual (${selectedGw.clientSecretMasked})`
                            : `Cole aqui o ${spec.clientSecretLabel}`
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {spec.apiKeyLabel && (
                    <div>
                      <label className="text-xs text-slate-300 flex items-center justify-between mb-1">
                        <span>{spec.apiKeyLabel}</span>
                        {selectedGw.hasApiKey && (
                          <span className="text-[10px] font-mono text-emerald-400">
                            Salva ({selectedGw.apiKeyMasked})
                          </span>
                        )}
                      </label>
                      <input
                        type={showSecrets ? 'text' : 'password'}
                        value={gwApiKey}
                        onChange={(e) => setGwApiKey(e.target.value)}
                        placeholder={
                          selectedGw.hasApiKey
                            ? `Manter atual (${selectedGw.apiKeyMasked})`
                            : `Cole aqui a ${spec.apiKeyLabel}`
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-xs text-slate-300 flex items-center justify-between mb-1">
                      <span>{spec.webhookSecretLabel}</span>
                      {selectedGw.hasWebhookSecret && (
                        <span className="text-[10px] font-mono text-emerald-400">
                          Salvo ({selectedGw.webhookSecretMasked})
                        </span>
                      )}
                    </label>
                    <input
                      type={showSecrets ? 'text' : 'password'}
                      value={gwWebhookSecret}
                      onChange={(e) => setGwWebhookSecret(e.target.value)}
                      placeholder={
                        selectedGw.hasWebhookSecret
                          ? `Manter atual (${selectedGw.webhookSecretMasked})`
                          : 'Token/segredo para validar webhook'
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Endpoint, Chave PIX e Limites */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Endpoint Base da API
                  </label>
                  <input
                    type="url"
                    required
                    value={gwBaseUrl}
                    onChange={(e) => setGwBaseUrl(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Chave PIX / Conta Recebedora (Opcional)
                  </label>
                  <input
                    type="text"
                    value={gwPixKey}
                    onChange={(e) => setGwPixKey(e.target.value)}
                    placeholder="Ex: CNPJ, EVP ou e-mail da conta"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Mínimo (R$)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    value={gwMinAmount}
                    onChange={(e) => setGwMinAmount(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Máximo (R$)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    value={gwMaxAmount}
                    onChange={(e) => setGwMaxAmount(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Taxa (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.01"
                    value={gwFeePercent}
                    onChange={(e) => setGwFeePercent(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white tabular-nums"
                  />
                </div>
              </div>

              {/* URL de Webhook para configurar no painel do gateway */}
              <div className="p-3.5 rounded-xl bg-[#090B10] border border-blue-500/20 space-y-1.5">
                <div className="text-[11px] font-semibold text-blue-400">
                  URL de Webhook (copie e cole no painel do {selectedGw.name})
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs font-mono text-slate-200 truncate">
                    {webhookUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(webhookUrl);
                      notify(`Webhook URL de ${selectedGw.name} copiada.`);
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copiar
                  </button>
                </div>
              </div>

              {selectedGw.lastTestStatus && (
                <div className="text-[11px] text-slate-400">
                  Último teste: <span className="text-slate-200">{selectedGw.lastTestStatus}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={gwTesting}
                  onClick={handleTestGateway}
                  className="min-h-[44px] px-5 rounded-xl bg-[#1A2133] hover:bg-[#222B42] border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Zap className="w-4 h-4 text-blue-400" />
                  {gwTesting ? 'Testando...' : 'Testar Conexão'}
                </button>
                <button
                  type="submit"
                  disabled={gwSaving}
                  className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-105 text-black text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {gwSaving ? 'Salvando...' : `Salvar ${selectedGw.name}`}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Provedores de API de Jogos */}
      {tab === 'providers' && (() => {
        const selectedPv =
          providers.find((p) => p.id === selectedProviderId) || providers[0];
        const pvSpec =
          GAME_PROVIDER_SPECS.find((s) => s.id === selectedPv.id) ||
          GAME_PROVIDER_SPECS[0];
        const apiRoot =
          (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
        const callbackUrl =
          typeof window !== 'undefined'
            ? `${apiRoot.startsWith('http') ? apiRoot : window.location.origin + apiRoot}/provider_callback.php?provider=${selectedPv.id}`
            : `/api/provider_callback.php?provider=${selectedPv.id}`;

        const handleSaveProvider = async (e: React.FormEvent) => {
          e.preventDefault();
          setProvSaving(true);
          setProvFeedback(null);
          try {
            const saved = await adminSaveProvider({
              id: selectedPv.id,
              environment: provEnv,
              isActive: provActive,
              priorityOrder: selectedPv.priorityOrder,
              rtpOverride: provRtp,
              ggrFeePercent: provGgrFee,
              apiBaseUrl: provBaseUrl.trim() || pvSpec.defaultBaseUrl,
              launchEndpoint: provLaunchEp.trim() || pvSpec.defaultLaunchEndpoint,
              gamesListEndpoint: provGamesEp.trim() || pvSpec.defaultGamesListEndpoint,
              agentCode: provAgentCode.trim() || undefined,
              agentToken: provAgentToken.trim() || undefined,
              secretKey: provSecretKey.trim() || undefined,
              callbackToken: provCallbackToken.trim() || undefined,
              operatorCurrency: provCurrency.trim() || 'BRL',
            });
            await loadData();
            if (saved) {
              syncProviderForm(saved);
            }
            setProvFeedback({
              ok: true,
              text: `${selectedPv.name} salvo com criptografia AES-256-GCM.`,
            });
            notify(`Fornecedor ${selectedPv.name} atualizado.`);
          } catch (err: any) {
            setProvFeedback({
              ok: false,
              text: err?.message || 'Erro ao salvar credenciais do fornecedor.',
            });
          } finally {
            setProvSaving(false);
          }
        };

        const handleTestProvider = async () => {
          setProvTesting(true);
          setProvFeedback(null);
          try {
            const res = await adminTestProvider(selectedPv.id);
            setProvFeedback({ ok: res.ok, text: res.message });
            await loadData();
          } catch (err: any) {
            setProvFeedback({
              ok: false,
              text: err?.message || 'Erro ao testar API do fornecedor.',
            });
          } finally {
            setProvTesting(false);
          }
        };

        const handleSyncProviderGames = async () => {
          setProvSyncing(true);
          setProvFeedback(null);
          try {
            const res = await adminSyncProviderGames(selectedPv.id);
            setProvFeedback({ ok: true, text: res.message });
            await loadData();
            await onCatalogRefresh();
            notify(res.message);
          } catch (err: any) {
            setProvFeedback({
              ok: false,
              text: err?.message || 'Erro ao sincronizar catálogo do fornecedor.',
            });
          } finally {
            setProvSyncing(false);
          }
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Lista dos 8 Provedores de API de Jogos */}
            <div className="lg:col-span-5 rounded-2xl bg-[#0F131C] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between px-1">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Fornecedores de Jogos ({providers.length})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Selecione o provedor para inserir Agent Code, Token e sincronizar jogos.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-amber-400">
                  {providers.filter((p) => p.isActive).length} ativo(s)
                </span>
              </div>

              <div className="space-y-2">
                {providers.map((pv) => {
                  const isSelected = pv.id === selectedPv.id;
                  return (
                    <div
                      key={pv.id}
                      onClick={() => syncProviderForm(pv)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          syncProviderForm(pv);
                        }
                      }}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-blue-600/15 border-blue-500/60'
                          : 'bg-[#090B10] border-white/10 hover:border-amber-500/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              pv.isActive ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                          <span className="font-bold text-sm text-white truncate">
                            {pv.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                          <span>
                            {pv.environment === 'production' ? 'Produção' : 'Sandbox'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-amber-400">
                            GGR {pv.ggrFeePercent ?? 7.5}%
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {pv.hasRequiredCredentials
                              ? 'Credenciais salvas'
                              : 'Aguardando chaves'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async (ev) => {
                          ev.stopPropagation();
                          try {
                            await adminToggleProvider({
                              providerId: pv.id,
                              isActive: !pv.isActive,
                            });
                            await loadData();
                            notify(
                              `${pv.name} ${!pv.isActive ? 'ativado' : 'desativado'}.`
                            );
                          } catch (err: any) {
                            setProvFeedback({
                              ok: false,
                              text: err?.message || 'Não foi possível alterar status.',
                            });
                          }
                        }}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold shrink-0 border ${
                          pv.isActive
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {pv.isActive ? 'Ativo' : 'Ativar'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Formulário de Configuração do Fornecedor */}
            <form
              onSubmit={handleSaveProvider}
              className="lg:col-span-7 rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="text-xs font-mono text-amber-400 uppercase">
                    API de Jogos · {selectedPv.id}
                  </div>
                  <h3 className="text-xl font-bold text-white mt-0.5">
                    {selectedPv.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">{pvSpec.authSummary}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowProvSecrets((v) => !v)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-slate-300 flex items-center gap-1.5 self-start sm:self-auto"
                >
                  {showProvSecrets ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  {showProvSecrets ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>

              {provFeedback && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                    provFeedback.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{provFeedback.text}</span>
                </div>
              )}

              {/* Ambiente e Ativação */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-[#090B10] border border-white/10">
                  <div className="text-[11px] text-slate-400 mb-2">Ambiente</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['sandbox', 'production'] as const).map((envOption) => (
                      <button
                        key={envOption}
                        type="button"
                        onClick={() => setProvEnv(envOption)}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold ${
                          provEnv === envOption
                            ? envOption === 'production'
                              ? 'bg-amber-500 text-black'
                              : 'bg-blue-600 text-white'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {envOption === 'sandbox' ? 'Sandbox' : 'Produção'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="p-3 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-white">Provedor Ativo</div>
                    <div className="text-[11px] text-slate-400">Habilitar abertura de jogos</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={provActive}
                    onChange={(e) => setProvActive(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>

                <div className="p-3 rounded-xl bg-[#090B10] border border-white/10">
                  <label className="text-[11px] text-slate-400 block mb-1">
                    RTP (%) · GGR (5–10%) · Moeda
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={70}
                      max={99.5}
                      step="0.1"
                      value={provRtp}
                      onChange={(e) => setProvRtp(Number(e.target.value))}
                      title="RTP alvo %"
                      className="w-16 min-h-[34px] px-2 rounded-lg bg-[#0F131C] border border-white/10 text-xs font-mono text-white tabular-nums"
                    />
                    <input
                      type="number"
                      min={5}
                      max={10}
                      step="0.5"
                      value={provGgrFee}
                      onChange={(e) => setProvGgrFee(Number(e.target.value))}
                      title="Taxa GGR do fornecedor (5% a 10%)"
                      className="w-16 min-h-[34px] px-2 rounded-lg bg-[#0F131C] border border-amber-500/40 text-xs font-mono text-amber-400 tabular-nums"
                    />
                    <input
                      type="text"
                      value={provCurrency}
                      onChange={(e) => setProvCurrency(e.target.value.toUpperCase())}
                      className="w-14 min-h-[34px] px-2 rounded-lg bg-[#0F131C] border border-white/10 text-xs font-mono text-blue-300 uppercase"
                    />
                  </div>
                </div>
              </div>

              {/* Taxa GGR Contratada 5% - 10% */}
              <div className="p-3.5 rounded-xl bg-[#090B10] border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs">
                  <div className="font-semibold text-white">Taxa GGR do Fornecedor ({provGgrFee.toFixed(1)}%)</div>
                  <div className="text-[11px] text-slate-400">
                    Faixa contratual de 5% a 10% descontada do GGR bruto no Dashboard.
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {[5, 6.5, 7.5, 9, 10].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setProvGgrFee(rate)}
                      className={`min-h-[32px] px-2.5 rounded-lg font-mono text-xs border ${
                        provGgrFee === rate
                          ? 'bg-amber-500 text-black border-amber-400 font-bold'
                          : 'bg-[#0F131C] text-slate-300 border-white/10'
                      }`}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Credenciais Fornecidas pela API */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                  <KeyRound className="w-4 h-4" />
                  Dados de Integração do Fornecedor (AES-256-GCM no MySQL)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pvSpec.agentCodeLabel && (
                    <div>
                      <label className="text-xs text-slate-300 flex items-center justify-between mb-1">
                        <span>{pvSpec.agentCodeLabel}</span>
                        {selectedPv.hasAgentCode && (
                          <span className="text-[10px] font-mono text-emerald-400">
                            Salvo ({selectedPv.agentCodeMasked})
                          </span>
                        )}
                      </label>
                      <input
                        type={showProvSecrets ? 'text' : 'password'}
                        value={provAgentCode}
                        onChange={(e) => setProvAgentCode(e.target.value)}
                        placeholder={
                          selectedPv.hasAgentCode
                            ? `Manter atual (${selectedPv.agentCodeMasked})`
                            : `Cole o ${pvSpec.agentCodeLabel}`
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {pvSpec.agentTokenLabel && (
                    <div>
                      <label className="text-xs text-slate-300 flex items-center justify-between mb-1">
                        <span>{pvSpec.agentTokenLabel}</span>
                        {selectedPv.hasAgentToken && (
                          <span className="text-[10px] font-mono text-emerald-400">
                            Salvo ({selectedPv.agentTokenMasked})
                          </span>
                        )}
                      </label>
                      <input
                        type={showProvSecrets ? 'text' : 'password'}
                        value={provAgentToken}
                        onChange={(e) => setProvAgentToken(e.target.value)}
                        placeholder={
                          selectedPv.hasAgentToken
                            ? `Manter atual (${selectedPv.agentTokenMasked})`
                            : `Cole o ${pvSpec.agentTokenLabel}`
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {pvSpec.secretKeyLabel && (
                    <div>
                      <label className="text-xs text-slate-300 flex items-center justify-between mb-1">
                        <span>{pvSpec.secretKeyLabel}</span>
                        {selectedPv.hasSecretKey && (
                          <span className="text-[10px] font-mono text-emerald-400">
                            Salva ({selectedPv.secretKeyMasked})
                          </span>
                        )}
                      </label>
                      <input
                        type={showProvSecrets ? 'text' : 'password'}
                        value={provSecretKey}
                        onChange={(e) => setProvSecretKey(e.target.value)}
                        placeholder={
                          selectedPv.hasSecretKey
                            ? `Manter atual (${selectedPv.secretKeyMasked})`
                            : `Cole a ${pvSpec.secretKeyLabel}`
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-xs text-slate-300 flex items-center justify-between mb-1">
                      <span>{pvSpec.callbackTokenLabel}</span>
                      {selectedPv.hasCallbackToken && (
                        <span className="text-[10px] font-mono text-emerald-400">
                          Salvo ({selectedPv.callbackTokenMasked})
                        </span>
                      )}
                    </label>
                    <input
                      type={showProvSecrets ? 'text' : 'password'}
                      value={provCallbackToken}
                      onChange={(e) => setProvCallbackToken(e.target.value)}
                      placeholder={
                        selectedPv.hasCallbackToken
                          ? `Manter atual (${selectedPv.callbackTokenMasked})`
                          : 'Segredo para autenticar callback Seamless'
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Endpoints da API do Fornecedor */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    URL Base da API do Fornecedor
                  </label>
                  <input
                    type="url"
                    required
                    value={provBaseUrl}
                    onChange={(e) => setProvBaseUrl(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">
                      Endpoint de Launch (/game_launch)
                    </label>
                    <input
                      type="text"
                      value={provLaunchEp}
                      onChange={(e) => setProvLaunchEp(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">
                      Endpoint Lista de Jogos (/games)
                    </label>
                    <input
                      type="text"
                      value={provGamesEp}
                      onChange={(e) => setProvGamesEp(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Seamless Wallet Callback URL */}
              <div className="p-3.5 rounded-xl bg-[#090B10] border border-blue-500/20 space-y-1.5">
                <div className="text-[11px] font-semibold text-blue-400">
                  Seamless Callback URL (informe esta URL no painel do fornecedor {selectedPv.name})
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs font-mono text-slate-200 truncate">
                    {callbackUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(callbackUrl);
                      notify(`Callback URL de ${selectedPv.name} copiada.`);
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copiar
                  </button>
                </div>
              </div>

              {selectedPv.lastSyncStatus && (
                <div className="text-[11px] text-slate-400">
                  Último status: <span className="text-slate-200">{selectedPv.lastSyncStatus}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={provTesting}
                  onClick={handleTestProvider}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1A2133] hover:bg-[#222B42] border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Zap className="w-4 h-4 text-blue-400" />
                  {provTesting ? 'Testando...' : 'Testar API'}
                </button>
                <button
                  type="button"
                  disabled={provSyncing}
                  onClick={handleSyncProviderGames}
                  className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${provSyncing ? 'animate-spin' : ''}`} />
                  {provSyncing ? 'Sincronizando...' : 'Sincronizar Jogos'}
                </button>
                <button
                  type="submit"
                  disabled={provSaving}
                  className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-105 text-black text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {provSaving ? 'Salvando...' : `Salvar ${selectedPv.name}`}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Users */}
      {tab === 'users' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-base font-bold text-white">Gestão de Usuários &amp; Créditos Demo</h3>
            <input
              type="text"
              placeholder="Filtrar por nome, e-mail ou código..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3 pr-4">Usuário</th>
                  <th className="py-3 pr-4">Código</th>
                  <th className="py-3 pr-4">Cargo</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-white">{u.displayName}</div>
                      <div className="text-xs text-slate-400">{u.email}</div>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-amber-400">{u.referralCode}</td>
                    <td className="py-3 pr-4">
                      <select
                        value={u.role}
                        onChange={async (e) => {
                          await adminUpdateUserRoleStatus(
                            actor,
                            u.uid,
                            e.target.value as UserRole,
                            u.status
                          );
                          await loadData();
                          notify(`Cargo de ${u.displayName} atualizado.`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#090B10] border border-white/10 text-xs text-white"
                      >
                        <option value="player">player</option>
                        <option value="affiliate">affiliate</option>
                        <option value="agent">agent</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="py-3 pr-4">
                      <button
                        onClick={async () => {
                          const next = u.status === 'active' ? 'suspended' : 'active';
                          await adminUpdateUserRoleStatus(actor, u.uid, u.role, next);
                          await loadData();
                          notify(`Status de ${u.displayName} alterado para ${next}.`);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          u.status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {u.status === 'active' ? 'Ativo' : 'Suspenso'}
                      </button>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={async () => {
                          await adminAdjustUserCredits(actor, u.uid, 5000);
                          notify(`+5.000 CR creditados para ${u.displayName}.`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-mono font-semibold"
                      >
                        +5.000 CR
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Agents */}
      {tab === 'agents' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <h3 className="text-base font-bold text-white">Rede de Agentes &amp; Afiliados</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3 pr-4">Agente</th>
                  <th className="py-3 pr-4">Código</th>
                  <th className="py-3 pr-4 text-right">Nível</th>
                  <th className="py-3 pr-4 text-right">Indicados</th>
                  <th className="py-3 pr-4 text-right">Visitas</th>
                  <th className="py-3 text-right">Bônus Demo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {agents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                      Nenhum agente ativo registrado ainda.
                    </td>
                  </tr>
                ) : (
                  agents.map((ag) => (
                    <tr key={ag.uid}>
                      <td className="py-3 pr-4 font-semibold text-white">{ag.displayName}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-amber-400">{ag.code}</td>
                      <td className="py-3 pr-4 text-right text-xs text-blue-300">Nível {ag.tier}</td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums">{ag.totalReferrals}</td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums">{ag.visitsCount}</td>
                      <td className="py-3 text-right font-mono text-amber-400 tabular-nums">
                        {ag.virtualCommissionEarned.toLocaleString('pt-BR')} CR
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Games & Categories */}
      {tab === 'games' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Catálogo de Jogos Demonstrativos</h3>
            <form onSubmit={handleCreateGame} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  placeholder="Nome do novo jogo"
                  value={newGameTitle}
                  onChange={(e) => setNewGameTitle(e.target.value)}
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                />
                <select
                  value={newGameCat}
                  onChange={(e) => setNewGameCat(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newGameEngine}
                  onChange={(e) => setNewGameEngine(e.target.value as GameEngineType)}
                  className="min-h-[42px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                >
                  <option value="slots">slots</option>
                  <option value="cards">cards</option>
                  <option value="roulette">roulette</option>
                  <option value="mines">mines</option>
                  <option value="crash">crash</option>
                  <option value="dice">dice</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={newGameProviderId}
                  onChange={(e) => setNewGameProviderId(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-slate-200"
                >
                  <option value="">Motor Local (Demo Nativa)</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      API: {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Código do jogo na API (ex: fortune-tiger)"
                  value={newGameExternalCode}
                  onChange={(e) => setNewGameExternalCode(e.target.value)}
                  disabled={!newGameProviderId}
                  className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white disabled:opacity-40"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl bg-amber-500 text-black font-bold text-xs flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  Adicionar Jogo
                </button>
              </div>
            </form>

            <div className="divide-y divide-white/5">
              {games.map((g) => {
                const draftRtp = gameRtpDrafts[g.id] ?? g.rtpDemo;
                const rtpChanged = Math.abs(draftRtp - g.rtpDemo) > 0.01;
                return (
                  <div
                    key={g.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{g.title}</div>
                      <div className="text-slate-400 truncate">
                        {g.categorySlug} · engine: {g.engineType}
                        {g.providerId ? ` · API: ${g.providerId} (${g.externalGameCode || g.slug})` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 bg-[#090B10] border border-white/10 rounded-lg px-2 py-1">
                        <span className="text-[10px] text-slate-400">RTP%</span>
                        <input
                          type="number"
                          min={70}
                          max={99.5}
                          step="0.1"
                          value={draftRtp}
                          onChange={(e) =>
                            setGameRtpDrafts((prev) => ({
                              ...prev,
                              [g.id]: Number(e.target.value),
                            }))
                          }
                          className="w-14 bg-transparent font-mono text-amber-400 text-xs focus:outline-none tabular-nums"
                        />
                        {rtpChanged && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminSaveGame(actor, { ...g, rtpDemo: draftRtp });
                              await loadData();
                              await onCatalogRefresh();
                              notify(`RTP de ${g.title} ajustado para ${draftRtp}%.`);
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-500 text-black font-bold text-[10px]"
                          >
                            Salvar
                          </button>
                        )}
                      </div>
                      <button
                        onClick={async () => {
                          await adminSaveGame(actor, { ...g, isPopular: !g.isPopular });
                          await loadData();
                          await onCatalogRefresh();
                        }}
                        className={`px-2.5 py-1.5 rounded-lg font-semibold ${
                          g.isPopular ? 'bg-amber-500/20 text-amber-300' : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        Popular
                      </button>
                      <button
                        onClick={async () => {
                          await adminDeleteGame(actor, g.id);
                          await loadData();
                          await onCatalogRefresh();
                          notify('Jogo removido.');
                        }}
                        className="p-2 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                        aria-label="Remover jogo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Categorias</h3>
            <form onSubmit={handleCreateCategory} className="flex gap-2">
              <input
                type="text"
                placeholder="Nova categoria"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-blue-600 text-white font-bold text-xs"
              >
                Criar
              </button>
            </form>
            <div className="space-y-2">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-white">{c.name}</span>
                  <span className="font-mono text-slate-400">{c.slug}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Banners, Popups Automáticos e Upload de Imagens */}
      {tab === 'banners' && (
        <AdminBannersPopupsTab
          actor={actor}
          banners={banners}
          popups={popups}
          notifications={notifications}
          onRefresh={() => loadData(false)}
          onCatalogRefresh={onCatalogRefresh}
          onNotify={notify}
        />
      )}

      {/* Permissions */}
      {tab === 'permissions' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <h3 className="text-base font-bold text-white">Matriz de Permissões por Função</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-3 pr-4">Função</th>
                  <th className="py-3 px-2 text-center">Usuários</th>
                  <th className="py-3 px-2 text-center">Agentes</th>
                  <th className="py-3 px-2 text-center">Jogos</th>
                  <th className="py-3 px-2 text-center">Banners</th>
                  <th className="py-3 px-2 text-center">Auditoria</th>
                  <th className="py-3 pl-2 text-center">Config.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {permissions.map((row) => (
                  <tr key={row.roleId}>
                    <td className="py-3 pr-4 font-semibold text-white">{row.label}</td>
                    {(
                      [
                        'canManageUsers',
                        'canManageAgents',
                        'canManageGames',
                        'canManageBanners',
                        'canViewAuditLogs',
                        'canEditSettings',
                      ] as const
                    ).map((field) => (
                      <td key={field} className="py-3 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={row[field]}
                          onChange={async (e) => {
                            const updated = { ...row, [field]: e.target.checked };
                            await adminSavePermission(actor, updated);
                            setPermissions((prev) =>
                              prev.map((p) => (p.roleId === row.roleId ? updated : p))
                            );
                            notify(`Permissão atualizada para ${row.label}.`);
                          }}
                          className="accent-amber-500 w-4 h-4"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Logs */}
      {tab === 'audit' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <h3 className="text-base font-bold text-white">Logs de Auditoria Administrativa</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-3 pr-4">Ação</th>
                  <th className="py-3 pr-4">Operador</th>
                  <th className="py-3 pr-4">Alvo</th>
                  <th className="py-3">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Nenhum registro de auditoria ainda.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log, i) => (
                    <tr key={log.id || i}>
                      <td className="py-3 pr-4 font-mono text-amber-400">{log.action}</td>
                      <td className="py-3 pr-4 text-slate-300">{log.actorEmail}</td>
                      <td className="py-3 pr-4 font-mono text-blue-400">
                        {log.targetType}/{log.targetId}
                      </td>
                      <td className="py-3 text-slate-300">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Promoções, Roleta, Mineração, Tarefas, Rebate, VIP e Códigos */}
      {tab === 'promotions' && (
        <AdminPromotionsTab
          rouletteConfig={rouletteConfig}
          miningConfig={miningConfig}
          promoEvents={promoEvents}
          promoTasks={promoTasks}
          vipTiers={vipTiers}
          promoCodes={promoCodes}
          pendingPromoClaims={pendingPromoClaims}
          onRefresh={loadData}
          onNotify={notify}
        />
      )}

      {/* Platform Settings */}
      {tab === 'settings' && settings && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4 max-w-2xl">
          <h3 className="text-base font-bold text-white">Configurações Globais da Plataforma</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Nome da Plataforma</label>
              <input
                type="text"
                value={settings.platformName}
                onChange={(e) => setSettings({ ...settings, platformName: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">E-mail de Suporte</label>
              <input
                type="email"
                value={settings.supportEmail}
                onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Bônus Inicial (CR Demo)</label>
              <input
                type="number"
                value={settings.welcomeBonusCredits}
                onChange={(e) =>
                  setSettings({ ...settings, welcomeBonusCredits: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Recarga Diária (CR Demo)</label>
              <input
                type="number"
                value={settings.dailyReloadCredits}
                onChange={(e) =>
                  setSettings({ ...settings, dailyReloadCredits: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Texto do Letreiro (Novidades)</label>
            <input
              type="text"
              value={settings.announcementTicker}
              onChange={(e) => setSettings({ ...settings, announcementTicker: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={settings.maintenanceMode}
              onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
              className="accent-amber-500 w-4 h-4"
            />
            Ativar Modo Manutenção (aviso no lobby)
          </label>
          <button
            onClick={async () => {
              await adminSaveSettings(actor, settings);
              await onCatalogRefresh();
              notify('Configurações salvas.');
            }}
            className="min-h-[44px] px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm"
          >
            Salvar Configurações
          </button>
        </div>
      )}
    </div>
  );
}
