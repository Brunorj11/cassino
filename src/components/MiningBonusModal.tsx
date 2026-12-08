import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  Gem,
  Lock,
  Pickaxe,
  Sparkles,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { claimMiningBonus } from '../services/platformService';
import type { MiningStatus, UserProfile, VirtualWallet } from '../types/platform';

interface MiningBonusModalProps {
  open: boolean;
  user: UserProfile | null;
  mining: MiningStatus;
  onClose: () => void;
  onRequestAuth: () => void;
  onUpdated: () => Promise<void>;
  onWalletUpdate: (wallet: VirtualWallet) => void;
}

export function formatSecondsHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MiningBonusModal({
  open,
  user,
  mining,
  onClose,
  onRequestAuth,
  onUpdated,
  onWalletUpdate,
}: MiningBonusModalProps) {
  const [busy, setBusy] = useState(false);
  const [wonReward, setWonReward] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const initialSec = mining.isWindowOpen
    ? mining.activeSlotSecondsLeft
    : mining.secondsUntilNextSlot;
  const [secondsLeft, setSecondsLeft] = useState<number>(initialSec);

  useEffect(() => {
    const nextSec = mining.isWindowOpen
      ? mining.activeSlotSecondsLeft
      : mining.secondsUntilNextSlot;
    setSecondsLeft(nextSec);
  }, [
    mining.isWindowOpen,
    mining.activeSlotSecondsLeft,
    mining.secondsUntilNextSlot,
    mining.serverTime,
  ]);

  useEffect(() => {
    if (!open) {
      setWonReward(null);
      setFeedback(null);
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          onUpdated();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [open, onUpdated]);

  if (!open) return null;

  const { config } = mining;

  const handleMineClick = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await claimMiningBonus();
      onWalletUpdate(res.wallet);
      setWonReward(res.rewardCredits);
      setFeedback({
        ok: true,
        text: `Mineração concluída na janela das ${res.slotTime}: +${res.rewardCredits.toLocaleString('pt-BR')} CR adicionados à carteira!`,
      });
      await onUpdated();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Não foi possível minerar este horário.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Bônus de Mineração Programada"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-gradient-to-b from-[#1D1510] via-[#12141E] to-[#0B0E16] border border-amber-500/40 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#2D1A0B] via-[#221622] to-[#121624] border-b border-amber-500/25 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-600 text-black flex items-center justify-center shrink-0 shadow-md">
              <Pickaxe className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Evento Programado 2026 · {config.windowDurationMinutes} min por janela
              </div>
              <h2 className="text-lg sm:text-xl font-display font-bold text-white leading-tight">
                {config.title}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">{config.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-black/40 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
            aria-label="Fechar janela de mineração"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Live Countdown & Vault Card */}
          <div
            className={`rounded-2xl p-4 sm:p-5 border transition-colors ${
              mining.isWindowOpen
                ? 'bg-gradient-to-br from-amber-500/15 via-[#171923] to-[#0D1017] border-amber-400/50'
                : 'bg-[#090B10] border-white/10'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold">
                  {mining.isWindowOpen ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400">
                      <Sparkles className="w-4 h-4" />
                      JANELA ABERTA AGORA ({mining.activeSlotTime})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-300">
                      <Timer className="w-4 h-4" />
                      {mining.nextSlotTime
                        ? `PRÓXIMA MINERAÇÃO ÀS ${mining.nextSlotTime}`
                        : 'CRONOGRAMA PAUSADO'}
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl sm:text-3xl font-mono font-bold text-white tabular-nums">
                    {formatSecondsHms(secondsLeft)}
                  </span>
                  <span className="text-xs text-slate-400">
                    {mining.isWindowOpen ? 'para encerrar esta janela' : 'até abrir o cofre'}
                  </span>
                </div>

                <div className="text-xs text-slate-300 tabular-nums">
                  Prêmio por clique:{' '}
                  <strong className="text-amber-400 font-mono">
                    {config.minRewardCredits.toLocaleString('pt-BR')} a{' '}
                    {config.maxRewardCredits.toLocaleString('pt-BR')} CR
                  </strong>{' '}
                  · Limite diário:{' '}
                  <strong className="text-white font-mono">
                    {mining.claimedTodayCount}/{config.dailyClaimLimit}
                  </strong>
                </div>
              </div>

              <div className="shrink-0">
                {!user ? (
                  <button
                    type="button"
                    onClick={onRequestAuth}
                    className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105"
                  >
                    <Pickaxe className="w-4 h-4" />
                    Entrar para Minerar
                  </button>
                ) : mining.canClaimNow ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleMineClick}
                    className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-black font-bold text-sm flex items-center justify-center gap-2 shadow-lg hover:brightness-105 disabled:opacity-60"
                  >
                    <Gem className="w-4 h-4" />
                    {busy ? 'Minerando Cofre...' : 'Minerar Bônus Agora'}
                  </button>
                ) : mining.alreadyClaimedActiveSlot ? (
                  <div className="min-h-[46px] px-4 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Já minerado às {mining.activeSlotTime}
                  </div>
                ) : (
                  <div className="min-h-[46px] px-4 rounded-xl bg-[#151A26] border border-white/10 text-slate-300 text-xs font-semibold flex items-center justify-center gap-2">
                    <Lock className="w-4 h-4 text-amber-400" />
                    {mining.isWindowOpen
                      ? mining.ineligibleReason || 'Indisponível nesta janela'
                      : 'Aguardando Horário'}
                  </div>
                )}
              </div>
            </div>

            {mining.isWindowOpen && mining.ineligibleReason && !mining.alreadyClaimedActiveSlot && (
              <div className="mt-3 pt-3 border-t border-white/10 text-xs text-amber-200">
                Requisito atual: {mining.ineligibleReason}
              </div>
            )}

            {wonReward !== null && (
              <div className="mt-3 p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Coins className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div className="text-xs text-emerald-100">
                    Você minerou ouro direto do cofre! Créditos disponíveis para jogar.
                  </div>
                </div>
                <span className="text-base font-mono font-bold text-emerald-300 tabular-nums shrink-0">
                  +{wonReward.toLocaleString('pt-BR')} CR
                </span>
              </div>
            )}
          </div>

          {feedback && !wonReward && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                feedback.ok
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Programmed Schedule Grid for Today */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-400" />
                Horários Programados de Hoje
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Janela de {config.windowDurationMinutes} min · Rollover {config.rolloverMultiplier}x
              </span>
            </div>

            {mining.todaySlots.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#090B10] border border-white/10 text-xs text-slate-400 text-center">
                Nenhum horário configurado pelo administrador ainda.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {mining.todaySlots.map((slot) => {
                  const isOpen = slot.status === 'open';
                  const isClaimed = slot.status === 'claimed';
                  const isMissed = slot.status === 'missed';

                  return (
                    <div
                      key={slot.time}
                      className={`p-3 rounded-xl border text-xs transition-colors ${
                        isOpen
                          ? 'bg-amber-500/15 border-amber-400/60'
                          : isClaimed
                            ? 'bg-emerald-500/10 border-emerald-500/35'
                            : isMissed
                              ? 'bg-[#090B10] border-white/5 opacity-60'
                              : 'bg-[#0F131C] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base font-mono font-bold text-white tabular-nums">
                          {slot.time}
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            isOpen
                              ? 'text-amber-300'
                              : isClaimed
                                ? 'text-emerald-400'
                                : isMissed
                                  ? 'text-slate-500'
                                  : 'text-blue-300'
                          }`}
                        >
                          {isOpen
                            ? 'Aberto Agora'
                            : isClaimed
                              ? 'Resgatado'
                              : isMissed
                                ? 'Encerrado'
                                : 'Programado'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {isClaimed && slot.rewardCredits !== null
                          ? `Ganho: +${slot.rewardCredits.toLocaleString('pt-BR')} CR`
                          : `Duração: ${config.windowDurationMinutes} min`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Eligibility Summary & Real Recent Miners */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 text-xs space-y-1.5">
              <div className="font-bold text-slate-200">Regras desta Mineração</div>
              <div className="text-slate-400">
                · Status: {config.isActive ? 'Ativa pelo Administrador' : 'Pausada'}
              </div>
              <div className="text-slate-400 tabular-nums">
                · Prêmio aleatório: {config.minRewardCredits.toLocaleString('pt-BR')} a{' '}
                {config.maxRewardCredits.toLocaleString('pt-BR')} CR
              </div>
              <div className="text-slate-400 tabular-nums">
                · VIP mínimo: VIP {config.minVipLevel} · Depósito mín.:{' '}
                {config.minDepositRequired > 0
                  ? `R$ ${config.minDepositRequired.toFixed(2)}`
                  : 'Livre'}
              </div>
              <div className="text-slate-400 tabular-nums">
                · Máximo de {config.dailyClaimLimit} coleta(s) por conta ao dia
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 text-xs space-y-2">
              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-amber-400" />
                Últimos Mineradores Reais
              </div>
              {mining.recentWinners.length === 0 ? (
                <div className="text-slate-500">
                  Seja o primeiro a minerar nos horários programados de hoje.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {mining.recentWinners.slice(0, 6).map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 text-[11px] border-b border-white/5 pb-1 last:border-b-0 last:pb-0"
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
        </div>
      </div>
    </div>
  );
}
