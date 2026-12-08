import { useState } from 'react';
import { Check, Palette, Sparkles } from 'lucide-react';
import { applyPlatformTheme, PLATFORM_THEMES } from '../data/themes';
import { adminSaveTheme } from '../services/platformService';

interface AdminThemesTabProps {
  activeThemeId: string;
  onThemeSaved: (themeId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AdminThemesTab({
  activeThemeId,
  onThemeSaved,
  onNotify,
}: AdminThemesTabProps) {
  const [savingId, setSavingId] = useState<string | null>(null);

  const handleSelectTheme = async (themeId: string, themeName: string) => {
    setSavingId(themeId);
    try {
      const saved = await adminSaveTheme(themeId);
      applyPlatformTheme(saved);
      await onThemeSaved(saved);
      onNotify(`Tema "${themeName}" aplicado em tempo real para toda a plataforma.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao aplicar tema.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#0F131C] border border-amber-500/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
            <Palette className="w-4 h-4" />
            Personalização Visual · 12 Temas Chineses &amp; VIP
          </div>
          <h2 className="text-lg font-bold text-white">
            Escolha o Tema Ativo da Plataforma
          </h2>
          <p className="text-xs text-slate-400">
            Troque a identidade visual completa instantaneamente quando desejar. Todos os jogadores passam a visualizar o novo tema ao recarregar ou navegar.
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-[#090B10] border border-white/10 text-xs shrink-0">
          <span className="text-slate-400">Tema atual: </span>
          <span className="font-bold text-amber-400">
            {PLATFORM_THEMES.find((t) => t.id === activeThemeId)?.name || activeThemeId}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {PLATFORM_THEMES.map((theme, idx) => {
          const isCurrent = theme.id === activeThemeId;
          const isSaving = savingId === theme.id;

          return (
            <div
              key={theme.id}
              className={`rounded-2xl overflow-hidden border transition-all flex flex-col ${
                isCurrent
                  ? 'border-amber-400 ring-2 ring-amber-400/30 bg-[#131926]'
                  : 'border-white/10 bg-[#0F131C] hover:border-white/25'
              }`}
            >
              {/* Live Mini UI Swatch Preview */}
              <div
                className="p-3.5 space-y-2.5 border-b"
                style={{ backgroundColor: theme.bg, borderColor: theme.border }}
              >
                <div
                  className="h-7 rounded-lg px-2.5 flex items-center justify-between border"
                  style={{ backgroundColor: theme.header, borderColor: theme.border }}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3.5 h-3.5 rounded flex items-center justify-center"
                      style={{ backgroundColor: theme.accent, color: theme.accentFg }}
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                    </span>
                    <span className="text-[10px] font-bold text-white tracking-tight">
                      #{idx + 1} · {theme.chineseLabel}
                    </span>
                  </div>
                  <span
                    className="px-2 py-0.5 rounded text-[9px] font-bold"
                    style={{ backgroundColor: theme.accent, color: theme.accentFg }}
                  >
                    PIX
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 1, 2].map((cell) => (
                    <div
                      key={cell}
                      className="h-10 rounded-lg border p-1.5 flex flex-col justify-between"
                      style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                    >
                      <div
                        className="w-4 h-1.5 rounded-full"
                        style={{
                          backgroundColor: cell === 0 ? theme.accent : theme.secondary,
                        }}
                      />
                      <div className="w-full h-1.5 rounded bg-white/15" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Theme Info & Action */}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white leading-tight">
                      {theme.name}
                    </h3>
                    {isCurrent && (
                      <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        Ativo
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {theme.description}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    {[theme.bg, theme.surface, theme.accent, theme.secondary].map((hex, i) => (
                      <span
                        key={i}
                        className="w-5 h-5 rounded-md border border-white/15"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isCurrent || isSaving}
                    onClick={() => handleSelectTheme(theme.id, theme.name)}
                    className={`w-full min-h-[40px] rounded-xl text-xs font-bold transition-colors ${
                      isCurrent
                        ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 cursor-default'
                        : 'bg-amber-500 hover:bg-amber-400 text-black'
                    }`}
                  >
                    {isSaving
                      ? 'Aplicando...'
                      : isCurrent
                        ? 'Tema Ativo na Plataforma'
                        : 'Aplicar Tema Agora'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
