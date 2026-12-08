import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Disc,
  Flame,
  Gem,
  Gift,
  History,
  Hourglass,
  ListChecks,
  Lock,
  Percent,
  Pickaxe,
  Sparkles,
  Ticket,
  Timer,
  Users,
} from 'lucide-react';
import {
  claimAllPendingPromos,
  claimMiningBonus,
  claimPromoEvent,
  claimPromoTask,
  claimRebateBonus,
  claimVipLevelBonus,
  fetchPromotionsOverview,
  redeemPromoCode,
} from '../services/platformService';
import { formatSecondsHms } from './MiningBonusModal';
import type {
  AppView,
  PromotionsOverviewData,
  UserProfile,
  VirtualWallet,
} from '../types/platform';

export type PromoSubTab =
  | 'evento'
  | 'mineracao'
  | 'tarefa'
  | 'rebate'
  | 'vip'
  | 'codigo'
  | 'historico'
  | 'pendente';

interface PromotionsCenterViewProps {
  user: UserProfile | null;
  initialSubTab?: PromoSubTab;
  onRequestAuth: () => void;
  onNavigate: (view: AppView) => void;
  onOpenRoulette: () => void;
  onOpenMining: () => void;
  onWalletUpdate: (wallet: VirtualWallet) => void;
}

export function PromotionsCenterView({
  user,
  initialSubTab = 'evento',
  onRequestAuth,
  onNavigate,
  onOpenRoulette,
  onOpenMining,
  onWalletUpdate,
}: PromotionsCenterViewProps) {
  const [subTab, setSubTab] = useState<PromoSubTab>(initialSubTab);
  const [data, setData] = useState<PromotionsOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [miningSecondsLeft, setMiningSecondsLeft] = useState(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const overview = await fetchPromotionsOverview(Boolean(user));
      setData(overview);
      if (overview.mining) {
        setMiningSecondsLeft(
          overview.mining.isWindowOpen
            ? overview.mining.activeSlotSecondsLeft
            : overview.mining.secondsUntilNextSlot
        );
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (!data?.mining?.config.isActive) return;
    const timer = window.setInterval(() => {
      setMiningSecondsLeft((prev) => {
        if (prev <= 1) {
          loadData();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [data?.mining?.config.isActive, data?.mining?.serverTime, loadData]);

  const showMsg = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
  };

  const handleClaimEvent = async (eventId: string) => {
    if (!user) {
      onRequestAuth();
      return;
    }
    setBusyId(eventId);
    setFeedback(null);
    try {
      const res = await claimPromoEvent(eventId);
      onWalletUpdate(res.wallet);
      showMsg(true, `Bônus do evento resgatado: +${res.rewardCredits.toLocaleString('pt-BR')} CR!`);
      await loadData();
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : 'Não foi possível resgatar.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimTask = async (taskId: string) => {
    if (!user) {
      onRequestAuth();
      return;
    }
    setBusyId(taskId);
    setFeedback(null);
    try {
      const res = await claimPromoTask(taskId);
      onWalletUpdate(res.wallet);
      showMsg(true, `Tarefa concluída: +${res.rewardCredits.toLocaleString('pt-BR')} CR!`);
      await loadData();
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : 'Complete os requisitos da tarefa.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimRebate = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }
    setBusyId('rebate');
    setFeedback(null);
    try {
      const res = await claimRebateBonus();
      onWalletUpdate(res.wallet);
      showMsg(true, `Rebate resgatado: +${res.rewardCredits.toLocaleString('pt-BR')} CR!`);
      await loadData();
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : 'Sem rebate disponível no momento.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimVip = async (level: number) => {
    if (!user) {
      onRequestAuth();
      return;
    }
    setBusyId(`vip_${level}`);
    setFeedback(null);
    try {
      const res = await claimVipLevelBonus(level);
      onWalletUpdate(res.wallet);
      showMsg(true, `Bônus VIP ${level} resgatado: +${res.rewardCredits.toLocaleString('pt-BR')} CR!`);
      await loadData();
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : 'Nível VIP ainda bloqueado.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequestAuth();
      return;
    }
    if (!codeInput.trim()) return;
    setBusyId('redeem_code');
    setFeedback(null);
    try {
      const res = await redeemPromoCode(codeInput.trim());
      onWalletUpdate(res.wallet);
      setCodeInput('');
      showMsg(true, `Código ativado com sucesso: +${res.rewardCredits.toLocaleString('pt-BR')} CR!`);
      await loadData();
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : 'Código inválido ou expirado.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimAllPending = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }
    setBusyId('claim_all');
    setFeedback(null);
    try {
      const res = await claimAllPendingPromos();
      onWalletUpdate(res.wallet);
      showMsg(
        true,
        `${res.claimedCount} bônus pendente(s) resgatados: +${res.totalReward.toLocaleString('pt-BR')} CR!`
      );
      await loadData();
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : 'Nenhum bônus pendente pronto.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimMining = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }
    setBusyId('mining');
    setFeedback(null);
    try {
      const res = await claimMiningBonus();
      onWalletUpdate(res.wallet);
      showMsg(
        true,
        `Bônus de Mineração (${res.slotTime}) creditado: +${res.rewardCredits.toLocaleString('pt-BR')} CR!`
      );
      await loadData();
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : 'Mineração indisponível neste horário.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingBadgeCount =
    (data?.readyPendingItems.length || 0) + (data?.pendingClaims.length || 0);

  const navItems: { id: PromoSubTab; label: string; icon: typeof Flame; badge?: number }[] = [
    { id: 'evento', label: 'Evento', icon: Flame },
    { id: 'mineracao', label: 'Mineração', icon: Pickaxe },
    { id: 'tarefa', label: 'Tarefa', icon: ListChecks },
    { id: 'rebate', label: 'Rebate', icon: Percent },
    { id: 'vip', label: 'VIP', icon: Crown },
    { id: 'codigo', label: 'Código', icon: Ticket },
    { id: 'historico', label: 'Histórico', icon: History },
    { id: 'pendente', label: 'Pendente', icon: Hourglass, badge: pendingBadgeCount },
  ];

  const rouletteCfg = data?.rouletteConfig;
  const rouletteCycle = data?.rouletteCycle;
  const rouletteProgressPct = rouletteCycle
    ? Math.min(100, (rouletteCycle.currentAmount / Math.max(1, rouletteCycle.targetAmount)) * 100)
    : 0;

  return (
    <div className="space-y-5">
      {/* Chinese Promo Top Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#2A0B12] via-[#171224] to-[#0F131C] border border-amber-500/30 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Central de Promoções · Estilo Original Chinês
          </div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-white">
            Eventos, Missões Diárias, Rebate &amp; Clube VIP
          </h1>
          <p className="text-xs text-slate-300">
            Gire a Roleta da Fortuna, complete tarefas diárias, receba Rebate automático e resgate códigos promocionais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {data?.mining?.config.isActive && (
            <button
              type="button"
              onClick={onOpenMining}
              className={`min-h-[44px] px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg transition-all ${
                data.mining.isWindowOpen
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-black hover:brightness-105'
                  : 'bg-[#090B10]/90 border border-amber-500/40 text-amber-300 hover:border-amber-400'
              }`}
            >
              <Pickaxe className="w-4 h-4" />
              {data.mining.isWindowOpen
                ? `Minerar Agora (${data.mining.activeSlotTime})`
                : `Mineração ${data.mining.nextSlotTime || '--:--'} · ${formatSecondsHms(miningSecondsLeft)}`}
            </button>
          )}
          {rouletteCfg?.isActive && (
            <button
              type="button"
              onClick={onOpenRoulette}
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg hover:brightness-110"
            >
              <Disc className="w-4 h-4" />
              Abrir Roleta {rouletteCfg.currencyLabel} {rouletteCfg.targetAmount.toFixed(0)}
            </button>
          )}
          <div className="px-3.5 py-2 rounded-xl bg-[#090B10]/80 border border-white/10 text-xs">
            <div className="text-slate-400">Seu Nível Atual</div>
            <div className="font-bold text-amber-400">{data?.userVip.currentName || 'VIP 1 · Bronze'}</div>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Iconic Chinese Split Layout: Left Vertical Rail + Content Column */}
      <div className="flex items-start gap-3 sm:gap-5">
        <aside className="w-[82px] sm:w-[104px] lg:w-[210px] shrink-0 space-y-2 sticky top-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`relative w-full min-h-[58px] lg:min-h-[48px] px-2 lg:px-3.5 py-2 rounded-xl border flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-1 lg:gap-2 transition-all text-center lg:text-left ${
                  active
                    ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black border-amber-400 font-bold shadow-md'
                    : 'bg-[#0F131C] text-slate-300 border-white/10 hover:border-amber-500/35'
                }`}
              >
                <span className="flex flex-col lg:flex-row items-center gap-1 lg:gap-2.5 min-w-0">
                  <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-black' : 'text-amber-400'}`} />
                  <span className="text-[11px] lg:text-sm leading-tight truncate max-w-full">
                    {item.label}
                  </span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums ${
                      active ? 'bg-black/20 text-black' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <div className="flex-1 min-w-0 space-y-4">
          {loading && !data ? (
            <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-8 text-center text-sm text-slate-400">
              Carregando central de promoções...
            </div>
          ) : (
            <>
              {/* TAB 1: EVENTO */}
              {subTab === 'evento' && data && (
                <div className="space-y-4">
                  {/* Featured Chinese Roulette Promo Card */}
                  {data.rouletteConfig.isActive && (
                    <div className="rounded-2xl bg-gradient-to-r from-[#2E0B15] via-[#1B1022] to-[#0F131C] border border-amber-500/40 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5 flex-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                          Roleta Convide &amp; Saque · Destaque
                        </div>
                        <h2 className="text-lg sm:text-xl font-bold text-white">
                          {data.rouletteConfig.title}
                        </h2>
                        <p className="text-xs text-slate-300">{data.rouletteConfig.subtitle}</p>
                        {rouletteCycle && (
                          <div className="pt-1 max-w-sm space-y-1">
                            <div className="flex justify-between text-[11px] font-mono text-amber-300 tabular-nums">
                              <span>
                                Progresso: {data.rouletteConfig.currencyLabel}{' '}
                                {rouletteCycle.currentAmount.toFixed(2).replace('.', ',')}
                              </span>
                              <span>{rouletteProgressPct.toFixed(1)}%</span>
                            </div>
                            <div className="h-2 rounded-lg bg-black/50 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-amber-500 to-emerald-400"
                                style={{ width: `${rouletteProgressPct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={onOpenRoulette}
                        className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shrink-0 hover:brightness-105"
                      >
                        <Disc className="w-4 h-4" />
                        Girar Roleta Agora
                      </button>
                    </div>
                  )}

                  {/* Admin-Configured Events Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-2xl bg-[#0F131C] border border-white/10 p-4 sm:p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold text-amber-300">
                              {ev.badgeText}
                            </span>
                            <span className="text-xs font-mono font-bold text-emerald-400 tabular-nums">
                              +{ev.rewardCredits.toLocaleString('pt-BR')} CR
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-white">{ev.title}</h3>
                          <p className="text-xs text-amber-300/90 font-medium">{ev.subtitle}</p>
                          <p className="text-xs text-slate-400 leading-relaxed">{ev.description}</p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5">
                          <span className="text-[11px] font-mono text-slate-400">
                            {ev.minDeposit > 0
                              ? `Depósito mín.: R$ ${ev.minDeposit.toFixed(2)}`
                              : 'Sem depósito mínimo'}
                          </span>
                          {ev.targetAction === 'roulette' ? (
                            <button
                              type="button"
                              onClick={onOpenRoulette}
                              className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                            >
                              Abrir Roleta
                            </button>
                          ) : ev.targetAction === 'deposit' ? (
                            <button
                              type="button"
                              onClick={() => onNavigate('wallet')}
                              className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold"
                            >
                              Depositar PIX
                            </button>
                          ) : ev.targetAction === 'agency' ? (
                            <button
                              type="button"
                              onClick={() => onNavigate('agency')}
                              className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                            >
                              Ir para Agentes
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={ev.claimed || busyId === ev.id}
                              onClick={() => handleClaimEvent(ev.id)}
                              className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold disabled:opacity-50"
                            >
                              {ev.claimed
                                ? 'Resgatado'
                                : busyId === ev.id
                                  ? 'Resgatando...'
                                  : 'Resgatar'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 1B: MINERAÇÃO 2026 PROGRAMADA */}
              {subTab === 'mineracao' && data?.mining && (
                <div className="space-y-4">
                  <div
                    className={`rounded-2xl p-5 border space-y-4 ${
                      data.mining.isWindowOpen
                        ? 'bg-gradient-to-br from-[#2B1A0D] via-[#171822] to-[#0F131C] border-amber-400/50'
                        : 'bg-[#0F131C] border-amber-500/25'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                          <Pickaxe className="w-4 h-4" />
                          {data.mining.isWindowOpen
                            ? `JANELA DE MINERAÇÃO ABERTA (${data.mining.activeSlotTime})`
                            : `PRÓXIMA MINERAÇÃO ÀS ${data.mining.nextSlotTime || '--:--'}`}
                        </div>
                        <h2 className="text-xl font-bold text-white">{data.mining.config.title}</h2>
                        <p className="text-xs text-slate-300">{data.mining.config.subtitle}</p>
                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                          <span className="font-mono font-bold text-lg text-white tabular-nums inline-flex items-center gap-1.5">
                            <Timer className="w-4 h-4 text-amber-400" />
                            {formatSecondsHms(miningSecondsLeft)}
                          </span>
                          <span className="text-slate-300 tabular-nums">
                            Drop: {data.mining.config.minRewardCredits.toLocaleString('pt-BR')} a{' '}
                            {data.mining.config.maxRewardCredits.toLocaleString('pt-BR')} CR
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            Coletas hoje: {data.mining.claimedTodayCount}/{data.mining.config.dailyClaimLimit}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                        {!user ? (
                          <button
                            type="button"
                            onClick={onRequestAuth}
                            className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-xs sm:text-sm"
                          >
                            Entrar para Minerar
                          </button>
                        ) : data.mining.canClaimNow ? (
                          <button
                            type="button"
                            disabled={busyId === 'mining'}
                            onClick={handleClaimMining}
                            className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:brightness-105"
                          >
                            <Gem className="w-4 h-4" />
                            {busyId === 'mining' ? 'Minerando...' : 'Minerar Bônus Agora'}
                          </button>
                        ) : (
                          <div className="min-h-[46px] px-4 rounded-xl bg-[#090B10] border border-white/10 text-xs font-semibold text-slate-300 flex items-center justify-center gap-2">
                            <Lock className="w-4 h-4 text-amber-400" />
                            {data.mining.alreadyClaimedActiveSlot
                              ? `Já coletado (${data.mining.activeSlotTime})`
                              : data.mining.isWindowOpen
                                ? data.mining.ineligibleReason || 'Indisponível'
                                : 'Aguardando Horário'}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-white/10">
                      {data.mining.todaySlots.map((slot) => (
                        <div
                          key={slot.time}
                          className={`p-3 rounded-xl border text-xs ${
                            slot.status === 'open'
                              ? 'bg-amber-500/15 border-amber-400/60'
                              : slot.status === 'claimed'
                                ? 'bg-emerald-500/10 border-emerald-500/35'
                                : slot.status === 'missed'
                                  ? 'bg-[#090B10] border-white/5 opacity-60'
                                  : 'bg-[#090B10] border-white/10'
                          }`}
                        >
                          <div className="font-mono font-bold text-base text-white tabular-nums">
                            {slot.time}
                          </div>
                          <div
                            className={`text-[11px] font-bold mt-0.5 ${
                              slot.status === 'open'
                                ? 'text-amber-300'
                                : slot.status === 'claimed'
                                  ? 'text-emerald-400'
                                  : slot.status === 'missed'
                                    ? 'text-slate-500'
                                    : 'text-blue-300'
                            }`}
                          >
                            {slot.status === 'open'
                              ? 'Aberto Agora'
                              : slot.status === 'claimed'
                                ? `+${slot.rewardCredits ?? 0} CR`
                                : slot.status === 'missed'
                                  ? 'Encerrado'
                                  : 'Programado'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-4 space-y-2.5">
                    <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
                      <Users className="w-4 h-4 text-amber-400" />
                      Últimos Resgates na Mineração
                    </div>
                    {data.mining.recentWinners.length === 0 ? (
                      <div className="text-xs text-slate-400">
                        Nenhuma coleta registrada ainda hoje. Fique atento ao próximo horário programado!
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {data.mining.recentWinners.map((w) => (
                          <div
                            key={w.id}
                            className="p-2.5 rounded-xl bg-[#090B10] border border-white/5 flex items-center justify-between text-xs"
                          >
                            <span className="text-slate-300 truncate">
                              {w.displayName} · <span className="font-mono text-slate-400">{w.slotTime}</span>
                            </span>
                            <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                              +{w.rewardCredits.toLocaleString('pt-BR')} CR
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: TAREFA */}
              {subTab === 'tarefa' && data && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base sm:text-lg font-bold text-white">
                      Tarefas Diárias &amp; Missões de Recompensa
                    </h2>
                    <span className="text-xs font-mono text-slate-400">
                      {data.tasks.filter((t) => t.claimed).length}/{data.tasks.length} concluídas
                    </span>
                  </div>

                  {data.tasks.map((task) => {
                    const currentVal = task.currentValue ?? 0;
                    const pct = Math.min(100, (currentVal / Math.max(1, task.targetValue)) * 100);
                    return (
                      <div
                        key={task.id}
                        className="rounded-2xl bg-[#0F131C] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-white text-sm">{task.title}</span>
                            <span className="text-[11px] font-mono text-slate-400">
                              · {task.isDaily ? 'Diária' : 'Missão Única'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">{task.description}</p>
                          <div className="pt-1 max-w-md space-y-1">
                            <div className="flex justify-between text-[11px] font-mono text-slate-300 tabular-nums">
                              <span>
                                Progresso: {currentVal.toLocaleString('pt-BR')} /{' '}
                                {task.targetValue.toLocaleString('pt-BR')}
                              </span>
                              <span className="text-amber-400 font-bold">
                                +{task.rewardCredits.toLocaleString('pt-BR')} CR
                              </span>
                            </div>
                            <div className="h-2 rounded-lg bg-[#090B10] border border-white/5 overflow-hidden">
                              <div
                                className={`h-full transition-all ${
                                  task.completed ? 'bg-emerald-400' : 'bg-amber-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={Boolean(task.claimed) || (!task.completed && Boolean(user)) || busyId === task.id}
                          onClick={() => handleClaimTask(task.id)}
                          className={`min-h-[44px] px-5 rounded-xl text-xs font-bold shrink-0 ${
                            task.claimed
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : task.completed
                                ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black hover:brightness-105'
                                : 'bg-[#171E2E] text-slate-400 border border-white/10'
                          }`}
                        >
                          {!user
                            ? 'Entrar para Resgatar'
                            : task.claimed
                              ? 'Já Resgatado'
                              : busyId === task.id
                                ? 'Processando...'
                                : task.completed
                                  ? 'Resgatar Prêmio'
                                  : 'Em Andamento'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TAB 3: REBATE */}
              {subTab === 'rebate' && data && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-gradient-to-br from-[#141A29] to-[#0F131C] border border-amber-500/25 p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-amber-400">
                          Rebate Automático por Volume Apostado
                        </div>
                        <h2 className="text-xl font-bold text-white mt-0.5">
                          Taxa Atual: {data.rebate.rebatePercent.toFixed(2)}% ({data.userVip.currentName})
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">
                          Cada aposta nos jogos acumula cashback automático conforme o seu nível VIP.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={
                          busyId === 'rebate' ||
                          (Boolean(user) && data.rebate.claimableCredits < 1)
                        }
                        onClick={handleClaimRebate}
                        className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
                      >
                        <Coins className="w-4 h-4" />
                        {busyId === 'rebate'
                          ? 'Creditando...'
                          : `Resgatar ${data.rebate.claimableCredits.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} CR`}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10">
                        <div className="text-[11px] text-slate-400">Volume Elegível Acumulado</div>
                        <div className="text-lg font-mono font-bold text-white tabular-nums mt-0.5">
                          {data.rebate.eligibleWagered.toLocaleString('pt-BR')} CR
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10">
                        <div className="text-[11px] text-slate-400">Percentual de Rebate VIP</div>
                        <div className="text-lg font-mono font-bold text-amber-400 tabular-nums mt-0.5">
                          {data.rebate.rebatePercent.toFixed(2)}%
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10">
                        <div className="text-[11px] text-slate-400">Disponível para Resgate</div>
                        <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums mt-0.5">
                          {data.rebate.claimableCredits.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} CR
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-4 space-y-2.5">
                    <div className="text-xs font-bold text-slate-200">Tabela de Rebate por Nível VIP</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {data.vipTiers.map((vt) => (
                        <div
                          key={vt.level}
                          className="p-3 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-white">VIP {vt.level}</span>
                          <span className="font-mono font-bold text-amber-400 tabular-nums">
                            {vt.rebatePercent.toFixed(2)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: VIP */}
              {subTab === 'vip' && data && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-gradient-to-r from-[#1A1625] to-[#0F131C] border border-amber-500/30 p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs text-amber-400 font-bold">Clube de Fidelidade VIP</div>
                        <h2 className="text-xl font-bold text-white">{data.userVip.currentName}</h2>
                      </div>
                      <div className="text-xs font-mono text-slate-300 tabular-nums">
                        Total Apostado: {data.userVip.totalWagered.toLocaleString('pt-BR')} CR
                      </div>
                    </div>

                    {data.userVip.nextLevel && data.userVip.nextMinWagered !== null && (
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-slate-300">
                          <span>Próximo nível: {data.userVip.nextName}</span>
                          <span className="font-mono text-amber-400 tabular-nums">
                            Meta: {data.userVip.nextMinWagered.toLocaleString('pt-BR')} CR
                          </span>
                        </div>
                        <div className="h-2.5 rounded-lg bg-[#090B10] border border-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-500 to-yellow-300"
                            style={{
                              width: `${Math.min(
                                100,
                                (data.userVip.totalWagered / Math.max(1, data.userVip.nextMinWagered)) * 100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {data.vipTiers.map((tier) => (
                      <div
                        key={tier.level}
                        className={`rounded-2xl bg-[#0F131C] border p-4 flex items-center justify-between gap-3 ${
                          tier.unlocked ? 'border-amber-500/40' : 'border-white/10'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <Crown className="w-4 h-4 shrink-0" style={{ color: tier.colorHex }} />
                            <span className="text-sm font-bold text-white truncate">{tier.name}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                            Aposta mín.: {tier.minWagered.toLocaleString('pt-BR')} CR · Rebate {tier.rebatePercent}%
                          </div>
                          <div className="text-xs font-mono text-emerald-400 tabular-nums">
                            Bônus de Subida: +{tier.levelUpBonus.toLocaleString('pt-BR')} CR · Semanal:{' '}
                            {tier.weeklyBonus.toLocaleString('pt-BR')} CR
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={
                            Boolean(tier.claimed) ||
                            (!tier.unlocked && Boolean(user)) ||
                            busyId === `vip_${tier.level}`
                          }
                          onClick={() => handleClaimVip(tier.level)}
                          className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold shrink-0 ${
                            tier.claimed
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : tier.unlocked
                                ? 'bg-amber-500 hover:bg-amber-400 text-black'
                                : 'bg-[#171E2E] text-slate-400 border border-white/10'
                          }`}
                        >
                          {!user
                            ? 'Entrar'
                            : tier.claimed
                              ? 'Resgatado'
                              : tier.unlocked
                                ? 'Resgatar'
                                : 'Bloqueado'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 5: CÓDIGO DE RESGATE */}
              {subTab === 'codigo' && (
                <div className="rounded-2xl bg-[#0F131C] border border-amber-500/25 p-5 sm:p-6 max-w-xl space-y-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
                      <Ticket className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-white">Código de Resgate Promocional</h2>
                      <p className="text-xs text-slate-400">
                        Digite um código oficial divulgado pelo suporte, Telegram ou administrador.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleRedeemCode} className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="Ex: AURUM100 ou VIP777"
                      className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#090B10] border border-white/15 text-sm font-mono uppercase text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyId === 'redeem_code' || !codeInput.trim()}
                      className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm hover:brightness-105 disabled:opacity-50"
                    >
                      {busyId === 'redeem_code' ? 'Validando...' : 'Resgatar Código'}
                    </button>
                  </form>

                  <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 text-xs text-slate-400 space-y-1">
                    <div className="font-semibold text-slate-200">Regras do Código de Resgate</div>
                    <div>· Cada código só pode ser resgatado uma única vez por conta.</div>
                    <div>· Os créditos são adicionados instantaneamente à sua carteira principal.</div>
                  </div>
                </div>
              )}

              {/* TAB 6: HISTÓRICO */}
              {subTab === 'historico' && data && (
                <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-white">Histórico de Bônus Resgatados</h2>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      {data.claimHistory.length} registro(s)
                    </span>
                  </div>

                  {!user ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Faça login para consultar seu histórico completo de promoções resgatadas.
                    </div>
                  ) : data.claimHistory.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Você ainda não resgatou nenhum bônus promocional.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {data.claimHistory.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl bg-[#090B10] border border-white/5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">{item.title}</div>
                            <div className="text-[11px] text-slate-400">
                              Tipo: {item.sourceType} ·{' '}
                              {item.claimedAt || item.createdAt}
                            </div>
                          </div>
                          <div className="text-right font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                            +{item.amountCredits.toLocaleString('pt-BR')} CR
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 7: PENDENTE */}
              {subTab === 'pendente' && data && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#0F131C] border border-amber-500/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-white">
                        Recompensas Pendentes de Resgate
                      </h2>
                      <p className="text-xs text-slate-400">
                        Bônus desbloqueados aguardando seu clique ou prêmios em análise administrativa.
                      </p>
                    </div>
                    {data.readyPendingItems.length > 0 && (
                      <button
                        type="button"
                        disabled={busyId === 'claim_all'}
                        onClick={handleClaimAllPending}
                        className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shrink-0 hover:brightness-105 disabled:opacity-50"
                      >
                        <Gift className="w-4 h-4" />
                        {busyId === 'claim_all' ? 'Resgatando...' : 'Resgatar Tudo Agora'}
                      </button>
                    )}
                  </div>

                  {!user ? (
                    <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-6 text-center text-xs text-slate-400">
                      Entre na sua conta para visualizar e resgatar suas recompensas pendentes.
                    </div>
                  ) : data.readyPendingItems.length === 0 && data.pendingClaims.length === 0 ? (
                    <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-8 text-center space-y-2">
                      <Sparkles className="w-7 h-7 text-amber-400 mx-auto" />
                      <div className="text-sm font-semibold text-white">Tudo resgatado!</div>
                      <p className="text-xs text-slate-400">
                        Complete tarefas diárias, jogue para gerar Rebate ou gire a Roleta da Fortuna para desbloquear novos bônus.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {data.readyPendingItems.map((rp) => (
                        <div
                          key={rp.id}
                          className="p-4 rounded-2xl bg-[#0F131C] border border-amber-500/30 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-bold text-white">{rp.title}</div>
                            <div className="text-xs font-mono text-emerald-400 mt-0.5 tabular-nums">
                              +{rp.amountCredits.toLocaleString('pt-BR')} CR disponível
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (rp.sourceType === 'task') handleClaimTask(rp.sourceRefId);
                              else if (rp.sourceType === 'vip') handleClaimVip(Number(rp.sourceRefId));
                              else handleClaimRebate();
                            }}
                            className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold shrink-0"
                          >
                            Resgatar
                          </button>
                        </div>
                      ))}

                      {data.pendingClaims.map((pc) => (
                        <div
                          key={pc.id}
                          className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-bold text-white">{pc.title}</div>
                            <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <Clock className="w-3.5 h-3.5 text-amber-400" />
                              Aguardando aprovação administrativa ·{' '}
                              <span className="font-mono text-amber-300">
                                {pc.amountCredits.toLocaleString('pt-BR')} CR
                              </span>
                            </div>
                          </div>
                          <span className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[11px] font-bold text-amber-300">
                            Em Análise
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
