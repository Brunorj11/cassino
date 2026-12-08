import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  checkAdminBootstrapStatus,
  claimInitialSuperAdmin,
  loginAccount,
  registerAccount,
  requestPasswordReset,
} from '../services/platformService';
import type { UserProfile, VirtualWallet } from '../types/platform';
import { trackMetaEvent } from '../utils/metaPixel';

interface AuthModalProps {
  open: boolean;
  initialMode: 'login' | 'register' | 'reset';
  initialRefCode?: string;
  onClose: () => void;
  onAuthenticated: (result: { profile: UserProfile; wallet: VirtualWallet }) => void;
}

export function AuthModal({
  open,
  initialMode,
  initialRefCode = '',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset' | 'admin_setup'>(initialMode);
  const [adminClaimed, setAdminClaimed] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [refCode, setRefCode] = useState(initialRefCode);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
    setInfoMsg('');
    if (open) {
      checkAdminBootstrapStatus()
        .then((claimed) => setAdminClaimed(claimed))
        .catch(() => setAdminClaimed(true));
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (initialRefCode) setRefCode(initialRefCode);
  }, [initialRefCode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Informe um endereço de e-mail válido.');
      return;
    }

    if (mode === 'reset') {
      setLoading(true);
      try {
        const msg = await requestPasswordReset(cleanEmail);
        setInfoMsg(msg);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Não foi possível solicitar a recuperação de senha.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if ((mode === 'register' || mode === 'admin_setup') && displayName.trim().length < 2) {
      setErrorMsg('Informe seu nome completo.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'admin_setup') {
        if (password.length < 8) {
          setErrorMsg('A senha do Administrador Master deve ter pelo menos 8 caracteres.');
          setLoading(false);
          return;
        }
        const res = await claimInitialSuperAdmin({
          displayName: displayName.trim(),
          email: cleanEmail,
          password,
        });
        onAuthenticated(res);
        onClose();
      } else if (mode === 'register') {
        const res = await registerAccount({
          displayName: displayName.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          password,
          referredByCode: refCode.trim() || initialRefCode,
        });
        trackMetaEvent('CompleteRegistration', { content_name: 'AurumPlay Account' });
        onAuthenticated(res);
        onClose();
      } else {
        const res = await loginAccount({
          email: cleanEmail,
          password,
        });
        onAuthenticated(res);
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível concluir a autenticação na API PHP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#0F131C] border border-amber-500/25 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#141926]">
          <h2 className="text-lg font-bold text-white">
            {mode === 'login'
              ? 'Entrar na AurumPlay'
              : mode === 'register'
                ? 'Criar Conta Demo'
                : mode === 'admin_setup'
                  ? 'Configurar Administrador Master'
                  : 'Recuperar Senha'}
          </h2>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {mode !== 'reset' && mode !== 'admin_setup' && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#090B10] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                }}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'login' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                }}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-amber-500 text-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Cadastro
              </button>
            </div>
          )}

          {!adminClaimed && mode !== 'admin_setup' && (
            <button
              type="button"
              onClick={() => {
                setMode('admin_setup');
                setErrorMsg('');
              }}
              className="w-full p-3 rounded-xl bg-blue-600/15 border border-blue-500/30 text-xs text-blue-200 flex items-center justify-between hover:bg-blue-600/25 transition-colors"
            >
              <span className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="w-4 h-4 text-blue-400" />
                Primeiro acesso: Configurar Administrador Master
              </span>
              <span className="text-amber-400 font-bold">Configurar</span>
            </button>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {(mode === 'register' || mode === 'admin_setup') && (
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  placeholder={mode === 'admin_setup' ? 'Nome do Administrador' : 'Nome completo'}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            )}

            {mode === 'register' && (
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="tel"
                  placeholder="Telefone / WhatsApp (opcional)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            )}

            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                placeholder="Seu e-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {mode !== 'reset' && (
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  placeholder={
                    mode === 'admin_setup'
                      ? 'Senha Master (mínimo 8 caracteres)'
                      : 'Senha (mínimo 6 caracteres)'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            )}

            {mode === 'register' && (
              <input
                type="text"
                placeholder="Código de indicação / agente (opcional)"
                value={refCode}
                onChange={(e) => setRefCode(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm font-mono text-amber-300 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-105 text-black font-bold text-sm transition-all disabled:opacity-50"
            >
              {loading
                ? 'Processando...'
                : mode === 'login'
                  ? 'Entrar na Conta'
                  : mode === 'register'
                    ? 'Criar Conta & Receber 10.000 CR'
                    : mode === 'admin_setup'
                      ? 'Criar Administrador Master'
                      : 'Solicitar Recuperação'}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => setMode('reset')}
                className="text-blue-400 hover:underline"
              >
                Esqueci minha senha
              </button>
            ) : mode === 'reset' || mode === 'admin_setup' ? (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-blue-400 hover:underline"
              >
                Voltar para o login
              </button>
            ) : (
              <span>100% gratuito · Sem dinheiro real</span>
            )}
            <span>API PHP + MySQL PDO</span>
          </div>
        </div>
      </div>
    </div>
  );
}
