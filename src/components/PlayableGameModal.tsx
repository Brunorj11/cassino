import { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Crown,
  Diamond,
  Flame,
  Info,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { launchProviderGame } from '../services/platformService';
import type { DemoGame, ProviderLaunchResult } from '../types/platform';

interface PlayableGameModalProps {
  game: DemoGame | null;
  balance: number;
  isGuest: boolean;
  globalRtpPercent?: number;
  demoModeEnabled?: boolean;
  onClose: () => void;
  onRequestAuth: () => void;
  onRoundComplete: (result: {
    betAmount: number;
    winAmount: number;
    multiplier: number;
    outcome: 'win' | 'loss' | 'push';
    summary: string;
  }) => Promise<void>;
}

const SLOT_SYMBOLS = [
  { id: 'dragon', label: 'Dragão', mult: 10, color: 'text-amber-400' },
  { id: 'crown', label: 'Coroa', mult: 6, color: 'text-yellow-300' },
  { id: 'sapphire', label: 'Safira', mult: 4, color: 'text-blue-400' },
  { id: 'lotus', label: 'Lótus', mult: 3, color: 'text-emerald-400' },
  { id: '777', label: '777', mult: 8, color: 'text-rose-400' },
];

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

type CardItem = { rank: string; suit: string; value: number };
const RANKS: Array<{ rank: string; value: number }> = [
  { rank: 'A', value: 11 },
  { rank: '2', value: 2 },
  { rank: '3', value: 3 },
  { rank: '4', value: 4 },
  { rank: '5', value: 5 },
  { rank: '6', value: 6 },
  { rank: '7', value: 7 },
  { rank: '8', value: 8 },
  { rank: '9', value: 9 },
  { rank: '10', value: 10 },
  { rank: 'J', value: 10 },
  { rank: 'Q', value: 10 },
  { rank: 'K', value: 10 },
];
const SUITS = ['♠', '♥', '♦', '♣'];

function drawCard(): CardItem {
  const r = RANKS[Math.floor(Math.random() * RANKS.length)];
  const s = SUITS[Math.floor(Math.random() * SUITS.length)];
  return { rank: r.rank, suit: s, value: r.value };
}

function handTotal(cards: CardItem[]): number {
  let total = cards.reduce((sum, c) => sum + c.value, 0);
  let aces = cards.filter((c) => c.rank === 'A').length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

export function PlayableGameModal({
  game,
  balance,
  isGuest,
  globalRtpPercent = 96.5,
  demoModeEnabled = true,
  onClose,
  onRequestAuth,
  onRoundComplete,
}: PlayableGameModalProps) {
  const [stake, setStake] = useState<number>(100);
  const [busy, setBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string>('Modo demonstrativo · Créditos virtuais sem valor monetário.');

  // Slots state
  const [reels, setReels] = useState<number[][]>([
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ]);

  // Roulette state
  const [roulettePick, setRoulettePick] = useState<'red' | 'black' | 'even' | 'odd' | 'zero'>('red');
  const [rouletteResult, setRouletteResult] = useState<number | null>(null);
  const [wheelAngle, setWheelAngle] = useState<number>(0);

  // Cards (Blackjack 21) state
  const [playerCards, setPlayerCards] = useState<CardItem[]>([]);
  const [dealerCards, setDealerCards] = useState<CardItem[]>([]);
  const [cardPhase, setCardPhase] = useState<'idle' | 'playing' | 'settled'>('idle');

  // Mines state
  const [mineCount, setMineCount] = useState<number>(3);
  const [mineMap, setMineMap] = useState<boolean[]>([]);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [minesStatus, setMinesStatus] = useState<'idle' | 'playing' | 'busted' | 'cashed'>('idle');

  // Crash state
  const [crashMult, setCrashMult] = useState<number>(1.0);
  const [crashStatus, setCrashStatus] = useState<'idle' | 'flying' | 'crashed' | 'cashed'>('idle');
  const crashTimerRef = useRef<number | null>(null);
  const crashTargetRef = useRef<number>(2.0);

  // Dice state
  const [diceTarget, setDiceTarget] = useState<number>(50);
  const [diceRoll, setDiceRoll] = useState<number | null>(null);

  // External Game Provider state
  const [providerLaunch, setProviderLaunch] = useState<ProviderLaunchResult | null>(null);
  const [providerLaunchErr, setProviderLaunchErr] = useState('');
  const [providerLoading, setProviderLoading] = useState(false);

  useEffect(() => {
    if (!game) return;
    setStake(Math.min(Math.max(100, game.minDemoBet), game.maxDemoBet));
    setBannerMsg('Selecione o valor em créditos virtuais e inicie sua rodada demonstrativa.');
    setRouletteResult(null);
    setCardPhase('idle');
    setPlayerCards([]);
    setDealerCards([]);
    setMinesStatus('idle');
    setRevealed([]);
    setCrashStatus('idle');
    setCrashMult(1.0);
    setDiceRoll(null);
    setProviderLaunch(null);
    setProviderLaunchErr('');

    if (game.launchMode === 'provider_iframe' && game.providerId && !isGuest) {
      setProviderLoading(true);
      launchProviderGame(game.id)
        .then((res) => setProviderLaunch(res))
        .catch((err: any) =>
          setProviderLaunchErr(err?.message || 'Provedor em modo demonstrativo local.')
        )
        .finally(() => setProviderLoading(false));
    }

    return () => {
      if (crashTimerRef.current) window.clearInterval(crashTimerRef.current);
    };
  }, [game, isGuest]);

  if (!game) return null;

  const safeIframeUrl =
    providerLaunch?.launchUrl &&
    (providerLaunch.launchUrl.startsWith('https://') ||
      providerLaunch.launchUrl.startsWith('http://'))
      ? providerLaunch.launchUrl
      : null;

  const effectiveRtp = game.rtpDemo > 0 ? game.rtpDemo : globalRtpPercent;
  const rtpRatio = Math.max(0.7, Math.min(0.995, effectiveRtp / 100));
  const isLocalBlockedByDemoToggle =
    !demoModeEnabled && game.launchMode !== 'provider_iframe';

  const canBet =
    !isLocalBlockedByDemoToggle &&
    stake >= game.minDemoBet &&
    stake <= game.maxDemoBet &&
    balance >= stake &&
    !busy;

  const adjustStake = (next: number) => {
    const clamped = Math.max(game.minDemoBet, Math.min(game.maxDemoBet, Math.round(next)));
    setStake(clamped);
  };

  // --- Engine 1: SLOTS ---
  const playSlots = async () => {
    if (!canBet) return;
    setBusy(true);
    setBannerMsg('Girando rolos...');
    setTimeout(async () => {
      const nextReels = [0, 1, 2].map(() => [
        Math.floor(Math.random() * SLOT_SYMBOLS.length),
        Math.floor(Math.random() * SLOT_SYMBOLS.length),
        Math.floor(Math.random() * SLOT_SYMBOLS.length),
      ]);

      // Calibra chance de alinhamento conforme RTP configurado no painel
      const rtpBiasRoll = Math.random();
      if (rtpRatio < 0.94 && rtpBiasRoll < (0.94 - rtpRatio) * 1.8) {
        nextReels[0][1] = 0;
        nextReels[1][1] = 1;
        nextReels[2][1] = 2;
      } else if (rtpRatio >= 0.96 && rtpBiasRoll < (rtpRatio - 0.91) * 0.9) {
        const sym = nextReels[0][1];
        nextReels[1][1] = sym;
      }

      setReels(nextReels);

      // Check middle row & diagonals
      const mid = [nextReels[0][1], nextReels[1][1], nextReels[2][1]];
      let mult = 0;
      if (mid[0] === mid[1] && mid[1] === mid[2]) {
        mult = Math.round(SLOT_SYMBOLS[mid[0]].mult * (rtpRatio / 0.965) * 100) / 100;
      } else if (mid[0] === mid[1] || mid[1] === mid[2] || mid[0] === mid[2]) {
        mult = Math.round(1.6 * (rtpRatio / 0.965) * 100) / 100;
      }

      const winAmount = Math.round(stake * mult);
      const outcome = winAmount > 0 ? 'win' : 'loss';
      const summary =
        winAmount > 0
          ? `Combinação ${SLOT_SYMBOLS[mid[1]].label} (${mult.toFixed(2)}x) · +${winAmount} CR`
          : 'Sem combinação premiada nesta rodada.';
      setBannerMsg(summary);
      await onRoundComplete({
        betAmount: stake,
        winAmount,
        multiplier: mult,
        outcome,
        summary,
      });
      setBusy(false);
    }, 450);
  };

  // --- Engine 2: ROULETTE ---
  const playRoulette = async () => {
    if (!canBet) return;
    setBusy(true);
    const num = Math.floor(Math.random() * 37);
    setWheelAngle((prev) => prev + 1080 + num * (360 / 37));
    setBannerMsg('Roleta em movimento...');
    setTimeout(async () => {
      setRouletteResult(num);
      const isRed = RED_NUMBERS.has(num);
      const isBlack = num !== 0 && !isRed;
      let mult = 0;
      if (roulettePick === 'zero' && num === 0) mult = 36;
      else if (roulettePick === 'red' && isRed) mult = 2;
      else if (roulettePick === 'black' && isBlack) mult = 2;
      else if (roulettePick === 'even' && num !== 0 && num % 2 === 0) mult = 2;
      else if (roulettePick === 'odd' && num % 2 === 1) mult = 2;

      const winAmount = stake * mult;
      const colorText = num === 0 ? 'Verde (0)' : isRed ? `Vermelho (${num})` : `Preto (${num})`;
      const summary =
        winAmount > 0
          ? `Caiu ${colorText} · Ganhou ${winAmount} CR (${mult}x)`
          : `Caiu ${colorText} · Tente novamente.`;
      setBannerMsg(summary);
      await onRoundComplete({
        betAmount: stake,
        winAmount,
        multiplier: mult,
        outcome: winAmount > 0 ? 'win' : 'loss',
        summary,
      });
      setBusy(false);
    }, 900);
  };

  // --- Engine 3: CARDS (Blackjack 21) ---
  const startCards = () => {
    if (!canBet) return;
    const p = [drawCard(), drawCard()];
    const d = [drawCard(), drawCard()];
    setPlayerCards(p);
    setDealerCards(d);
    setCardPhase('playing');
    const pTotal = handTotal(p);
    if (pTotal === 21) {
      settleCards(p, d);
    } else {
      setBannerMsg(`Sua mão: ${pTotal}. Peça carta ou pare.`);
    }
  };

  const hitCard = () => {
    if (cardPhase !== 'playing') return;
    const nextP = [...playerCards, drawCard()];
    setPlayerCards(nextP);
    const total = handTotal(nextP);
    if (total >= 21) {
      settleCards(nextP, dealerCards);
    } else {
      setBannerMsg(`Sua mão: ${total}. Peça carta ou pare.`);
    }
  };

  const settleCards = async (pHand: CardItem[], dHandInit: CardItem[]) => {
    setBusy(true);
    const pTotal = handTotal(pHand);
    const dHand = [...dHandInit];
    while (handTotal(dHand) < 17 && pTotal <= 21) {
      dHand.push(drawCard());
    }
    setDealerCards(dHand);
    setCardPhase('settled');

    const dTotal = handTotal(dHand);
    let outcome: 'win' | 'loss' | 'push' = 'loss';
    let mult = 0;
    if (pTotal > 21) {
      outcome = 'loss';
      mult = 0;
    } else if (dTotal > 21 || pTotal > dTotal) {
      outcome = 'win';
      mult = pTotal === 21 && pHand.length === 2 ? 2.5 : 2;
    } else if (pTotal === dTotal) {
      outcome = 'push';
      mult = 1;
    }

    const winAmount = Math.round(stake * mult);
    const summary =
      outcome === 'win'
        ? `Você ${pTotal} vs Dealer ${dTotal} · +${winAmount} CR`
        : outcome === 'push'
          ? `Empate em ${pTotal} · Créditos devolvidos`
          : `Você ${pTotal} vs Dealer ${dTotal} · Derrota demo`;
    setBannerMsg(summary);
    await onRoundComplete({
      betAmount: stake,
      winAmount,
      multiplier: mult,
      outcome,
      summary,
    });
    setBusy(false);
  };

  // --- Engine 4: MINES ---
  const startMines = () => {
    if (!canBet) return;
    const grid = Array(25).fill(false);
    let placed = 0;
    while (placed < mineCount) {
      const idx = Math.floor(Math.random() * 25);
      if (!grid[idx]) {
        grid[idx] = true;
        placed++;
      }
    }
    setMineMap(grid);
    setRevealed([]);
    setMinesStatus('playing');
    setBannerMsg('Revele diamantes dourados e retire quando desejar.');
  };

  const minesMultiplier = (safePicks: number) => {
    if (safePicks === 0) return 1.0;
    const riskFactor = 25 / (25 - mineCount);
    return Math.round(Math.pow(riskFactor, safePicks) * rtpRatio * 100) / 100;
  };

  const clickMineTile = async (idx: number) => {
    if (minesStatus !== 'playing' || revealed.includes(idx) || busy) return;
    const nextRevealed = [...revealed, idx];
    setRevealed(nextRevealed);
    if (mineMap[idx]) {
      setMinesStatus('busted');
      setBannerMsg('Você atingiu uma mina! Rodada encerrada.');
      setBusy(true);
      await onRoundComplete({
        betAmount: stake,
        winAmount: 0,
        multiplier: 0,
        outcome: 'loss',
        summary: `Minas (${mineCount} bombas) · Explodiu após ${revealed.length} acertos`,
      });
      setBusy(false);
    } else {
      const mult = minesMultiplier(nextRevealed.length);
      setBannerMsg(`Diamante encontrado! Multiplicador atual: ${mult.toFixed(2)}x`);
    }
  };

  const cashOutMines = async () => {
    if (minesStatus !== 'playing' || revealed.length === 0 || busy) return;
    setBusy(true);
    const mult = minesMultiplier(revealed.length);
    const winAmount = Math.round(stake * mult);
    setMinesStatus('cashed');
    const summary = `Retirada tática em ${revealed.length} diamantes (${mult.toFixed(2)}x) · +${winAmount} CR`;
    setBannerMsg(summary);
    await onRoundComplete({
      betAmount: stake,
      winAmount,
      multiplier: mult,
      outcome: 'win',
      summary,
    });
    setBusy(false);
  };

  // --- Engine 5: CRASH ---
  const startCrash = () => {
    if (!canBet) return;
    if (crashTimerRef.current) window.clearInterval(crashTimerRef.current);
    const r = Math.random();
    const target = Math.max(
      1.04,
      Math.min(18, Math.round((rtpRatio / (1 - r * 0.94)) * 100) / 100)
    );
    crashTargetRef.current = target;
    setCrashMult(1.0);
    setCrashStatus('flying');
    setBannerMsg('Multiplicador subindo — clique em Retirar antes da queda!');

    const startTime = Date.now();
    crashTimerRef.current = window.setInterval(async () => {
      const elapsed = (Date.now() - startTime) / 1000;
      const current = Math.round(Math.pow(1.18, elapsed * 3.2) * 100) / 100;
      if (current >= crashTargetRef.current) {
        if (crashTimerRef.current) window.clearInterval(crashTimerRef.current);
        setCrashMult(crashTargetRef.current);
        setCrashStatus('crashed');
        const summary = `Crash em ${crashTargetRef.current.toFixed(2)}x!`;
        setBannerMsg(summary);
        setBusy(true);
        await onRoundComplete({
          betAmount: stake,
          winAmount: 0,
          multiplier: 0,
          outcome: 'loss',
          summary,
        });
        setBusy(false);
      } else {
        setCrashMult(current);
      }
    }, 60);
  };

  const cashOutCrash = async () => {
    if (crashStatus !== 'flying' || busy) return;
    if (crashTimerRef.current) window.clearInterval(crashTimerRef.current);
    setBusy(true);
    const mult = crashMult;
    const winAmount = Math.round(stake * mult);
    setCrashStatus('cashed');
    const summary = `Retirou em ${mult.toFixed(2)}x · +${winAmount} CR`;
    setBannerMsg(summary);
    await onRoundComplete({
      betAmount: stake,
      winAmount,
      multiplier: mult,
      outcome: 'win',
      summary,
    });
    setBusy(false);
  };

  // --- Engine 6: DICE ---
  const playDice = async () => {
    if (!canBet) return;
    setBusy(true);
    const roll = Math.round(Math.random() * 10000) / 100;
    setDiceRoll(roll);
    const won = roll < diceTarget;
    const mult = Math.round(((rtpRatio * 100) / diceTarget) * 100) / 100;
    const winAmount = won ? Math.round(stake * mult) : 0;
    const summary = won
      ? `Dado: ${roll.toFixed(2)} (< ${diceTarget}) · +${winAmount} CR (${mult}x)`
      : `Dado: ${roll.toFixed(2)} (>= ${diceTarget}) · Sem prêmio`;
    setBannerMsg(summary);
    await onRoundComplete({
      betAmount: stake,
      winAmount,
      multiplier: won ? mult : 0,
      outcome: won ? 'win' : 'loss',
      summary,
    });
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-2xl rounded-2xl bg-[#0F131C] border border-amber-500/25 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#141926]">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white truncate">{game.title}</h2>
            <p className="text-xs text-slate-400 truncate">
              {demoModeEnabled ? 'Modo Demonstrativo' : 'Modo Real/API'} · RTP Efetivo{' '}
              {effectiveRtp.toFixed(1)}%
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Saldo Demo</div>
              <div className="text-sm font-mono font-bold text-amber-400 tabular-nums">
                {balance.toLocaleString('pt-BR')} CR
              </div>
            </div>
            <button
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center transition-colors"
              aria-label="Fechar jogo"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Playable Stage */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {isLocalBlockedByDemoToggle && (
            <div className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                Modo Demonstração local pausado pelo administrador. Utilize jogos integrados via Provedor API ou reative o Modo Demo no painel.
              </span>
            </div>
          )}
          {isGuest && (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-xs text-blue-200">
              <span className="flex items-center gap-2">
                <Info className="w-4 h-4 text-blue-400 shrink-0" />
                Você está jogando como visitante. Entre para salvar seu ranking e histórico.
              </span>
              <button
                onClick={onRequestAuth}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold whitespace-nowrap shrink-0"
              >
                Entrar
              </button>
            </div>
          )}

          {game.launchMode === 'provider_iframe' && game.providerId && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-center justify-between gap-3">
              <span className="truncate">
                {providerLoading
                  ? `Conectando à API do fornecedor ${game.providerId}...`
                  : providerLaunch
                    ? providerLaunch.message
                    : providerLaunchErr ||
                      `Integrado ao provedor ${game.providerId} · Código: ${game.externalGameCode || game.slug}`}
              </span>
              {providerLaunch && (
                <span className="font-mono text-[10px] text-amber-400 shrink-0">
                  {providerLaunch.sessionToken.slice(0, 14)}
                </span>
              )}
            </div>
          )}

          {safeIframeUrl ? (
            <div className="rounded-2xl overflow-hidden border border-amber-500/30 bg-black aspect-video min-h-[380px] w-full">
              <iframe
                src={safeIframeUrl}
                title={game.title}
                sandbox="allow-scripts allow-same-origin allow-forms"
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <>
              {/* Engine Stage */}
              <div className="rounded-2xl bg-[#090B10] border border-white/10 p-5">
            {game.engineType === 'slots' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                  {reels.map((col, ci) => (
                    <div key={ci} className="space-y-2">
                      {col.map((symIdx, ri) => {
                        const sym = SLOT_SYMBOLS[symIdx];
                        const isMid = ri === 1;
                        return (
                          <div
                            key={ri}
                            className={`h-20 rounded-xl flex flex-col items-center justify-center border transition-transform ${
                              isMid
                                ? 'bg-[#171E2E] border-amber-500/50 scale-[1.02]'
                                : 'bg-[#10141F] border-white/5 opacity-60'
                            }`}
                          >
                            <Crown className={`w-6 h-6 ${sym.color}`} />
                            <span className="text-xs font-semibold text-slate-200 mt-1">
                              {sym.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className="text-center text-xs text-slate-400">
                  Alinhe 3 símbolos iguais na linha central para multiplicar até 10x · 2 iguais pagam 1.6x
                </div>
              </div>
            )}

            {game.engineType === 'roulette' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                  <div className="relative w-40 h-40 rounded-full border-4 border-amber-500/60 bg-[#141926] flex items-center justify-center shadow-lg">
                    <div
                      className="absolute inset-2 rounded-full border-2 border-dashed border-blue-400/50 transition-transform duration-700 ease-out"
                      style={{ transform: `rotate(${wheelAngle}deg)` }}
                    />
                    <div className="relative z-10 text-center">
                      <div className="text-[11px] text-slate-400">Resultado</div>
                      <div
                        className={`text-3xl font-mono font-bold tabular-nums ${
                          rouletteResult === null
                            ? 'text-slate-500'
                            : rouletteResult === 0
                              ? 'text-emerald-400'
                              : RED_NUMBERS.has(rouletteResult)
                                ? 'text-rose-400'
                                : 'text-slate-100'
                        }`}
                      >
                        {rouletteResult === null ? '--' : rouletteResult}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                    {[
                      { id: 'red', label: 'Vermelho (2x)' },
                      { id: 'black', label: 'Preto (2x)' },
                      { id: 'even', label: 'Par (2x)' },
                      { id: 'odd', label: 'Ímpar (2x)' },
                      { id: 'zero', label: 'Zero 0 (36x)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setRoulettePick(opt.id as typeof roulettePick)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                          roulettePick === opt.id
                            ? 'bg-amber-500 text-black border-amber-400'
                            : 'bg-[#151A26] text-slate-200 border-white/10 hover:border-amber-500/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {game.engineType === 'cards' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-[#141926] border border-white/10">
                    <div className="text-xs text-slate-400 mb-2 flex justify-between">
                      <span>Dealer</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {cardPhase === 'settled'
                          ? `${handTotal(dealerCards)} pts`
                          : dealerCards.length
                            ? `${dealerCards[0].value} + ?`
                            : '0'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 min-h-[68px] items-center">
                      {dealerCards.map((c, i) => (
                        <div
                          key={i}
                          className="w-12 h-16 rounded-lg bg-[#090B10] border border-amber-500/30 flex flex-col items-center justify-center font-mono font-bold text-sm"
                        >
                          {i === 1 && cardPhase === 'playing' ? (
                            <span className="text-blue-400">?</span>
                          ) : (
                            <>
                              <span
                                className={
                                  c.suit === '♥' || c.suit === '♦' ? 'text-rose-400' : 'text-white'
                                }
                              >
                                {c.rank}
                              </span>
                              <span className="text-xs text-amber-400">{c.suit}</span>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#141926] border border-white/10">
                    <div className="text-xs text-slate-400 mb-2 flex justify-between">
                      <span>Sua Mão</span>
                      <span className="font-mono text-amber-400 font-bold tabular-nums">
                        {playerCards.length ? `${handTotal(playerCards)} pts` : '0'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 min-h-[68px] items-center">
                      {playerCards.map((c, i) => (
                        <div
                          key={i}
                          className="w-12 h-16 rounded-lg bg-[#090B10] border border-blue-500/40 flex flex-col items-center justify-center font-mono font-bold text-sm"
                        >
                          <span
                            className={
                              c.suit === '♥' || c.suit === '♦' ? 'text-rose-400' : 'text-white'
                            }
                          >
                            {c.rank}
                          </span>
                          <span className="text-xs text-blue-400">{c.suit}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                {cardPhase === 'playing' && (
                  <div className="flex gap-3 justify-center">
                    <button
                      onClick={hitCard}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
                    >
                      Pedir Carta
                    </button>
                    <button
                      onClick={() => settleCards(playerCards, dealerCards)}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-sm font-semibold"
                    >
                      Parar
                    </button>
                  </div>
                )}
              </div>
            )}

            {game.engineType === 'mines' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Minas no tabuleiro:</span>
                    {[3, 5, 8].map((m) => (
                      <button
                        key={m}
                        disabled={minesStatus === 'playing'}
                        onClick={() => setMineCount(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border ${
                          mineCount === m
                            ? 'bg-blue-600 text-white border-blue-400'
                            : 'bg-[#141926] text-slate-300 border-white/10'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="text-xs font-mono text-amber-400 tabular-nums">
                    Multiplicador: {minesMultiplier(revealed.length).toFixed(2)}x
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-2 max-w-xs mx-auto">
                  {Array.from({ length: 25 }).map((_, idx) => {
                    const isRev = revealed.includes(idx);
                    const isBomb = mineMap[idx];
                    const showAll = minesStatus === 'busted' || minesStatus === 'cashed';
                    return (
                      <button
                        key={idx}
                        disabled={minesStatus !== 'playing' || isRev}
                        onClick={() => clickMineTile(idx)}
                        className={`aspect-square rounded-xl border flex items-center justify-center transition-transform active:scale-95 ${
                          isRev && isBomb
                            ? 'bg-rose-500/20 border-rose-500 text-rose-400'
                            : isRev
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                              : showAll && isBomb
                                ? 'bg-rose-950/40 border-rose-500/30 text-rose-400/70'
                                : 'bg-[#151A26] border-white/10 hover:border-blue-400/50'
                        }`}
                      >
                        {(isRev || showAll) && isBomb ? (
                          <ShieldAlert className="w-5 h-5" />
                        ) : isRev ? (
                          <Diamond className="w-5 h-5" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-white/10" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {game.engineType === 'crash' && (
              <div className="space-y-4 text-center py-4">
                <div className="inline-flex items-center gap-2 text-xs text-slate-400">
                  <Flame className="w-4 h-4 text-amber-400" />
                  Multiplicador ao vivo
                </div>
                <div
                  className={`text-5xl font-mono font-bold tabular-nums ${
                    crashStatus === 'crashed'
                      ? 'text-rose-400'
                      : crashStatus === 'cashed'
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                  }`}
                >
                  {crashMult.toFixed(2)}x
                </div>
                <div className="w-full h-2 rounded-full bg-[#151A26] overflow-hidden max-w-md mx-auto">
                  <div
                    className={`h-full transition-all duration-100 ${
                      crashStatus === 'crashed' ? 'bg-rose-500' : 'bg-gradient-to-r from-blue-500 to-amber-400'
                    }`}
                    style={{ width: `${Math.min(100, (crashMult / 5) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {game.engineType === 'dice' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Alvo: Abaixo de {diceTarget}</span>
                  <span className="font-mono text-amber-400 tabular-nums">
                    Chance: {diceTarget}% · Multiplicador: {((rtpRatio * 100) / diceTarget).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={92}
                  value={diceTarget}
                  onChange={(e) => setDiceTarget(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
                <div className="text-center py-2">
                  <div className="text-xs text-slate-400">Última rolagem</div>
                  <div className="text-4xl font-mono font-bold text-white tabular-nums mt-1">
                    {diceRoll === null ? '00.00' : diceRoll.toFixed(2)}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Outcome / Info Message */}
          <div className="px-4 py-3 rounded-xl bg-[#141926] border border-white/10 text-xs text-slate-200 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{bannerMsg}</span>
          </div>

          {/* Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-[#141926] border border-white/10 rounded-xl px-3 min-h-[44px]">
                <Coins className="w-4 h-4 text-amber-400 mr-2 shrink-0" />
                <input
                  type="number"
                  value={stake}
                  onChange={(e) => adjustStake(Number(e.target.value))}
                  className="w-24 bg-transparent text-sm font-mono font-semibold text-white focus:outline-none tabular-nums"
                />
              </div>
              <button
                onClick={() => adjustStake(stake / 2)}
                className="min-h-[44px] px-3 rounded-xl bg-[#141926] border border-white/10 text-xs font-mono text-slate-300 hover:text-white"
              >
                ½
              </button>
              <button
                onClick={() => adjustStake(stake * 2)}
                className="min-h-[44px] px-3 rounded-xl bg-[#141926] border border-white/10 text-xs font-mono text-slate-300 hover:text-white"
              >
                2x
              </button>
            </div>

            <div className="flex items-center gap-2">
              {game.engineType === 'slots' && (
                <button
                  disabled={!canBet}
                  onClick={playSlots}
                  className="flex-1 sm:flex-none min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <Sparkles className="w-4 h-4" />
                  Girar Slots
                </button>
              )}
              {game.engineType === 'roulette' && (
                <button
                  disabled={!canBet}
                  onClick={playRoulette}
                  className="flex-1 sm:flex-none min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <RotateCcw className="w-4 h-4" />
                  Girar Roleta
                </button>
              )}
              {game.engineType === 'cards' && (
                <button
                  disabled={!canBet || cardPhase === 'playing'}
                  onClick={startCards}
                  className="flex-1 sm:flex-none min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <Play className="w-4 h-4" />
                  Distribuir Cartas
                </button>
              )}
              {game.engineType === 'mines' &&
                (minesStatus === 'playing' ? (
                  <button
                    disabled={revealed.length === 0 || busy}
                    onClick={cashOutMines}
                    className="flex-1 sm:flex-none min-h-[46px] px-6 rounded-xl bg-emerald-500 text-black font-bold text-sm disabled:opacity-40"
                  >
                    Retirar ({Math.round(stake * minesMultiplier(revealed.length))} CR)
                  </button>
                ) : (
                  <button
                    disabled={!canBet}
                    onClick={startMines}
                    className="flex-1 sm:flex-none min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm disabled:opacity-40"
                  >
                    Iniciar Minas
                  </button>
                ))}
              {game.engineType === 'crash' &&
                (crashStatus === 'flying' ? (
                  <button
                    onClick={cashOutCrash}
                    className="flex-1 sm:flex-none min-h-[46px] px-6 rounded-xl bg-emerald-500 text-black font-bold text-sm"
                  >
                    Retirar ({Math.round(stake * crashMult)} CR)
                  </button>
                ) : (
                  <button
                    disabled={!canBet}
                    onClick={startCrash}
                    className="flex-1 sm:flex-none min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm disabled:opacity-40"
                  >
                    Decolar
                  </button>
                ))}
              {game.engineType === 'dice' && (
                <button
                  disabled={!canBet}
                  onClick={playDice}
                  className="flex-1 sm:flex-none min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm disabled:opacity-40"
                >
                  Rolar Dado
                </button>
              )}
            </div>
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
