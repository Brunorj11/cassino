import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Disc,
  Flame,
  Hourglass,
  ListChecks,
  Pickaxe,
  Plus,
  Save,
  Ticket,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  adminDeletePromoCode,
  adminDeletePromoEvent,
  adminDeletePromoTask,
  adminResolvePromoClaim,
  adminSaveMiningConfig,
  adminSavePromoCode,
  adminSavePromoEvent,
  adminSavePromoTask,
  adminSaveRouletteConfig,
  adminSaveVipTier,
} from '../services/platformService';
import type {
  MiningConfig,
  PromoClaimRecord,
  PromoEvent,
  PromoRedeemCode,
  PromoTask,
  PromoTaskType,
  RouletteConfig,
  VipTier,
} from '../types/platform';

interface AdminPromotionsTabProps {
  rouletteConfig: RouletteConfig;
  miningConfig: MiningConfig;
  promoEvents: PromoEvent[];
  promoTasks: PromoTask[];
  vipTiers: VipTier[];
  promoCodes: PromoRedeemCode[];
  pendingPromoClaims: PromoClaimRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type PromoAdminSection = 'roulette' | 'mining' | 'events' | 'tasks' | 'vip' | 'codes' | 'pending';

export function AdminPromotionsTab({
  rouletteConfig: initialRoulette,
  miningConfig: initialMining,
  promoEvents,
  promoTasks,
  vipTiers,
  promoCodes,
  pendingPromoClaims,
  onRefresh,
  onNotify,
}: AdminPromotionsTabProps) {
  const [section, setSection] = useState<PromoAdminSection>('roulette');
  const [roulette, setRoulette] = useState<RouletteConfig>(initialRoulette);
  const [savingRoulette, setSavingRoulette] = useState(false);

  const [mining, setMining] = useState<MiningConfig>(initialMining);
  const [savingMining, setSavingMining] = useState(false);
  const [newSlotTime, setNewSlotTime] = useState('14:00');

  // Sync local drafts when parent updates
  React.useEffect(() => {
    setRoulette(initialRoulette);
  }, [initialRoulette]);

  React.useEffect(() => {
    setMining(initialMining);
  }, [initialMining]);

  // New Event form
  const [evTitle, setEvTitle] = useState('');
  const [evSubtitle, setEvSubtitle] = useState('');
  const [evBadge, setEvBadge] = useState('EVENTO VIP');
  const [evReward, setEvReward] = useState(1500);
  const [evMinDep, setEvMinDep] = useState(0);
  const [evAction, setEvAction] = useState<PromoEvent['targetAction']>('claim');

  // New Task form
  const [tkTitle, setTkTitle] = useState('');
  const [tkDesc, setTkDesc] = useState('');
  const [tkType, setTkType] = useState<PromoTaskType>('play_rounds');
  const [tkTarget, setTkTarget] = useState(5);
  const [tkReward, setTkReward] = useState(500);
  const [tkDaily, setTkDaily] = useState(true);

  // VIP edit drafts
  const [vipDrafts, setVipDrafts] = useState<Record<number, VipTier>>({});

  // New Redeem Code form
  const [codeStr, setCodeStr] = useState('');
  const [codeTitle, setCodeTitle] = useState('');
  const [codeReward, setCodeReward] = useState(1000);
  const [codeMaxUses, setCodeMaxUses] = useState(500);

  const pendingCount = pendingPromoClaims.filter((c) => c.status === 'pending').length;

  const handleSaveRoulette = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRoulette(true);
    try {
      const saved = await adminSaveRouletteConfig(roulette);
      setRoulette(saved);
      await onRefresh();
      onNotify('Configurações da Roleta Chinesa salvas com sucesso.');
    } finally {
      setSavingRoulette(false);
    }
  };

  const handleSaveMining = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMining(true);
    try {
      const saved = await adminSaveMiningConfig(mining);
      setMining(saved);
      await onRefresh();
      onNotify('Programação do Bônus de Mineração 2026 salva com sucesso.');
    } finally {
      setSavingMining(false);
    }
  };

  const addMiningSlot = () => {
    const clean = newSlotTime.trim();
    if (!/^\d{2}:\d{2}$/.test(clean)) return;
    if (mining.scheduleTimes.includes(clean)) return;
    const next = [...mining.scheduleTimes, clean].sort();
    setMining({ ...mining, scheduleTimes: next });
  };

  const removeMiningSlot = (slot: string) => {
    setMining({
      ...mining,
      scheduleTimes: mining.scheduleTimes.filter((t) => t !== slot),
    });
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    await adminSavePromoEvent({
      id: `evt-${Date.now()}`,
      title: evTitle.trim(),
      subtitle: evSubtitle.trim() || 'Promoção oficial da plataforma',
      description: evSubtitle.trim() || 'Participe e resgate seu bônus promocional.',
      badgeText: evBadge.trim() || 'EVENTO',
      rewardCredits: evReward,
      minDeposit: evMinDep,
      targetAction: evAction,
      isActive: true,
      sortOrder: promoEvents.length + 1,
    });
    setEvTitle('');
    setEvSubtitle('');
    await onRefresh();
    onNotify('Novo evento promocional publicado.');
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tkTitle.trim()) return;
    await adminSavePromoTask({
      id: `task-${Date.now()}`,
      title: tkTitle.trim(),
      description: tkDesc.trim() || 'Complete o objetivo para liberar o prêmio.',
      taskType: tkType,
      targetValue: tkTarget,
      rewardCredits: tkReward,
      isDaily: tkDaily,
      isActive: true,
      sortOrder: promoTasks.length + 1,
    });
    setTkTitle('');
    setTkDesc('');
    await onRefresh();
    onNotify('Nova tarefa/missão criada.');
  };

  const handleAddCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeStr.trim()) return;
    await adminSavePromoCode({
      code: codeStr.trim().toUpperCase(),
      title: codeTitle.trim() || 'Código Promocional Especial',
      rewardCredits: codeReward,
      maxUses: codeMaxUses,
      isActive: true,
    });
    setCodeStr('');
    setCodeTitle('');
    await onRefresh();
    onNotify('Código de resgate criado e ativado.');
  };

  const getVipDraft = (vt: VipTier): VipTier => vipDrafts[vt.level] || vt;

  return (
    <div className="space-y-5">
      {/* Sub-navigation inside Admin Promo & Roulette */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'roulette', label: 'Roleta de Convite', icon: Disc },
          { id: 'mining', label: `Mineração 2026 (${mining.scheduleTimes.length})`, icon: Pickaxe },
          { id: 'events', label: `Eventos (${promoEvents.length})`, icon: Flame },
          { id: 'tasks', label: `Tarefas (${promoTasks.length})`, icon: ListChecks },
          { id: 'vip', label: `VIP & Rebate (${vipTiers.length})`, icon: Crown },
          { id: 'codes', label: `Códigos (${promoCodes.length})`, icon: Ticket },
          {
            id: 'pending',
            label: `Pendentes (${pendingCount})`,
            icon: Hourglass,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id as PromoAdminSection)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-amber-500 text-black border-amber-400 font-bold'
                  : 'bg-[#0F131C] text-slate-300 border-white/10 hover:border-amber-500/40'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: ROLETA DE CONVITE E SAQUE */}
      {section === 'roulette' && (
        <form
          onSubmit={handleSaveRoulette}
          className="rounded-2xl bg-[#0F131C] border border-amber-500/25 p-5 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h3 className="text-base font-bold text-white">
                Configuração da Roleta Chinesa (Girar + Convidar para Sacar)
              </h3>
              <p className="text-xs text-slate-400">
                Defina a meta de saque, o valor inicial do 1º giro, o quanto cada amigo convidado ajuda e os prêmios da roda.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-white px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10">
              <input
                type="checkbox"
                checked={roulette.isActive}
                onChange={(e) => setRoulette({ ...roulette, isActive: e.target.checked })}
                className="accent-emerald-500 w-4 h-4"
              />
              Roleta Ativa no Site
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="text-xs text-slate-400 block mb-1">Título da Roleta</label>
              <input
                type="text"
                value={roulette.title}
                onChange={(e) => setRoulette({ ...roulette, title: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Símbolo da Moeda</label>
              <input
                type="text"
                value={roulette.currencyLabel}
                onChange={(e) => setRoulette({ ...roulette, currencyLabel: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-xs text-slate-400 block mb-1">Subtítulo / Regra de Convite</label>
              <input
                type="text"
                value={roulette.subtitle}
                onChange={(e) => setRoulette({ ...roulette, subtitle: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Meta da Roleta (Ex: 100.00)</label>
              <input
                type="number"
                step="0.01"
                value={roulette.targetAmount}
                onChange={(e) => setRoulette({ ...roulette, targetAmount: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Prêmio Final na Carteira (CR)</label>
              <input
                type="number"
                value={roulette.rewardCredits}
                onChange={(e) => setRoulette({ ...roulette, rewardCredits: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-emerald-400"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Giros Grátis por Ciclo</label>
              <input
                type="number"
                min={1}
                max={20}
                value={roulette.freeSpinsPerCycle}
                onChange={(e) =>
                  setRoulette({ ...roulette, freeSpinsPerCycle: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">1º Giro Mínimo (Ex: 93.50)</label>
              <input
                type="number"
                step="0.1"
                value={roulette.initialMinAmount}
                onChange={(e) =>
                  setRoulette({ ...roulette, initialMinAmount: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">1º Giro Máximo (Ex: 96.80)</label>
              <input
                type="number"
                step="0.1"
                value={roulette.initialMaxAmount}
                onChange={(e) =>
                  setRoulette({ ...roulette, initialMaxAmount: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Ajuda por Compartilhamento</label>
              <input
                type="number"
                step="0.1"
                value={roulette.shareBoostAmount}
                onChange={(e) =>
                  setRoulette({ ...roulette, shareBoostAmount: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Ajuda por Amigo Mínimo</label>
              <input
                type="number"
                step="0.1"
                value={roulette.inviteHelpMin}
                onChange={(e) =>
                  setRoulette({ ...roulette, inviteHelpMin: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Ajuda por Amigo Máximo</label>
              <input
                type="number"
                step="0.1"
                value={roulette.inviteHelpMax}
                onChange={(e) =>
                  setRoulette({ ...roulette, inviteHelpMax: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Duração do Ciclo (Horas)</label>
              <input
                type="number"
                min={1}
                value={roulette.cycleHours}
                onChange={(e) => setRoulette({ ...roulette, cycleHours: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Rollover do Prêmio (x)</label>
              <input
                type="number"
                step="0.5"
                value={roulette.rolloverMultiplier}
                onChange={(e) =>
                  setRoulette({ ...roulette, rolloverMultiplier: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <label className="flex items-center gap-2 text-xs text-slate-200 px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 w-full">
                <input
                  type="checkbox"
                  checked={roulette.requireApproval}
                  onChange={(e) =>
                    setRoulette({ ...roulette, requireApproval: e.target.checked })
                  }
                  className="accent-amber-500 w-4 h-4"
                />
                Exigir aprovação manual do Admin ao atingir 100% (vai para Pendentes)
              </label>
            </div>
          </div>

          {/* 8 Slices Editor */}
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="text-xs font-bold text-amber-400">
              Rótulos e Cores das Fatias da Roleta ({roulette.slices.length} fatias)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {roulette.slices.map((sl, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-[#090B10] border border-white/10 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-slate-400">Fatia {idx + 1}</span>
                    <input
                      type="color"
                      value={sl.color}
                      onChange={(e) => {
                        const next = [...roulette.slices];
                        next[idx] = { ...sl, color: e.target.value };
                        setRoulette({ ...roulette, slices: next });
                      }}
                      className="w-6 h-5 rounded cursor-pointer bg-transparent"
                    />
                  </div>
                  <input
                    type="text"
                    value={sl.label}
                    onChange={(e) => {
                      const next = [...roulette.slices];
                      next[idx] = { ...sl, label: e.target.value };
                      setRoulette({ ...roulette, slices: next });
                    }}
                    className="w-full px-2 py-1.5 rounded-lg bg-[#121723] border border-white/10 text-xs text-white"
                  />
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingRoulette}
            className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm flex items-center gap-2 hover:brightness-105 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingRoulette ? 'Salvando...' : 'Salvar Configuração da Roleta'}
          </button>
        </form>
      )}

      {/* SECTION 1B: BÔNUS DE MINERAÇÃO PROGRAMADA 2026 */}
      {section === 'mining' && (
        <form
          onSubmit={handleSaveMining}
          className="rounded-2xl bg-[#0F131C] border border-amber-500/25 p-5 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Pickaxe className="w-4 h-4 text-amber-400" />
                Programação do Bônus de Mineração (Chuva Dourada 2026)
              </h3>
              <p className="text-xs text-slate-400">
                Defina os horários exatos em que o cofre abre automaticamente todos os dias, a duração de cada janela e os valores creditados aos jogadores.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-white px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10">
              <input
                type="checkbox"
                checked={mining.isActive}
                onChange={(e) => setMining({ ...mining, isActive: e.target.checked })}
                className="accent-emerald-500 w-4 h-4"
              />
              Mineração Ativa no Site
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Título do Evento de Mineração</label>
              <input
                type="text"
                value={mining.title}
                onChange={(e) => setMining({ ...mining, title: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Subtítulo / Regra Exibida</label>
              <input
                type="text"
                value={mining.subtitle}
                onChange={(e) => setMining({ ...mining, subtitle: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
            </div>
          </div>

          {/* Schedule Slots Editor */}
          <div className="p-4 rounded-xl bg-[#090B10] border border-amber-500/20 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                Horários Programados Diariamente ({mining.scheduleTimes.length} janelas)
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setMining({
                      ...mining,
                      scheduleTimes: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'],
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-slate-300"
                >
                  A cada 2h (08h–22h)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMining({
                      ...mining,
                      scheduleTimes: ['09:00', '12:00', '15:00', '18:00', '20:00', '22:00'],
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-slate-300"
                >
                  Padrão 6x/Dia
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMining({
                      ...mining,
                      scheduleTimes: ['12:00', '15:00', '19:00', '21:00', '23:00'],
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-slate-300"
                >
                  Horários de Pico
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {mining.scheduleTimes.map((slot) => (
                <div
                  key={slot}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#151B29] border border-amber-500/35 text-xs font-mono font-bold text-white tabular-nums"
                >
                  <span>{slot}</span>
                  <button
                    type="button"
                    onClick={() => removeMiningSlot(slot)}
                    className="text-slate-400 hover:text-rose-400"
                    aria-label={`Remover horário ${slot}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="time"
                value={newSlotTime}
                onChange={(e) => setNewSlotTime(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#121723] border border-white/15 text-sm font-mono text-white"
              />
              <button
                type="button"
                onClick={addMiningSlot}
                className="min-h-[40px] px-4 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Adicionar Horário
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Duração da Janela (min)</label>
              <input
                type="number"
                min={1}
                max={240}
                value={mining.windowDurationMinutes}
                onChange={(e) =>
                  setMining({ ...mining, windowDurationMinutes: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Prêmio Mínimo (CR)</label>
              <input
                type="number"
                min={1}
                value={mining.minRewardCredits}
                onChange={(e) =>
                  setMining({ ...mining, minRewardCredits: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-emerald-400"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Prêmio Máximo (CR)</label>
              <input
                type="number"
                min={1}
                value={mining.maxRewardCredits}
                onChange={(e) =>
                  setMining({ ...mining, maxRewardCredits: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-amber-400"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Limite Diário / Conta</label>
              <input
                type="number"
                min={1}
                max={24}
                value={mining.dailyClaimLimit}
                onChange={(e) =>
                  setMining({ ...mining, dailyClaimLimit: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Depósito Mínimo (R$)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={mining.minDepositRequired}
                onChange={(e) =>
                  setMining({ ...mining, minDepositRequired: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Nível VIP Mínimo</label>
              <input
                type="number"
                min={1}
                max={20}
                value={mining.minVipLevel}
                onChange={(e) => setMining({ ...mining, minVipLevel: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Rollover do Bônus (x)</label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={mining.rolloverMultiplier}
                onChange={(e) =>
                  setMining({ ...mining, rolloverMultiplier: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingMining}
            className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm flex items-center gap-2 hover:brightness-105 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingMining ? 'Salvando Programação...' : 'Salvar Programação da Mineração'}
          </button>
        </form>
      )}

      {/* SECTION 2: EVENTOS */}
      {section === 'events' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddEvent}
            className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-400" />
              Criar Novo Evento na Aba Promoção
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Título do evento"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Subtítulo / Regra resumida"
                value={evSubtitle}
                onChange={(e) => setEvSubtitle(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Tag (ex: PIX +100%)"
                value={evBadge}
                onChange={(e) => setEvBadge(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
              <input
                type="number"
                placeholder="Recompensa (CR)"
                value={evReward}
                onChange={(e) => setEvReward(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
              <input
                type="number"
                placeholder="Depósito mínimo (R$)"
                value={evMinDep}
                onChange={(e) => setEvMinDep(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
              <select
                value={evAction}
                onChange={(e) => setEvAction(e.target.value as PromoEvent['targetAction'])}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              >
                <option value="claim">Resgate Direto</option>
                <option value="roulette">Abrir Roleta</option>
                <option value="deposit">Ir para Depósito PIX</option>
                <option value="agency">Ir para Agentes</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
            >
              Adicionar Evento
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {promoEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">{ev.title}</div>
                  <div className="text-xs text-slate-400">
                    {ev.badgeText} · +{ev.rewardCredits.toLocaleString('pt-BR')} CR · Ação:{' '}
                    {ev.targetAction}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSavePromoEvent({ ...ev, isActive: !ev.isActive });
                      await onRefresh();
                      onNotify(`Evento ${ev.isActive ? 'pausado' : 'ativado'}.`);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold ${
                      ev.isActive
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-700/40 text-slate-400'
                    }`}
                  >
                    {ev.isActive ? 'Ativo' : 'Inativo'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeletePromoEvent(ev.id);
                      await onRefresh();
                      onNotify('Evento removido.');
                    }}
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-500/15 text-rose-300 flex items-center justify-center"
                    aria-label="Excluir evento"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: TAREFAS */}
      {section === 'tasks' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddTask}
            className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-400" />
              Criar Tarefa / Missão Diária
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Título da tarefa"
                value={tkTitle}
                onChange={(e) => setTkTitle(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Descrição da missão"
                value={tkDesc}
                onChange={(e) => setTkDesc(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
              <select
                value={tkType}
                onChange={(e) => setTkType(e.target.value as PromoTaskType)}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              >
                <option value="daily_checkin">Check-in Diário</option>
                <option value="play_rounds">Rodadas Jogadas</option>
                <option value="wager_volume">Volume Apostado (CR)</option>
                <option value="invite_friends">Convidar Amigos</option>
                <option value="first_deposit">Primeiro Depósito PIX</option>
              </select>
              <input
                type="number"
                placeholder="Meta (ex: 5)"
                value={tkTarget}
                onChange={(e) => setTkTarget(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
              <input
                type="number"
                placeholder="Prêmio (CR)"
                value={tkReward}
                onChange={(e) => setTkReward(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
              <label className="flex items-center gap-2 text-xs text-slate-200 px-3 rounded-xl bg-[#090B10] border border-white/10">
                <input
                  type="checkbox"
                  checked={tkDaily}
                  onChange={(e) => setTkDaily(e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
                Renova todos os dias (Diária)
              </label>
            </div>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
            >
              Adicionar Tarefa
            </button>
          </form>

          <div className="space-y-2.5">
            {promoTasks.map((tk) => (
              <div
                key={tk.id}
                className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-white">{tk.title}</div>
                  <div className="text-xs font-mono text-slate-400">
                    Tipo: {tk.taskType} · Meta: {tk.targetValue} · Prêmio:{' '}
                    {tk.rewardCredits.toLocaleString('pt-BR')} CR · {tk.isDaily ? 'Diária' : 'Única'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSavePromoTask({ ...tk, isActive: !tk.isActive });
                      await onRefresh();
                      onNotify(`Tarefa ${tk.isActive ? 'pausada' : 'ativada'}.`);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold ${
                      tk.isActive
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-700/40 text-slate-400'
                    }`}
                  >
                    {tk.isActive ? 'Ativa' : 'Pausada'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeletePromoTask(tk.id);
                      await onRefresh();
                      onNotify('Tarefa removida.');
                    }}
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-500/15 text-rose-300 flex items-center justify-center"
                    aria-label="Excluir tarefa"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: VIP & REBATE */}
      {section === 'vip' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-white">
              Configuração dos Níveis VIP &amp; Percentual de Rebate
            </h3>
            <p className="text-xs text-slate-400">
              Ajuste o volume mínimo apostado, bônus de subida de nível e o percentual automático de Rebate de cada nível VIP.
            </p>
          </div>
          <div className="space-y-3">
            {vipTiers.map((vt) => {
              const d = getVipDraft(vt);
              return (
                <div
                  key={vt.level}
                  className="p-4 rounded-xl bg-[#090B10] border border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
                >
                  <div className="lg:col-span-2">
                    <label className="text-[11px] text-slate-400 block mb-1">
                      Nível {vt.level} — Nome
                    </label>
                    <input
                      type="text"
                      value={d.name}
                      onChange={(e) =>
                        setVipDrafts({
                          ...vipDrafts,
                          [vt.level]: { ...d, name: e.target.value },
                        })
                      }
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#121723] border border-white/10 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Aposta Mín. (CR)</label>
                    <input
                      type="number"
                      value={d.minWagered}
                      onChange={(e) =>
                        setVipDrafts({
                          ...vipDrafts,
                          [vt.level]: { ...d, minWagered: Number(e.target.value) },
                        })
                      }
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#121723] border border-white/10 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Rebate (%)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={d.rebatePercent}
                      onChange={(e) =>
                        setVipDrafts({
                          ...vipDrafts,
                          [vt.level]: { ...d, rebatePercent: Number(e.target.value) },
                        })
                      }
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#121723] border border-white/10 text-xs font-mono text-amber-400"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Bônus Subida (CR)</label>
                    <input
                      type="number"
                      value={d.levelUpBonus}
                      onChange={(e) =>
                        setVipDrafts({
                          ...vipDrafts,
                          [vt.level]: { ...d, levelUpBonus: Number(e.target.value) },
                        })
                      }
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#121723] border border-white/10 text-xs font-mono text-emerald-400"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSaveVipTier(d);
                      await onRefresh();
                      onNotify(`${d.name} atualizado.`);
                    }}
                    className="min-h-[38px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
                  >
                    Salvar VIP {vt.level}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 5: CÓDIGOS DE RESGATE */}
      {section === 'codes' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddCode}
            className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-400" />
              Gerar Código de Resgate (Gift Code)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Código (ex: NATAL500)"
                value={codeStr}
                onChange={(e) => setCodeStr(e.target.value.toUpperCase())}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono uppercase text-white"
              />
              <input
                type="text"
                placeholder="Descrição da campanha"
                value={codeTitle}
                onChange={(e) => setCodeTitle(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
              />
              <input
                type="number"
                placeholder="Créditos (CR)"
                value={codeReward}
                onChange={(e) => setCodeReward(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
              <input
                type="number"
                placeholder="Limite de usos"
                value={codeMaxUses}
                onChange={(e) => setCodeMaxUses(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
            >
              Criar Código Promocional
            </button>
          </form>

          <div className="space-y-2.5">
            {promoCodes.map((pc) => (
              <div
                key={pc.id}
                className="p-4 rounded-2xl bg-[#0F131C] border border-white/10 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-mono font-bold text-amber-400">{pc.code}</div>
                  <div className="text-xs text-slate-400">
                    {pc.title} · +{pc.rewardCredits.toLocaleString('pt-BR')} CR · Usos: {pc.usedCount}/
                    {pc.maxUses}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSavePromoCode({ ...pc, isActive: !pc.isActive });
                      await onRefresh();
                      onNotify(`Código ${pc.code} atualizado.`);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold ${
                      pc.isActive
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-700/40 text-slate-400'
                    }`}
                  >
                    {pc.isActive ? 'Ativo' : 'Inativo'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeletePromoCode(pc.id);
                      await onRefresh();
                      onNotify(`Código ${pc.code} removido.`);
                    }}
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-500/15 text-rose-300 flex items-center justify-center"
                    aria-label="Excluir código"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 6: PENDENTES & RESGATES */}
      {section === 'pending' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-white">
              Fila de Bônus Pendentes &amp; Últimos Resgates
            </h3>
            <p className="text-xs text-slate-400">
              Aprove ou recuse resgates pendentes (ex: prêmios da roleta quando aprovação manual estiver ativa) e audite os resgates da aba Promoção.
            </p>
          </div>
          {pendingPromoClaims.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Nenhum registro promocional encontrado ainda.
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendingPromoClaims.map((claim) => (
                <div
                  key={claim.id}
                  className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-white">
                      {claim.title}{' '}
                      <span className="font-mono text-emerald-400 ml-1">
                        +{claim.amountCredits.toLocaleString('pt-BR')} CR
                      </span>
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      Jogador: {claim.userName || claim.userUid} ({claim.userEmail || '—'}) · Tipo:{' '}
                      {claim.sourceType}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {claim.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminResolvePromoClaim(claim.id, 'approve');
                            await onRefresh();
                            onNotify('Bônus aprovado e creditado ao jogador.');
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-500 text-black font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Aprovar
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminResolvePromoClaim(claim.id, 'reject');
                            await onRefresh();
                            onNotify('Solicitação rejeitada.');
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-rose-500/20 text-rose-300 font-bold flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Rejeitar
                        </button>
                      </>
                    ) : (
                      <span
                        className={`px-2.5 py-1 rounded-lg font-bold ${
                          claim.status === 'claimed'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {claim.status === 'claimed' ? 'Resgatado' : 'Rejeitado'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
