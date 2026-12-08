import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  adminDeleteBanner,
  adminDeletePopup,
  adminPublishNotification,
  adminSaveBanner,
  adminSavePopup,
  adminUploadBannerImage,
} from '../services/platformService';
import type {
  LobbyBanner,
  PlatformNotification,
  PopupDisplayTrigger,
  PromoPopup,
} from '../types/platform';

interface AdminBannersPopupsTabProps {
  actor: { uid: string; email: string };
  banners: LobbyBanner[];
  popups: PromoPopup[];
  notifications: PlatformNotification[];
  onRefresh: () => Promise<void>;
  onCatalogRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const TRIGGER_LABELS: Record<PopupDisplayTrigger, string> = {
  on_enter: 'Ao entrar no site (1x por sessão)',
  once_per_day: '1 vez por dia por usuário',
  after_login: 'Logo após fazer login',
  every_visit: 'Sempre que abrir a plataforma',
};

const EMPTY_POPUP_DRAFT: PromoPopup = {
  id: '',
  title: '',
  subtitle: '',
  message: '',
  imageUrl: '',
  popupType: 'promo_banner',
  ctaLabel: 'Aproveitar Promoção',
  targetView: 'promo',
  displayTrigger: 'once_per_day',
  delaySeconds: 1,
  targetAudience: 'all',
  startsAt: '',
  endsAt: '',
  isActive: true,
  priorityOrder: 1,
};

const EMPTY_BANNER_DRAFT: LobbyBanner = {
  id: '',
  title: '',
  subtitle: '',
  ctaLabel: 'Explorar Agora',
  targetView: 'games',
  imageUrl: '/src/assets/images/hero_imperial_vault_1796427673914.jpg',
  isActive: true,
  sortOrder: 1,
};

function toDatetimeLocal(val?: string | null): string {
  if (!val) return '';
  return val.replace(' ', 'T').slice(0, 16);
}

export function AdminBannersPopupsTab({
  actor,
  banners,
  popups,
  notifications,
  onRefresh,
  onCatalogRefresh,
  onNotify,
}: AdminBannersPopupsTabProps) {
  // Popup Builder State
  const [popupDraft, setPopupDraft] = useState<PromoPopup>(EMPTY_POPUP_DRAFT);
  const [savingPopup, setSavingPopup] = useState(false);
  const [uploadingPopupImg, setUploadingPopupImg] = useState(false);

  // Banner Builder State
  const [bannerDraft, setBannerDraft] = useState<LobbyBanner>({
    ...EMPTY_BANNER_DRAFT,
    sortOrder: banners.length + 1,
  });
  const [savingBanner, setSavingBanner] = useState(false);
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);

  // Notification State
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [notifCat, setNotifCat] = useState<'promo' | 'system' | 'agency'>('promo');

  const handleUploadImage = async (
    file: File | undefined,
    target: 'popup' | 'banner'
  ) => {
    if (!file) return;
    if (target === 'popup') setUploadingPopupImg(true);
    else setUploadingBannerImg(true);

    try {
      const res = await adminUploadBannerImage(file);
      if (target === 'popup') {
        setPopupDraft((prev) => ({ ...prev, imageUrl: res.url }));
      } else {
        setBannerDraft((prev) => ({ ...prev, imageUrl: res.url }));
      }
      onNotify('Imagem enviada com sucesso para /uploads/banners/.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar imagem.');
    } finally {
      setUploadingPopupImg(false);
      setUploadingBannerImg(false);
    }
  };

  const handleSavePopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!popupDraft.title.trim()) {
      onNotify('Informe o título do popup.');
      return;
    }
    setSavingPopup(true);
    try {
      await adminSavePopup({
        ...popupDraft,
        id: popupDraft.id || `pop_${Date.now()}`,
        startsAt: popupDraft.startsAt ? popupDraft.startsAt : null,
        endsAt: popupDraft.endsAt ? popupDraft.endsAt : null,
      });
      setPopupDraft({ ...EMPTY_POPUP_DRAFT, priorityOrder: popups.length + 1 });
      await onRefresh();
      await onCatalogRefresh();
      onNotify('Popup de aviso/promoção salvo e ativo na plataforma.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar popup.');
    } finally {
      setSavingPopup(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerDraft.title.trim()) {
      onNotify('Informe o título do banner.');
      return;
    }
    setSavingBanner(true);
    try {
      await adminSaveBanner(actor, {
        ...bannerDraft,
        id: bannerDraft.id || `ban_${Date.now()}`,
        subtitle: bannerDraft.subtitle.trim() || 'Campanha ativa na plataforma',
        ctaLabel: bannerDraft.ctaLabel.trim() || 'Explorar Agora',
      });
      setBannerDraft({ ...EMPTY_BANNER_DRAFT, sortOrder: banners.length + 2 });
      await onRefresh();
      await onCatalogRefresh();
      onNotify('Banner do lobby salvo com sucesso.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar banner.');
    } finally {
      setSavingBanner(false);
    }
  };

  const handlePublishNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMsg.trim()) return;
    await adminPublishNotification(actor, {
      title: notifTitle,
      message: notifMsg,
      category: notifCat,
    });
    setNotifTitle('');
    setNotifMsg('');
    await onRefresh();
    await onCatalogRefresh();
    onNotify('Notificação global enviada para o lobby.');
  };

  return (
    <div className="space-y-6">
      {/* 1. FORMULÁRIO COMPLETO DE POPUPS (AVISOS & BANNERS PROMOCIONAIS COM REGRAS DE EXIBIÇÃO) */}
      <div className="rounded-2xl bg-[#0F131C] border border-amber-500/25 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
              <BellRing className="w-4 h-4" />
              Popups Automáticos Chineses · Regras de Entrada e Login
            </div>
            <h2 className="text-lg font-bold text-white">
              Subir Popup de Aviso ou Banner de Promoção
            </h2>
            <p className="text-xs text-slate-400">
              Configure a imagem, mensagem, botão de destino e exatamente quando o popup abre para o cliente na plataforma.
            </p>
          </div>
          {popupDraft.id && (
            <button
              type="button"
              onClick={() => setPopupDraft(EMPTY_POPUP_DRAFT)}
              className="text-xs font-semibold text-slate-300 underline self-start sm:self-auto"
            >
              Cancelar edição e criar novo
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleSavePopup} className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Tipo do Popup</label>
                <select
                  value={popupDraft.popupType}
                  onChange={(e) =>
                    setPopupDraft({
                      ...popupDraft,
                      popupType: e.target.value as PromoPopup['popupType'],
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                >
                  <option value="promo_banner">Banner de Promoção (Destaque)</option>
                  <option value="notice">Aviso / Comunicado Oficial</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Quando Exibir na Plataforma
                </label>
                <select
                  value={popupDraft.displayTrigger}
                  onChange={(e) =>
                    setPopupDraft({
                      ...popupDraft,
                      displayTrigger: e.target.value as PopupDisplayTrigger,
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-amber-500/30 text-xs font-semibold text-amber-300"
                >
                  <option value="on_enter">Ao entrar no site (1x por sessão)</option>
                  <option value="once_per_day">1x por dia ao abrir plataforma</option>
                  <option value="after_login">Logo após o cliente fazer login</option>
                  <option value="every_visit">Sempre que abrir a plataforma</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Título do Popup</label>
                <input
                  type="text"
                  placeholder="Ex: Super Bônus + Roleta R$ 100"
                  value={popupDraft.title}
                  onChange={(e) => setPopupDraft({ ...popupDraft, title: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Subtítulo (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ex: Campanha Oficial"
                  value={popupDraft.subtitle || ''}
                  onChange={(e) => setPopupDraft({ ...popupDraft, subtitle: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Mensagem / Descrição</label>
              <textarea
                rows={2}
                placeholder="Explique o aviso ou promoção..."
                value={popupDraft.message}
                onChange={(e) => setPopupDraft({ ...popupDraft, message: e.target.value })}
                className="w-full p-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
              />
            </div>

            {/* Image Upload + URL */}
            <div className="p-3 rounded-xl bg-[#090B10] border border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Imagem / Arte do Popup
                </span>
                <label className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingPopupImg ? 'Enviando...' : 'Fazer Upload de Imagem'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    disabled={uploadingPopupImg}
                    onChange={(e) => handleUploadImage(e.target.files?.[0], 'popup')}
                  />
                </label>
              </div>
              <input
                type="text"
                placeholder="Ou cole a URL da imagem (/uploads/banners/... ou https://...)"
                value={popupDraft.imageUrl || ''}
                onChange={(e) => setPopupDraft({ ...popupDraft, imageUrl: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0F131C] border border-white/10 text-xs font-mono text-slate-200"
              />
              {popupDraft.imageUrl && (
                <div className="h-28 rounded-lg overflow-hidden border border-white/10 bg-black">
                  <img
                    src={popupDraft.imageUrl}
                    alt="Prévia do popup"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Botão CTA</label>
                <input
                  type="text"
                  value={popupDraft.ctaLabel}
                  onChange={(e) => setPopupDraft({ ...popupDraft, ctaLabel: e.target.value })}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Abrir Ao Clicar</label>
                <select
                  value={popupDraft.targetView}
                  onChange={(e) =>
                    setPopupDraft({
                      ...popupDraft,
                      targetView: e.target.value as PromoPopup['targetView'],
                    })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                >
                  <option value="roulette">Roleta de Convite</option>
                  <option value="promo">Central de Promoções</option>
                  <option value="wallet">Carteira / Depósito PIX</option>
                  <option value="agency">Painel de Agentes</option>
                  <option value="games">Catálogo de Jogos</option>
                  <option value="lobby">Lobby Principal</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Público</label>
                <select
                  value={popupDraft.targetAudience}
                  onChange={(e) =>
                    setPopupDraft({
                      ...popupDraft,
                      targetAudience: e.target.value as PromoPopup['targetAudience'],
                    })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                >
                  <option value="all">Todos</option>
                  <option value="guests">Apenas Visitantes</option>
                  <option value="logged_in">Apenas Logados</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Delay (seg)</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={popupDraft.delaySeconds}
                  onChange={(e) =>
                    setPopupDraft({ ...popupDraft, delaySeconds: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Início (Opcional)</label>
                <input
                  type="datetime-local"
                  value={toDatetimeLocal(popupDraft.startsAt)}
                  onChange={(e) => setPopupDraft({ ...popupDraft, startsAt: e.target.value })}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Término (Opcional)</label>
                <input
                  type="datetime-local"
                  value={toDatetimeLocal(popupDraft.endsAt)}
                  onChange={(e) => setPopupDraft({ ...popupDraft, endsAt: e.target.value })}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Prioridade</label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={popupDraft.priorityOrder}
                  onChange={(e) =>
                    setPopupDraft({ ...popupDraft, priorityOrder: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.isActive}
                  onChange={(e) => setPopupDraft({ ...popupDraft, isActive: e.target.checked })}
                  className="accent-emerald-500 w-4 h-4"
                />
                Popup ativo para exibição automática
              </label>
              <button
                type="submit"
                disabled={savingPopup}
                className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs flex items-center gap-2 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {savingPopup
                  ? 'Salvando...'
                  : popupDraft.id
                    ? 'Atualizar Popup'
                    : 'Publicar Popup'}
              </button>
            </div>
          </form>

          {/* Popups Configurados */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="text-xs font-bold text-slate-300">
              Popups Configurados ({popups.length})
            </div>
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {popups.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#090B10] border border-white/10 text-center text-xs text-slate-400">
                  Nenhum popup cadastrado ainda.
                </div>
              ) : (
                popups.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-[#090B10] border border-white/10 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start gap-3">
                      {p.imageUrl && (
                        <img
                          src={p.imageUrl}
                          alt={p.title}
                          className="w-16 h-12 rounded-lg object-cover border border-white/10 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">{p.title}</span>
                          <span
                            className={`text-[10px] font-bold shrink-0 ${
                              p.isActive ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          >
                            {p.isActive ? 'Ativo' : 'Pausado'}
                          </span>
                        </div>
                        <div className="text-[11px] text-amber-300 mt-0.5">
                          {TRIGGER_LABELS[p.displayTrigger]} · {p.delaySeconds}s
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          Público: {p.targetAudience} · Ação: {p.targetView}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-white/5 pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminSavePopup({ ...p, isActive: !p.isActive });
                          await onRefresh();
                          await onCatalogRefresh();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 font-semibold"
                      >
                        {p.isActive ? 'Ocultar' : 'Ativar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPopupDraft(p)}
                        className="px-2.5 py-1 rounded-lg bg-blue-600/20 text-blue-300 font-semibold inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeletePopup(p.id);
                          await onRefresh();
                          await onCatalogRefresh();
                          onNotify('Popup removido.');
                        }}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                        aria-label="Excluir popup"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. BANNERS DO LOBBY (COM UPLOAD) & COMUNICADOS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-amber-400" />
              Banners Carrossel do Lobby (Upload)
            </h3>
            {bannerDraft.id && (
              <button
                type="button"
                onClick={() =>
                  setBannerDraft({ ...EMPTY_BANNER_DRAFT, sortOrder: banners.length + 1 })
                }
                className="text-xs text-slate-300 underline"
              >
                Novo banner
              </button>
            )}
          </div>

          <form onSubmit={handleSaveBanner} className="space-y-2.5">
            <input
              type="text"
              placeholder="Título do banner"
              value={bannerDraft.title}
              onChange={(e) => setBannerDraft({ ...bannerDraft, title: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Subtítulo promocional"
              value={bannerDraft.subtitle}
              onChange={(e) => setBannerDraft({ ...bannerDraft, subtitle: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
            />

            <div className="p-3 rounded-xl bg-[#090B10] border border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-300 font-semibold">Imagem do Banner</span>
                <label className="min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingBannerImg ? 'Enviando...' : 'Upload Banner'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    disabled={uploadingBannerImg}
                    onChange={(e) => handleUploadImage(e.target.files?.[0], 'banner')}
                  />
                </label>
              </div>
              <input
                type="text"
                placeholder="URL da imagem do banner"
                value={bannerDraft.imageUrl}
                onChange={(e) => setBannerDraft({ ...bannerDraft, imageUrl: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0F131C] border border-white/10 text-xs font-mono text-slate-200"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Texto botão"
                value={bannerDraft.ctaLabel}
                onChange={(e) => setBannerDraft({ ...bannerDraft, ctaLabel: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
              />
              <select
                value={bannerDraft.targetView}
                onChange={(e) =>
                  setBannerDraft({
                    ...bannerDraft,
                    targetView: e.target.value as LobbyBanner['targetView'],
                  })
                }
                className="min-h-[40px] px-2.5 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
              >
                <option value="games">Catálogo Jogos</option>
                <option value="promo">Aba Promoção</option>
                <option value="agency">Centro Agentes</option>
                <option value="wallet">Carteira PIX</option>
                <option value="ranking">Ranking</option>
                <option value="lobby">Lobby</option>
              </select>
              <button
                type="submit"
                disabled={savingBanner}
                className="min-h-[40px] px-4 rounded-xl bg-amber-500 text-black font-bold text-xs disabled:opacity-50"
              >
                {savingBanner ? 'Salvando...' : bannerDraft.id ? 'Atualizar' : 'Salvar Banner'}
              </button>
            </div>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {banners.map((b) => (
              <div
                key={b.id}
                className="p-2.5 rounded-xl bg-[#090B10] border border-white/10 flex items-center justify-between text-xs gap-2.5"
              >
                <img
                  src={b.imageUrl}
                  alt={b.title}
                  className="w-14 h-10 rounded-lg object-cover border border-white/10 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-white truncate">{b.title}</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {b.ctaLabel} → {b.targetView}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setBannerDraft(b)}
                    className="px-2 py-1 rounded-lg bg-blue-600/20 text-blue-300 font-semibold"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSaveBanner(actor, { ...b, isActive: !b.isActive });
                      await onRefresh();
                      await onCatalogRefresh();
                    }}
                    className={`px-2 py-1 rounded-lg font-semibold ${
                      b.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {b.isActive ? 'Ativo' : 'Oculto'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteBanner(b.id);
                      await onRefresh();
                      await onCatalogRefresh();
                      onNotify('Banner removido.');
                    }}
                    className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                    aria-label="Excluir banner"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Comunicados Globais */}
        <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-400" />
            Comunicados na Área de Novidades
          </h3>
          <form onSubmit={handlePublishNotification} className="space-y-2.5">
            <input
              type="text"
              placeholder="Título do comunicado"
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
            />
            <textarea
              rows={2}
              placeholder="Mensagem para todos os usuários no Lobby..."
              value={notifMsg}
              onChange={(e) => setNotifMsg(e.target.value)}
              className="w-full p-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-white"
            />
            <div className="flex gap-2">
              <select
                value={notifCat}
                onChange={(e) => setNotifCat(e.target.value as typeof notifCat)}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-xs text-white"
              >
                <option value="promo">Promoção</option>
                <option value="system">Sistema</option>
                <option value="agency">Agentes</option>
              </select>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-blue-600 text-white font-bold text-xs"
              >
                Publicar Comunicado
              </button>
            </div>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {notifications.map((n, i) => (
              <div key={n.id || i} className="p-3 rounded-xl bg-[#090B10] border border-white/10 text-xs">
                <div className="font-semibold text-white">{n.title}</div>
                <div className="text-slate-400 mt-0.5">{n.message}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
