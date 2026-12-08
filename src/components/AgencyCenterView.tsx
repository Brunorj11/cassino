import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  Copy,
  Download,
  GitBranch,
  Link2,
  MousePointerClick,
  Share2,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { fetchAgencyDashboard } from '../services/platformService';
import type { AgentProfile, ReferralRecord, UserProfile } from '../types/platform';
import { QrCodeSvg } from './QrCodeSvg';

interface AgencyCenterViewProps {
  user: UserProfile | null;
  onRequestAuth: () => void;
}

type AgencyTab = 'overview' | 'network' | 'reports' | 'rules';

export function AgencyCenterView({ user, onRequestAuth }: AgencyCenterViewProps) {
  const [activeTab, setActiveTab] = useState<AgencyTab>('overview');
  const [period, setPeriod] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [searchTerm, setSearchTerm] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [agent, setAgent] = useState<AgentProfile | null>(null);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [subagents, setSubagents] = useState<AgentProfile[]>([]);
  const [clicksCount, setClicksCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    fetchAgencyDashboard(user.uid, user)
      .then((res) => {
        setAgent(res.agent);
        setReferrals(res.referrals);
        setSubagents(res.subagents);
        setClicksCount(res.clicksCount);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const refCode = agent?.code || user?.referralCode || 'AURUM01';
  const shareUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://aurumplay.app';
    return `${origin}/?ref=${refCode}`;
  }, [refCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const filteredReferrals = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return referrals.filter((r) => {
      if (!q) return true;
      return (
        r.referredName.toLowerCase().includes(q) ||
        r.referrerCode.toLowerCase().includes(q)
      );
    });
  }, [referrals, searchTerm]);

  // 7-day chart series computed from real referrals + baseline structure
  const chartBars = useMemo(() => {
    const days = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    const totalRefs = referrals.length;
    const totalClicks = clicksCount;
    return days.map((day, idx) => {
      const weight = [0.1, 0.14, 0.12, 0.18, 0.16, 0.17, 0.13][idx];
      const visits = Math.round(totalClicks * weight) + (idx === 6 && totalClicks > 0 ? 1 : 0);
      const regs = Math.round(totalRefs * weight);
      return { day, visits, regs };
    });
  }, [referrals.length, clicksCount]);

  const maxVisitBar = Math.max(4, ...chartBars.map((b) => b.visits));

  const exportCsv = () => {
    const rows = [
      ['Indicado', 'Código', 'Nível', 'Status', 'Bônus Virtual (CR)'],
      ...filteredReferrals.map((r) => [
        r.referredName,
        r.referrerCode,
        `Nível ${r.level}`,
        r.status,
        String(r.virtualBonusAwarded),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-agente-${refCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#0F131C] border border-amber-500/20 p-6 sm:p-10 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
          <GitBranch className="w-8 h-8" />
        </div>
        <div className="max-w-lg mx-auto space-y-2">
          <h2 className="text-2xl font-bold text-white">Centro de Agentes &amp; Afiliados</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Entre ou crie sua conta gratuita para gerar seu link exclusivo de indicação (<span className="font-mono text-amber-300">?ref=SEUCODIGO</span>), acompanhar cliques, conversões e gerenciar sua rede de subagentes em 3 níveis.
          </p>
        </div>
        <button
          onClick={onRequestAuth}
          className="min-h-[46px] px-7 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm hover:brightness-105 transition-all"
        >
          Entrar para Acessar o Painel do Agente
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Agency Identity Card (Chinese AGENCY_CENTER signature header) */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141A29] via-[#0F131C] to-[#0B0E15] border border-amber-500/25 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="text-amber-400 font-semibold">Centro de Agentes</span>
              <span aria-hidden="true">·</span>
              <span>Hierarquia Nível {agent?.tier || 1}</span>
              <span aria-hidden="true">·</span>
              <span>Código: <strong className="font-mono text-white">{refCode}</strong></span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              Painel de Desempenho &amp; Rede de Indicações
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Compartilhe seu link exclusivo ou QR Code para convidar jogadores demo e formar subagentes. Todas as bonificações são contabilizadas em créditos virtuais demonstrativos.
            </p>

            {/* Exclusive Referral Link Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <div className="flex-1 flex items-center gap-2 px-3.5 min-h-[44px] rounded-xl bg-[#090B10] border border-white/10">
                <Link2 className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="text-xs sm:text-sm font-mono text-slate-200 truncate">{shareUrl}</span>
              </div>
              <button
                onClick={handleCopy}
                className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Link Copiado' : 'Copiar Link'}
              </button>
              <button
                onClick={() => {
                  if (navigator.share) {
                    navigator.share({ title: 'AurumPlay Convite Demo', url: shareUrl }).catch(() => {});
                  } else {
                    handleCopy();
                  }
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#1A2133] hover:bg-[#232C44] border border-white/10 text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Share2 className="w-4 h-4 text-blue-400" />
                Divulgar
              </button>
            </div>
          </div>

          {/* QR Code Share Box */}
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#090B10] border border-white/10 self-start lg:self-center shrink-0">
            <QrCodeSvg value={shareUrl} size={104} />
            <div className="space-y-1">
              <div className="text-xs font-semibold text-amber-400">QR Code de Convite</div>
              <div className="text-xs text-slate-400 max-w-[140px]">
                Escaneie para abrir o lobby já vinculado ao código{' '}
                <span className="font-mono text-white">{refCode}</span>.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total de Indicados</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-white tabular-nums mt-2">
            {loading ? '...' : referrals.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Cadastros atribuídos</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Subagentes Ativos</span>
            <GitBranch className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-white tabular-nums mt-2">
            {loading ? '...' : subagents.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Rede níveis 2 e 3</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Visitas &amp; Conversão</span>
            <MousePointerClick className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-white tabular-nums mt-2">
            {loading ? '...' : clicksCount}{' '}
            <span className="text-sm text-emerald-400 font-semibold">
              ({agent?.conversionRate ?? 0}%)
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Cliques no seu link</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0F131C] border border-white/10">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Bônus Virtuais</span>
            <Award className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-amber-400 tabular-nums mt-2">
            {(agent?.virtualCommissionEarned ?? 0).toLocaleString('pt-BR')} CR
          </div>
          <div className="text-xs text-slate-500 mt-1">Créditos demo acumulados</div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'overview', label: 'Desempenho & Gráfico', icon: BarChart3 },
          { id: 'network', label: 'Indicados & Subagentes', icon: Users },
          { id: 'reports', label: 'Relatórios por Período', icon: TrendingUp },
          { id: 'rules', label: 'Hierarquia de Agentes', icon: GitBranch },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as AgencyTab)}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors border ${
                active
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-[#0F131C] text-slate-300 border-white/10 hover:border-amber-500/40'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Gráfico de Visitas e Conversões</h3>
                <p className="text-xs text-slate-400">Distribuição semanal de tráfego pelo seu código {refCode}</p>
              </div>
              <span className="text-xs font-mono text-blue-400 tabular-nums">
                {clicksCount} cliques · {referrals.length} cadastros
              </span>
            </div>

            <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 pt-6 pb-2 px-2 bg-[#090B10] rounded-xl border border-white/5">
              {chartBars.map((b) => {
                const visitH = Math.max(8, Math.round((b.visits / maxVisitBar) * 140));
                const regH = Math.max(4, Math.round((b.regs / maxVisitBar) * 140));
                return (
                  <div key={b.day} className="flex-1 flex flex-col items-center gap-2">
                    <div className="w-full flex items-end justify-center gap-1 h-36">
                      <div
                        className="w-3 sm:w-4 rounded-t-md bg-blue-500/80 transition-all"
                        style={{ height: `${visitH}px` }}
                        title={`${b.visits} visitas`}
                      />
                      <div
                        className="w-3 sm:w-4 rounded-t-md bg-amber-400 transition-all"
                        style={{ height: `${regH}px` }}
                        title={`${b.regs} cadastros`}
                      />
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">{b.day}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-5 text-xs text-slate-400">
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-blue-500 inline-block" /> Visitas no link
              </span>
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" /> Cadastros confirmados
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Cadastros Recentes</h3>
            {referrals.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <UserPlus className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-xs text-slate-400">
                  Nenhum indicado registrado ainda. Compartilhe seu link <span className="font-mono text-amber-300">?ref={refCode}</span> para acompanhar os cadastros aqui.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {referrals.slice(0, 5).map((r, i) => (
                  <div
                    key={r.id || i}
                    className="p-3 rounded-xl bg-[#090B10] border border-white/5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">{r.referredName}</div>
                      <div className="text-slate-400 mt-0.5">Nível {r.level} · {r.status === 'active' ? 'Ativo' : 'Cadastrado'}</div>
                    </div>
                    <span className="font-mono font-bold text-amber-400 tabular-nums">
                      +{r.virtualBonusAwarded} CR
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'network' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-base font-bold text-white">Lista de Usuários Indicados &amp; Equipe</h3>
            <input
              type="text"
              placeholder="Buscar por nome ou código..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3 pr-4">Usuário Indicado</th>
                  <th className="py-3 pr-4">Código</th>
                  <th className="py-3 pr-4">Nível</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Bônus Demo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredReferrals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                      Nenhum usuário indicado encontrado para o filtro atual.
                    </td>
                  </tr>
                ) : (
                  filteredReferrals.map((r, i) => (
                    <tr key={r.id || i} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-medium text-white">{r.referredName}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-300">{r.referrerCode}</td>
                      <td className="py-3 pr-4 text-xs text-blue-400">Nível {r.level}</td>
                      <td className="py-3 pr-4 text-xs text-emerald-400">
                        {r.status === 'active' ? 'Ativo' : 'Cadastrado'}
                      </td>
                      <td className="py-3 text-right font-mono text-amber-400 tabular-nums">
                        +{r.virtualBonusAwarded} CR
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {subagents.length > 0 && (
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <h4 className="text-sm font-semibold text-white">Subagentes Vinculados</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {subagents.map((sa) => (
                  <div key={sa.uid} className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 text-xs space-y-1">
                    <div className="font-semibold text-white">{sa.displayName}</div>
                    <div className="font-mono text-amber-400">{sa.code}</div>
                    <div className="text-slate-400">
                      {sa.totalReferrals} indicados · {sa.visitsCount} visitas
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {[
                { id: 'today', label: 'Hoje' },
                { id: '7d', label: '7 Dias' },
                { id: '30d', label: '30 Dias' },
                { id: 'all', label: 'Todo Período' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriod(p.id as typeof period)}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold ${
                    period === p.id
                      ? 'bg-amber-500 text-black'
                      : 'bg-[#090B10] text-slate-300 border border-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              onClick={exportCsv}
              className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Exportar CSV
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#090B10] border border-white/10">
              <div className="text-xs text-slate-400">Período selecionado</div>
              <div className="text-lg font-bold text-white mt-1">
                {period === 'today' ? 'Hoje' : period === '7d' ? 'Últimos 7 dias' : period === '30d' ? 'Últimos 30 dias' : 'Histórico completo'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#090B10] border border-white/10">
              <div className="text-xs text-slate-400">Taxa de Conversão</div>
              <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums mt-1">
                {agent?.conversionRate ?? 0}%
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#090B10] border border-white/10">
              <div className="text-xs text-slate-400">Total Bônus Demo</div>
              <div className="text-lg font-mono font-bold text-amber-400 tabular-nums mt-1">
                {(agent?.virtualCommissionEarned ?? 0).toLocaleString('pt-BR')} CR
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'rules' && (
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <h3 className="text-base font-bold text-white">Estrutura da Hierarquia de Agentes (Modo Demo)</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                tier: 'Nível 1 · Indicação Direta',
                bonus: '+500 CR Virtuais por cadastro',
                desc: 'Usuários que acessam pelo seu link ?ref= e concluem a verificação de conta.',
              },
              {
                tier: 'Nível 2 · Subagentes Diretos',
                bonus: '+200 CR Virtuais por ativo',
                desc: 'Indicados que ativam seu próprio Painel de Agente e trazem novos participantes.',
              },
              {
                tier: 'Nível 3 · Rede Estendida',
                bonus: '+100 CR Virtuais por marco',
                desc: 'Expansão orgânica da sua rede de entretenimento demonstrativo.',
              },
            ].map((item, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-[#090B10] border border-white/10 space-y-2">
                <div className="text-sm font-bold text-amber-400">{item.tier}</div>
                <div className="text-xs font-mono text-blue-400">{item.bonus}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
