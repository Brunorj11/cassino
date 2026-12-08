import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Coins,
  Copy,
  Gamepad2,
  Gift,
  Landmark,
  LogOut,
  MonitorSmartphone,
  QrCode,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  claimDailyDemoReload,
  createPixOrder,
  fetchActiveGatewaysAndOrders,
  fetchGameSessions,
  fetchTransactions,
  fetchUserSessions,
  revokeUserSession,
  simulateSandboxPixPaid,
  updateUserProfileInfo,
  verifyUserEmail,
} from '../services/platformService';
import type {
  ActivePaymentGatewaySummary,
  GameSessionRecord,
  PaymentGatewayId,
  PaymentOrder,
  PlatformSettings,
  UserProfile,
  UserSession,
  VirtualTransaction,
  VirtualWallet,
} from '../types/platform';
import { QrCodeSvg } from './QrCodeSvg';
import { trackMetaEvent } from '../utils/metaPixel';

interface WalletAndProfileViewProps {
  mode: 'wallet' | 'profile';
  user: UserProfile | null;
  wallet: VirtualWallet;
  settings: PlatformSettings;
  dailyReloadAmount: number;
  onWalletUpdate: (w: VirtualWallet) => void;
  onProfileUpdate: (p: UserProfile) => void;
  onRequestAuth: () => void;
  onSignOut: () => Promise<void>;
}

export function WalletAndProfileView({
  mode,
  user,
  wallet,
  settings,
  dailyReloadAmount,
  onWalletUpdate,
  onProfileUpdate,
  onRequestAuth,
  onSignOut,
}: WalletAndProfileViewProps) {
  const [transactions, setTransactions] = useState<VirtualTransaction[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [gameHistory, setGameHistory] = useState<GameSessionRecord[]>([]);
  const [reloadMsg, setReloadMsg] = useState('');
  const [reloadErr, setReloadErr] = useState('');
  const [busyReload, setBusyReload] = useState(false);

  const [editName, setEditName] = useState(user?.displayName || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [verifMsg, setVerifMsg] = useState('');

  // PIX Gateways state
  const [activeGateways, setActiveGateways] = useState<ActivePaymentGatewaySummary[]>([]);
  const [selectedGateway, setSelectedGateway] = useState<PaymentGatewayId | ''>('');
  const [pixAmount, setPixAmount] = useState<number>(50);
  const [pixOrders, setPixOrders] = useState<PaymentOrder[]>([]);
  const [currentPixOrder, setCurrentPixOrder] = useState<PaymentOrder | null>(null);
  const [pixBusy, setPixBusy] = useState(false);
  const [pixMsg, setPixMsg] = useState('');
  const [pixErr, setPixErr] = useState('');

  const refreshPixOverview = async () => {
    const res = await fetchActiveGatewaysAndOrders();
    setActiveGateways(res.activeGateways);
    setPixOrders(res.orders);
    if (res.activeGateways.length > 0) {
      setSelectedGateway((prev) =>
        prev && res.activeGateways.some((g) => g.id === prev)
          ? prev
          : res.activeGateways[0].id
      );
    }
  };

  useEffect(() => {
    if (!user) return;
    setEditName(user.displayName);
    setEditPhone(user.phone || '');
    fetchTransactions(user.uid).then(setTransactions).catch(() => {});
    fetchGameSessions(user.uid).then(setGameHistory).catch(() => {});
    fetchUserSessions(user.uid).then(setSessions).catch(() => {});
    refreshPixOverview().catch(() => {});
  }, [user, wallet.balance]);

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-8 text-center space-y-4">
        <Coins className="w-10 h-10 text-amber-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">
          {mode === 'wallet' ? 'Carteira de Créditos Virtuais' : 'Área Pessoal do Usuário'}
        </h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Faça login para gerenciar seus créditos demonstrativos, histórico de partidas, verificação de conta e sessões ativas.
        </p>
        <button
          onClick={onRequestAuth}
          className="min-h-[46px] px-7 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm"
        >
          Entrar ou Cadastrar
        </button>
      </div>
    );
  }

  const handleDailyReload = async () => {
    setReloadErr('');
    setReloadMsg('');
    setBusyReload(true);
    try {
      const next = await claimDailyDemoReload(user.uid, wallet, dailyReloadAmount);
      onWalletUpdate(next);
      setReloadMsg(`+${dailyReloadAmount.toLocaleString('pt-BR')} CR adicionados à sua carteira demo!`);
    } catch (err: any) {
      setReloadErr(err?.message || 'Recarga já resgatada hoje.');
    } finally {
      setBusyReload(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    try {
      await updateUserProfileInfo(user.uid, editName, editPhone);
      onProfileUpdate({ ...user, displayName: editName.trim(), phone: editPhone.trim() });
      setProfileMsg('Dados do perfil atualizados com sucesso.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      await verifyUserEmail();
      onProfileUpdate({ ...user, emailVerified: true });
      setVerifMsg('E-mail confirmado com sucesso.');
    } catch (err: any) {
      setVerifMsg(err?.message || 'Não foi possível verificar o e-mail agora.');
    }
  };

  if (mode === 'wallet') {
    const rolloverTarget = Number(wallet.rolloverTarget || 0);
    const rolloverProgress = Number(wallet.rolloverProgress || 0);
    const rolloverPct =
      rolloverTarget > 0 ? Math.min(100, Math.round((rolloverProgress / rolloverTarget) * 100)) : 100;
    const rolloverRemaining = Math.max(0, rolloverTarget - rolloverProgress);

    const isFirstDepositEligible = !pixOrders.some((o) => o.status === 'paid');
    const applicableBonusPercent = settings.depositBonusEnabled
      ? isFirstDepositEligible
        ? settings.firstDepositBonusPercent
        : settings.reloadDepositBonusPercent
      : 0;
    const estimatedBonusCredits =
      applicableBonusPercent > 0
        ? Math.min(
            settings.depositBonusMaxCredits,
            Math.round(pixAmount * 100 * (applicableBonusPercent / 100))
          )
        : 0;

    return (
      <div className="space-y-6">
        <div className="rounded-2xl bg-gradient-to-br from-[#161D2F] via-[#0F131C] to-[#090B10] border border-amber-500/25 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 flex-1">
            <div className="text-xs font-semibold text-amber-400">
              Carteira Virtual · Saldo &amp; Rollover Operacional
            </div>
            <div className="text-3xl sm:text-4xl font-mono font-bold text-white tabular-nums">
              {wallet.balance.toLocaleString('pt-BR')} CR
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 font-mono tabular-nums">
              <span>Total ganho: {wallet.totalEarned.toLocaleString('pt-BR')} CR</span>
              <span aria-hidden="true">·</span>
              <span>Volume jogado: {wallet.totalWagered.toLocaleString('pt-BR')} CR</span>
            </div>

            {settings.rolloverEnabled && rolloverTarget > 0 && (
              <div className="pt-2 max-w-md space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-blue-300">
                    Rollover ({settings.rolloverMultiplier}x): {rolloverProgress.toLocaleString('pt-BR')} /{' '}
                    {rolloverTarget.toLocaleString('pt-BR')} CR
                  </span>
                  <span className={rolloverPct >= 100 ? 'text-emerald-400 font-bold' : 'text-amber-400'}>
                    {rolloverPct >= 100
                      ? 'Concluído'
                      : `Faltam ${rolloverRemaining.toLocaleString('pt-BR')} CR`}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#090B10] border border-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      rolloverPct >= 100
                        ? 'bg-emerald-500'
                        : 'bg-gradient-to-r from-blue-500 to-amber-400'
                    }`}
                    style={{ width: `${rolloverPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              disabled={busyReload}
              onClick={handleDailyReload}
              className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Gift className="w-4 h-4" />
              Resgatar +{dailyReloadAmount.toLocaleString('pt-BR')} CR Diários
            </button>
          </div>
        </div>

        {reloadMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {reloadMsg}
          </div>
        )}
        {reloadErr && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
            {reloadErr}
          </div>
        )}

        {/* Recarga via Gateways PIX configurados pelo Admin */}
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Landmark className="w-4 h-4 text-amber-400" />
                Gateways PIX Integrados
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Provedores ativados pelo administrador no painel central (R$ 1,00 = 100 CR).
              </p>
            </div>
            {activeGateways.length > 0 && (
              <span className="text-xs font-mono text-emerald-400">
                {activeGateways.length} gateway(s) ativo(s)
              </span>
            )}
          </div>

          {activeGateways.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#090B10] border border-white/10 text-xs text-slate-400">
              Nenhum gateway PIX está ativo no momento. Utilize a Recarga Diária Gratuita acima ou peça ao administrador para ativar um provedor em <span className="text-amber-400 font-semibold">Admin → Gateways PIX</span>.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1.5">
                    Escolha o Gateway de Pagamento
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {activeGateways.map((gw) => (
                      <button
                        key={gw.id}
                        type="button"
                        onClick={() => setSelectedGateway(gw.id)}
                        className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold flex flex-col items-start justify-center transition-colors ${
                          selectedGateway === gw.id
                            ? 'bg-blue-600/20 border-blue-500 text-white'
                            : 'bg-[#090B10] border-white/10 text-slate-300 hover:border-amber-500/40'
                        }`}
                      >
                        <span>{gw.name}</span>
                        <span className="text-[10px] font-normal text-slate-400">
                          {gw.environment === 'production' ? 'Produção' : 'Sandbox'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1.5">
                    Valor da Recarga (R$)
                  </label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {[20, 50, 100, 250].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPixAmount(preset)}
                        className={`min-h-[36px] px-3 rounded-lg font-mono text-xs font-bold border ${
                          pixAmount === preset
                            ? 'bg-amber-500 text-black border-amber-400'
                            : 'bg-[#090B10] text-slate-300 border-white/10'
                        }`}
                      >
                        R$ {preset}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      step="1"
                      value={pixAmount}
                      onChange={(e) => setPixAmount(Number(e.target.value))}
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-white tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={pixBusy || !selectedGateway}
                      onClick={async () => {
                        if (!selectedGateway) return;
                        setPixBusy(true);
                        setPixErr('');
                        setPixMsg('');
                        trackMetaEvent('InitiateCheckout', {
                          value: pixAmount,
                          currency: 'BRL',
                        });
                        try {
                          const order = await createPixOrder({
                            gatewayId: selectedGateway,
                            amount: pixAmount,
                          });
                          setCurrentPixOrder(order);
                          setPixMsg(
                            `Cobrança ${order.orderUid} gerada via ${order.gatewayName}.`
                          );
                          await refreshPixOverview();
                        } catch (err: any) {
                          setPixErr(err?.message || 'Erro ao gerar PIX.');
                        } finally {
                          setPixBusy(false);
                        }
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs flex items-center gap-2 disabled:opacity-50 shrink-0"
                    >
                      <QrCode className="w-4 h-4" />
                      {pixBusy ? 'Gerando...' : 'Gerar PIX'}
                    </button>
                  </div>
                  {settings.depositBonusEnabled && applicableBonusPercent > 0 && (
                    <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {isFirstDepositEligible
                          ? `Bônus 1º Depósito (+${applicableBonusPercent}%)`
                          : `Bônus Recarga (+${applicableBonusPercent}%)`}
                        {settings.rolloverEnabled ? ` · Rollover ${settings.rolloverMultiplier}x` : ''}
                      </span>
                      <span className="font-mono font-bold">
                        +{estimatedBonusCredits.toLocaleString('pt-BR')} CR Bônus
                      </span>
                    </div>
                  )}
                </div>

                {pixMsg && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                    {pixMsg}
                  </div>
                )}
                {pixErr && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                    {pixErr}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6">
                {currentPixOrder ? (
                  <div className="p-4 rounded-xl bg-[#090B10] border border-amber-500/30 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">
                        {currentPixOrder.gatewayName} · {currentPixOrder.orderUid}
                      </span>
                      <span className="font-mono text-amber-400 tabular-nums">
                        R$ {currentPixOrder.amount.toFixed(2)} (+
                        {currentPixOrder.creditsAmount.toLocaleString('pt-BR')} CR)
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {currentPixOrder.pixQrBase64 ? (
                        <img
                          src={`data:image/png;base64,${currentPixOrder.pixQrBase64}`}
                          alt="QR Code PIX"
                          className="w-28 h-28 rounded-xl bg-white p-1.5"
                        />
                      ) : (
                        <QrCodeSvg value={currentPixOrder.pixCopyPaste || currentPixOrder.orderUid} size={112} />
                      )}
                      <div className="flex-1 min-w-0 space-y-2 w-full">
                        <div className="text-[11px] text-slate-400">PIX Copia e Cola</div>
                        <div className="p-2.5 rounded-lg bg-[#0F131C] border border-white/10 font-mono text-[11px] text-slate-200 break-all max-h-20 overflow-y-auto">
                          {currentPixOrder.pixCopyPaste}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(currentPixOrder.pixCopyPaste);
                              setPixMsg('Código PIX Copia e Cola copiado.');
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-blue-600/20 text-blue-300 text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Copiar Código
                          </button>

                          {currentPixOrder.environment === 'sandbox' &&
                            currentPixOrder.status === 'pending' && (
                              <button
                                type="button"
                                disabled={pixBusy}
                                onClick={async () => {
                                  setPixBusy(true);
                                  try {
                                    const nextWallet = await simulateSandboxPixPaid(
                                      currentPixOrder.orderUid
                                    );
                                    if (nextWallet) {
                                      onWalletUpdate(nextWallet);
                                    }
                                    trackMetaEvent('Purchase', {
                                      value: currentPixOrder.amount,
                                      currency: 'BRL',
                                    });
                                    setCurrentPixOrder({
                                      ...currentPixOrder,
                                      status: 'paid',
                                    });
                                    setPixMsg(
                                      `Pagamento Sandbox confirmado! Créditos${
                                        estimatedBonusCredits > 0 ? ' + Bônus' : ''
                                      } aplicados à sua carteira.`
                                    );
                                    await refreshPixOverview();
                                  } catch (err: any) {
                                    setPixErr(
                                      err?.message || 'Falha ao confirmar sandbox.'
                                    );
                                  } finally {
                                    setPixBusy(false);
                                  }
                                }}
                                className="min-h-[36px] px-3 rounded-lg bg-emerald-500 text-black text-xs font-bold"
                              >
                                Simular Aprovação Sandbox
                              </button>
                            )}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full min-h-[160px] rounded-xl bg-[#090B10] border border-white/10 flex flex-col items-center justify-center p-5 text-center text-xs text-slate-400">
                    <QrCode className="w-8 h-8 text-slate-600 mb-2" />
                    Selecione um gateway ativo e clique em <strong className="text-white">Gerar PIX</strong> para visualizar o QR Code e o Copia e Cola.
                  </div>
                )}
              </div>
            </div>
          )}

          {pixOrders.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="text-xs font-semibold text-slate-300">
                Pedidos PIX Recentes
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {pixOrders.slice(0, 6).map((ord) => (
                  <div
                    key={ord.orderUid}
                    className="p-3 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">
                        {ord.gatewayName} · {ord.orderUid}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        R$ {ord.amount.toFixed(2)} → {ord.creditsAmount.toLocaleString('pt-BR')} CR
                        {ord.bonusCredits && ord.bonusCredits > 0
                          ? ` (+${ord.bonusCredits.toLocaleString('pt-BR')} CR bônus)`
                          : ''}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold text-[11px] shrink-0 ${
                        ord.status === 'paid'
                          ? 'text-emerald-400'
                          : ord.status === 'pending'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {ord.status === 'paid'
                        ? 'Pago'
                        : ord.status === 'pending'
                          ? 'Pendente'
                          : ord.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <h3 className="text-base font-bold text-white">Extrato de Movimentações Virtuais</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3 pr-4">Descrição</th>
                  <th className="py-3 pr-4">Tipo</th>
                  <th className="py-3 pr-4 text-right">Valor</th>
                  <th className="py-3 text-right">Saldo Após</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-xs text-slate-400">
                      Nenhuma movimentação registrada ainda.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx, idx) => (
                    <tr key={tx.id || idx} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 text-slate-200 text-xs sm:text-sm">{tx.description}</td>
                      <td className="py-3 pr-4 text-xs text-slate-400 font-mono">{tx.type}</td>
                      <td
                        className={`py-3 pr-4 text-right font-mono font-semibold tabular-nums ${
                          tx.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} CR
                      </td>
                      <td className="py-3 text-right font-mono text-slate-300 tabular-nums">
                        {tx.balanceAfter.toLocaleString('pt-BR')} CR
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Profile Form */}
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <UserIcon className="w-5 h-5 text-amber-400" />
              <h2 className="text-lg font-bold text-white">Perfil &amp; Verificação</h2>
            </div>
            <button
              onClick={onSignOut}
              className="min-h-[38px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={`w-4 h-4 ${user.emailVerified ? 'text-emerald-400' : 'text-amber-400'}`}
              />
              <span className="text-slate-300">
                {user.emailVerified ? 'E-mail verificado com segurança' : 'Verificação de e-mail pendente'}
              </span>
            </div>
            {!user.emailVerified && (
              <button
                onClick={handleResendVerification}
                className="text-blue-400 font-semibold hover:underline"
              >
                Reenviar link
              </button>
            )}
          </div>
          {verifMsg && <div className="text-xs text-blue-300">{verifMsg}</div>}

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Nome Completo</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Telefone</label>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#090B10] border border-white/5">
                <div className="text-slate-400">E-mail</div>
                <div className="text-white font-medium truncate mt-0.5">{user.email}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#090B10] border border-white/5">
                <div className="text-slate-400">Função · Código</div>
                <div className="text-amber-400 font-mono font-semibold mt-0.5">
                  {user.role} · {user.referralCode}
                </div>
              </div>
            </div>
            {profileMsg && (
              <div className="text-xs text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                {profileMsg}
              </div>
            )}
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm"
            >
              {savingProfile ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </form>
        </div>

        {/* Active Sessions Control */}
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <MonitorSmartphone className="w-5 h-5 text-blue-400" />
            <h2 className="text-lg font-bold text-white">Controle de Sessões</h2>
          </div>
          <div className="space-y-2.5">
            {sessions.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                Sessão atual ativa neste navegador.
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{s.deviceLabel}</div>
                    <div className="text-slate-400 truncate mt-0.5">{s.browserInfo}</div>
                  </div>
                  {s.isActive ? (
                    <button
                      onClick={async () => {
                        await revokeUserSession(user.uid, s.id);
                        setSessions((prev) =>
                          prev.map((item) => (item.id === s.id ? { ...item, isActive: false } : item))
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 font-semibold shrink-0"
                    >
                      Encerrar
                    </button>
                  ) : (
                    <span className="text-slate-500 shrink-0">Encerrada</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Activity & Game History */}
      <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Activity className="w-5 h-5 text-amber-400" />
          <h3 className="text-base font-bold text-white">Histórico de Partidas Demonstrativas</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-slate-400">
                <th className="py-3 pr-4">Jogo</th>
                <th className="py-3 pr-4">Resumo</th>
                <th className="py-3 pr-4 text-right">Valor Demo</th>
                <th className="py-3 pr-4 text-right">Mult.</th>
                <th className="py-3 text-right">Retorno</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {gameHistory.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                    <Gamepad2 className="w-6 h-6 mx-auto text-slate-600 mb-1" />
                    Nenhuma partida registrada ainda. Escolha um jogo no lobby para começar!
                  </td>
                </tr>
              ) : (
                gameHistory.map((g, i) => (
                  <tr key={g.id || i} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-semibold text-white">{g.gameTitle}</td>
                    <td className="py-3 pr-4 text-xs text-slate-400">{g.summary}</td>
                    <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                      {g.betAmount} CR
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-blue-400 tabular-nums">
                      {g.multiplier.toFixed(2)}x
                    </td>
                    <td
                      className={`py-3 text-right font-mono font-semibold tabular-nums ${
                        g.winAmount > 0 ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {g.winAmount} CR
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
