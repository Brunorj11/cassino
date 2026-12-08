import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, MessageSquarePlus, X } from 'lucide-react';
import { createSupportTicket, fetchUserTickets } from '../services/platformService';
import type { SupportTicket, UserProfile } from '../types/platform';

interface SupportModalProps {
  open: boolean;
  user: UserProfile | null;
  supportEmail: string;
  onClose: () => void;
  onRequestAuth: () => void;
}

const FAQS = [
  {
    q: 'Os créditos da plataforma têm valor monetário?',
    a: 'Não. A AurumPlay opera exclusivamente em modo demonstrativo com créditos virtuais gratuitos, sem depósitos, saques ou apostas com dinheiro real.',
  },
  {
    q: 'Como funciona a recarga diária de créditos demo?',
    a: 'Usuários autenticados podem solicitar uma recarga gratuita de créditos virtuais na aba Carteira uma vez a cada 24 horas.',
  },
  {
    q: 'Como rastrear indicados e subagentes?',
    a: 'Acesse o Centro de Agentes, copie seu link exclusivo com ?ref=SEUCODIGO e compartilhe. Todas as visitas e cadastros vinculados aparecem em tempo real.',
  },
];

export function SupportModal({
  open,
  user,
  supportEmail,
  onClose,
  onRequestAuth,
}: SupportModalProps) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [sending, setSending] = useState(false);
  const [sentOk, setSentOk] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    fetchUserTickets(user.uid)
      .then(setTickets)
      .catch(() => {});
  }, [open, user]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequestAuth();
      return;
    }
    if (subject.trim().length < 2 || message.trim().length < 5) return;
    setSending(true);
    try {
      await createSupportTicket(user.uid, user.email, subject, message);
      setSubject('');
      setMessage('');
      setSentOk(true);
      const updated = await fetchUserTickets(user.uid);
      setTickets(updated);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#0F131C] border border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#141926]">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-white">Atendimento e Suporte</h2>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center"
            aria-label="Fechar suporte"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-amber-400">Perguntas Frequentes</h3>
            {FAQS.map((item, idx) => (
              <div key={idx} className="p-3.5 rounded-xl bg-[#141926] border border-white/10">
                <div className="text-sm font-semibold text-white">{item.q}</div>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>

          <div className="border-t border-white/10 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <MessageSquarePlus className="w-4 h-4 text-blue-400" />
                Abrir Chamado de Suporte
              </h3>
              <span className="text-xs text-slate-400">{supportEmail}</span>
            </div>

            {sentOk && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Chamado registrado com sucesso! Nossa equipe responderá em breve.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Assunto do atendimento"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <textarea
                required
                rows={3}
                placeholder="Descreva sua dúvida sobre jogos demo, conta ou painel de agentes..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full p-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending}
                className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {user ? (sending ? 'Enviando...' : 'Enviar Chamado') : 'Entrar para Enviar Chamado'}
              </button>
            </form>
          </div>

          {tickets.length > 0 && (
            <div className="border-t border-white/10 pt-4 space-y-2">
              <h4 className="text-xs font-semibold text-slate-400">Seus Chamados Recentes</h4>
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="p-3 rounded-xl bg-[#141926] border border-white/10 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{t.subject}</div>
                    <div className="text-slate-400 mt-0.5 line-clamp-1">{t.message}</div>
                  </div>
                  <span
                    className={
                      t.status === 'resolved' ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'
                    }
                  >
                    {t.status === 'resolved' ? 'Resolvido' : 'Aberto'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
