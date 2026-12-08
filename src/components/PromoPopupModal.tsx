import { useState } from 'react';
import { BellRing, Gift, Sparkles, X } from 'lucide-react';
import type { PromoPopup } from '../types/platform';

interface PromoPopupModalProps {
  popup: PromoPopup | null;
  onClose: (suppressToday: boolean) => void;
  onAction: (popup: PromoPopup) => void;
}

export function PromoPopupModal({ popup, onClose, onAction }: PromoPopupModalProps) {
  const [suppressToday, setSuppressToday] = useState(false);

  if (!popup) return null;

  const isNotice = popup.popupType === 'notice';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={popup.title}
    >
      <div className="relative w-full max-w-md rounded-2xl bg-[#111622] border border-amber-500/35 shadow-2xl overflow-hidden">
        {/* Top close button */}
        <button
          onClick={() => onClose(suppressToday)}
          aria-label="Fechar aviso"
          className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/65 border border-white/15 text-white flex items-center justify-center hover:border-amber-400 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Uploaded / URL Promo Image */}
        {popup.imageUrl ? (
          <div className="relative h-48 sm:h-56 w-full bg-[#090B10] overflow-hidden">
            <img
              src={popup.imageUrl}
              alt={popup.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111622] via-transparent to-black/30" />
            <div className="absolute bottom-3 left-4 flex items-center gap-1.5 text-xs font-bold text-amber-300">
              {isNotice ? <BellRing className="w-4 h-4" /> : <Gift className="w-4 h-4" />}
              <span>{isNotice ? 'Comunicado Oficial' : 'Promoção em Destaque'}</span>
            </div>
          </div>
        ) : (
          <div className="bg-gradient-to-r from-amber-500/20 via-rose-500/15 to-amber-500/10 border-b border-white/10 px-5 pt-5 pb-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-black flex items-center justify-center shrink-0">
              {isNotice ? <BellRing className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {isNotice ? 'Aviso da Plataforma' : 'Oferta Especial'}
              </div>
              {popup.subtitle && (
                <div className="text-xs text-slate-300">{popup.subtitle}</div>
              )}
            </div>
          </div>
        )}

        {/* Content */}
        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            {popup.imageUrl && popup.subtitle && (
              <div className="text-xs font-semibold text-amber-400">{popup.subtitle}</div>
            )}
            <h3 className="text-lg sm:text-xl font-bold text-white leading-snug">
              {popup.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">
              {popup.message}
            </p>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={suppressToday}
              onChange={(e) => setSuppressToday(e.target.checked)}
              className="rounded border-white/20 bg-[#090B10] text-amber-500 focus:ring-amber-500"
            />
            <span>Não exibir este aviso novamente hoje</span>
          </label>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              onClick={() => onClose(suppressToday)}
              className="min-h-[44px] px-4 rounded-xl bg-[#090B10] border border-white/15 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Fechar
            </button>
            <button
              onClick={() => onAction(popup)}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-sm font-bold hover:brightness-105 transition-all"
            >
              {popup.ctaLabel || 'Aproveitar Agora'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
