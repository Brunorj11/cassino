import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  Disc,
  Flame,
  Gamepad2,
  Gift,
  GitBranch,
  Grid,
  Headphones,
  Home,
  Megaphone,
  Pickaxe,
  Play,
  Search,
  Spade,
  Sparkles,
  Trophy,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_BANNERS,
  DEFAULT_CATEGORIES,
  DEFAULT_GAMES,
  DEFAULT_MINING_STATUS,
  DEFAULT_POPUPS,
  DEFAULT_ROULETTE_CONFIG,
  DEFAULT_SETTINGS,
} from './data/catalogDefaults';
import { applyPlatformTheme } from './data/themes';
import {
  fetchPromotionsOverview,
  fetchPublicCatalog,
  logoutAccount,
  recordDemoGameRound,
  trackReferralVisit,
} from './services/platformService';
import type {
  AppView,
  DemoGame,
  GameCategory,
  LobbyBanner,
  PlatformNotification,
  PlatformSettings,
  PromoPopup,
  PromotionsOverviewData,
  UserProfile,
  VirtualWallet,
} from './types/platform';
import { GameArtwork } from './components/GameArtwork';
import { PlayableGameModal } from './components/PlayableGameModal';
import { AuthModal } from './components/AuthModal';
import { AgencyCenterView } from './components/AgencyCenterView';
import { WalletAndProfileView } from './components/WalletAndProfileView';
import { RankingView } from './components/RankingView';
import { AdminPanelView } from './components/AdminPanelView';
import { SupportModal } from './components/SupportModal';
import { PromotionsCenterView } from './components/PromotionsCenterView';
import { ChineseLuckyWheelModal } from './components/ChineseLuckyWheelModal';
import { MiningBonusModal } from './components/MiningBonusModal';
import { PromoPopupModal } from './components/PromoPopupModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initMetaPixel } from './utils/metaPixel';

function CategoryIcon({ name, className }: { name: string; className?: string }) {
  switch (name) {
    case 'Flame':
      return <Flame className={className} />;
    case 'Spade':
      return <Spade className={className} />;
    case 'Disc':
      return <Disc className={className} />;
    case 'Grid':
      return <Grid className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('lobby');
  const [selectedCategory, setSelectedCategory] = useState<string>('popular');
  const [searchQuery, setSearchQuery] = useState('');
  const [bannerIndex, setBannerIndex] = useState(0);

  // Public Catalog
  const [games, setGames] = useState<DemoGame[]>(DEFAULT_GAMES);
  const [categories, setCategories] = useState<GameCategory[]>(DEFAULT_CATEGORIES);
  const [banners, setBanners] = useState<LobbyBanner[]>(DEFAULT_BANNERS);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [popups, setPopups] = useState<PromoPopup[]>(DEFAULT_POPUPS);

  // Auth & User State
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [justLoggedIn, setJustLoggedIn] = useState(false);
  const [wallet, setWallet] = useState<VirtualWallet>({
    uid: 'guest',
    balance: DEFAULT_SETTINGS.welcomeBonusCredits,
    totalEarned: DEFAULT_SETTINGS.welcomeBonusCredits,
    totalWagered: 0,
    updatedAt: '',
  });
  const [recentGameIds, setRecentGameIds] = useState<string[]>([
    'game-dragao-imperial',
    'game-roleta-ouro',
    'game-blackjack-clube',
  ]);
  const [capturedRefCode, setCapturedRefCode] = useState('');

  // Modals
  const [activeGame, setActiveGame] = useState<DemoGame | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'reset'>('login');
  const [supportOpen, setSupportOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [miningOpen, setMiningOpen] = useState(false);
  const [activePopup, setActivePopup] = useState<PromoPopup | null>(null);
  const [shownPopupIds, setShownPopupIds] = useState<string[]>([]);
  const [promoOverview, setPromoOverview] = useState<PromotionsOverviewData | null>(null);

  const loadPromotions = useCallback(async (authenticated: boolean) => {
    const overview = await fetchPromotionsOverview(authenticated);
    setPromoOverview(overview);
  }, []);

  const loadCatalog = useCallback(async () => {
    const data = await fetchPublicCatalog();
    setGames(data.games.filter((g) => g.isActive));
    setCategories(data.categories.filter((c) => c.isActive));
    setBanners(data.banners.filter((b) => b.isActive));
    setSettings(data.settings);
    setNotifications(data.notifications.filter((n) => n.isActive));
    setPopups(data.popups.filter((p) => p.isActive));
  }, []);

  // Boot URL referral/agency parsing and catalog load
  useEffect(() => {
    loadCatalog();

    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref') || params.get('pid') || '';
    const fromPage = params.get('fromPage') || '';

    if (refParam) {
      const clean = refParam.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
      setCapturedRefCode(clean);
      try {
        sessionStorage.setItem('aurum_ref_code', clean);
      } catch {
        // ignore storage restrictions
      }
      trackReferralVisit(clean, fromPage || 'lobby');
    } else {
      try {
        const stored = sessionStorage.getItem('aurum_ref_code');
        if (stored) setCapturedRefCode(stored);
      } catch {
        // ignore
      }
    }

    if (fromPage.toUpperCase() === 'AGENCY_CENTER') {
      setView('agency');
    } else if (fromPage.toUpperCase() === 'ROULETTE') {
      setView('promo');
      setWheelOpen(true);
    } else if (fromPage.toUpperCase() === 'MINING') {
      setView('promo');
      setMiningOpen(true);
    }
    setAuthReady(true);
  }, [loadCatalog]);

  useEffect(() => {
    loadPromotions(Boolean(userProfile));
  }, [userProfile, loadPromotions]);

  // Auto-advance banner carousel
  useEffect(() => {
    if (banners.length <= 1) return;
    const id = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % banners.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [banners.length]);

  // Boot Facebook Meta Pixel & 12-Theme CSS Variables when configured in Admin
  useEffect(() => {
    initMetaPixel(settings.fbPixelId, settings.fbTrackingEnabled);
    applyPlatformTheme(settings.activeTheme);
  }, [settings.fbPixelId, settings.fbTrackingEnabled, settings.activeTheme]);

  // Popup Scheduler (on_enter, once_per_day, after_login, every_visit)
  useEffect(() => {
    if (!authReady || activePopup || view === 'admin' || popups.length === 0) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    const nowMs = Date.now();
    const isLoggedIn = Boolean(userProfile);

    const eligible = [...popups]
      .sort((a, b) => a.priorityOrder - b.priorityOrder)
      .find((p) => {
        if (!p.isActive) return false;
        if (shownPopupIds.includes(p.id)) return false;

        if (p.targetAudience === 'guests' && isLoggedIn) return false;
        if (p.targetAudience === 'logged_in' && !isLoggedIn) return false;

        if (p.startsAt) {
          const startMs = new Date(p.startsAt.replace(' ', 'T')).getTime();
          if (!Number.isNaN(startMs) && nowMs < startMs) return false;
        }
        if (p.endsAt) {
          const endMs = new Date(p.endsAt.replace(' ', 'T')).getTime();
          if (!Number.isNaN(endMs) && nowMs > endMs) return false;
        }

        try {
          if (localStorage.getItem(`aurum_popup_hide_${p.id}`) === todayStr) return false;
        } catch {
          // ignore
        }

        if (p.displayTrigger === 'after_login') {
          return isLoggedIn && justLoggedIn;
        }
        if (p.displayTrigger === 'once_per_day') {
          try {
            if (localStorage.getItem(`aurum_popup_day_${p.id}`) === todayStr) return false;
          } catch {
            // ignore
          }
          return true;
        }
        if (p.displayTrigger === 'on_enter') {
          try {
            if (sessionStorage.getItem(`aurum_popup_sess_${p.id}`) === '1') return false;
          } catch {
            // ignore
          }
          return true;
        }
        return true; // every_visit
      });

    if (!eligible) return;

    const delayMs = Math.max(0, (eligible.delaySeconds || 0) * 1000);
    const timer = window.setTimeout(() => {
      setShownPopupIds((prev) => [...prev, eligible.id]);
      if (eligible.displayTrigger === 'after_login') {
        setJustLoggedIn(false);
      }
      try {
        if (eligible.displayTrigger === 'once_per_day') {
          localStorage.setItem(`aurum_popup_day_${eligible.id}`, todayStr);
        } else if (eligible.displayTrigger === 'on_enter') {
          sessionStorage.setItem(`aurum_popup_sess_${eligible.id}`, '1');
        }
      } catch {
        // ignore
      }
      setActivePopup(eligible);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [authReady, popups, activePopup, userProfile, justLoggedIn, shownPopupIds, view]);

  const isAdmin = Boolean(userProfile && userProfile.role === 'admin');

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return games.filter((g) => {
      const matchesSearch =
        !q ||
        g.title.toLowerCase().includes(q) ||
        (g.subtitle || '').toLowerCase().includes(q) ||
        g.categorySlug.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (selectedCategory === 'all') return true;
      if (selectedCategory === 'popular') return g.isPopular;
      return g.categorySlug === selectedCategory;
    });
  }, [games, searchQuery, selectedCategory]);

  const popularGames = useMemo(() => games.filter((g) => g.isPopular), [games]);
  const recentGames = useMemo(
    () =>
      recentGameIds
        .map((id) => games.find((g) => g.id === id))
        .filter((g): g is DemoGame => Boolean(g)),
    [recentGameIds, games]
  );

  const openGame = (game: DemoGame) => {
    setRecentGameIds((prev) => [game.id, ...prev.filter((id) => id !== game.id)].slice(0, 8));
    setActiveGame(game);
  };

  const handleRoundComplete = async (result: {
    betAmount: number;
    winAmount: number;
    multiplier: number;
    outcome: 'win' | 'loss' | 'push';
    summary: string;
  }) => {
    if (!activeGame) return;
    if (userProfile) {
      const nextWallet = await recordDemoGameRound({
        uid: userProfile.uid,
        displayName: userProfile.displayName,
        game: activeGame,
        betAmount: result.betAmount,
        winAmount: result.winAmount,
        multiplier: result.multiplier,
        outcome: result.outcome,
        summary: result.summary,
        currentWallet: wallet,
      });
      setWallet(nextWallet);
    } else {
      // Guest demo preview balance update
      setWallet((prev) => ({
        ...prev,
        balance: Math.max(0, prev.balance - result.betAmount + result.winAmount),
        totalWagered: prev.totalWagered + result.betAmount,
        totalEarned: prev.totalEarned + result.winAmount,
      }));
    }
  };

  const openAuth = (mode: 'login' | 'register' | 'reset' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const activeBanner = banners[bannerIndex % Math.max(1, banners.length)];

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#090B10] text-slate-100 flex flex-col pb-20 md:pb-0">
        {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
        <header className="sticky top-0 z-30 h-14 bg-[#0B0E16]/95 backdrop-blur-md border-b border-white/10">
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 md:gap-8">
            {/* Zone 1: Single-line Brand Wordmark */}
            <button
              onClick={() => setView('lobby')}
              className="flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-black flex items-center justify-center shadow-sm">
                <Sparkles className="w-4 h-4" />
              </span>
              <span>{settings.platformName}</span>
            </button>

            {/* Zone 2: Concise single-line desktop nav */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
              {[
                { id: 'lobby', label: 'Início' },
                { id: 'games', label: 'Jogos' },
                { id: 'promo', label: 'Promoção' },
                { id: 'agency', label: 'Agentes' },
                { id: 'ranking', label: 'Ranking' },
                ...(isAdmin ? [{ id: 'admin', label: 'Admin' }] : []),
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setView(item.id as AppView)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    view === item.id
                      ? 'text-amber-400 border-amber-400'
                      : 'border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            {/* Zone 3: Wallet / Primary Auth Action */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => setView('wallet')}
                className="flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#141926] border border-amber-500/30 text-xs font-mono font-bold text-amber-400 tabular-nums whitespace-nowrap shrink-0 hover:border-amber-400 transition-colors"
                title="Carteira de Créditos Virtuais"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{wallet.balance.toLocaleString('pt-BR')} CR</span>
              </button>

              {!authReady ? (
                <div className="w-20 h-9 rounded-xl bg-white/5" />
              ) : userProfile ? (
                <button
                  onClick={() => setView('profile')}
                  className="min-h-[38px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span className="max-w-[90px] truncate">{userProfile.displayName}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openAuth('login')}
                    className="min-h-[38px] px-3 text-xs font-semibold text-slate-200 hover:text-white whitespace-nowrap shrink-0"
                  >
                    Entrar
                  </button>
                  <button
                    onClick={() => openAuth('register')}
                    className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-xs font-bold whitespace-nowrap shrink-0 hover:brightness-105"
                  >
                    Cadastro
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Maintenance notice if enabled by admin */}
        {settings.maintenanceMode && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-xs text-center py-2 px-4">
            Aviso da Administração: Plataforma em janela de manutenção programada. Jogos demo continuam disponíveis para testes.
          </div>
        )}

        {/* Main Content Canvas */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-6">
          {(view === 'lobby' || view === 'games') && (
            <>
              {/* Hero Promotional Carousel (only on main Lobby) */}
              {view === 'lobby' && activeBanner && (
                <section className="relative rounded-2xl overflow-hidden border border-amber-500/20 bg-[#0F131C] min-h-[210px] sm:min-h-[280px] flex items-center">
                  <img
                    src={activeBanner.imageUrl}
                    alt={activeBanner.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#090B10]/95 via-[#090B10]/75 to-[#090B10]/20" />
                  <div className="relative z-10 p-5 sm:p-8 max-w-xl space-y-3">
                    <div className="text-xs font-semibold text-amber-400">
                      Entretenimento Digital · Créditos Virtuais
                    </div>
                    <h1 className="text-2xl sm:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
                      {activeBanner.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md">
                      {activeBanner.subtitle}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <button
                        onClick={() => setView(activeBanner.targetView)}
                        className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm flex items-center gap-2 hover:brightness-105 transition-all"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        {activeBanner.ctaLabel}
                      </button>
                      {!userProfile && (
                        <button
                          onClick={() => openAuth('register')}
                          className="min-h-[44px] px-4 rounded-xl bg-blue-600/90 hover:bg-blue-500 text-white font-semibold text-sm"
                        >
                          Receber 10.000 CR Grátis
                        </button>
                      )}
                    </div>
                  </div>

                  {banners.length > 1 && (
                    <div className="absolute bottom-3 right-4 z-10 flex items-center gap-2">
                      <button
                        onClick={() =>
                          setBannerIndex((prev) => (prev - 1 + banners.length) % banners.length)
                        }
                        className="w-9 h-9 rounded-lg bg-black/60 border border-white/10 text-white flex items-center justify-center hover:border-amber-400"
                        aria-label="Banner anterior"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setBannerIndex((prev) => (prev + 1) % banners.length)}
                        className="w-9 h-9 rounded-lg bg-black/60 border border-white/10 text-white flex items-center justify-center hover:border-amber-400"
                        aria-label="Próximo banner"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* Announcement Marquee Strip (Chinese Lobby Signature) */}
              <div className="rounded-xl bg-[#0F131C] border border-white/10 px-3.5 py-2.5 flex items-center gap-3 overflow-hidden">
                <Megaphone className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="flex-1 overflow-hidden">
                  <div className="animate-marquee text-xs text-slate-300 whitespace-nowrap gap-12">
                    <span>{settings.announcementTicker}</span>
                    <span aria-hidden="true">{settings.announcementTicker}</span>
                  </div>
                </div>
                <button
                  onClick={() => setSupportOpen(true)}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0 flex items-center gap-1"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  Suporte
                </button>
              </div>

              {/* Search & Quick Action Row */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    placeholder="Buscar slots, roleta, cartas, minas..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#0F131C] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2 overflow-x-auto">
                  <button
                    onClick={() => setSelectedCategory('all')}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border ${
                      selectedCategory === 'all'
                        ? 'bg-amber-500 text-black border-amber-400'
                        : 'bg-[#0F131C] text-slate-300 border-white/10'
                    }`}
                  >
                    Todos ({games.length})
                  </button>
                  <button
                    onClick={() => setView('promo')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-amber-500/25"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    Promoção
                  </button>
                  {(promoOverview?.rouletteConfig?.isActive ?? true) && (
                    <button
                      onClick={() => setWheelOpen(true)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-rose-600/30"
                    >
                      <Disc className="w-3.5 h-3.5 text-amber-400" />
                      Roleta R$ {(promoOverview?.rouletteConfig?.targetAmount ?? 100).toFixed(0)}
                    </button>
                  )}
                  {(promoOverview?.mining?.config?.isActive ?? true) && (
                    <button
                      onClick={() => setMiningOpen(true)}
                      className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                        promoOverview?.mining?.isWindowOpen
                          ? 'bg-gradient-to-r from-amber-500 to-yellow-400 border-amber-300 text-black'
                          : 'bg-amber-500/10 border-amber-500/35 text-amber-200 hover:bg-amber-500/20'
                      }`}
                    >
                      <Pickaxe className="w-3.5 h-3.5" />
                      {promoOverview?.mining?.isWindowOpen
                        ? `Mineração Aberta (${promoOverview.mining.activeSlotTime})`
                        : `Mineração ${promoOverview?.mining?.nextSlotTime || '2026'}`}
                    </button>
                  )}
                  <button
                    onClick={() => setView('agency')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-blue-600/15 border border-blue-500/30 text-blue-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-blue-600/25"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    Centro de Agentes
                  </button>
                  <button
                    onClick={() => setView('ranking')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#0F131C] border border-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:border-amber-500/40"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    Ranking
                  </button>
                </div>
              </div>

              {/* Iconic Chinese Lobby Split: Left Vertical Category Rail + 3-Col Mobile / 5-Col Desktop Game Grid */}
              <section className="flex items-start gap-3 sm:gap-5">
                {/* Left Vertical Category Rail */}
                <aside className="w-[78px] sm:w-[96px] lg:w-[200px] shrink-0 space-y-2 sticky top-16">
                  {categories.map((cat) => {
                    const active = selectedCategory === cat.slug;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setSelectedCategory(cat.slug)}
                        className={`w-full min-h-[60px] lg:min-h-[48px] px-2 lg:px-3.5 py-2 rounded-xl border flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-3 transition-all text-center lg:text-left ${
                          active
                            ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black border-amber-400 shadow-md font-bold'
                            : 'bg-[#0F131C] text-slate-300 border-white/10 hover:border-amber-500/35'
                        }`}
                      >
                        <CategoryIcon
                          name={cat.iconName}
                          className={`w-5 h-5 shrink-0 ${active ? 'text-black' : 'text-amber-400'}`}
                        />
                        <span className="text-[11px] lg:text-sm leading-tight truncate max-w-full">
                          {cat.name}
                        </span>
                      </button>
                    );
                  })}
                </aside>

                {/* Main Game Grid */}
                <div className="flex-1 min-w-0 space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base sm:text-lg font-bold text-white">
                      {selectedCategory === 'all'
                        ? 'Catálogo Completo'
                        : categories.find((c) => c.slug === selectedCategory)?.name || 'Jogos Demo'}
                    </h2>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      {filteredGames.length} jogos
                    </span>
                  </div>

                  {filteredGames.length === 0 ? (
                    <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-10 text-center text-sm text-slate-400">
                      Nenhum jogo encontrado para "{searchQuery}".
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4">
                      {filteredGames.map((game) => (
                        <button
                          key={game.id}
                          onClick={() => openGame(game)}
                          className="group text-left rounded-2xl bg-[#0F131C] border border-white/10 hover:border-amber-500/50 overflow-hidden transition-transform duration-150 hover:-translate-y-0.5 flex flex-col"
                        >
                          <div className="relative aspect-square w-full overflow-hidden bg-[#090B10]">
                            <GameArtwork
                              game={game}
                              className="transition-transform duration-300 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-3">
                              <span className="px-3 py-1 rounded-lg bg-amber-500 text-black text-[11px] font-bold">
                                Jogar Demo
                              </span>
                            </div>
                          </div>
                          <div className="p-2.5 sm:p-3 space-y-0.5">
                            <div className="text-xs sm:text-sm font-semibold text-white truncate">
                              {game.title}
                            </div>
                            <div className="text-[10px] sm:text-xs text-slate-400 truncate">
                              {game.providerId ? `${game.providerId} · ` : `${game.categorySlug} · `}
                              RTP {game.rtpDemo}%
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Popular Games Carousel + Recent Games + News */}
              {view === 'lobby' && (
                <div className="space-y-6 pt-2">
                  {/* Carrossel de Jogos Populares */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-white">Destaques Populares</h2>
                      <button
                        onClick={() => {
                          setSelectedCategory('popular');
                          setView('games');
                        }}
                        className="text-xs font-semibold text-blue-400 hover:underline"
                      >
                        Ver todos
                      </button>
                    </div>
                    <div className="flex gap-3 overflow-x-auto pb-2">
                      {popularGames.map((game) => (
                        <button
                          key={game.id}
                          onClick={() => openGame(game)}
                          className="w-36 sm:w-44 shrink-0 text-left rounded-2xl bg-[#0F131C] border border-white/10 hover:border-amber-500/40 overflow-hidden"
                        >
                          <div className="aspect-square w-full">
                            <GameArtwork game={game} />
                          </div>
                          <div className="p-3">
                            <div className="text-xs sm:text-sm font-semibold text-white truncate">
                              {game.title}
                            </div>
                            <div className="text-[11px] text-amber-400 mt-0.5">
                              Créditos Demo · {game.minDemoBet}+ CR
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Jogos Recentes & Área de Novidades */}
                  <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-3">
                      <h3 className="text-base font-bold text-white">Jogos Recentes</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {recentGames.slice(0, 3).map((game) => (
                          <button
                            key={game.id}
                            onClick={() => openGame(game)}
                            className="p-2.5 rounded-xl bg-[#090B10] border border-white/10 hover:border-blue-500/40 flex items-center gap-3 text-left"
                          >
                            <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0">
                              <GameArtwork game={game} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {game.title}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                Abrir mesa
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-3">
                      <h3 className="text-base font-bold text-white">Área de Novidades</h3>
                      <div className="space-y-2.5">
                        {notifications.length === 0 ? (
                          <>
                            <div className="p-3 rounded-xl bg-[#090B10] border border-white/5 text-xs">
                              <div className="font-semibold text-amber-400">
                                Programa de Agentes Nível 3 Ativo
                              </div>
                              <div className="text-slate-400 mt-0.5">
                                Compartilhe seu código exclusivo via ?ref= e acompanhe conversões e subagentes no Painel do Agente.
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-[#090B10] border border-white/5 text-xs">
                              <div className="font-semibold text-blue-400">
                                Recarga Diária Gratuita de 5.000 CR
                              </div>
                              <div className="text-slate-400 mt-0.5">
                                Acesse sua Carteira Virtual diariamente para renovar seus créditos demonstrativos.
                              </div>
                            </div>
                          </>
                        ) : (
                          notifications.slice(0, 3).map((n, i) => (
                            <div
                              key={n.id || i}
                              className="p-3 rounded-xl bg-[#090B10] border border-white/5 text-xs"
                            >
                              <div className="font-semibold text-amber-400">{n.title}</div>
                              <div className="text-slate-400 mt-0.5">{n.message}</div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </>
          )}

          {view === 'promo' && (
            <PromotionsCenterView
              user={userProfile}
              onRequestAuth={() => openAuth('login')}
              onNavigate={setView}
              onOpenRoulette={() => setWheelOpen(true)}
              onOpenMining={() => setMiningOpen(true)}
              onWalletUpdate={setWallet}
            />
          )}

          {view === 'agency' && (
            <AgencyCenterView user={userProfile} onRequestAuth={() => openAuth('login')} />
          )}

          {(view === 'wallet' || view === 'profile') && (
            <WalletAndProfileView
              mode={view}
              user={userProfile}
              wallet={wallet}
              settings={settings}
              dailyReloadAmount={settings.dailyReloadCredits}
              onWalletUpdate={setWallet}
              onProfileUpdate={setUserProfile}
              onRequestAuth={() => openAuth('login')}
              onSignOut={async () => {
                await logoutAccount();
                setUserProfile(null);
                setWallet({
                  uid: 'guest',
                  balance: settings.welcomeBonusCredits,
                  totalEarned: settings.welcomeBonusCredits,
                  totalWagered: 0,
                  updatedAt: '',
                });
                setView('lobby');
              }}
            />
          )}

          {view === 'ranking' && <RankingView />}

          {view === 'admin' && (
            <AdminPanelView
              currentUser={userProfile}
              isAdmin={isAdmin}
              onCatalogRefresh={loadCatalog}
            />
          )}
        </main>

        {/* Full Footer */}
        <footer className="border-t border-white/10 bg-[#0B0E16] mt-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-slate-400">
            <div className="space-y-2">
              <div className="text-sm font-display font-bold text-white">{settings.platformName}</div>
              <p className="leading-relaxed">
                Plataforma de jogos e entretenimento em modo 100% demonstrativo, operando exclusivamente com créditos virtuais sem valor monetário.
              </p>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-200">Navegação</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                <button onClick={() => setView('lobby')} className="hover:text-amber-400">
                  Início
                </button>
                <button onClick={() => setView('games')} className="hover:text-amber-400">
                  Catálogo Demo
                </button>
                <button onClick={() => setView('promo')} className="hover:text-amber-400">
                  Promoção
                </button>
                <button onClick={() => setView('agency')} className="hover:text-amber-400">
                  Centro de Agentes
                </button>
                <button onClick={() => setView('ranking')} className="hover:text-amber-400">
                  Ranking
                </button>
                <button onClick={() => setView('wallet')} className="hover:text-amber-400">
                  Carteira Demo
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-200">Atendimento &amp; Suporte</div>
              <p>Dúvidas sobre sua conta demonstrativa ou rede de afiliados?</p>
              <button
                onClick={() => setSupportOpen(true)}
                className="min-h-[38px] px-4 rounded-xl bg-[#141926] border border-white/10 text-slate-200 font-semibold hover:border-amber-500/40 inline-flex items-center gap-2"
              >
                <Headphones className="w-4 h-4 text-amber-400" />
                Abrir Atendimento
              </button>
            </div>
          </div>
          <div className="border-t border-white/5 py-3 px-4 text-center text-[11px] text-slate-500">
            © {new Date().getFullYear()} {settings.platformName} · Entretenimento demonstrativo sem depósitos ou saques reais.
          </div>
        </footer>

        {/* Mobile Bottom Tab Bar (Thumb Zone) */}
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0B0E16]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center"
          aria-label="Navegação móvel"
        >
          {[
            { id: 'lobby', label: 'Início', icon: Home },
            { id: 'games', label: 'Jogos', icon: Gamepad2 },
            { id: 'promo', label: 'Promoção', icon: Gift },
            { id: 'agency', label: 'Agentes', icon: GitBranch },
            { id: isAdmin ? 'admin' : 'profile', label: isAdmin ? 'Admin' : 'Perfil', icon: UserIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setView(tab.id as AppView)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 ${
                  active ? 'text-amber-400' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Modals */}
        <PlayableGameModal
          game={activeGame}
          balance={wallet.balance}
          isGuest={!userProfile}
          globalRtpPercent={settings.globalRtpPercent}
          demoModeEnabled={settings.demoModeEnabled}
          onClose={() => setActiveGame(null)}
          onRequestAuth={() => {
            setActiveGame(null);
            openAuth('login');
          }}
          onRoundComplete={handleRoundComplete}
        />

        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          initialRefCode={capturedRefCode}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={({ profile, wallet: w }) => {
            setUserProfile(profile);
            setWallet(w);
            setJustLoggedIn(true);
          }}
        />

        <SupportModal
          open={supportOpen}
          user={userProfile}
          supportEmail={settings.supportEmail}
          onClose={() => setSupportOpen(false)}
          onRequestAuth={() => {
            setSupportOpen(false);
            openAuth('login');
          }}
        />

        <ChineseLuckyWheelModal
          open={wheelOpen}
          user={userProfile}
          config={promoOverview?.rouletteConfig || DEFAULT_ROULETTE_CONFIG}
          cycle={promoOverview?.rouletteCycle || null}
          helpers={promoOverview?.rouletteHelpers || []}
          onClose={() => setWheelOpen(false)}
          onRequestAuth={() => {
            setWheelOpen(false);
            openAuth('login');
          }}
          onUpdated={() => loadPromotions(Boolean(userProfile))}
          onWalletUpdate={setWallet}
        />

        <MiningBonusModal
          open={miningOpen}
          user={userProfile}
          mining={promoOverview?.mining || DEFAULT_MINING_STATUS}
          onClose={() => setMiningOpen(false)}
          onRequestAuth={() => {
            setMiningOpen(false);
            openAuth('login');
          }}
          onUpdated={() => loadPromotions(Boolean(userProfile))}
          onWalletUpdate={setWallet}
        />

        <PromoPopupModal
          popup={activePopup}
          onClose={(suppressToday) => {
            if (activePopup && suppressToday) {
              try {
                localStorage.setItem(
                  `aurum_popup_hide_${activePopup.id}`,
                  new Date().toISOString().slice(0, 10)
                );
              } catch {
                // ignore
              }
            }
            setActivePopup(null);
          }}
          onAction={(popup) => {
            setActivePopup(null);
            if (popup.targetView === 'roulette') {
              setView('promo');
              setWheelOpen(true);
            } else {
              setView(popup.targetView);
            }
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
