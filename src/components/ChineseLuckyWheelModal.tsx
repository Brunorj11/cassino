import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Gift,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  boostRouletteByShare,
  claimRoulettePrize,
  spinChineseRoulette,
} from '../services/platformService';
import type {
  RouletteConfig,
  RouletteCycle,
  RouletteHelper,
  UserProfile,
  VirtualWallet,
} from '../types/platform';

interface ChineseLuckyWheelModalProps {
  open: boolean;
  user: UserProfile | null;
  config: RouletteConfig;
  cycle: RouletteCycle | null;
  helpers: RouletteHelper[];
  onClose: () => void;
  onRequestAuth: () => void;
  onUpdated: () => Promise<void>;
  onWalletUpdate: (wallet: VirtualWallet) => void;
}

function formatTimeRemaining(expiresAt: string | undefined, hoursFallback: number): string {
  if (!expiresAt) {
    return `${String(hoursFallback).padStart(2, '0')}:00:00`;
  }
  const iso = expiresAt.includes('T') ? expiresAt : expiresAt.replace(' ', 'T') + 'Z';
  const targetMs = new Date(iso).getTime();
  if (Number.isNaN(targetMs)) {
    return `${String(hoursFallback).padStart(2, '0')}:00:00`;
  }
  const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ChineseLuckyWheelModal({
  open,
  user,
  config,
  cycle,
  helpers,
  onClose,
  onRequestAuth,
  onUpdated,
  onWalletUpdate,
}: ChineseLuckyWheelModalProps) {
  const [rotationDeg, setRotationDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [countdown, setCountdown] = useState(() =>
    formatTimeRemaining(cycle?.expiresAt, config.cycleHours)
  );

  useEffect(() => {
    if (!open) return;
    setCountdown(formatTimeRemaining(cycle?.expiresAt, config.cycleHours));
    const timer = window.setInterval(() => {
      setCountdown(formatTimeRemaining(cycle?.expiresAt, config.cycleHours));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, cycle?.expiresAt, config.cycleHours]);

  const slices = useMemo(
    () => (config.slices && config.slices.length >= 4 ? config.slices : []),
    [config.slices]
  );

  if (!open) return null;

  const targetAmount = cycle?.targetAmount ?? config.targetAmount;
  const currentAmount = cycle?.currentAmount ?? 0;
  const spinsLeft = cycle ? cycle.spinsLeft : config.freeSpinsPerCycle;
  const remaining = Math.max(0, Number((targetAmount - currentAmount).toFixed(2)));
  const progressPct = Math.min(100, Number(((currentAmount / Math.max(1, targetAmount)) * 100).toFixed(1)));
  const canClaim = Boolean(cycle && (cycle.status === 'ready_to_claim' || currentAmount >= targetAmount));

  const inviteUrl =
    typeof window !== 'undefined' && user
      ? `${window.location.origin}/?ref=${encodeURIComponent(user.referralCode)}&fromPage=ROULETTE`
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';

  const sliceAngle = 360 / Math.max(1, slices.length);

  const gradientStops = slices
    .map((sl, i) => {
      const start = i * sliceAngle;
      const end = (i + 1) * sliceAngle;
      return `${sl.color} ${start}deg ${end}deg`;
    })
    .join(', ');

  const handleSpin = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }
    if (spinning || busy) return;
    setFeedback(null);
    setSpinning(true);
    try {
      const res = await spinChineseRoulette();
      const targetSliceCenter = res.sliceIndex * sliceAngle + sliceAngle / 2;
      const alignAngle = 360 - targetSliceCenter;
      const nextRotation = rotationDeg + 360 * 5 + ((alignAngle - (rotationDeg % 360) + 360) % 360);
      setRotationDeg(nextRotation);

      window.setTimeout(async () => {
        setSpinning(false);
        setFeedback({
          ok: true,
          text: `Você ganhou +${config.currencyLabel} ${res.addedAmount.toFixed(2).replace('.', ',')} na roleta!`,
        });
        await onUpdated();
      }, 4100);
    } catch (err) {
      setSpinning(false);
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Não foi possível girar a roleta agora.',
      });
    }
  };

  const handleCopyInvite = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard fallback
    }
    if (cycle && !cycle.shareBoostUsed && cycle.status === 'in_progress') {
      try {
        const res = await boostRouletteByShare();
        if (!res.alreadyUsed && res.addedAmount > 0) {
          setFeedback({
            ok: true,
            text: `Link copiado! Bônus de compartilhamento +${config.currencyLabel} ${res.addedAmount.toFixed(2).replace('.', ',')} creditado.`,
          });
          await onUpdated();
        }
      } catch {
        // non-blocking
      }
    }
  };

  const handleShareNative = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({
          title: config.title,
          text: `Me ajude a completar ${config.currencyLabel} ${targetAmount.toFixed(2)} na Roleta e ganhe bônus também!`,
          url: inviteUrl,
        });
      } catch {
        // user cancelled native share
      }
    }
    await handleCopyInvite();
  };

  const handleClaim = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await claimRoulettePrize();
      if (res.wallet) {
        onWalletUpdate(res.wallet);
      }
      await onUpdated();
      setFeedback({
        ok: true,
        text: res.pendingApproval
          ? 'Resgate enviado para aprovação na aba Pendente!'
          : `Parabéns! ${res.rewardCredits.toLocaleString('pt-BR')} CR creditados na sua carteira.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Erro ao resgatar prêmio.',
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
      aria-label={config.title}
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-gradient-to-b from-[#2A0B12] via-[#140D18] to-[#090B10] border border-amber-500/40 shadow-2xl overflow-hidden my-auto">
        {/* Top Banner Header (Chinese Lucky Wheel Signature) */}
        <div className="px-5 pt-5 pb-3 border-b border-amber-500/20 flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Evento Especial · Ajuda de Amigos
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-white leading-tight">
              {config.title}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">{config.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-black/40 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
            aria-label="Fechar roleta"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Progress Meter Card */}
          <div className="rounded-2xl bg-[#0B0E16]/90 border border-amber-500/30 p-4 space-y-2.5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-400">Saldo Acumulado na Roleta</div>
                <div className="text-2xl sm:text-3xl font-mono font-extrabold text-amber-400 tabular-nums">
                  {config.currencyLabel} {currentAmount.toFixed(2).replace('.', ',')}
                  <span className="text-xs text-slate-400 font-normal ml-1.5">
                    / {config.currencyLabel} {targetAmount.toFixed(2).replace('.', ',')}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-400 flex items-center justify-end gap-1">
                  <Clock className="w-3.5 h-3.5 text-rose-400" />
                  Expira em
                </div>
                <div className="text-sm font-mono font-bold text-rose-300 tabular-nums">
                  {countdown}
                </div>
              </div>
            </div>

            <div className="h-3.5 w-full rounded-xl bg-black/60 border border-white/10 overflow-hidden p-0.5">
              <div
                className="h-full rounded-lg bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${Math.max(4, progressPct)}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-200 font-medium">
                {canClaim ? (
                  <span className="text-emerald-400 font-bold">
                    Meta de 100% atingida! Libere seus {config.rewardCredits.toLocaleString('pt-BR')} CR agora.
                  </span>
                ) : (
                  <>
                    Falta apenas{' '}
                    <span className="text-amber-400 font-mono font-bold tabular-nums">
                      {config.currencyLabel} {remaining.toFixed(2).replace('.', ',')}
                    </span>{' '}
                    para liberar o prêmio!
                  </>
                )}
              </span>
              <span className="font-mono font-bold text-amber-300 tabular-nums">
                {progressPct}%
              </span>
            </div>
          </div>

          {/* Interactive Chinese Wheel */}
          <div className="relative flex flex-col items-center py-2">
            {/* Top Golden Pointer */}
            <div
              className="relative z-20 -mb-3 w-0 h-0 border-l-[14px] border-r-[14px] border-t-[24px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-md"
              aria-hidden="true"
            />

            {/* Outer Golden Rim */}
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-full p-2.5 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 shadow-[0_0_40px_rgba(245,158,11,0.3)]">
              {/* Rotating Disc */}
              <div
                className="relative w-full h-full rounded-full border-4 border-[#1A0D10] overflow-hidden"
                style={{
                  background: `conic-gradient(${gradientStops})`,
                  transform: `rotate(${rotationDeg}deg)`,
                  transition: spinning
                    ? 'transform 4s cubic-bezier(0.12, 0.85, 0.18, 1)'
                    : 'transform 0.3s ease-out',
                }}
              >
                {slices.map((sl, idx) => {
                  const angle = idx * sliceAngle + sliceAngle / 2;
                  return (
                    <div
                      key={`${sl.label}-${idx}`}
                      className="absolute inset-0 flex justify-center pt-4 pointer-events-none"
                      style={{ transform: `rotate(${angle}deg)` }}
                    >
                      <span className="text-[11px] sm:text-xs font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] tracking-tight">
                        {sl.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Center Spin Button */}
              <button
                type="button"
                onClick={canClaim ? handleClaim : handleSpin}
                disabled={spinning || busy}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full bg-gradient-to-b from-amber-300 via-amber-500 to-red-600 border-4 border-[#2A0B12] shadow-xl flex flex-col items-center justify-center text-black font-display font-black active:scale-95 transition-transform disabled:opacity-75"
              >
                <span className="text-xs leading-none uppercase">
                  {canClaim ? 'SACAR' : spinning ? '...' : 'GIRAR'}
                </span>
                <span className="text-[10px] font-mono mt-0.5 text-black/80 tabular-nums">
                  {canClaim ? '100%' : `${spinsLeft}x`}
                </span>
              </button>
            </div>

            <div className="mt-3 text-xs text-slate-300 text-center">
              Prêmio ao completar:{' '}
              <span className="text-amber-400 font-mono font-bold">
                {config.rewardCredits.toLocaleString('pt-BR')} CR
              </span>{' '}
              · Giros restantes:{' '}
              <span className="text-white font-mono font-bold tabular-nums">{spinsLeft}</span>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-medium ${
                feedback.ok
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Action CTA Strip */}
          {canClaim ? (
            <button
              type="button"
              onClick={handleClaim}
              disabled={busy}
              className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-black font-bold text-sm flex items-center justify-center gap-2 shadow-lg hover:brightness-105 disabled:opacity-60"
            >
              <Gift className="w-5 h-5" />
              {busy
                ? 'Processando resgate...'
                : `Resgatar ${config.rewardCredits.toLocaleString('pt-BR')} CR Agora`}
            </button>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleSpin}
                disabled={spinning || (Boolean(user) && spinsLeft <= 0)}
                className="min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {!user
                  ? 'Entrar para Girar Grátis'
                  : spinsLeft > 0
                    ? `Girar Roleta (${spinsLeft} grátis)`
                    : 'Sem giros — Convide Amigos'}
              </button>
              <button
                type="button"
                onClick={handleShareNative}
                className="min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-rose-600 to-red-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:brightness-110"
              >
                <Share2 className="w-4 h-4" />
                Convidar Amigos (+{config.currencyLabel} {config.inviteHelpMin.toFixed(2)}~{config.inviteHelpMax.toFixed(2)})
              </button>
            </div>
          )}

          {/* Referral Link Box */}
          <div className="rounded-2xl bg-[#0B0E16] border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-amber-400" />
                Seu Link de Ajuda na Roleta
              </span>
              <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                {cycle?.invitesCount ?? 0} amigo(s) ajudaram
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={user ? inviteUrl : 'Faça login para gerar seu link exclusivo de convite'}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-slate-300 truncate"
              />
              <button
                type="button"
                onClick={handleCopyInvite}
                className="min-h-[42px] px-3.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 shrink-0 hover:bg-amber-500/30"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          {/* Helpers History */}
          {helpers.length > 0 && (
            <div className="rounded-2xl bg-[#0B0E16] border border-white/10 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-slate-300">
                Registro de Ajuda &amp; Giros deste Ciclo
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {helpers.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-white/5 last:border-none"
                  >
                    <span className="text-slate-300 truncate pr-2">{h.helperName}</span>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                      +{config.currencyLabel} {h.amountAdded.toFixed(2).replace('.', ',')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
